// Lapisan database PostgreSQL (driver `pg`).
//
// Modul ini menyediakan helper async yang meniru gaya pemakaian better-sqlite3
// (get/all/run/insert/exec/tx) supaya kode route mudah dibaca dan dipindahkan.
// Placeholder `?` diterjemahkan otomatis menjadi `$1, $2, ...` milik PostgreSQL.
const { Pool, types } = require('pg');

// Parser tipe: pertahankan bentuk nilai agar mudah dipakai frontend dan logika pembanding.
// - Timestamp dikembalikan sebagai string ISO 8601 (memuat 'T' dan 'Z') sehingga
//   formatter tanggal di browser mem-parse-nya dengan benar.
// - DATE dikembalikan apa adanya (YYYY-MM-DD).
// - BIGINT (COUNT, SUM) & NUMERIC (AVG, ROUND) diubah ke Number seperti SQLite.
types.setTypeParser(1082, (v) => v); // date
types.setTypeParser(1114, (v) => new Date(`${v.replace(' ', 'T')}Z`).toISOString()); // timestamp
types.setTypeParser(1184, (v) => new Date(v).toISOString()); // timestamptz
types.setTypeParser(20, (v) => Number(v)); // int8 / bigint
types.setTypeParser(1700, (v) => Number(v)); // numeric

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://bengkelku:bengkelku@localhost:5432/bengkelku',
  max: Number(process.env.PGPOOL_MAX) > 0 ? Number(process.env.PGPOOL_MAX) : 10,
  // Penyedia terkelola biasanya mewajibkan SSL. Aktifkan dengan PGSSL=true.
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
});
pool.on('error', (err) => console.error('[db] koneksi idle bermasalah:', err.message));

// Terjemahkan placeholder `?` menjadi `$n` berurutan (aman: SQL proyek ini tidak
// memakai tanda `?` di dalam literal string).
function toPg(sql) {
  if (!sql.includes('?')) return sql;
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// Buat sekumpulan helper yang menempel pada satu executor (pool atau client transaksi).
function bind(exec) {
  return {
    query: (text, params) => exec(text, params),
    async get(text, params = []) {
      const { rows } = await exec(text, params);
      return rows[0];
    },
    async all(text, params = []) {
      const { rows } = await exec(text, params);
      return rows;
    },
    async run(text, params = []) {
      const r = await exec(text, params);
      return { changes: r.rowCount };
    },
    // INSERT yang butuh id baris baru (pengganti lastInsertRowid).
    async insert(text, params = []) {
      const { rows } = await exec(`${text} RETURNING id`, params);
      return rows[0].id;
    },
    exec: (text) => exec(text),
  };
}

const db = bind((text, params) => pool.query(toPg(text), params));

// Transaksi: semua query di dalam `fn` memakai satu koneksi yang sama.
async function tx(fn) {
  const client = await pool.connect();
  const t = bind((text, params) => client.query(toPg(text), params));
  try {
    await client.query('BEGIN');
    const result = await fn(t);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Skema mengikuti ERD pada dokumentasi (versi PostgreSQL).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  no_hp TEXT,
  role TEXT NOT NULL CHECK (role IN ('customer','mitra','mekanik','admin')),
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS bengkel (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_pemilik INTEGER NOT NULL UNIQUE REFERENCES users(id),
  nama TEXT NOT NULL,
  alamat TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  jenis TEXT NOT NULL DEFAULT 'Motor & Mobil' CHECK (jenis IN ('Motor','Mobil','Motor & Mobil')),
  jam_operasional TEXT NOT NULL DEFAULT '08.00 - 17.00',
  status TEXT NOT NULL DEFAULT 'Menunggu Persetujuan' CHECK (status IN ('Menunggu Persetujuan','Aktif','Ditolak')),
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS mekanik (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_user INTEGER NOT NULL UNIQUE REFERENCES users(id),
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  spesialisasi TEXT,
  aktif INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS kendaraan (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL CHECK (jenis IN ('Motor','Mobil')),
  merk TEXT NOT NULL,
  tipe TEXT,
  no_polisi TEXT NOT NULL,
  tahun INTEGER,
  UNIQUE (id_user, no_polisi)
);

CREATE TABLE IF NOT EXISTS jenis_servis (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id) ON DELETE CASCADE,
  nama_servis TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK (harga >= 0),
  estimasi_menit INTEGER NOT NULL DEFAULT 60,
  aktif INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS booking (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_customer INTEGER NOT NULL REFERENCES users(id),
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id),
  id_kendaraan INTEGER NOT NULL REFERENCES kendaraan(id),
  id_mekanik INTEGER REFERENCES mekanik(id),
  tanggal_booking TIMESTAMPTZ NOT NULL,
  keluhan TEXT NOT NULL,
  layanan_lain TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi'
    CHECK (status IN ('Menunggu Verifikasi','Diterima','Menunggu Persetujuan','Dikerjakan','Selesai','Ditolak','Dibatalkan')),
  jarak_km DOUBLE PRECISION,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS booking_detail (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_booking INTEGER NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
  id_servis INTEGER NOT NULL REFERENCES jenis_servis(id),
  harga INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sparepart (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  kategori TEXT NOT NULL,
  stok INTEGER NOT NULL CHECK (stok >= 0),
  harga_jual INTEGER NOT NULL CHECK (harga_jual >= 0),
  harga_beli INTEGER NOT NULL DEFAULT 0 CHECK (harga_beli >= 0),
  gambar TEXT,
  aktif INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pemakaian_sparepart (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_booking INTEGER NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
  id_sparepart INTEGER NOT NULL REFERENCES sparepart(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  harga INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pesanan_sparepart (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_customer INTEGER NOT NULL REFERENCES users(id),
  tanggal TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  total INTEGER NOT NULL,
  metode_pembayaran TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pesanan_detail (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_pesanan INTEGER NOT NULL REFERENCES pesanan_sparepart(id) ON DELETE CASCADE,
  id_sparepart INTEGER NOT NULL REFERENCES sparepart(id),
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id),
  nama TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  harga INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Diproses' CHECK (status IN ('Diproses','Siap Diambil','Selesai'))
);

CREATE TABLE IF NOT EXISTS invoice (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_booking INTEGER NOT NULL UNIQUE REFERENCES booking(id) ON DELETE CASCADE,
  tanggal TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  total INTEGER NOT NULL,
  status_pembayaran TEXT NOT NULL DEFAULT 'Belum Lunas' CHECK (status_pembayaran IN ('Belum Lunas','Lunas')),
  metode_pembayaran TEXT
);

CREATE TABLE IF NOT EXISTS rating (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_booking INTEGER NOT NULL UNIQUE REFERENCES booking(id) ON DELETE CASCADE,
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id) ON DELETE CASCADE,
  skor INTEGER NOT NULL CHECK (skor BETWEEN 1 AND 5),
  ulasan TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- Laporan pengecekan teknis: satu per booking, diisi mitra/mekanik setelah kendaraan diterima.
-- Customer melihat hasilnya lalu menyetujui pengerjaan sebelum servis dimulai.
CREATE TABLE IF NOT EXISTS pengecekan (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_booking INTEGER NOT NULL UNIQUE REFERENCES booking(id) ON DELETE CASCADE,
  catatan_teknis TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu Persetujuan' CHECK (status IN ('Menunggu Persetujuan','Disetujui')),
  disetujui_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  updated_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  updated_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS pengecekan_item (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_pengecekan INTEGER NOT NULL REFERENCES pengecekan(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  kondisi TEXT,
  rekomendasi TEXT,
  status TEXT NOT NULL DEFAULT 'Harus Diganti' CHECK (status IN ('Harus Diganti','Masih Bagus','Perlu Dicek')),
  estimasi_biaya INTEGER NOT NULL DEFAULT 0 CHECK (estimasi_biaya >= 0),
  urutan INTEGER NOT NULL DEFAULT 0
);

-- Pengeluaran operasional bengkel (sewa, listrik, gaji, pembelian stok, dll).
-- Dipakai bersama pemasukan servis & sparepart untuk menghitung laba bersih di Ringkasan mitra.
CREATE TABLE IF NOT EXISTS pengeluaran (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_bengkel INTEGER NOT NULL REFERENCES bengkel(id) ON DELETE CASCADE,
  tanggal DATE NOT NULL,
  kategori TEXT NOT NULL CHECK (kategori IN ('Pembelian Stok','Gaji','Sewa','Listrik & Air','Peralatan','Lainnya')),
  keterangan TEXT,
  jumlah INTEGER NOT NULL CHECK (jumlah > 0),
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS password_reset (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at BIGINT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS notifikasi (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  link TEXT,
  dibaca INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS pesan_kontak (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama TEXT NOT NULL,
  email TEXT NOT NULL,
  topik TEXT NOT NULL,
  pesan TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifikasi(id_user, dibaca, id);
CREATE INDEX IF NOT EXISTS idx_booking_bengkel ON booking(id_bengkel, status);
CREATE INDEX IF NOT EXISTS idx_booking_customer ON booking(id_customer);
CREATE INDEX IF NOT EXISTS idx_sparepart_bengkel ON sparepart(id_bengkel);
`;

// Dipanggil sekali saat server start (dan oleh tes) untuk memastikan tabel ada.
async function initDb() {
  await db.exec(SCHEMA);
}

module.exports = db;
module.exports.tx = tx;
module.exports.initDb = initDb;
module.exports.end = () => pool.end();
