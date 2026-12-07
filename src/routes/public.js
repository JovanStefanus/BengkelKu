// Endpoint publik (tanpa login): data landing page, daftar mitra bengkel, dan pesan kontak.
const router = require('express').Router();
const db = require('../db');
const { bad, str, num, round1, haversine } = require('../util');

const RATING_SQL = `(SELECT ROUND(AVG(skor), 1) FROM rating r WHERE r.id_bengkel = b.id) AS rating,
                    (SELECT COUNT(*) FROM rating r WHERE r.id_bengkel = b.id) AS jml_rating`;

function readBengkel() {
  return db.all(
    `SELECT b.id, b.nama, b.alamat, b.lat, b.lng, b.jenis, b.jam_operasional, ${RATING_SQL},
            (SELECT COUNT(*) FROM mekanik m WHERE m.id_bengkel = b.id AND m.aktif = 1) AS jml_mekanik
     FROM bengkel b WHERE b.status = 'Aktif'`
  ).then(async (rows) => {
    const out = [];
    for (const b of rows) {
      const layanan = await db.all(
        'SELECT id, nama_servis, harga, estimasi_menit FROM jenis_servis WHERE id_bengkel = ? AND aktif = 1 ORDER BY harga',
        [b.id]
      );
      out.push({ ...b, layanan });
    }
    return out.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.jml_rating - a.jml_rating || a.nama.localeCompare(b.nama));
  });
}

async function count(sql) {
  return (await db.get(sql)).n;
}

// Data ringkas untuk landing page: statistik platform + 3 bengkel terbaik.
router.get('/beranda', async (req, res) => {
  const items = await readBengkel();
  const rating = await db.get(
    `SELECT ROUND(AVG(r.skor), 1) AS rating, COUNT(*) AS ulasan
     FROM rating r JOIN bengkel b ON b.id = r.id_bengkel WHERE b.status = 'Aktif'`
  );
  res.json({
    stats: {
      bengkel: items.length,
      mekanik: await count(`SELECT COUNT(*) AS n FROM mekanik m JOIN bengkel b ON b.id = m.id_bengkel WHERE m.aktif = 1 AND b.status = 'Aktif'`),
      layanan: await count(`SELECT COUNT(*) AS n FROM jenis_servis s JOIN bengkel b ON b.id = s.id_bengkel WHERE s.aktif = 1 AND b.status = 'Aktif'`),
      sparepart: await count(`SELECT COUNT(*) AS n FROM sparepart s JOIN bengkel b ON b.id = s.id_bengkel WHERE s.aktif = 1 AND b.status = 'Aktif'`),
      booking: await count(`SELECT COUNT(*) AS n FROM booking WHERE status = 'Selesai'`),
      rating: rating.rating,
      ulasan: rating.ulasan,
    },
    unggulan: items.slice(0, 3),
  });
});

// Daftar bengkel aktif, dengan filter nama/alamat, jenis kendaraan, dan radius dari lokasi pengguna.
router.get('/bengkel', async (req, res) => {
  const q = str(req.query.q, { max: 60 });
  const jenis = ['Motor', 'Mobil', 'Motor & Mobil'].includes(req.query.jenis) ? req.query.jenis : null;
  const lat = num(req.query.lat, -90, 90);
  const lng = num(req.query.lng, -180, 180);
  const radius = num(req.query.radius, 1, 50);
  let items = await readBengkel();
  if (q) {
    const key = q.toLowerCase();
    items = items.filter((b) => b.nama.toLowerCase().includes(key) || b.alamat.toLowerCase().includes(key));
  }
  if (jenis) items = items.filter((b) => b.jenis === jenis || b.jenis === 'Motor & Mobil');
  if (lat !== null && lng !== null) {
    items = items.map((b) => ({ ...b, jarak_km: round1(haversine(lat, lng, b.lat, b.lng)) }));
    if (radius !== null) items = items.filter((b) => b.jarak_km <= radius);
    items.sort((a, b) => a.jarak_km - b.jarak_km);
  }
  res.json({ items, total: items.length, radius: radius ?? null });
});

const TOPIK = ['Pertanyaan umum', 'Booking & servis', 'Kerja sama mitra', 'Masalah teknis'];

router.post('/kontak', async (req, res) => {
  const body = req.body || {};
  const nama = str(body.nama, { min: 2, max: 100 });
  const email = str(body.email, { min: 5, max: 150 });
  const topik = TOPIK.includes(body.topik) ? body.topik : null;
  const pesan = str(body.pesan, { min: 10, max: 1000 });
  if (!nama) throw bad('Nama wajib diisi (2–100 karakter)');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email tidak valid');
  if (!topik) throw bad('Pilih topik pesan');
  if (!pesan) throw bad('Pesan wajib diisi (10–1000 karakter)');
  await db.run('INSERT INTO pesan_kontak (nama, email, topik, pesan) VALUES (?, ?, ?, ?)', [nama, email, topik, pesan]);
  res.status(201).json({ ok: true, message: 'Pesan Anda sudah kami terima. Tim BengkelKu akan membalas melalui email.' });
});

module.exports = router;
