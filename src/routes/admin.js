const router = require('express').Router();
const db = require('../db');
const { requireRole } = require('../auth');
const { notFound } = require('../util');
const { notify, ownerOf } = require('../notify');

router.use(requireRole('admin'));

// Pendapatan per bulan, enam bulan terakhir termasuk bulan berjalan (bulan kosong = 0).
// Jasa = invoice lunas, sparepart = pesanan marketplace, dipisah agar grafik bisa menumpuk.
async function pendapatanBulanan(bulan = 6) {
  const rows = await db.all(
    `SELECT to_char(gs.kunci, 'YYYY-MM') AS kunci,
            (SELECT COALESCE(SUM(total),0) FROM invoice
              WHERE status_pembayaran = 'Lunas'
                AND to_char(tanggal, 'YYYY-MM') = to_char(gs.kunci, 'YYYY-MM')) AS servis,
            (SELECT COALESCE(SUM(total),0) FROM pesanan_sparepart
              WHERE to_char(tanggal, 'YYYY-MM') = to_char(gs.kunci, 'YYYY-MM')) AS sparepart
     FROM generate_series(
            date_trunc('month', now()) - make_interval(months => ?::int - 1),
            date_trunc('month', now()),
            interval '1 month'
          ) AS gs(kunci)
     ORDER BY gs.kunci`,
    [bulan]
  );
  return rows.map((r) => ({ bulan: r.kunci, servis: r.servis, sparepart: r.sparepart }));
}

router.get('/stats', async (req, res) => {
  const one = async (sql) => (await db.get(sql)).n;
  res.json({
    bengkel_aktif: await one("SELECT COUNT(*) AS n FROM bengkel WHERE status = 'Aktif'"),
    bengkel_menunggu: await one("SELECT COUNT(*) AS n FROM bengkel WHERE status = 'Menunggu Persetujuan'"),
    total_customer: await one("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'"),
    total_mekanik: await one('SELECT COUNT(*) AS n FROM mekanik WHERE aktif = 1'),
    total_booking: await one('SELECT COUNT(*) AS n FROM booking'),
    booking_selesai: await one("SELECT COUNT(*) AS n FROM booking WHERE status = 'Selesai'"),
    pendapatan_servis: await one("SELECT COALESCE(SUM(total),0) AS n FROM invoice WHERE status_pembayaran = 'Lunas'"),
    pendapatan_sparepart: await one('SELECT COALESCE(SUM(total),0) AS n FROM pesanan_sparepart'),
    pendapatan_bulanan: await pendapatanBulanan(),
    top_bengkel: await db.all(
      `SELECT b.id, b.nama, COUNT(bk.id) AS jml_booking, (SELECT ROUND(AVG(skor),1) FROM rating r WHERE r.id_bengkel = b.id) AS rating
       FROM bengkel b LEFT JOIN booking bk ON bk.id_bengkel = b.id WHERE b.status = 'Aktif'
       GROUP BY b.id, b.nama ORDER BY COUNT(bk.id) DESC LIMIT 5`
    ),
  });
});

router.get('/bengkel', async (req, res) => {
  res.json({
    items: await db.all(
      `SELECT b.id, b.nama, b.alamat, b.jenis, b.status, b.created_at, u.nama AS pemilik, u.email AS pemilik_email,
              (SELECT COUNT(*) FROM mekanik m WHERE m.id_bengkel = b.id AND m.aktif = 1) AS jml_mekanik,
              (SELECT ROUND(AVG(skor),1) FROM rating r WHERE r.id_bengkel = b.id) AS rating
       FROM bengkel b JOIN users u ON u.id = b.id_pemilik
       ORDER BY CASE b.status WHEN 'Menunggu Persetujuan' THEN 0 ELSE 1 END, b.id`
    ),
  });
});

function setStatus(status) {
  return async (req, res) => {
    const r = await db.run('UPDATE bengkel SET status = ? WHERE id = ?', [status, Number(req.params.id)]);
    if (!r.changes) throw notFound('Bengkel tidak ditemukan');
    await notify(await ownerOf(Number(req.params.id)), status === 'Aktif' ? 'Bengkel disetujui' : 'Bengkel tidak disetujui',
      status === 'Aktif' ? 'Bengkel Anda kini tampil di pencarian customer.' : 'Pendaftaran/status bengkel Anda ditolak oleh Admin Platform.', '#/mitra/profil');
    res.json({ ok: true });
  };
}
router.post('/bengkel/:id/setujui', setStatus('Aktif'));
router.post('/bengkel/:id/tolak', setStatus('Ditolak'));

router.get('/pesanan-ringkas', async (req, res) => {
  res.json({
    items: await db.all(
      `SELECT p.id, p.tanggal, p.total, p.metode_pembayaran, u.nama AS customer_nama
       FROM pesanan_sparepart p JOIN users u ON u.id = p.id_customer ORDER BY p.id DESC LIMIT 50`
    ),
  });
});

// Moderasi: sparepart & rating
router.get('/sparepart', async (req, res) => {
  res.json({
    items: await db.all(
      `SELECT s.id, s.nama, s.kategori, s.stok, s.harga_jual, s.aktif, b.nama AS bengkel_nama
       FROM sparepart s JOIN bengkel b ON b.id = s.id_bengkel ORDER BY s.id DESC LIMIT 100`
    ),
  });
});
router.post('/sparepart/:id/toggle', async (req, res) => {
  const r = await db.run('UPDATE sparepart SET aktif = 1 - aktif WHERE id = ?', [Number(req.params.id)]);
  if (!r.changes) throw notFound();
  res.json({ ok: true });
});
router.get('/rating', async (req, res) => {
  res.json({
    items: await db.all(
      `SELECT r.id, r.skor, r.ulasan, r.created_at, b.nama AS bengkel_nama, u.nama AS customer_nama
       FROM rating r JOIN bengkel b ON b.id = r.id_bengkel JOIN booking bk ON bk.id = r.id_booking JOIN users u ON u.id = bk.id_customer
       ORDER BY r.id DESC LIMIT 100`
    ),
  });
});
router.delete('/rating/:id', async (req, res) => {
  const r = await db.run('DELETE FROM rating WHERE id = ?', [Number(req.params.id)]);
  if (!r.changes) throw notFound();
  res.json({ ok: true });
});

router.get('/users', async (req, res) => {
  res.json({ items: await db.all('SELECT id, nama, email, role, created_at FROM users ORDER BY id DESC LIMIT 200') });
});

module.exports = router;
