const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./db');

const DEMO_PASSWORD = 'password123';
const hash = (p) => bcrypt.hashSync(p, 10);

async function seedAdmin(t) {
  const email = process.env.ADMIN_EMAIL || 'admin@bengkelku.id';
  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === 'production' && process.env.SEED_DEMO === 'false') {
      password = crypto.randomBytes(9).toString('base64url');
      console.log(`[seed] ADMIN_PASSWORD tidak diatur. Password admin sementara: ${password}`);
    } else {
      password = 'admin12345';
    }
  }
  await t.run(
    "INSERT INTO users (nama, email, password_hash, role) VALUES ('Admin Platform', ?, ?, 'admin')",
    [email, hash(password)]
  );
}

async function seedDemo(t) {
  // Semua akun demo memakai password yang sama, jadi cukup di-hash sekali (bcrypt sengaja lambat;
  // di-hash 20 kali membuat start lama di server dengan CPU kecil). Hanya untuk akun demo.
  const demoHash = hash(DEMO_PASSWORD);
  const user = (nama, email, role, hp) =>
    t.insert('INSERT INTO users (nama, email, password_hash, no_hp, role) VALUES (?, ?, ?, ?, ?)',
      [nama, email, demoHash, hp || null, role]);

  const customers = {
    budi: await user('Budi Santoso', 'budi@example.com', 'customer', '081234567801'),
    rina: await user('Rina Wijaya', 'rina@example.com', 'customer', '081234567802'),
    sinta: await user('Sinta Dewi', 'sinta@example.com', 'customer', '081234567803'),
  };
  const kend = (u, jenis, merk, tipe, nopol, tahun) =>
    t.insert('INSERT INTO kendaraan (id_user, jenis, merk, tipe, no_polisi, tahun) VALUES (?, ?, ?, ?, ?, ?)',
      [u, jenis, merk, tipe, nopol, tahun]);
  const k = {
    vario: await kend(customers.budi, 'Motor', 'Honda', 'Vario 150', 'D 3311 XYZ', 2021),
    nmax: await kend(customers.budi, 'Motor', 'Yamaha', 'NMAX', 'D 5541 AB', 2022),
    avanza: await kend(customers.rina, 'Mobil', 'Toyota', 'Avanza', 'D 8821 KL', 2019),
    brio: await kend(customers.sinta, 'Mobil', 'Honda', 'Brio', 'D 1234 ST', 2020),
  };

  // Koordinat di sekitar pusat Kota Bandung (-6.9175, 107.6191)
  const data = [
    { key: 'jaya', nama: 'Bengkel Jaya Motor', alamat: 'Jl. Surapati No. 21, Bandung', lat: -6.9010, lng: 107.6340, jenis: 'Motor & Mobil', status: 'Aktif', owner: ['Pak Hadi', 'mitra1@example.com'],
      mekanik: [['Rudi', 'rudi@bengkelku.id', 'Mesin & servis rutin'], ['Agus', 'agus@bengkelku.id', 'Kelistrikan']],
      servis: [['Servis Rutin', 120000, 60], ['Ganti Oli', 85000, 30], ['Perbaikan Rem', 150000, 90]],
      sparepart: [['Oli Mesin 1L', 'Cairan', 24, 65000, 42000], ['Kampas Rem Depan', 'Rem', 12, 85000, 55000], ['Busi Standar', 'Mesin', 40, 25000, 15000]] },
    { key: 'otoklik', nama: 'Otoklik Service Center', alamat: 'Jl. Ir. H. Juanda (Dago) No. 88, Bandung', lat: -6.8850, lng: 107.6130, jenis: 'Mobil', status: 'Aktif', owner: ['Bu Lestari', 'mitra2@example.com'],
      mekanik: [['Sari', 'sari@bengkelku.id', 'Rem & suspensi'], ['Dedi', 'dedi@bengkelku.id', 'AC & kelistrikan']],
      servis: [['Servis Berkala', 250000, 120], ['Ganti Aki', 480000, 45], ['Spooring & Balancing', 180000, 60]],
      sparepart: [['Aki Kering 45Ah', 'Kelistrikan', 6, 450000, 340000], ['Filter Udara Mobil', 'Mesin', 15, 75000, 48000], ['Kampas Rem Mobil', 'Rem', 10, 220000, 160000]] },
    { key: 'makmur', nama: 'Bengkel Makmur Jaya', alamat: 'Jl. Buah Batu No. 140, Bandung', lat: -6.9560, lng: 107.6350, jenis: 'Motor', status: 'Aktif', owner: ['Pak Slamet', 'mitra3@example.com'],
      mekanik: [['Bayu', 'bayu@bengkelku.id', 'Motor matic']],
      servis: [['Servis Rutin', 100000, 60], ['Ganti Ban', 180000, 45]],
      sparepart: [['Ban Luar Motor', 'Ban', 20, 210000, 155000], ['Busi Racing', 'Mesin', 30, 35000, 22000]] },
    { key: 'speed', nama: 'Speed Garage', alamat: 'Jl. Setiabudi No. 55, Bandung', lat: -6.8600, lng: 107.5950, jenis: 'Motor & Mobil', status: 'Aktif', owner: ['Pak Dimas', 'mitra4@example.com'],
      mekanik: [['Fajar', 'fajar@bengkelku.id', 'Tune up'], ['Nanda', 'nanda@bengkelku.id', 'Mesin']],
      servis: [['Tune Up', 200000, 90], ['Servis Rem', 140000, 60]],
      sparepart: [['Minyak Rem DOT4', 'Cairan', 18, 45000, 30000], ['Oli Mesin 1L', 'Cairan', 8, 70000, 46000]] },
    { key: 'cahaya', nama: 'Bengkel Cahaya Baru', alamat: 'Jl. Raya Cimahi No. 12, Cimahi', lat: -6.8700, lng: 107.5300, jenis: 'Mobil', status: 'Aktif', owner: ['Pak Anton', 'mitra5@example.com'],
      mekanik: [['Hendra', 'hendra@bengkelku.id', 'AC mobil']],
      servis: [['Servis AC Mobil', 220000, 90]],
      sparepart: [['Freon AC Mobil', 'Cairan', 10, 120000, 85000]] },
    { key: 'rejeki', nama: 'Bengkel Sumber Rejeki', alamat: 'Jl. Antapani Lama No. 7, Bandung', lat: -6.9120, lng: 107.6600, jenis: 'Motor', status: 'Menunggu Persetujuan', owner: ['Pak Joko', 'mitra6@example.com'],
      mekanik: [], servis: [['Servis Rutin', 90000, 60]], sparepart: [['Oli Gardan', 'Cairan', 14, 25000]] },
    { key: 'sinar', nama: 'Bengkel Sinar Terang', alamat: 'Jl. A.H. Nasution No. 30, Cibiru, Bandung', lat: -6.9150, lng: 107.7000, jenis: 'Motor & Mobil', status: 'Aktif', owner: ['Pak Wawan', 'mitra7@example.com'],
      mekanik: [['Yoga', 'yoga@bengkelku.id', 'Servis umum']],
      servis: [['Servis Rutin', 110000, 60], ['Ganti Oli', 80000, 30]],
      sparepart: [['Filter Oli', 'Mesin', 25, 40000, 26000], ['Rantai Motor', 'Motor', 9, 150000, 110000]] },
  ];

  const B = {};
  let ownerHp = 0;
  for (const d of data) {
    // Nomor pemilik dipakai tombol "Tanyakan ke Teknisi" (tautan WhatsApp) di halaman tracking.
    const uid = await user(d.owner[0], d.owner[1], 'mitra', '0812345600' + String(++ownerHp).padStart(2, '0'));
    const id = await t.insert(
      'INSERT INTO bengkel (id_pemilik, nama, alamat, lat, lng, jenis, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uid, d.nama, d.alamat, d.lat, d.lng, d.jenis, d.status]
    );
    B[d.key] = { id, mekanik: {}, servis: [], sparepart: [] };
    for (const [n, email, spes] of d.mekanik) {
      const mu = await user(n, email, 'mekanik');
      B[d.key].mekanik[n] = await t.insert(
        'INSERT INTO mekanik (id_user, id_bengkel, nama, spesialisasi) VALUES (?, ?, ?, ?)',
        [mu, id, n, spes]
      );
    }
    for (const [n, h, e] of d.servis)
      B[d.key].servis.push({
        id: await t.insert('INSERT INTO jenis_servis (id_bengkel, nama_servis, harga, estimasi_menit) VALUES (?, ?, ?, ?)', [id, n, h, e]),
        harga: h,
      });
    for (const [n, kat, stok, h, beli = 0] of d.sparepart)
      B[d.key].sparepart.push({
        id: await t.insert('INSERT INTO sparepart (id_bengkel, nama, kategori, stok, harga_jual, harga_beli) VALUES (?, ?, ?, ?, ?, ?)', [id, n, kat, stok, h, beli]),
        harga: h,
      });
  }

  // Pengeluaran operasional contoh untuk bengkel Jaya Motor, agar laba bersih terlihat.
  const keluar = (idBengkel, tanggal, kategori, keterangan, jumlah) =>
    t.run('INSERT INTO pengeluaran (id_bengkel, tanggal, kategori, keterangan, jumlah) VALUES (?, ?, ?, ?, ?)',
      [idBengkel, tanggal, kategori, keterangan, jumlah]);
  const tglLalu = (bulan) => { const x = new Date(); x.setMonth(x.getMonth() - bulan); return x.toISOString().slice(0, 10); };
  await keluar(B.jaya.id, tglLalu(0), 'Sewa', 'Sewa ruko bulan ini', 3500000);
  await keluar(B.jaya.id, tglLalu(0), 'Listrik & Air', 'Tagihan listrik & air', 650000);
  await keluar(B.jaya.id, tglLalu(1), 'Gaji', 'Gaji 2 mekanik', 4200000);
  await keluar(B.jaya.id, tglLalu(1), 'Pembelian Stok', 'Restock oli & busi', 1800000);

  // Booking: riwayat selesai (dengan invoice & rating) + yang sedang berjalan
  const iso = (daysFromNow, hh = 9) => { const d = new Date(Date.now() + daysFromNow * 864e5); d.setHours(hh, 0, 0, 0); return d.toISOString(); };
  async function booking({ cust, bk, kend: kv, mek, servisIdx, status, keluhan, hari, jarak, parts = [], invoice, rating, cek }) {
    const bg = B[bk];
    const bid = await t.insert(
      'INSERT INTO booking (id_customer, id_bengkel, id_kendaraan, id_mekanik, tanggal_booking, keluhan, status, jarak_km) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [cust, bg.id, kv, mek ? bg.mekanik[mek] : null, iso(hari), keluhan, status, jarak]
    );
    let total = 0;
    for (const i of servisIdx) {
      const s = bg.servis[i];
      await t.run('INSERT INTO booking_detail (id_booking, id_servis, harga) VALUES (?, ?, ?)', [bid, s.id, s.harga]);
      total += s.harga;
    }
    for (const [pi, qty] of parts) {
      const p = bg.sparepart[pi];
      await t.run('INSERT INTO pemakaian_sparepart (id_booking, id_sparepart, qty, harga) VALUES (?, ?, ?, ?)', [bid, p.id, qty, p.harga]);
      total += p.harga * qty;
    }
    if (invoice) await t.run('INSERT INTO invoice (id_booking, total, status_pembayaran, metode_pembayaran) VALUES (?, ?, ?, ?)', [bid, total, invoice, invoice === 'Lunas' ? 'QRIS' : null]);
    if (rating) await t.run('INSERT INTO rating (id_booking, id_bengkel, skor, ulasan) VALUES (?, ?, ?, ?)', [bid, bg.id, rating[0], rating[1]]);
    if (cek) {
      const pid = await t.insert(
        "INSERT INTO pengecekan (id_booking, catatan_teknis, status, disetujui_at) VALUES (?, ?, ?, ?)",
        [bid, cek.catatan || null, cek.disetujui ? 'Disetujui' : 'Menunggu Persetujuan', cek.disetujui ? iso(0) : null]
      );
      let i = 0;
      for (const it of cek.items) {
        await t.run('INSERT INTO pengecekan_item (id_pengecekan, nama, kondisi, rekomendasi, status, estimasi_biaya, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [pid, it.nama, it.kondisi || null, it.rekomendasi || null, it.status || 'Harus Diganti', it.biaya || 0, i]);
        i++;
      }
    }
  }
  const C = customers;
  await booking({ cust: C.budi, bk: 'jaya', kend: k.vario, mek: 'Rudi', servisIdx: [0, 1], status: 'Selesai', keluhan: 'Servis rutin + ganti oli', hari: -20, jarak: 2.4, parts: [[0, 1]], invoice: 'Lunas', rating: [5, 'Pengerjaan cepat dan rapi.'] });
  await booking({ cust: C.rina, bk: 'jaya', kend: k.avanza, mek: 'Agus', servisIdx: [2], status: 'Selesai', keluhan: 'Rem bunyi', hari: -12, jarak: 3.1, parts: [[1, 1]], invoice: 'Lunas', rating: [4, 'Harga wajar.'] });
  await booking({ cust: C.sinta, bk: 'otoklik', kend: k.brio, mek: 'Sari', servisIdx: [0], status: 'Selesai', keluhan: 'Servis 40.000 km', hari: -9, jarak: 4.0, invoice: 'Lunas', rating: [5, 'Mekanik ramah dan menjelaskan dengan jelas.'] });
  await booking({ cust: C.budi, bk: 'makmur', kend: k.nmax, mek: 'Bayu', servisIdx: [0], status: 'Selesai', keluhan: 'Servis rutin', hari: -6, jarak: 4.7, invoice: 'Lunas', rating: [4, 'Antre sebentar tapi hasil bagus.'] });
  await booking({ cust: C.rina, bk: 'speed', kend: k.avanza, mek: 'Fajar', servisIdx: [0], status: 'Selesai', keluhan: 'Tune up', hari: -4, jarak: 6.9, invoice: 'Lunas', rating: [4, 'Mesin jadi halus.'] });
  // Belum lunas dan sengaja tanpa rating: rating baru terbuka setelah tagihan dibayar.
  await booking({ cust: C.sinta, bk: 'sinar', kend: k.brio, mek: 'Yoga', servisIdx: [1], status: 'Selesai', keluhan: 'Ganti oli', hari: -3, jarak: 8.9, invoice: 'Belum Lunas' });
  await booking({ cust: C.rina, bk: 'otoklik', kend: k.avanza, mek: 'Sari', servisIdx: [0], status: 'Dikerjakan', keluhan: 'Rem depan bunyi', hari: 0, jarak: 3.8 });
  await booking({ cust: C.budi, bk: 'jaya', kend: k.nmax, mek: null, servisIdx: [1], status: 'Menunggu Verifikasi', keluhan: 'Ganti oli + cek aki', hari: 1, jarak: 2.4 });
  await booking({ cust: C.sinta, bk: 'jaya', kend: k.brio, mek: 'Rudi', servisIdx: [0], status: 'Menunggu Persetujuan', keluhan: 'Servis berkala', hari: 2, jarak: 2.6,
    cek: {
      catatan: 'Secara umum kondisi kendaraan baik. Disarankan penggantian oli mesin sesuai jadwal service.',
      items: [
        { nama: 'Oli Mesin', kondisi: 'Oli sudah kotor dan viskositas menurun.', rekomendasi: 'Ganti oli mesin untuk menjaga performa dan umur mesin.', status: 'Harus Diganti', biaya: 500000 },
        { nama: 'Kampas Rem', kondisi: 'Ketebalan kampas rem masih 80% (dalam batas aman).', rekomendasi: 'Belum perlu diganti, lakukan pengecekan rutin.', status: 'Masih Bagus', biaya: 0 },
      ],
    } });

  // Satu pesanan sparepart contoh
  const pid = await t.insert("INSERT INTO pesanan_sparepart (id_customer, total, metode_pembayaran) VALUES (?, ?, 'QRIS')", [C.budi, 85000]);
  const sp = B.jaya.sparepart[1];
  await t.run('INSERT INTO pesanan_detail (id_pesanan, id_sparepart, id_bengkel, nama, qty, harga, subtotal) VALUES (?, ?, ?, ?, 1, ?, ?)',
    [pid, sp.id, B.jaya.id, 'Kampas Rem Depan', sp.harga, sp.harga]);
}

async function seedIfEmpty() {
  const { n } = await db.get('SELECT COUNT(*) AS n FROM users');
  if (n > 0) {
    // Database sudah ada: lengkapi data demo keuangan pada DB lama agar fitur
    // pemasukan/pengeluaran tidak tampak kosong. Aman dijalankan berulang.
    if (process.env.SEED_DEMO !== 'false') await backfillDemoFinance();
    return;
  }
  await db.tx(async (t) => {
    await seedAdmin(t);
    if (process.env.SEED_DEMO !== 'false') await seedDemo(t);
  });
  console.log(`[seed] Database diisi${process.env.SEED_DEMO !== 'false' ? ' (dengan data demo)' : ''}.`);
}

// Data demo untuk fitur keuangan mitra pada database yang dibuat sebelum fitur ini ada.
// Hanya mengisi yang masih kosong: modal sparepart (harga_beli = 0) dan pengeluaran.
async function backfillDemoFinance() {
  const demo = await db.get("SELECT id FROM bengkel WHERE id_pemilik IN (SELECT id FROM users WHERE email = 'mitra1@example.com')");
  if (!demo) return;
  const { n: belumAdaPengeluaran } = await db.get('SELECT COUNT(*) AS n FROM pengeluaran WHERE id_bengkel = ?', [demo.id]);
  if (belumAdaPengeluaran > 0) return;

  await db.tx(async (t) => {
    // Modal kira-kira 65% dari harga jual, hanya untuk sparepart yang modalnya belum diisi.
    await t.run('UPDATE sparepart SET harga_beli = CAST(harga_jual * 0.65 AS INTEGER) WHERE id_bengkel = ? AND harga_beli = 0', [demo.id]);
    const tglLalu = (bulan) => { const x = new Date(); x.setMonth(x.getMonth() - bulan); return x.toISOString().slice(0, 10); };
    const rows = [
      [demo.id, tglLalu(0), 'Sewa', 'Sewa ruko bulan ini', 3500000],
      [demo.id, tglLalu(0), 'Listrik & Air', 'Tagihan listrik & air', 650000],
      [demo.id, tglLalu(1), 'Gaji', 'Gaji 2 mekanik', 4200000],
      [demo.id, tglLalu(1), 'Pembelian Stok', 'Restock oli & busi', 1800000],
    ];
    for (const r of rows)
      await t.run('INSERT INTO pengeluaran (id_bengkel, tanggal, kategori, keterangan, jumlah) VALUES (?, ?, ?, ?, ?)', r);
  });
  console.log('[seed] Data demo keuangan mitra dilengkapi.');
}

async function reset() {
  await db.exec(`TRUNCATE TABLE notifikasi, password_reset, rating, invoice, pesanan_detail, pesanan_sparepart,
    pemakaian_sparepart, booking_detail, pengecekan_item, pengecekan, pengeluaran, booking,
    sparepart, jenis_servis, kendaraan, mekanik, bengkel, users RESTART IDENTITY CASCADE`);
  await seedIfEmpty();
}

module.exports = { seedIfEmpty, reset, DEMO_PASSWORD };

if (require.main === module) {
  const fs = require('fs'), path = require('path');
  if (fs.existsSync(path.join(__dirname, '..', '.env')) && process.loadEnvFile) process.loadEnvFile(path.join(__dirname, '..', '.env'));
  (async () => {
    await db.initDb();
    if (process.argv.includes('--reset')) { await reset(); console.log('Database di-reset.'); } else await seedIfEmpty();
    await db.end();
  })().catch((e) => { console.error(e); process.exit(1); });
}
