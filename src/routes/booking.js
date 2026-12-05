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

function hydrate(rows) {
  const layanan = db.prepare(
    `SELECT js.nama_servis, bd.harga FROM booking_detail bd JOIN jenis_servis js ON js.id = bd.id_servis WHERE bd.id_booking = ?`
  );
  const parts = db.prepare(
    `SELECT sp.nama, ps.qty, ps.harga FROM pemakaian_sparepart ps JOIN sparepart sp ON sp.id = ps.id_sparepart WHERE ps.id_booking = ?`
  );
  const cek = db.prepare('SELECT * FROM pengecekan WHERE id_booking = ?');
  const cekItems = db.prepare('SELECT * FROM pengecekan_item WHERE id_pengecekan = ? ORDER BY urutan, id');
  return rows.map((r) => {
    const p = cek.get(r.id);
    return {
      ...r,
      layanan: layanan.all(r.id),
      sparepart: parts.all(r.id),
      pengecekan: p ? { ...p, items: cekItems.all(p.id) } : null,
    };
  });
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

function getOwned(req, id) {
  const { where, arg } = scope(req);
  const sql = `${BOOKING_SQL} WHERE bk.id = ? AND ${where}`;
  const row = arg === null ? db.prepare(sql).get(id) : db.prepare(sql).get(id, arg);
  if (!row) throw notFound('Booking tidak ditemukan');
  return row;
}

router.get('/', (req, res) => {
  const { where, arg } = scope(req);
  const sql = `${BOOKING_SQL} WHERE ${where} ORDER BY bk.id DESC LIMIT 300`;
  const rows = arg === null ? db.prepare(sql).all() : db.prepare(sql).all(arg);
  res.json({ items: hydrate(rows) });
});

// Transisi status atomik: hanya berhasil jika status sekarang sesuai.
function transition(id, from, to, extra = '', args = []) {
  const r = db.prepare(`UPDATE booking SET status = ?${extra} WHERE id = ? AND status = ?`).run(to, ...args, id, from);
  if (r.changes === 0) throw new HttpError(409, `Status booking harus "${from}" untuk aksi ini`);
}
const done = (req, res) => res.json({ ok: true, item: hydrate([getOwned(req, Number(req.params.id))])[0] });

// ---- Customer ----
router.post('/', requireRole('customer'), (req, res) => {
  const b = req.body || {};
  const bengkel = db.prepare("SELECT * FROM bengkel WHERE id = ? AND status = 'Aktif'").get(int(b.id_bengkel, 1));
  if (!bengkel) throw notFound('Bengkel tidak ditemukan atau belum aktif');

  const ids = Array.isArray(b.id_servis) ? [...new Set(b.id_servis.map((x) => int(x, 1)))] : [];
  // Layanan bebas ("Layanan lainnya"): dipakai bila layanan yang dibutuhkan tidak ada di daftar bengkel.
  const layananLain = b.layanan_lain != null && String(b.layanan_lain).trim() !== ''
    ? need(str(b.layanan_lain, { min: 3, max: 120 }), 'Layanan lainnya minimal 3 karakter')
    : null;
  if (ids.length > 10 || ids.includes(null)) throw bad('Layanan tidak valid');
  if (!ids.length && !layananLain) throw bad('Pilih minimal satu layanan atau isi layanan lainnya');
  const servis = ids.map((id) => {
    const s = db.prepare('SELECT * FROM jenis_servis WHERE id = ? AND id_bengkel = ? AND aktif = 1').get(id, bengkel.id);
    if (!s) throw bad('Layanan tidak tersedia di bengkel ini');
    return s;
  });

  const tgl = new Date(b.tanggal);
  if (Number.isNaN(tgl.getTime())) throw bad('Jadwal tidak valid');
  if (tgl.getTime() < Date.now() - 5 * 60 * 1000) throw bad('Jadwal tidak boleh di masa lalu');
  if (tgl.getTime() > Date.now() + 365 * 24 * 3600 * 1000) throw bad('Jadwal terlalu jauh');
  const keluhan = need(str(b.keluhan, { min: 3, max: 500 }), 'Keluhan wajib diisi (3-500 karakter)');

  const lat = num(b.lat, -90, 90), lng = num(b.lng, -180, 180);
  const jarak = lat !== null && lng !== null ? round1(haversine(lat, lng, bengkel.lat, bengkel.lng)) : null;

  const id = db.transaction(() => {
    let kend;
    if (int(b.id_kendaraan, 1)) {
      kend = db.prepare('SELECT * FROM kendaraan WHERE id = ? AND id_user = ?').get(int(b.id_kendaraan, 1), req.user.id);
      if (!kend) throw notFound('Kendaraan tidak ditemukan');
    } else {
      const k = readKendaraan(b.kendaraan);
      kend = db.prepare('SELECT * FROM kendaraan WHERE id_user = ? AND no_polisi = ?').get(req.user.id, k.no_polisi);
      if (!kend) {
        const kid = db.prepare('INSERT INTO kendaraan (id_user, jenis, merk, tipe, no_polisi, tahun) VALUES (?, ?, ?, ?, ?, ?)')
          .run(req.user.id, k.jenis, k.merk, k.tipe, k.no_polisi, k.tahun).lastInsertRowid;
        kend = db.prepare('SELECT * FROM kendaraan WHERE id = ?').get(kid);
      }
    }
    if (bengkel.jenis !== 'Motor & Mobil' && bengkel.jenis !== kend.jenis)
      throw bad(`Bengkel ini hanya melayani ${bengkel.jenis.toLowerCase()}`);

    const bid = db.prepare(
      `INSERT INTO booking (id_customer, id_bengkel, id_kendaraan, tanggal_booking, keluhan, layanan_lain, jarak_km) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(req.user.id, bengkel.id, kend.id, b.tanggal, keluhan, layananLain, jarak).lastInsertRowid;
    const ins = db.prepare('INSERT INTO booking_detail (id_booking, id_servis, harga) VALUES (?, ?, ?)');
    servis.forEach((s) => ins.run(bid, s.id, s.harga));
    return bid;
  })();
  const label = [...servis.map((x) => x.nama_servis), layananLain ? `${layananLain} (layanan lain)` : null].filter(Boolean).join(', ');
  notify(bengkel.id_pemilik, 'Booking baru', `${req.user.nama} · ${label}`, '#/mitra/booking');
  req.params.id = id;
  res.status(201);
  done(req, res);
});

router.post('/:id/batal', requireRole('customer'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  transition(id, 'Menunggu Verifikasi', 'Dibatalkan');
  notify(ownerOf(bk.id_bengkel), 'Booking dibatalkan', `Booking #${id} dari ${bk.customer_nama} dibatalkan customer.`, '#/mitra/booking');
  done(req, res);
});

router.post('/:id/bayar', requireRole('customer'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  const metode = ['Transfer Bank', 'QRIS', 'E-Wallet'].includes(req.body?.metode) ? req.body.metode : null;
  if (!metode) throw bad('Pilih metode pembayaran');
  const r = db.prepare("UPDATE invoice SET status_pembayaran = 'Lunas', metode_pembayaran = ? WHERE id_booking = ? AND status_pembayaran = 'Belum Lunas'").run(metode, id);
  if (!r.changes) throw new HttpError(409, 'Tidak ada tagihan yang perlu dibayar');
  notify(ownerOf(bk.id_bengkel), 'Pembayaran diterima', `Invoice booking #${id} dibayar via ${metode}.`, '#/mitra/booking');
  done(req, res);
});

router.post('/:id/rating', requireRole('customer'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  if (bk.status !== 'Selesai') throw new HttpError(409, 'Rating hanya bisa diberikan setelah servis selesai');
  // Rating adalah penilaian atas layanan yang sudah dibayar; jangan sampai customer
  // bisa menilai padahal tagihan belum terbit atau belum dilunasi.
  const inv = db.prepare('SELECT status_pembayaran FROM invoice WHERE id_booking = ?').get(id);
  if (!inv) throw new HttpError(409, 'Rating bisa diberikan setelah bengkel menerbitkan invoice');
  if (inv.status_pembayaran !== 'Lunas') throw new HttpError(409, 'Lunasi tagihan service terlebih dahulu sebelum memberi rating');
  const skor = need(int(req.body?.skor, 1, 5), 'Skor harus 1-5');
  const ulasan = req.body?.ulasan ? need(str(req.body.ulasan, { max: 300 }), 'Ulasan maksimal 300 karakter') : null;
  try {
    db.prepare('INSERT INTO rating (id_booking, id_bengkel, skor, ulasan) VALUES (?, ?, ?, ?)').run(id, bk.id_bengkel, skor, ulasan);
  } catch (e) {
    if (String(e.code).startsWith('SQLITE_CONSTRAINT')) throw new HttpError(409, 'Booking ini sudah diberi rating');
    throw e;
  }
  notify(ownerOf(bk.id_bengkel), 'Rating baru', `Booking #${id} diberi ${skor} bintang oleh ${bk.customer_nama}.`, '#/mitra/booking');
  done(req, res);
});

// ---- Mitra Bengkel ----
router.post('/:id/terima', requireRole('mitra'), (req, res) => {
  const id = Number(req.params.id); getOwned(req, id);
  const idMek = need(int(req.body?.id_mekanik, 1), 'Pilih mekanik yang menangani');
  const mek = db.prepare('SELECT id, nama, id_user FROM mekanik WHERE id = ? AND id_bengkel = ? AND aktif = 1').get(idMek, req.bengkel.id);
  if (!mek) throw bad('Mekanik tidak valid untuk bengkel Anda');
  const bk = getOwned(req, id);
  transition(id, 'Menunggu Verifikasi', 'Diterima', ', id_mekanik = ?', [mek.id]);
  notify(bk.id_customer, 'Booking diterima', `${bk.bengkel_nama} menerima booking #${id}. Mekanik: ${mek.nama}.`, '#/customer/riwayat');
  notify(mek.id_user, 'Tugas baru', `Booking #${id} · ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) ditugaskan kepada Anda.`, '#/mekanik/tugas');
  done(req, res);
});

router.post('/:id/tolak', requireRole('mitra'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  transition(id, 'Menunggu Verifikasi', 'Ditolak');
  notify(bk.id_customer, 'Booking ditolak', `${bk.bengkel_nama} tidak dapat menerima booking #${id}. Silakan pilih bengkel lain.`, '#/customer/cari');
  done(req, res);
});

router.post('/:id/invoice', requireRole('mitra'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  if (bk.status !== 'Selesai') throw new HttpError(409, 'Invoice hanya bisa dibuat setelah servis selesai');
  if (bk.invoice_id) throw new HttpError(409, 'Invoice sudah dibuat');
  const jasa = db.prepare('SELECT COALESCE(SUM(harga), 0) AS t FROM booking_detail WHERE id_booking = ?').get(id).t;
  const part = db.prepare('SELECT COALESCE(SUM(qty * harga), 0) AS t FROM pemakaian_sparepart WHERE id_booking = ?').get(id).t;
  db.prepare('INSERT INTO invoice (id_booking, total) VALUES (?, ?)').run(id, jasa + part);
  notify(bk.id_customer, 'Invoice tersedia', `Tagihan booking #${id} sebesar Rp ${(jasa + part).toLocaleString('id-ID')} siap dibayar.`, '#/customer/riwayat');
  done(req, res);
});

router.post('/:id/tandai-lunas', requireRole('mitra'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  const r = db.prepare("UPDATE invoice SET status_pembayaran = 'Lunas', metode_pembayaran = 'Tunai' WHERE id_booking = ? AND status_pembayaran = 'Belum Lunas'").run(id);
  if (!r.changes) throw new HttpError(409, 'Tidak ada tagihan yang perlu dilunasi');
  notify(bk.id_customer, 'Pembayaran dicatat', `Invoice booking #${id} ditandai lunas (tunai).`, '#/customer/riwayat');
  done(req, res);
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
router.post('/:id/pengecekan', requireRole('mitra', 'mekanik'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  const cekLama = db.prepare('SELECT id, status FROM pengecekan WHERE id_booking = ?').get(id);
  if (!['Diterima', 'Menunggu Persetujuan'].includes(bk.status))
    throw new HttpError(409, 'Laporan pengecekan diisi setelah kendaraan diterima bengkel');
  if (cekLama && cekLama.status === 'Disetujui')
    throw new HttpError(409, 'Pengerjaan sudah disetujui customer');

  const items = readItems(req.body?.items);
  const catatan = req.body?.catatan_teknis ? str(req.body.catatan_teknis, { max: 500 }) : null;

  db.transaction(() => {
    const ada = db.prepare('SELECT id FROM pengecekan WHERE id_booking = ?').get(id);
    let pid;
    if (ada) {
      pid = ada.id;
      db.prepare("UPDATE pengecekan SET catatan_teknis = ?, status = 'Menunggu Persetujuan', disetujui_at = NULL, updated_at = datetime('now'), updated_by = ? WHERE id = ?")
        .run(catatan, req.user.id, pid);
      db.prepare('DELETE FROM pengecekan_item WHERE id_pengecekan = ?').run(pid);
    } else {
      pid = db.prepare('INSERT INTO pengecekan (id_booking, catatan_teknis, updated_by) VALUES (?, ?, ?)')
        .run(id, catatan, req.user.id).lastInsertRowid;
    }
    const ins = db.prepare('INSERT INTO pengecekan_item (id_pengecekan, nama, kondisi, rekomendasi, status, estimasi_biaya, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)');
    items.forEach((it, i) => ins.run(pid, it.nama, it.kondisi, it.rekomendasi, it.status, it.biaya, i));
    // Kendaraan sudah diterima: sekarang menunggu persetujuan customer sebelum dikerjakan.
    db.prepare("UPDATE booking SET status = 'Menunggu Persetujuan' WHERE id = ? AND status = 'Diterima'").run(id);
  })();

  const total = items.reduce((s, it) => s + it.biaya, 0);
  notify(bk.id_customer, 'Hasil pengecekan siap',
    `${bk.bengkel_nama} mencatat ${items.length} temuan untuk booking #${id}. Estimasi Rp ${total.toLocaleString('id-ID')}. Mohon tinjau & setujui pengerjaan.`,
    `#/customer/riwayat/${id}`);
  if (bk.id_mekanik) notify(mekanikUser(bk.id_mekanik), 'Laporan pengecekan diperbarui', `Booking #${id} menunggu persetujuan customer.`, '#/mekanik/tugas');
  done(req, res);
});

// Customer menyetujui estimasi; pengerjaan dimulai (status Dikerjakan).
router.post('/:id/setujui', requireRole('customer'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  const cek = db.prepare('SELECT id, status FROM pengecekan WHERE id_booking = ?').get(id);
  if (!cek) throw new HttpError(409, 'Belum ada laporan pengecekan untuk disetujui');
  if (cek.status === 'Disetujui') throw new HttpError(409, 'Pengerjaan sudah Anda setujui');
  if (bk.status !== 'Menunggu Persetujuan') throw new HttpError(409, 'Booking belum siap disetujui');
  db.transaction(() => {
    db.prepare("UPDATE pengecekan SET status = 'Disetujui', disetujui_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(cek.id);
    db.prepare("UPDATE booking SET status = 'Dikerjakan' WHERE id = ? AND status = 'Menunggu Persetujuan'").run(id);
  })();
  notify(ownerOf(bk.id_bengkel), 'Pengerjaan disetujui', `Customer menyetujui estimasi booking #${id}. Silakan kerjakan servis.`, '#/mitra/booking');
  if (bk.id_mekanik) notify(mekanikUser(bk.id_mekanik), 'Pengerjaan disetujui', `Booking #${id} sudah disetujui customer. Silakan mulai pengerjaan.`, '#/mekanik/tugas');
  done(req, res);
});

// ---- Mekanik ----
// Pengerjaan hanya bisa dimulai setelah customer menyetujui estimasi.
router.post('/:id/mulai', requireRole('mekanik'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  if (bk.status === 'Diterima')
    throw new HttpError(409, 'Isi laporan pengecekan lebih dulu; pengerjaan menunggu persetujuan customer');
  if (bk.status === 'Menunggu Persetujuan')
    throw new HttpError(409, 'Menunggu persetujuan customer atas estimasi biaya');
  transition(id, 'Diterima', 'Dikerjakan');
  notify(bk.id_customer, 'Servis dimulai', `Kendaraan ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) mulai dikerjakan di ${bk.bengkel_nama}.`, '#/customer/riwayat');
  done(req, res);
});

router.post('/:id/sparepart', requireRole('mekanik'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  if (bk.status !== 'Dikerjakan') throw new HttpError(409, 'Sparepart hanya bisa dicatat saat servis dikerjakan');
  const idSp = need(int(req.body?.id_sparepart, 1), 'Pilih sparepart');
  const qty = need(int(req.body?.qty ?? 1, 1, 100), 'Jumlah harus 1-100');
  db.transaction(() => {
    const sp = db.prepare('SELECT * FROM sparepart WHERE id = ? AND id_bengkel = ? AND aktif = 1').get(idSp, bk.id_bengkel);
    if (!sp) throw bad('Sparepart tidak tersedia di bengkel ini');
    const r = db.prepare('UPDATE sparepart SET stok = stok - ? WHERE id = ? AND stok >= ?').run(qty, sp.id, qty);
    if (!r.changes) throw new HttpError(409, `Stok ${sp.nama} tidak cukup`);
    db.prepare('INSERT INTO pemakaian_sparepart (id_booking, id_sparepart, qty, harga) VALUES (?, ?, ?, ?)').run(id, sp.id, qty, sp.harga_jual);
  })();
  done(req, res);
});

router.post('/:id/selesai', requireRole('mekanik'), (req, res) => {
  const id = Number(req.params.id); const bk = getOwned(req, id);
  transition(id, 'Dikerjakan', 'Selesai');
  notify(bk.id_customer, 'Servis selesai', `Servis ${bk.kendaraan_merk} (${bk.kendaraan_nopol}) selesai. Invoice akan segera diterbitkan bengkel.`, '#/customer/riwayat');
  notify(ownerOf(bk.id_bengkel), 'Servis selesai', `Booking #${id} selesai dikerjakan ${req.mekanik.nama}. Silakan terbitkan invoice.`, '#/mitra/booking');
  done(req, res);
});

module.exports = router;
