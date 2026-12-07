const router = require('express').Router();
const db = require('../db');
const { requireRole } = require('../auth');
const { HttpError, bad, notFound, str, int, num, need, round1, haversine } = require('../util');
const { readKendaraan } = require('../vehicle');
const { notify, ownerOf, mekanikUser } = require('../notify');

const BOOKING_SQL = `
SELECT bk.id, bk.tanggal_booking, bk.keluhan, bk.layanan_lain, bk.status, bk.jarak_km, bk.created_at,
       bk.id_bengkel, b.nama AS bengkel_nama, b.alamat AS bengkel_alamat, b.jam_operasional AS bengkel_jam,
       ow.no_hp AS bengkel_hp,
       bk.id_customer, u.nama AS customer_nama, u.no_hp AS customer_hp,
       k.jenis AS kendaraan_jenis, k.merk AS kendaraan_merk, k.tipe AS kendaraan_tipe,
       k.tahun AS kendaraan_tahun, k.no_polisi AS kendaraan_nopol,
       bk.id_mekanik, m.nama AS mekanik_nama,
       i.id AS invoice_id, i.total AS invoice_total, i.status_pembayaran AS invoice_status, i.metode_pembayaran AS invoice_metode,
       i.tanggal AS invoice_tanggal,
       r.skor AS rating_skor, r.ulasan AS rating_ulasan
FROM booking bk
JOIN bengkel b ON b.id = bk.id_bengkel
LEFT JOIN users ow ON ow.id = b.id_pemilik
JOIN users u ON u.id = bk.id_customer
JOIN kendaraan k ON k.id = bk.id_kendaraan
LEFT JOIN mekanik m ON m.id = bk.id_mekanik
LEFT JOIN invoice i ON i.id_booking = bk.id
LEFT JOIN rating r ON r.id_booking = bk.id`;

async function hydrate(rows) {
  const out = [];
  for (const r of rows) {
    const p = await db.get('SELECT * FROM pengecekan WHERE id_booking = ?', [r.id]);
    const layanan = await db.all(
      `SELECT js.nama_servis, bd.harga FROM booking_detail bd JOIN jenis_servis js ON js.id = bd.id_servis WHERE bd.id_booking = ?`,
      [r.id]
    );
    const parts = await db.all(
      `SELECT sp.nama, ps.qty, ps.harga FROM pemakaian_sparepart ps JOIN sparepart sp ON sp.id = ps.id_sparepart WHERE ps.id_booking = ?`,
      [r.id]
    );
    const items = p ? await db.all('SELECT * FROM pengecekan_item WHERE id_pengecekan = ? ORDER BY urutan, id', [p.id]) : [];
    out.push({
      ...r,
      layanan,
      sparepart: parts,
      pengecekan: p ? { ...p, items } : null,
    });
  }
  return out;
}

// Filter data berdasarkan peran: tiap peran hanya melihat miliknya.
function scope(req) {
  switch (req.user.role) {
    case 'customer': return { where: 'bk.id_customer = ?', arg: req.user.id };
    case 'mitra': return { where: 'bk.id_bengkel = ?', arg: req.bengkel ? req.bengkel.id : -1 };
    case 'mekanik': return { where: 'bk.id_mekanik = ?', arg: req.mekanik.id };
    default: return { where: '1 = 1', arg: null };
  }
}

async function getOwned(req, id) {
  const { where, arg } = scope(req);
  const sql = `${BOOKING_SQL} WHERE bk.id = ? AND ${where}`;
  const row = arg === null ? await db.get(sql, [id]) : await db.get(sql, [id, arg]);
  if (!row) throw notFound('Booking tidak ditemukan');
  return row;
}

router.get('/', async (req, res) => {
  const { where, arg } = scope(req);
  const sql = `${BOOKING_SQL} WHERE ${where} ORDER BY bk.id DESC LIMIT 300`;
  const rows = arg === null ? await db.all(sql) : await db.all(sql, [arg]);
  res.json({ items: await hydrate(rows) });
});

// Transisi status atomik: hanya berhasil jika status sekarang sesuai.
async function transition(id, from, to, extra = '', args = []) {
  const r = await db.run(`UPDATE booking SET status = ?${extra} WHERE id = ? AND status = ?`, [to, ...args, id, from]);
  if (r.changes === 0) throw new HttpError(409, `Status booking harus "${from}" untuk aksi ini`);
}
const done = async (req, res) => res.json({ ok: true, item: (await hydrate([await getOwned(req, Number(req.params.id))]))[0] });

// ---- Customer ----
router.post('/', requireRole('customer'), async (req, res) => {
  const b = req.body || {};
  const bengkel = await db.get("SELECT * FROM bengkel WHERE id = ? AND status = 'Aktif'", [int(b.id_bengkel, 1)]);
  if (!bengkel) throw notFound('Bengkel tidak ditemukan atau belum aktif');

  const ids = Array.isArray(b.id_servis) ? [...new Set(b.id_servis.map((x) => int(x, 1)))] : [];
  // Layanan bebas ("Layanan lainnya"): dipakai bila layanan yang dibutuhkan tidak ada di daftar bengkel.
  const layananLain = b.layanan_lain != null && String(b.layanan_lain).trim() !== ''
    ? need(str(b.layanan_lain, { min: 3, max: 120 }), 'Layanan lainnya minimal 3 karakter')
    : null;
  if (ids.length > 10 || ids.includes(null)) throw bad('Layanan tidak valid');
  if (!ids.length && !layananLain) throw bad('Pilih minimal satu layanan atau isi layanan lainnya');
  const servis = [];
  for (const id of ids) {
    const s = await db.get('SELECT * FROM jenis_servis WHERE id = ? AND id_bengkel = ? AND aktif = 1', [id, bengkel.id]);
    if (!s) throw bad('Layanan tidak tersedia di bengkel ini');
    servis.push(s);
  }

  const tgl = new Date(b.tanggal);
  if (Number.isNaN(tgl.getTime())) throw bad('Jadwal tidak valid');
  if (tgl.getTime() < Date.now() - 5 * 60 * 1000) throw bad('Jadwal tidak boleh di masa lalu');
  if (tgl.getTime() > Date.now() + 365 * 24 * 3600 * 1000) throw bad('Jadwal terlalu jauh');
  const keluhan = need(str(b.keluhan, { min: 3, max: 500 }), 'Keluhan wajib diisi (3-500 karakter)');

  const lat = num(b.lat, -90, 90), lng = num(b.lng, -180, 180);
  const jarak = lat !== null && lng !== null ? round1(haversine(lat, lng, bengkel.lat, bengkel.lng)) : null;

  const id = await db.tx(async (t) => {
    let kend;
    if (int(b.id_kendaraan, 1)) {
      kend = await t.get('SELECT * FROM kendaraan WHERE id = ? AND id_user = ?', [int(b.id_kendaraan, 1), req.user.id]);
      if (!kend) throw notFound('Kendaraan tidak ditemukan');
    } else {
      const k = readKendaraan(b.kendaraan);
      kend = await t.get('SELECT * FROM kendaraan WHERE id_user = ? AND no_polisi = ?', [req.user.id, k.no_polisi]);
      if (!kend) {
        const kid = await t.insert('INSERT INTO kendaraan (id_user, jenis, merk, tipe, no_polisi, tahun) VALUES (?, ?, ?, ?, ?, ?)',
          [req.user.id, k.jenis, k.merk, k.tipe, k.no_polisi, k.tahun]);
        kend = await t.get('SELECT * FROM kendaraan WHERE id = ?', [kid]);
      }
    }
    if (bengkel.jenis !== 'Motor & Mobil' && bengkel.jenis !== kend.jenis)
      throw bad(`Bengkel ini hanya melayani ${bengkel.jenis.toLowerCase()}`);

    const bid = await t.insert(
      `INSERT INTO booking (id_customer, id_bengkel, id_kendaraan, tanggal_booking, keluhan, layanan_lain, jarak_km) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, bengkel.id, kend.id, b.tanggal, keluhan, layananLain, jarak]
    );
    for (const s of servis) await t.run('INSERT INTO booking_detail (id_booking, id_servis, harga) VALUES (?, ?, ?)', [bid, s.id, s.harga]);
    return bid;
  });
  const label = [...servis.map((x) => x.nama_servis), layananLain ? `${layananLain} (layanan lain)` : null].filter(Boolean).join(', ');
  await notify(bengkel.id_pemilik, 'Booking baru', `${req.user.nama} · ${label}`, '#/mitra/booking');
  req.params.id = id;
  res.status(201);
  await done(req, res);
});

router.post('/:id/batal', requireRole('customer'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  await transition(id, 'Menunggu Verifikasi', 'Dibatalkan');
  await notify(await ownerOf(bk.id_bengkel), 'Booking dibatalkan', `Booking #${id} dari ${bk.customer_nama} dibatalkan customer.`, '#/mitra/booking');
  await done(req, res);
});

router.post('/:id/bayar', requireRole('customer'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  const metode = ['Transfer Bank', 'QRIS', 'E-Wallet'].includes(req.body?.metode) ? req.body.metode : null;
  if (!metode) throw bad('Pilih metode pembayaran');
  const r = await db.run("UPDATE invoice SET status_pembayaran = 'Lunas', metode_pembayaran = ? WHERE id_booking = ? AND status_pembayaran = 'Belum Lunas'", [metode, id]);
  if (!r.changes) throw new HttpError(409, 'Tidak ada tagihan yang perlu dibayar');
  await notify(await ownerOf(bk.id_bengkel), 'Pembayaran diterima', `Invoice booking #${id} dibayar via ${metode}.`, '#/mitra/booking');
  await done(req, res);
});

router.post('/:id/rating', requireRole('customer'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  if (bk.status !== 'Selesai') throw new HttpError(409, 'Rating hanya bisa diberikan setelah servis selesai');
  // Rating adalah penilaian atas layanan yang sudah dibayar; jangan sampai customer
  // bisa menilai padahal tagihan belum terbit atau belum dilunasi.
  const inv = await db.get('SELECT status_pembayaran FROM invoice WHERE id_booking = ?', [id]);
  if (!inv) throw new HttpError(409, 'Rating bisa diberikan setelah bengkel menerbitkan invoice');
  if (inv.status_pembayaran !== 'Lunas') throw new HttpError(409, 'Lunasi tagihan service terlebih dahulu sebelum memberi rating');
  const skor = need(int(req.body?.skor, 1, 5), 'Skor harus 1-5');
  const ulasan = req.body?.ulasan ? need(str(req.body.ulasan, { max: 300 }), 'Ulasan maksimal 300 karakter') : null;
  try {
    await db.run('INSERT INTO rating (id_booking, id_bengkel, skor, ulasan) VALUES (?, ?, ?, ?)', [id, bk.id_bengkel, skor, ulasan]);
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Booking ini sudah diberi rating');
    throw e;
  }
  await notify(await ownerOf(bk.id_bengkel), 'Rating baru', `Booking #${id} diberi ${skor} bintang oleh ${bk.customer_nama}.`, '#/mitra/booking');
  await done(req, res);
});

// ---- Mitra Bengkel ----
router.post('/:id/terima', requireRole('mitra'), async (req, res) => {
  const id = Number(req.params.id); await getOwned(req, id);
  const idMek = need(int(req.body?.id_mekanik, 1), 'Pilih mekanik yang menangani');
  const mek = await db.get('SELECT id, nama, id_user FROM mekanik WHERE id = ? AND id_bengkel = ? AND aktif = 1', [idMek, req.bengkel.id]);
  if (!mek) throw bad('Mekanik tidak valid untuk bengkel Anda');
  const bk = await getOwned(req, id);
  await transition(id, 'Menunggu Verifikasi', 'Diterima', ', id_mekanik = ?', [mek.id]);
  await notify(bk.id_customer, 'Booking diterima', `${bk.bengkel_nama} menerima booking #${id}. Mekanik: ${mek.nama}.`, '#/customer/riwayat');
  await notify(mek.id_user, 'Tugas baru', `Booking #${id} · ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) ditugaskan kepada Anda.`, '#/mekanik/tugas');
  await done(req, res);
});

router.post('/:id/tolak', requireRole('mitra'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  await transition(id, 'Menunggu Verifikasi', 'Ditolak');
  await notify(bk.id_customer, 'Booking ditolak', `${bk.bengkel_nama} tidak dapat menerima booking #${id}. Silakan pilih bengkel lain.`, '#/customer/cari');
  await done(req, res);
});

router.post('/:id/invoice', requireRole('mitra'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  if (bk.status !== 'Selesai') throw new HttpError(409, 'Invoice hanya bisa dibuat setelah servis selesai');
  if (bk.invoice_id) throw new HttpError(409, 'Invoice sudah dibuat');
  const jasa = (await db.get('SELECT COALESCE(SUM(harga), 0) AS t FROM booking_detail WHERE id_booking = ?', [id])).t;
  const part = (await db.get('SELECT COALESCE(SUM(qty * harga), 0) AS t FROM pemakaian_sparepart WHERE id_booking = ?', [id])).t;
  await db.run('INSERT INTO invoice (id_booking, total) VALUES (?, ?)', [id, jasa + part]);
  await notify(bk.id_customer, 'Invoice tersedia', `Tagihan booking #${id} sebesar Rp ${(jasa + part).toLocaleString('id-ID')} siap dibayar.`, '#/customer/riwayat');
  await done(req, res);
});

router.post('/:id/tandai-lunas', requireRole('mitra'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  const r = await db.run("UPDATE invoice SET status_pembayaran = 'Lunas', metode_pembayaran = 'Tunai' WHERE id_booking = ? AND status_pembayaran = 'Belum Lunas'", [id]);
  if (!r.changes) throw new HttpError(409, 'Tidak ada tagihan yang perlu dilunasi');
  await notify(bk.id_customer, 'Pembayaran dicatat', `Invoice booking #${id} ditandai lunas (tunai).`, '#/customer/riwayat');
  await done(req, res);
});

// ---- Laporan pengecekan teknis (diisi mitra maupun mekanik) ----
const KONDISI = ['Harus Diganti', 'Masih Bagus', 'Perlu Dicek'];

// Validasi daftar temuan. Mengembalikan array bersih; minimal satu temuan.
function readItems(raw) {
  if (!Array.isArray(raw) || !raw.length) throw bad('Tambahkan minimal satu temuan pengecekan');
  if (raw.length > 30) throw bad('Maksimal 30 temuan per laporan');
  return raw.map((it, i) => {
    const b = it || {};
    const nama = need(str(b.nama, { min: 2, max: 80 }), `Nama temuan #${i + 1} wajib diisi (2–80 karakter)`);
    const kondisi = b.kondisi ? str(b.kondisi, { max: 300 }) : null;
    const rekomendasi = b.rekomendasi ? str(b.rekomendasi, { max: 300 }) : null;
    const status = KONDISI.includes(b.status) ? b.status : 'Harus Diganti';
    const biaya = b.estimasi_biaya === undefined || b.estimasi_biaya === '' ? 0 : need(int(b.estimasi_biaya, 0, 1e9), `Estimasi biaya #${i + 1} tidak valid`);
    return { nama, kondisi, rekomendasi, status, biaya };
  });
}

// Mitra (pemilik bengkel) atau mekanik yang ditugaskan mengisi laporan.
// Menyimpan laporan membuat booking masuk tahap "Menunggu Persetujuan" dan menunggu customer.
router.post('/:id/pengecekan', requireRole('mitra', 'mekanik'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  const cekLama = await db.get('SELECT id, status FROM pengecekan WHERE id_booking = ?', [id]);
  if (!['Diterima', 'Menunggu Persetujuan'].includes(bk.status))
    throw new HttpError(409, 'Laporan pengecekan diisi setelah kendaraan diterima bengkel');
  if (cekLama && cekLama.status === 'Disetujui')
    throw new HttpError(409, 'Pengerjaan sudah disetujui customer');

  const items = readItems(req.body?.items);
  const catatan = req.body?.catatan_teknis ? str(req.body.catatan_teknis, { max: 500 }) : null;

  await db.tx(async (t) => {
    const ada = await t.get('SELECT id FROM pengecekan WHERE id_booking = ?', [id]);
    let pid;
    if (ada) {
      pid = ada.id;
      await t.run("UPDATE pengecekan SET catatan_teknis = ?, status = 'Menunggu Persetujuan', disetujui_at = NULL, updated_at = now(), updated_by = ? WHERE id = ?",
        [catatan, req.user.id, pid]);
      await t.run('DELETE FROM pengecekan_item WHERE id_pengecekan = ?', [pid]);
    } else {
      pid = await t.insert('INSERT INTO pengecekan (id_booking, catatan_teknis, updated_by) VALUES (?, ?, ?)',
        [id, catatan, req.user.id]);
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      await t.run('INSERT INTO pengecekan_item (id_pengecekan, nama, kondisi, rekomendasi, status, estimasi_biaya, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [pid, it.nama, it.kondisi, it.rekomendasi, it.status, it.biaya, i]);
    }
    // Kendaraan sudah diterima: sekarang menunggu persetujuan customer sebelum dikerjakan.
    await t.run("UPDATE booking SET status = 'Menunggu Persetujuan' WHERE id = ? AND status = 'Diterima'", [id]);
  });

  const total = items.reduce((s, it) => s + it.biaya, 0);
  await notify(bk.id_customer, 'Hasil pengecekan siap',
    `${bk.bengkel_nama} mencatat ${items.length} temuan untuk booking #${id}. Estimasi Rp ${total.toLocaleString('id-ID')}. Mohon tinjau & setujui pengerjaan.`,
    `#/customer/riwayat/${id}`);
  if (bk.id_mekanik) await notify(await mekanikUser(bk.id_mekanik), 'Laporan pengecekan diperbarui', `Booking #${id} menunggu persetujuan customer.`, '#/mekanik/tugas');
  await done(req, res);
});

// Customer menyetujui estimasi; pengerjaan dimulai (status Dikerjakan).
router.post('/:id/setujui', requireRole('customer'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  const cek = await db.get('SELECT id, status FROM pengecekan WHERE id_booking = ?', [id]);
  if (!cek) throw new HttpError(409, 'Belum ada laporan pengecekan untuk disetujui');
  if (cek.status === 'Disetujui') throw new HttpError(409, 'Pengerjaan sudah Anda setujui');
  if (bk.status !== 'Menunggu Persetujuan') throw new HttpError(409, 'Booking belum siap disetujui');
  await db.tx(async (t) => {
    await t.run("UPDATE pengecekan SET status = 'Disetujui', disetujui_at = now(), updated_at = now() WHERE id = ?", [cek.id]);
    await t.run("UPDATE booking SET status = 'Dikerjakan' WHERE id = ? AND status = 'Menunggu Persetujuan'", [id]);
  });
  await notify(await ownerOf(bk.id_bengkel), 'Pengerjaan disetujui', `Customer menyetujui estimasi booking #${id}. Silakan kerjakan servis.`, '#/mitra/booking');
  if (bk.id_mekanik) await notify(await mekanikUser(bk.id_mekanik), 'Pengerjaan disetujui', `Booking #${id} sudah disetujui customer. Silakan mulai pengerjaan.`, '#/mekanik/tugas');
  await done(req, res);
});

// ---- Mekanik ----
// Pengerjaan hanya bisa dimulai setelah customer menyetujui estimasi.
router.post('/:id/mulai', requireRole('mekanik'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  if (bk.status === 'Diterima')
    throw new HttpError(409, 'Isi laporan pengecekan lebih dulu; pengerjaan menunggu persetujuan customer');
  if (bk.status === 'Menunggu Persetujuan')
    throw new HttpError(409, 'Menunggu persetujuan customer atas estimasi biaya');
  await transition(id, 'Diterima', 'Dikerjakan');
  await notify(bk.id_customer, 'Servis dimulai', `Kendaraan ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) mulai dikerjakan di ${bk.bengkel_nama}.`, '#/customer/riwayat');
  await done(req, res);
});

router.post('/:id/sparepart', requireRole('mekanik'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  if (bk.status !== 'Dikerjakan') throw new HttpError(409, 'Sparepart hanya bisa dicatat saat servis dikerjakan');
  const idSp = need(int(req.body?.id_sparepart, 1), 'Pilih sparepart');
  const qty = need(int(req.body?.qty ?? 1, 1, 100), 'Jumlah harus 1-100');
  await db.tx(async (t) => {
    const sp = await t.get('SELECT * FROM sparepart WHERE id = ? AND id_bengkel = ? AND aktif = 1', [idSp, bk.id_bengkel]);
    if (!sp) throw bad('Sparepart tidak tersedia di bengkel ini');
    const r = await t.run('UPDATE sparepart SET stok = stok - ? WHERE id = ? AND stok >= ?', [qty, sp.id, qty]);
    if (!r.changes) throw new HttpError(409, `Stok ${sp.nama} tidak cukup`);
    await t.run('INSERT INTO pemakaian_sparepart (id_booking, id_sparepart, qty, harga) VALUES (?, ?, ?, ?)', [id, sp.id, qty, sp.harga_jual]);
  });
  await done(req, res);
});

router.post('/:id/selesai', requireRole('mekanik'), async (req, res) => {
  const id = Number(req.params.id); const bk = await getOwned(req, id);
  await transition(id, 'Dikerjakan', 'Selesai');
  await notify(bk.id_customer, 'Servis selesai', `Servis ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) selesai. Invoice akan segera diterbitkan bengkel.`, '#/customer/riwayat');
  await notify(await ownerOf(bk.id_bengkel), 'Servis selesai', `Booking #${id} selesai dikerjakan ${req.mekanik.nama}. Silakan terbitkan invoice.`, '#/mitra/booking');
  await done(req, res);
});

module.exports = router;
