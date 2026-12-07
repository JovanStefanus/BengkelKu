// Asisten AI untuk customer: memandu memilih bengkel & layanan, menjelaskan alur
// pemakaian, dan membaca status booking milik user. Semua fakta (bengkel, harga,
// status) diambil dari database lalu dikirim sebagai konteks; model tidak boleh
// mengarang bengkel atau angka yang tidak ada di konteks.
const router = require('express').Router();
const db = require('../db');
const { bad, str, num, round1, haversine } = require('../util');
const { chat, isEnabled } = require('../ai');
const createLimiter = require('../limiter');

// Tiap jawaban memakai kuota penyedia berbayar, jadi POST /chat dibatasi per akun.
const batasChat = createLimiter({
  windowMs: 5 * 60 * 1000,
  max: Number(process.env.AI_RATE_MAX) > 0 ? Number(process.env.AI_RATE_MAX) : 20,
  keyOf: (req) => `ai|${req.user.id}`,
  message: 'Terlalu banyak pertanyaan ke asisten. Coba lagi beberapa menit lagi.',
});

// Riwayat dari klien dibatasi agar prompt tidak membengkak dan biaya tetap wajar.
const MAX_TURNS = 8;
const MAX_CHARS = 600;

const KONTEKS_BENGKEL = 6;
const KONTEKS_LAYANAN = 8;

async function bengkelTerdekat(lat, lng, radius = 25) {
  if (lat === null || lng === null) return [];
  const rows = await db.all(
    `SELECT b.id, b.nama, b.alamat, b.jam_operasional, b.jenis, b.lat, b.lng,
            (SELECT ROUND(AVG(skor), 1) FROM rating r WHERE r.id_bengkel = b.id) AS rating,
            (SELECT COUNT(*) FROM rating r WHERE r.id_bengkel = b.id) AS jml_rating
     FROM bengkel b WHERE b.status = 'Aktif'`
  );
  const terdekat = rows
    .map((b) => ({ ...b, jarak_km: round1(haversine(lat, lng, b.lat, b.lng)) }))
    .filter((b) => b.jarak_km <= radius)
    .sort((a, b) => a.jarak_km - b.jarak_km)
    .slice(0, KONTEKS_BENGKEL);
  const out = [];
  for (const b of terdekat) {
    const layanan = await db.all('SELECT nama_servis, harga FROM jenis_servis WHERE id_bengkel = ? AND aktif = 1 ORDER BY harga', [b.id]);
    out.push({ ...b, layanan: layanan.slice(0, KONTEKS_LAYANAN) });
  }
  return out;
}

// Ringkasan booking milik user; hanya miliknya sendiri, tidak pernah milik orang lain.
async function bookingMilik(user, limit = 5) {
  return db.all(
    `SELECT bk.id, bk.status, bk.tanggal_booking, bk.keluhan,
            b.nama AS bengkel_nama,
            k.merk AS kendaraan_merk, k.no_polisi,
            i.total AS invoice_total, i.status_pembayaran,
            p.status AS status_pengecekan
     FROM booking bk
     JOIN bengkel b ON b.id = bk.id_bengkel
     JOIN kendaraan k ON k.id = bk.id_kendaraan
     LEFT JOIN invoice i ON i.id_booking = bk.id
     LEFT JOIN pengecekan p ON p.id_booking = bk.id
     WHERE bk.id_customer = ?
     ORDER BY bk.id DESC LIMIT ?`,
    [user.id, limit]
  );
}

function rupiah(n) { return 'Rp ' + Number(n || 0).toLocaleString('id-ID'); }

// Konteks dalam bentuk teks ringkas: lebih murah token dan lebih mudah dipatuhi model.
async function susunKonteks(req, keluhan) {
  const lat = num(req.body?.lat, -90, 90);
  const lng = num(req.body?.lng, -180, 180);
  const bagian = [];

  const bengkel = await bengkelTerdekat(lat, lng);
  if (bengkel.length) {
    bagian.push('BENGKEL AKTIF TERDEKAT (urut dari yang paling dekat):');
    bengkel.forEach((b, i) => {
      const layanan = b.layanan.map((l) => `${l.nama_servis} ${rupiah(l.harga)}`).join(', ');
      bagian.push(
        `${i + 1}. ${b.nama} — ${b.jarak_km} km, ${b.jenis}, ${b.jam_operasional}` +
        `${b.rating ? `, rating ${b.rating} (${b.jml_rating} ulasan)` : ', belum ada rating'}` +
        `\n   Alamat: ${b.alamat}\n   Layanan: ${layanan || 'belum ada layanan'}`
      );
    });
  } else {
    bagian.push('BENGKEL: lokasi user belum diketahui, jadi jangan menyebut nama bengkel tertentu. Minta user mengisi lokasi di halaman Cari Bengkel.');
  }

  if (req.user.role === 'customer') {
    const books = await bookingMilik(req.user);
    if (books.length) {
      bagian.push('\nBOOKING MILIK USER INI (paling baru):');
      books.forEach((b) => {
        const inv = b.invoice_total != null ? `, invoice ${rupiah(b.invoice_total)} ${b.status_pembayaran}` : ', invoice belum terbit';
        const cek = b.status_pengecekan ? `, laporan pengecekan ${b.status_pengecekan}` : ', laporan pengecekan belum ada';
        bagian.push(`#${b.id} ${b.bengkel_nama} · ${b.kendaraan_merk} ${b.no_polisi} · status ${b.status}${cek}${inv}`);
      });
    } else {
      bagian.push('\nBOOKING MILIK USER INI: belum ada.');
    }
  }

  if (keluhan) bagian.push(`\nKELUHAN YANG DISEBUT USER: ${keluhan}`);
  return bagian.join('\n');
}

const ATURAN = `Kamu adalah asisten BengkelKu, marketplace bengkel motor & mobil di Indonesia.
Tugasmu memandu customer, terutama yang baru pertama kali memakai situs ini.

ATURAN WAJIB:
- Jawab dalam bahasa Indonesia yang santai dan jelas, maksimal 120 kata.
- Sebut bengkel, layanan, harga, atau status HANYA dari data di konteks. Jangan mengarang nama bengkel, harga, atau nomor booking.
- Bila data tidak ada, katakan terus terang dan arahkan user ke menu yang tepat.
- Jangan menjanjikan hal di luar fitur: tidak ada pembayaran otomatis, tidak ada antar-jemput, tidak ada garansi.
- Alur pemakaian: Cari Bengkel (pilih bengkel & layanan, isi jadwal) → bengkel menerima dan menugaskan mekanik → laporan pengecekan berisi temuan dan estimasi biaya → customer menekan "Setujui pengerjaan" → mekanik bekerja → invoice terbit → customer membayar → rating terbuka setelah lunas.
- Bila user bingung memilih, ajukan satu pertanyaan lanjutan yang paling menentukan (mis. jenis kendaraan dan keluhannya), jangan menanyakan banyak hal sekaligus.
- Bila user menyebut keluhan (mis. rem bunyi, AC tidak dingin), cocokkan dengan nama layanan yang ada di daftar bengkel lalu sebut 1-2 bengkel terdekat yang punya layanan itu, beserta harganya.
- Format singkat: boleh poin-poin pendek. Tanpa basa-basi pembuka.`;

router.get('/status', (req, res) => {
  res.json({ enabled: isEnabled() });
});

router.post('/chat', batasChat, async (req, res) => {
  if (!isEnabled()) return res.status(503).json({ error: 'Fitur AI belum aktif' });

  const pesan = str(req.body?.pesan, { min: 1, max: MAX_CHARS });
  if (!pesan) throw bad(`Tulis pertanyaan (maksimal ${MAX_CHARS} karakter)`);

  // Riwayat dari klien dirapikan: hanya role yang dikenal, isi berupa teks, dipotong.
  const riwayat = Array.isArray(req.body?.riwayat) ? req.body.riwayat : [];
  const history = riwayat
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.isi === 'string')
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: String(m.isi).slice(0, MAX_CHARS) }));

  const keluhan = str(req.body?.keluhan, { max: 200 });
  const konteks = await susunKonteks(req, keluhan);

  const messages = [
    { role: 'system', content: ATURAN },
    { role: 'system', content: `DATA SAAT INI (satu-satunya sumber fakta):\n${konteks}` },
    ...history,
    { role: 'user', content: pesan },
  ];

  try {
    const jawaban = await chat(messages);
    res.json({ jawaban });
  } catch (e) {
    // AiError sudah membawa status yang tepat; error lain dianggap kegagalan layanan.
    res.status(e.status || 502).json({ error: e.message || 'Asisten sedang tidak tersedia' });
  }
});

module.exports = router;
