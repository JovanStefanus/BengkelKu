const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole } = require('../auth');
const { HttpError, bad, notFound, str, int, num, need } = require('../util');

router.use(requireRole('mitra'));
router.use((req, res, next) => (req.bengkel ? next() : res.status(404).json({ error: 'Data bengkel tidak ditemukan' })));

// ---- Profil bengkel ----
router.get('/bengkel', (req, res) => res.json({ item: req.bengkel }));

router.put('/bengkel', async (req, res) => {
  const b = req.body || {};
  const nama = need(str(b.nama, { min: 3, max: 100 }), 'Nama bengkel wajib diisi');
  const alamat = need(str(b.alamat, { min: 5, max: 250 }), 'Alamat wajib diisi');
  const lat = need(num(b.lat, -90, 90), 'Latitude tidak valid');
  const lng = need(num(b.lng, -180, 180), 'Longitude tidak valid');
  const jenis = ['Motor', 'Mobil', 'Motor & Mobil'].includes(b.jenis) ? b.jenis : null;
  if (!jenis) throw bad('Jenis kendaraan tidak valid');
  const jam = need(str(b.jam_operasional, { min: 3, max: 40 }), 'Jam operasional wajib diisi');
  await db.run('UPDATE bengkel SET nama = ?, alamat = ?, lat = ?, lng = ?, jenis = ?, jam_operasional = ? WHERE id = ?',
    [nama, alamat, lat, lng, jenis, jam, req.bengkel.id]);
  res.json({ item: await db.get('SELECT * FROM bengkel WHERE id = ?', [req.bengkel.id]) });
});

// ---- Mekanik (akun dibuat oleh bengkel) ----
router.get('/mekanik', async (req, res) => {
  const items = await db.all(
    `SELECT m.id, m.nama, m.spesialisasi, m.aktif, u.email, u.no_hp,
            (SELECT COUNT(*) FROM booking bk WHERE bk.id_mekanik = m.id AND bk.status IN ('Diterima','Dikerjakan')) AS tugas_aktif
     FROM mekanik m JOIN users u ON u.id = m.id_user WHERE m.id_bengkel = ? ORDER BY m.aktif DESC, m.nama`,
    [req.bengkel.id]
  );
  res.json({ items });
});

router.post('/mekanik', async (req, res) => {
  const b = req.body || {};
  const nama = need(str(b.nama, { min: 2, max: 100 }), 'Nama mekanik wajib diisi');
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) throw bad('Format email tidak valid');
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 72) throw bad('Password minimal 8 karakter');
  const spes = b.spesialisasi ? need(str(b.spesialisasi, { max: 80 }), 'Spesialisasi terlalu panjang') : null;
  if (await db.get('SELECT 1 FROM users WHERE email = ?', [email])) throw new HttpError(409, 'Email sudah terdaftar');

  await db.tx(async (t) => {
    const uid = await t.insert("INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'mekanik')",
      [nama, email, bcrypt.hashSync(b.password, 10)]);
    await t.run('INSERT INTO mekanik (id_user, id_bengkel, nama, spesialisasi) VALUES (?, ?, ?, ?)', [uid, req.bengkel.id, nama, spes]);
  });
  res.status(201).json({ ok: true });
});

router.post('/mekanik/:id/toggle', async (req, res) => {
  const m = await db.get('SELECT * FROM mekanik WHERE id = ? AND id_bengkel = ?', [Number(req.params.id), req.bengkel.id]);
  if (!m) throw notFound('Mekanik tidak ditemukan');
  if (m.aktif) {
    const busy = (await db.get("SELECT COUNT(*) AS n FROM booking WHERE id_mekanik = ? AND status IN ('Diterima','Dikerjakan')", [m.id])).n;
    if (busy) throw new HttpError(409, 'Mekanik masih punya tugas aktif');
  }
  await db.run('UPDATE mekanik SET aktif = ? WHERE id = ?', [m.aktif ? 0 : 1, m.id]);
  res.json({ ok: true });
});

router.post('/mekanik/:id/password', async (req, res) => {
  const m = await db.get('SELECT * FROM mekanik WHERE id = ? AND id_bengkel = ?', [Number(req.params.id), req.bengkel.id]);
  if (!m) throw notFound('Mekanik tidak ditemukan');
  const pw = req.body?.password;
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 72) throw bad('Password minimal 8 karakter');
  await db.run('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [bcrypt.hashSync(pw, 10), m.id_user]);
  res.json({ ok: true });
});

// ---- CRUD generik untuk sparepart & layanan (hapus = nonaktifkan agar riwayat tetap utuh) ----
// Gambar disimpan sebagai data URL (sudah dikompres di browser), jadi batasnya cukup longgar
// untuk foto produk tapi tetap mencegah payload raksasa. Format wajib data:image/*;base64.
const GAMBAR_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
function readGambar(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !GAMBAR_RE.test(v)) throw bad('Format gambar tidak didukung (gunakan JPG, PNG, atau WEBP)');
  if (v.length > 400000) throw bad('Ukuran gambar terlalu besar (maks. ±300 KB setelah dikompres)');
  return v;
}

function readSparepart(b = {}) {
  const harga = need(int(b.harga_jual, 0, 1e9), 'Harga harus angka >= 0');
  const beli = b.harga_beli === undefined || b.harga_beli === '' ? 0 : need(int(b.harga_beli, 0, 1e9), 'Harga beli harus angka >= 0');
  if (beli > harga) throw bad('Harga beli (modal) tidak boleh melebihi harga jual');
  return [
    need(str(b.nama, { min: 2, max: 100 }), 'Nama sparepart wajib diisi'),
    need(str(b.kategori, { min: 2, max: 40 }), 'Kategori wajib diisi'),
    need(int(b.stok, 0, 100000), 'Stok harus angka >= 0'),
    harga,
    beli,
    readGambar(b.gambar),
  ];
}
router.get('/sparepart', async (req, res) => {
  res.json({ items: await db.all('SELECT * FROM sparepart WHERE id_bengkel = ? AND aktif = 1 ORDER BY nama', [req.bengkel.id]) });
});
router.post('/sparepart', async (req, res) => {
  const [nama, kategori, stok, harga, beli, gambar] = readSparepart(req.body);
  await db.run('INSERT INTO sparepart (id_bengkel, nama, kategori, stok, harga_jual, harga_beli, gambar) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.bengkel.id, nama, kategori, stok, harga, beli, gambar]);
  res.status(201).json({ ok: true });
});
router.put('/sparepart/:id', async (req, res) => {
  const [nama, kategori, stok, harga, beli, gambar] = readSparepart(req.body);
  // Gambar hanya diganti bila field dikirim; `null` eksplisit = hapus gambar.
  const body = req.body || {};
  const cur = await db.get('SELECT gambar FROM sparepart WHERE id = ? AND id_bengkel = ? AND aktif = 1', [Number(req.params.id), req.bengkel.id]);
  if (!cur) throw notFound();
  const newGambar = 'gambar' in body ? gambar : cur.gambar;
  await db.run('UPDATE sparepart SET nama = ?, kategori = ?, stok = ?, harga_jual = ?, harga_beli = ?, gambar = ? WHERE id = ? AND id_bengkel = ? AND aktif = 1',
    [nama, kategori, stok, harga, beli, newGambar, Number(req.params.id), req.bengkel.id]);
  res.json({ ok: true });
});
router.delete('/sparepart/:id', async (req, res) => {
  const r = await db.run('UPDATE sparepart SET aktif = 0 WHERE id = ? AND id_bengkel = ?', [Number(req.params.id), req.bengkel.id]);
  if (!r.changes) throw notFound();
  res.json({ ok: true });
});

function readServis(b = {}) {
  return [
    need(str(b.nama_servis, { min: 3, max: 80 }), 'Nama layanan wajib diisi'),
    need(int(b.harga, 0, 1e9), 'Harga harus angka >= 0'),
    need(int(b.estimasi_menit ?? 60, 5, 1440), 'Estimasi 5-1440 menit'),
  ];
}
router.get('/servis', async (req, res) => {
  res.json({ items: await db.all('SELECT * FROM jenis_servis WHERE id_bengkel = ? AND aktif = 1 ORDER BY nama_servis', [req.bengkel.id]) });
});
router.post('/servis', async (req, res) => {
  const [nama, harga, est] = readServis(req.body);
  await db.run('INSERT INTO jenis_servis (id_bengkel, nama_servis, harga, estimasi_menit) VALUES (?, ?, ?, ?)', [req.bengkel.id, nama, harga, est]);
  res.status(201).json({ ok: true });
});
router.put('/servis/:id', async (req, res) => {
  const [nama, harga, est] = readServis(req.body);
  const r = await db.run('UPDATE jenis_servis SET nama_servis = ?, harga = ?, estimasi_menit = ? WHERE id = ? AND id_bengkel = ? AND aktif = 1',
    [nama, harga, est, Number(req.params.id), req.bengkel.id]);
  if (!r.changes) throw notFound();
  res.json({ ok: true });
});
router.delete('/servis/:id', async (req, res) => {
  const r = await db.run('UPDATE jenis_servis SET aktif = 0 WHERE id = ? AND id_bengkel = ?', [Number(req.params.id), req.bengkel.id]);
  if (!r.changes) throw notFound();
  res.json({ ok: true });
});

// ---- Buku pemasukan: daftar transaksi yang benar-benar masuk (bukan cuma total) ----
// Sumbernya dua: invoice servis yang sudah lunas dan penjualan sparepart (pesanan_detail).
router.get('/pemasukan', async (req, res) => {
  const id = req.bengkel.id;
  const servis = (await db.all(
    `SELECT i.id AS ref, i.tanggal, i.total AS jumlah, i.metode_pembayaran AS metode,
            bk.id AS id_booking, u.nama AS customer_nama
     FROM invoice i
     JOIN booking bk ON bk.id = i.id_booking
     JOIN users u ON u.id = bk.id_customer
     WHERE bk.id_bengkel = ? AND i.status_pembayaran = 'Lunas'
     ORDER BY i.tanggal DESC, i.id DESC LIMIT 200`,
    [id]
  )).map((r) => ({ ...r, jenis: 'Servis', keterangan: `Booking #${r.id_booking} · ${r.customer_nama}` }));

  const sparepart = (await db.all(
    `SELECT pd.id AS ref, p.tanggal, pd.subtotal AS jumlah, p.metode_pembayaran AS metode,
            pd.nama, pd.qty
     FROM pesanan_detail pd
     JOIN pesanan_sparepart p ON p.id = pd.id_pesanan
     WHERE pd.id_bengkel = ?
     ORDER BY p.tanggal DESC, pd.id DESC LIMIT 200`,
    [id]
  )).map((r) => ({ ...r, jenis: 'Sparepart', keterangan: `${r.nama} × ${r.qty}` }));

  const items = [...servis, ...sparepart].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
  res.json({ items, total: items.reduce((s, r) => s + r.jumlah, 0) });
});

// ---- Pengeluaran operasional ----
const KATEGORI_PENGELUARAN = ['Pembelian Stok', 'Gaji', 'Sewa', 'Listrik & Air', 'Peralatan', 'Lainnya'];

router.get('/pengeluaran', async (req, res) => {
  const bulan = str(req.query.bulan, { min: 7, max: 7 }); // format YYYY-MM
  const items = bulan
    ? await db.all("SELECT * FROM pengeluaran WHERE id_bengkel = ? AND to_char(tanggal, 'YYYY-MM') = ? ORDER BY tanggal DESC, id DESC", [req.bengkel.id, bulan])
    : await db.all('SELECT * FROM pengeluaran WHERE id_bengkel = ? ORDER BY tanggal DESC, id DESC LIMIT 200', [req.bengkel.id]);
  res.json({ items, kategori: KATEGORI_PENGELUARAN });
});

router.post('/pengeluaran', async (req, res) => {
  const b = req.body || {};
  const tanggal = need(str(b.tanggal, { min: 8, max: 30 }), 'Tanggal wajib diisi');
  if (Number.isNaN(new Date(tanggal).getTime())) throw bad('Tanggal tidak valid');
  const kategori = KATEGORI_PENGELUARAN.includes(b.kategori) ? b.kategori : null;
  if (!kategori) throw bad('Kategori pengeluaran tidak valid');
  const jumlah = need(int(b.jumlah, 1, 1e12), 'Jumlah harus lebih dari 0');
  const keterangan = b.keterangan ? str(b.keterangan, { max: 200 }) : null;
  await db.run('INSERT INTO pengeluaran (id_bengkel, tanggal, kategori, keterangan, jumlah) VALUES (?, ?, ?, ?, ?)',
    [req.bengkel.id, tanggal, kategori, keterangan, jumlah]);
  res.status(201).json({ ok: true });
});

router.delete('/pengeluaran/:id', async (req, res) => {
  const r = await db.run('DELETE FROM pengeluaran WHERE id = ? AND id_bengkel = ?', [Number(req.params.id), req.bengkel.id]);
  if (!r.changes) throw notFound('Pengeluaran tidak ditemukan');
  res.json({ ok: true });
});

// ---- Ringkasan / laporan bengkel ----
// Pemasukan = invoice lunas (jasa) + penjualan sparepart. Pengeluaran = biaya operasional
// + modal (harga beli) sparepart yang terjual, sehingga laba bersih mencerminkan untung nyata.
router.get('/laporan', async (req, res) => {
  const id = req.bengkel.id;
  const one = async (sql, ...a) => (await db.get(sql, a)).t;
  const perStatus = await db.all('SELECT status, COUNT(*) AS jumlah FROM booking WHERE id_bengkel = ? GROUP BY status', [id]);

  const pendapatanServis = await one("SELECT COALESCE(SUM(i.total),0) AS t FROM invoice i JOIN booking bk ON bk.id = i.id_booking WHERE bk.id_bengkel = ? AND i.status_pembayaran = 'Lunas'", id);
  const pendapatanSparepart = await one('SELECT COALESCE(SUM(subtotal),0) AS t FROM pesanan_detail WHERE id_bengkel = ?', id);
  const modalSparepart = await one('SELECT COALESCE(SUM(p.qty * s.harga_beli),0) AS t FROM pemakaian_sparepart p JOIN sparepart s ON s.id = p.id_sparepart WHERE s.id_bengkel = ?', id);
  const pengeluaranOperasional = await one('SELECT COALESCE(SUM(jumlah),0) AS t FROM pengeluaran WHERE id_bengkel = ?', id);
  const pemasukan = pendapatanServis + pendapatanSparepart;
  const pengeluaran = pengeluaranOperasional + modalSparepart;

  res.json({
    status_bengkel: req.bengkel.status,
    booking_per_status: perStatus,
    total_booking: perStatus.reduce((s, r) => s + r.jumlah, 0),
    pendapatan_servis: pendapatanServis,
    tagihan_belum_lunas: await one("SELECT COALESCE(SUM(i.total),0) AS t FROM invoice i JOIN booking bk ON bk.id = i.id_booking WHERE bk.id_bengkel = ? AND i.status_pembayaran = 'Belum Lunas'", id),
    pendapatan_sparepart: pendapatanSparepart,
    pemasukan,
    pengeluaran_operasional: pengeluaranOperasional,
    modal_sparepart: modalSparepart,
    pengeluaran,
    laba_bersih: pemasukan - pengeluaran,
    rating: await db.get('SELECT ROUND(AVG(skor),1) AS avg, COUNT(*) AS n FROM rating WHERE id_bengkel = ?', [id]),
    stok_menipis: await db.all('SELECT id, nama, stok FROM sparepart WHERE id_bengkel = ? AND aktif = 1 AND stok < 10 ORDER BY stok', [id]),
  });
});

module.exports = router;
