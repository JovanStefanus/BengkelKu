# BengkelKu — Marketplace Bengkel Motor & Mobil

Aplikasi web full-stack: pelanggan mencari bengkel dalam radius 5–10 km, booking servis, memantau progres, dan membeli sparepart di marketplace. Terdiri dari 4 peran dengan dashboard terpisah: **Customer, Mitra Bengkel, Mekanik, Admin Platform**.

**Teknologi:** Node.js (≥ 22) · Express 5 · PostgreSQL (driver `pg`) · JWT di cookie `HttpOnly` · bcrypt · Nodemailer (opsional) · frontend vanilla JS (ES modules, tanpa build step) · peta Leaflet + OpenStreetMap · Docker (opsional, lihat di bawah).

**Tampilan:** design system navy–merah–biru muda dengan kartu putih membulat. Halaman publik terdiri dari **Beranda** (hero, fitur, alur service), **Cari Bengkel** (satu filter bar + daftar hasil + peta), dan **Cek Status**. Detail tiap booking menampilkan **Tracking Service & Laporan Pengecekan** (progres, hasil pengecekan teknis, estimasi biaya, persetujuan pengerjaan). Foto contoh diambil dari Pexels dan dimuat langsung; bila gagal dimuat/offline, kartu memakai gradien fallback. Peta memakai tile © kontributor OpenStreetMap.

## Menjalankan di komputer sendiri

Aplikasi memakai **PostgreSQL**. Paling mudah jalankan database lewat Docker:

```bash
docker compose up -d db   # PostgreSQL 16 di localhost:5432 (user/password/db: bengkelku)
npm install
cp .env.example .env      # (Windows: copy .env.example .env) — isi JWT_SECRET
npm start                 # buka http://localhost:3000
```

`DATABASE_URL` di `.env.example` sudah menunjuk ke database Docker di atas. Bila memakai PostgreSQL lain (lokal/terkelola), cukup ganti `DATABASE_URL` (dan set `PGSSL=true` bila penyedia mewajibkan SSL). Saat database masih kosong, aplikasi otomatis membuat tabel dan mengisi **data demo** (7 bengkel di sekitar Bandung, mekanik, customer, booking, sparepart).

| Peran | Email | Password |
|---|---|---|
| Customer | budi@example.com | password123 |
| Mitra Bengkel | mitra1@example.com (Bengkel Jaya Motor) | password123 |
| Mekanik | rudi@bengkelku.id (Jaya Motor) | password123 |
| Admin Platform | admin@bengkelku.id | admin12345 |

Akun demo lain: `rina@example.com`, `sinta@example.com` (customer), `mitra2..mitra7@example.com`, mekanik `sari@`, `dedi@`, `bayu@`, `fajar@`, `nanda@`, `hendra@`, `yoga@` `bengkelku.id`. Semua password `password123`.

`npm run reset` mengosongkan database lalu mengisi ulang. `npm test` menjalankan tes integrasi API (141 pengecekan; tes AI memakai penyedia tiruan sehingga tidak memerlukan API key). Tes **memakai database PostgreSQL sungguhan dan mengosongkannya (`TRUNCATE`)**, jadi jalankan terhadap database uji — bukan database produksi. Dengan Docker: `docker compose up -d db` lalu `set DATABASE_URL=postgres://bengkelku:bengkelku@localhost:5432/bengkelku&& npm test` (PowerShell: `$env:DATABASE_URL='...'; npm test`).

### Mengaktifkan asisten AI (opsional)

Widget chat hanya muncul bila server punya API key. Isi di `.env`:

```bash
AI_API_KEY=sk-...            # dari platform.deepseek.com
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-chat
AI_RATE_MAX=20               # pertanyaan per akun per 5 menit
```

Bila memakai penyedia lain yang kompatibel OpenAI (OpenAI, Groq, Together, Ollama lokal), cukup ganti `AI_BASE_URL` dan `AI_MODEL`. Dengan `docker compose`, variabel ini sudah diteruskan ke container; jalankan `docker compose up -d` ulang setelah mengubah `.env`. Mengosongkan `AI_API_KEY` mematikan fitur tanpa mengubah kode.

### Menjalankan dengan Docker (tanpa memasang Node.js)

Butuh Docker Desktop. `Dockerfile` dan `docker-compose.yml` sudah tersedia di repo ini.

```bash
cp .env.example .env      # (Windows: copy .env.example .env) — isi JWT_SECRET, lihat catatan di bawah
docker compose up -d --build
# buka http://localhost:3000
```

`docker-compose.yml` menjalankan dua service: **`db`** (PostgreSQL 16) dan **`app`**. Data PostgreSQL disimpan di **volume bernama `bengkelku-pgdata`**, jadi tetap ada walau container di-restart atau di-update. Aplikasi terhubung lewat `DATABASE_URL` internal (`...@db:5432/...`) dan otomatis menunggu database siap (`healthcheck`) sebelum start.

`docker-compose.override.yml` otomatis digabung oleh Docker Compose dan berisi **mode pengembangan**: server memakai `node --watch` dan kode di-bind mount, sehingga perubahan file di mesin Anda langsung terbaca tanpa rebuild.

```bash
docker compose logs -f                              # lihat log
docker compose down                                 # hentikan (data tetap ada)
docker compose down -v                              # hentikan + hapus database
docker compose exec app node src/seed.js --reset    # reset isi database
docker compose -f docker-compose.yml up -d --build  # jalankan mode produksi saja (tanpa override)
```

Catatan Docker:
- `JWT_SECRET` **wajib** diisi di `.env` (compose menolak start bila kosong). Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- Image memasang dependensi dengan `npm ci` (versi persis dari `package-lock.json`), dan hanya menyalin `server.js`, `src/`, serta `public/` — jadi `test/`, `.env`, dan file sisa tidak ikut masuk image.
- Akun admin memakai `ADMIN_EMAIL` / `ADMIN_PASSWORD` dari `.env`; bila dibiarkan kosong, defaultnya `admin@bengkelku.id` / `admin12345`.
- `SMTP_URL` dan `MAIL_FROM` diteruskan ke container. Bila `SMTP_URL` kosong, aplikasi berjalan dalam mode demo: tautan reset password ditampilkan di layar, bukan dikirim lewat email.
- `NODE_ENV` di container dipaku `production` agar perilakunya tidak berubah mengikuti isi `.env`. Karena itu cookie sesi memakai flag `Secure`, yang hanya dikirim browser lewat HTTPS. Jika menguji lewat **http://** di jaringan lokal (mis. dibuka dari ponsel dengan IP LAN), set `COOKIE_SECURE=false`; jangan dibiarkan `false` di domain publik yang sudah HTTPS.
- `.env` sudah masuk `.gitignore`, jadi rahasia tidak ikut ke Git.

## Impor bengkel dari OpenStreetMap (opsional)

`npm run import:osm` mengambil bengkel motor/mobil di Bandung Raya dari **Photon** (indeks pencarian OpenStreetMap) secara default, atau **Overpass API** dengan `--source overpass`. Data © kontributor OpenStreetMap, lisensi ODbL. Setiap bengkel baru menjadi mitra **Aktif** dengan 1 mekanik dan layanan contoh. Aman dijalankan berulang: bengkel dengan nama sama di lokasi berdekatan dilewati.

```bash
npm run import:osm                                       # Photon (indeks OSM)
npm run import:osm -- --source overpass                  # Overpass API (lebih lengkap bila tersedia)
npm run import:osm -- --limit 25                         # batasi jumlah bengkel
npm run import:osm -- --dry-run                          # lihat daftar tanpa menulis ke database
npm run import:osm -- --file src/data/bengkel-bandung.json   # pakai dataset tersimpan
```

Dataset 18 bengkel hasil pengambilan awal disimpan di `src/data/bengkel-bandung.json`. Akun mitra/mekanik hasil impor memakai password demo `password123` (email `osm-...@bengkelku.local`). **Hanya nama/alamat/koordinat yang berasal dari OpenStreetMap — harga layanan dan data mekanik adalah contoh.** Data impor ikut terhapus oleh `npm run reset`; jalankan impor lagi setelah reset. Jika server OSM sedang sibuk, gunakan `--file` atau coba lagi nanti.

## Login & daftar per peran

Halaman login punya 4 pilihan peran. Peran yang dipilih **dicocokkan dengan peran di database** oleh server, jadi memilih "Admin Platform" dengan akun customer akan ditolak. Setelah login, tiap peran masuk ke dashboard sendiri dan tidak bisa membuka halaman/API peran lain.

| Peran | Cara mendapat akun |
|---|---|
| Customer | Daftar sendiri |
| Mitra Bengkel | Daftar sendiri dengan data bengkel; status "Menunggu Persetujuan" sampai disetujui Admin Platform |
| Mekanik | **Dibuat oleh Mitra Bengkel** (menu Mekanik), karena mekanik terikat ke satu bengkel |
| Admin Platform | Dibuat otomatis saat database pertama kali dibuat (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) |

Semua peran bisa memakai "Lupa password?" di halaman login (lewat email akun).

## Fitur pendukung

- **Peta interaktif (Cari Bengkel):** titik biru = lokasi Anda, lingkaran = radius, penanda = bengkel. **Klik peta untuk memindahkan lokasi** (berguna untuk demo tanpa GPS). Popup penanda punya tombol "Lihat & booking". Mitra Bengkel menentukan lokasi bengkelnya dengan klik/seret penanda di peta (saat daftar dan di menu Profil). Jika peta gagal dimuat, halaman tetap berfungsi dengan kolom koordinat biasa.
- **Notifikasi:** ikon 🔔 di pojok atas menampilkan jumlah yang belum dibaca. Notifikasi dibuat otomatis untuk: booking baru/diterima/ditolak/dibatalkan, servis dimulai/selesai, invoice terbit, pembayaran, rating, pesanan sparepart, pendaftaran mitra, dan persetujuan admin. Klik notifikasi untuk membuka halaman terkait.
- **Akun Saya (semua peran):** ubah nama & no. HP, ganti password. Customer juga mengelola daftar kendaraan (merk & tipe dipilih dari daftar, tahun dari dropdown). Mitra Bengkel bisa mereset password mekaniknya.
- **Keuangan mitra:** Ringkasan Bengkel menampilkan **pemasukan** (invoice servis lunas + penjualan sparepart), **pengeluaran** (biaya operasional + modal sparepart yang terjual), dan **laba bersih**. Menu **Keuangan** memuat **riwayat pemasukan** (tiap transaksi: tanggal, jenis, keterangan, metode, jumlah — terisi otomatis saat customer membayar), pencatatan **pengeluaran** (sewa, gaji, listrik, pembelian stok, peralatan) beserta riwayatnya. Laba bernilai negatif ditandai merah.
- **Foto & modal sparepart:** setiap sparepart punya **harga beli (modal)** sehingga margin langsung terlihat di katalog, dan **foto** opsional. Foto dikompres di browser (maks. 640 px, JPEG) lalu disimpan sebagai data URL — tidak perlu storage/tempat upload terpisah. Customer melihat foto itu di Marketplace; bila kosong, dipakai foto stok.
- **Asisten AI (opsional):** widget chat di pojok kanan bawah untuk customer yang baru pertama kali memakai situs. Bisa memilih bengkel sesuai keluhan (memakai bengkel, jarak, dan harga asli dari database), menjelaskan alur booking → pengecekan → persetujuan → pembayaran → rating, dan mengecek status booking milik user sendiri. Aktif hanya bila `AI_API_KEY` diisi; tanpa key widget tidak muncul dan aplikasi berjalan seperti biasa. Bawaan memakai **DeepSeek** (`deepseek-chat`); karena API-nya kompatibel OpenAI, penyedia lain cukup lewat `AI_BASE_URL` + `AI_MODEL`. API key **hanya dibaca di server** — browser tidak pernah menerimanya, dan tiap jawaban dibatasi 20 pertanyaan/5 menit per akun untuk mengendalikan biaya.
- **Lupa password:** halaman `#/lupa` mengirim tautan berlaku 30 menit, sekali pakai. Setelah password diganti/di-reset, semua sesi login lama otomatis berakhir.
- **Tampilan:** tema terang/gelap lewat tombol 🌙/☀️ di header (mengikuti preferensi sistem dan diingat di browser), skeleton saat halaman dimuat, dialog konfirmasi sendiri (bukan popup bawaan browser), toast yang bisa ditutup, serta aksesibilitas dasar (skip link, fokus pindah ke judul halaman, `aria` pada dialog & notifikasi).

## Alur utama

1. Customer membuka **Cari Bengkel**, lokasi diambil dari GPS browser (atau titik default Bandung), memilih radius 5/10/25 km. Server menghitung jarak dengan rumus Haversine dan mengurutkan dari yang terdekat.
2. Customer memilih bengkel dan mengirim booking (layanan, kendaraan, jadwal, keluhan). Data kendaraan diisi lewat dropdown **jenis → merk → tipe → tahun**; bila merk/tipe tidak ada di daftar, pilih **"Lainnya (tulis sendiri)"** lalu isi kolom teks yang muncul. Bila layanan yang dibutuhkan **tidak ada di daftar bengkel**, customer mencentang **"Layanan lainnya"** dan menuliskan layanan bebas (teks 3–120 karakter), boleh tanpa memilih layanan dari daftar. **Customer tidak memilih mekanik.**
3. Mitra Bengkel menerima booking sekaligus **menugaskan mekanik**, atau menolaknya. Setelah kendaraan diterima, **mekanik atau mitra mengisi laporan pengecekan teknis** (temuan, kondisi, rekomendasi, status, estimasi biaya). Booking lalu masuk status **Menunggu Persetujuan**.
4. Customer membuka **Cek Status → Tracking Service & Laporan Pengecekan**: melihat hasil pengecekan dan rincian estimasi, lalu menekan **Setujui Pengerjaan**. Setelah disetujui, status berubah menjadi **Dikerjakan** — pengerjaan tidak bisa dimulai tanpa persetujuan customer.
5. Mekanik mencatat sparepart yang dipakai (stok berkurang otomatis) → Tandai selesai.
6. Mitra menerbitkan invoice (jasa + sparepart). Customer membayar (simulasi) atau Mitra menandai lunas untuk pembayaran tunai. **Rating baru bisa diberikan setelah servis selesai *dan* invoice sudah lunas** — selama invoice belum terbit, halaman tracking menampilkan "menunggu bengkel menerbitkan invoice"; selama belum lunas, blok pembayaran tetap tampil dengan tombol Bayar.
7. **Marketplace Sparepart:** customer mencari sparepart lintas bengkel, memasukkan ke keranjang, checkout. Stok berkurang dalam satu transaksi database; Mitra memproses pesanannya.
8. Admin Platform memverifikasi mitra baru, memantau transaksi, dan memoderasi sparepart serta ulasan.

## Struktur proyek

```
server.js              Entry point Express (header keamanan, routing, error handler)
src/db.js              Koneksi PostgreSQL (`pg`), helper query async, dan skema (sesuai ERD)
src/auth.js            JWT cookie, middleware auth & requireRole
src/seed.js            Admin awal + data demo
src/routes/            auth, customer, booking, pesanan, mitra, mekanik, admin, notifikasi, asisten (AI)
src/mailer.js          Pengiriman email (SMTP opsional)   src/notify.js  Pembuat notifikasi
src/ai.js              Klien AI (DeepSeek/OpenAI-compatible), key hanya di server
public/                Frontend (index.html, css/, js/ — satu file per peran, map.js, shared.js, pengecekan-form.js, asisten.js)
public/vendor/leaflet/ Leaflet 1.9.4 (BSD-2) disalin lokal karena CSP hanya mengizinkan skrip dari server sendiri
test/                  api.test.js (alur utama & hak akses), features.test.js (reset password, profil, notifikasi), asisten.test.js (AI, pakai penyedia tiruan)
Dockerfile             Image Node 22 (user non-root, HEALTHCHECK)
docker-compose.yml     Menjalankan app + PostgreSQL 16 + volume permanen untuk database
.dockerignore          Mengecualikan node_modules, data, .env dari build context
```

### Menambah merk/tipe kendaraan

Daftar merk & tipe ada di `public/js/vehicle-data.js` (data statis, tanpa build step). Tambahkan merek baru sebagai key dan modelnya sebagai array, mis. `Toyota: ['Avanza', 'Calya', ...]`. Pilihan merk otomatis diurutkan alfabetis, dan opsi **"Lainnya (tulis sendiri)"** tetap tersedia di form booking, Akun Saya, serta filter Cari Bengkel untuk kendaraan yang tidak ada di daftar.

## Kesesuaian dengan diagram

- **ERD → tabel:** `users`, `bengkel`, `mekanik`, `kendaraan`, `jenis_servis`, `booking`, `booking_detail`, `sparepart`, `pemakaian_sparepart`, `pesanan_sparepart`, `pesanan_detail`, `invoice`, `rating`. Tambahan dibanding diagram: kolom `kendaraan.tipe` (merk & tipe/model disimpan terpisah), `aktif` (hapus = nonaktifkan agar riwayat tetap utuh), `mekanik.id_user` (akun login mekanik), `booking.layanan_lain` (layanan bebas bila tidak ada di daftar bengkel), `sparepart.harga_beli` + `sparepart.gambar` (modal & foto), serta tabel **`pengecekan`** + **`pengecekan_item`** (laporan pengecekan teknis) dan **`pengeluaran`** (biaya operasional untuk laporan laba).
- **Use case → fitur:** semua use case di diagram punya halaman dan endpoint (lihat `src/routes/*`).
- **Activity diagram:** status booking `Menunggu Verifikasi → Diterima → Menunggu Persetujuan → Dikerjakan → Selesai` (atau `Ditolak` / `Dibatalkan`); perpindahan status dijaga di server sehingga tidak bisa melompati langkah. `Menunggu Persetujuan` muncul setelah laporan pengecekan diisi; `Dikerjakan` hanya bisa dicapai lewat persetujuan customer.

## Deploy ke cloud

Aplikasi ini satu proses Node.js yang berjalan terus (bukan fungsi serverless) dan memakai **PostgreSQL** sebagai database. Cocok di platform yang menjalankan server biasa dan menyediakan PostgreSQL terkelola.

| Platform | Cocok? | Catatan (info Oktober 2026, cek ulang harga di situs masing-masing) |
|---|---|---|
| Render (Web Service) | Ya | Paket gratis tersedia (tidur setelah 15 menit tanpa trafik). Bisa menambah PostgreSQL terkelola dari Render, lalu isi `DATABASE_URL` |
| Railway | Ya | Masa percobaan berkredit lalu Hobby ± $5/bulan. Menyediakan service PostgreSQL |
| Fly.io | Ya (Dockerfile sudah ada) | Bayar per pemakaian. Dukungan PostgreSQL via Fly Postgres / penyedia eksternal |
| Vercel | Tidak | Aplikasi berjalan sebagai server terus-menerus; Vercel ditujukan untuk fungsi serverless |
| Neon / Supabase (Postgres) | Ya | Cukup sebagai database; set `DATABASE_URL` (+ `PGSSL=true`) lalu jalankan app di Render/Railway/Fly/VPS |

Repo ini sudah menyertakan `Dockerfile` dan `docker-compose.yml` (app + PostgreSQL 16), jadi platform apa pun yang bisa menjalankan container (Fly.io, Railway, Cloud Run, VPS, dll.) bisa langsung build dari repo ini. Untuk data permanen, jalankan PostgreSQL dengan volume permanen (atau pakai penyedia terkelola) dan arahkan `DATABASE_URL` ke sana.

Contoh di **Render** (Web Service dari repository GitHub):

1. Push proyek ini ke GitHub (`.gitignore` sudah mengecualikan `node_modules`, `data`, `.env`).
2. Render → *New → PostgreSQL* (catat **Internal Database URL**), lalu *New → Web Service* → pilih repo. **Build command:** `npm install` · **Start command:** `npm start`. Versi Node diambil dari file `.node-version` (22) di repo ini.
3. Environment variables:
   - `NODE_ENV=production`
   - `DATABASE_URL=` string koneksi PostgreSQL (dari langkah 2), mis. `postgres://user:pass@host:5432/db`
   - `PGSSL=true` bila penyedia mewajibkan SSL
   - `JWT_SECRET=` string acak panjang: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` (server **menolak start** tanpa ini di production)
   - `ADMIN_PASSWORD=` password admin yang kuat
   - `SEED_DEMO=true` untuk presentasi (data contoh), `false` untuk database bersih
   - `APP_URL=` alamat publik aplikasi (mis. `https://bengkelku.onrender.com`), dipakai untuk tautan reset password. Isi setelah deploy pertama, saat URL sudah diketahui, lalu deploy ulang
   - Opsional, agar email reset benar-benar terkirim: `SMTP_URL=` (mis. `smtps://user:password@smtp.penyedia.com:465`) dan `MAIL_FROM=`
4. Setelah deploy, buka URL dari Render dan login dengan akun demo. Endpoint `/api/health` bisa dipakai sebagai health check.

**Soal lupa password di server demo:** bila `SEED_DEMO=true` dan `SMTP_URL` kosong, tautan reset **ditampilkan langsung di layar** (karena tidak ada email), artinya siapa pun yang tahu email sebuah akun bisa me-reset passwordnya. Ini sengaja untuk keperluan demo. Untuk data nyata, isi `SMTP_URL` dan set `SEED_DEMO=false`; tautan lalu hanya dikirim ke email pemilik akun. Jika SMTP tidak diisi dan demo dimatikan, tautan hanya tercetak di log server.

**Soal peta & lokasi:** tile peta dimuat dari server publik OpenStreetMap, yang cocok untuk demo dan trafik kecil. Untuk trafik besar gunakan penyedia tile sendiri/berbayar (lihat kebijakan penggunaan tile OpenStreetMap). Tombol "Gunakan lokasi saya" butuh HTTPS (atau `localhost`); koordinat dikirim ke server Anda hanya saat mencari bengkel/booking.

**Penting soal data:** data tersimpan di PostgreSQL, jadi tetap ada selama database (mis. Render PostgreSQL / Neon / Supabase, atau container `db` dengan volume persisten) bertahan. Bila database kosong, aplikasi otomatis membuat tabel dan mengisi data demo (bila `SEED_DEMO=true`), sehingga aman untuk presentasi.

## Keamanan yang sudah diterapkan

- Password di-hash dengan bcrypt; token sesi di cookie `HttpOnly`, `SameSite=Lax`, `Secure` di production.
- Peran dan kepemilikan data selalu dicek di server (bukan dari klien): mitra hanya bisa mengakses bengkelnya, mekanik hanya tugasnya, customer hanya datanya.
- Query SQL memakai prepared statement; seluruh teks dinamis di frontend di-escape (anti-XSS); header CSP aktif.
- Request yang mengubah data wajib `Content-Type: application/json` (tambahan proteksi CSRF).
- Pembatasan percobaan login per IP+email (10 kali / 15 menit; ubah dengan `LOGIN_RATE_MAX`) dan permintaan lupa-password (5 kali / 15 menit per email).
- Token reset berukuran 256-bit, disimpan hanya sebagai hash, kedaluwarsa 30 menit, sekali pakai, dan ditaruh di fragmen URL (`#`) agar tidak masuk log server. Respons "lupa password" sama untuk email terdaftar maupun tidak (mencegah penebakan akun).
- Ganti/reset password membatalkan semua sesi login lama (`token_version`).
- Stok dikurangi dengan `UPDATE ... WHERE stok >= qty` di dalam transaksi, sehingga tidak bisa minus walau ada dua pembeli bersamaan.

## Batasan & pengembangan lanjutan

- Jarak = garis lurus (Haversine), bukan jarak tempuh jalan. Belum ada pencarian alamat (geocoding) di peta; lokasi dipilih lewat klik peta, GPS, atau koordinat.
- **"Layanan lainnya"** hanya menyimpan teks (belum ada harga). Jika customer booking hanya dengan layanan lain, komponen jasa pada invoice bernilai Rp 0; mitra dapat menambahkan sparepart atau menandai lunas (tunai) sesuai kesepakatan.
- Pembayaran masih simulasi (belum terhubung payment gateway seperti Midtrans/Xendit).
- Email akun tidak bisa diubah dan belum diverifikasi saat daftar. Notifikasi hanya di dalam aplikasi (belum lewat email/WhatsApp/push). Belum ada upload foto bengkel/sparepart.
- Belum ada komisi platform; belum ada migrasi database terversi.
- Frontend sudah diuji lewat browser tiruan (jsdom), tetapi tampilan visual (CSS/responsif) sebaiknya Anda cek langsung di browser dan di ponsel.
