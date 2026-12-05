// Halaman publik tanpa login: beranda (landing), cari bengkel, dan kontak.
import { api, post } from './api.js';
import { state } from './state.js';
import { showSearchMap } from './map.js';
import { html, raw, actions, ctx, toast, formData, stars, rupiah, emptyState, getPosition } from './ui.js';
import { icon } from './icons.js';
import { photo, IMG, garagePhoto } from './images.js';
import { publicHeader, siteFooter } from './shell.js';
import { merkOptions, tipeOptions, readVehicle } from './vehicle-ui.js';

const DASH = () => (state.user ? `#/${state.user.role}` : '#/login');

const ALUR = [
  ['car', 'Mobil sampai', 'Kendaraan diterima di bengkel'],
  ['clipboard', 'Pengecekan teknis', 'Temuan & estimasi biaya dicatat'],
  ['tools', 'Pengerjaan', 'Servis dikerjakan setelah Anda setujui'],
  ['flag', 'Siap diambil', 'Invoice terbit, kendaraan siap'],
];

const FITUR = [
  ['pin', 'Bengkel terdekat', 'Cari bengkel aktif dalam radius 5–25 km dari lokasi Anda, diurutkan dari yang paling dekat.'],
  ['clipboard', 'Booking online', 'Pilih layanan, kendaraan, dan jadwal kedatangan tanpa menelepon atau datang antre.'],
  ['tools', 'Mekanik ditugaskan', 'Setelah booking diterima, bengkel menugaskan mekanik yang tepat untuk kendaraan Anda.'],
  ['receipt', 'Marketplace sparepart', 'Beli sparepart dari banyak bengkel dalam satu keranjang. Stok berkurang otomatis saat checkout.'],
  ['shield', 'Invoice transparan', 'Rincian jasa dan sparepart terlihat jelas. Bayar sesuai kesepakatan, lalu beri rating.'],
  ['bell', 'Notifikasi progres', 'Setiap perubahan status booking dan pesanan sparepart muncul di lonceng notifikasi.'],
];

const PERAN = [
  ['user', 'Customer', 'Cari bengkel, booking servis, beli sparepart, dan simpan daftar kendaraan.'],
  ['wrench', 'Mitra Bengkel', 'Kelola booking, mekanik, layanan, sparepart, dan invoice bengkel Anda.'],
  ['tools', 'Mekanik', 'Kerjakan tugas servis yang ditugaskan bengkel dan catat pemakaian sparepart.'],
  ['shield', 'Admin Platform', 'Verifikasi mitra baru, pantau transaksi, dan moderasi marketplace.'],
];

const KONTAK = [
  { icon: 'mail', label: 'Email', value: 'halo@bengkelku.id', href: 'mailto:halo@bengkelku.id' },
  { icon: 'phone', label: 'WhatsApp', value: '+62 812-0000-0000 (demo)' },
  { icon: 'pin', label: 'Kantor', value: 'Bandung, Jawa Barat' },
  { icon: 'clock', label: 'Jam layanan', value: 'Senin–Sabtu, 08.00–20.00 WIB' },
];

const TOPIK = ['Pertanyaan umum', 'Booking & servis', 'Kerja sama mitra', 'Masalah teknis'];

const FAQ = [
  ['Bagaimana cara booking servis?', 'Daftar sebagai customer, buka Cari Bengkel, pilih bengkel dan layanan, lalu tentukan kendaraan serta jadwal kedatangan. Bengkel akan mengonfirmasi booking Anda.'],
  ['Apakah pembayaran sudah online?', 'Pembayaran di BengkelKu masih berupa simulasi. Anda dapat membayar tunai di bengkel atau sesuai kesepakatan; mitra akan menandai invoice sebagai lunas.'],
  ['Bagaimana cara mendaftarkan bengkel?', 'Pilih Daftar → Mitra Bengkel, isi data bengkel dan lokasi di peta. Setelah diverifikasi Admin Platform, bengkel Anda muncul di pencarian customer.'],
  ['Apakah mekanik bisa mendaftar sendiri?', 'Belum. Akun mekanik dibuat oleh pemilik bengkel melalui menu Mekanik karena setiap mekanik terikat pada satu bengkel.'],
  ['Apakah lokasi saya disimpan?', 'Lokasi hanya dipakai untuk menghitung bengkel terdekat saat mencari atau booking. Anda juga bisa memilih titik manual di peta tanpa GPS.'],
];

// Shell khusus halaman publik: navbar bisa dipakai tanpa login.
export function publicShell(content, page) {
  return html`${publicHeader(page)}<main id="konten" class="public-main" tabindex="-1">${content}</main>${siteFooter()}`;
}

let pendingSection = null;

function partnerCard(b, i = 0) {
  const layanan = (b.layanan || []).slice(0, 3);
  return html`
    <article class="partner-card">
      ${photo(garagePhoto(b.id ?? i), `Bengkel ${b.nama}`, 'pc-photo')}
      <div class="pc-body">
        <div class="partner-head">
          <span class="partner-badge">${b.jenis}</span>
          <span class="partner-rating">
            ${b.rating ? html`${icon('star', 13)}${b.rating}<span class="muted">· ${b.jml_rating} ulasan</span>` : html`<span class="muted">Belum ada ulasan</span>`}
          </span>
        </div>
        <h3>${b.nama}</h3>
        <p class="muted">${icon('pin', 13)} ${b.alamat}</p>
        <p class="meta">${b.jml_mekanik} mekanik aktif · ${b.jam_operasional}</p>
        <p>${layanan.map((l) => html`<span class="pill">${l.nama_servis} · ${rupiah(l.harga)}</span>`)}${b.layanan && b.layanan.length > 3 ? html`<span class="pill">+${b.layanan.length - 3} layanan</span>` : ''}</p>
        <a class="btn ghost sm" href="#/cari">Lihat bengkel</a>
      </div>
    </article>`;
}

// Job card demo: satu booking yang sedang berjalan, memakai tahap yang sama dengan ALUR.
const JOB = { id: 'BK-0142', nopol: 'B 1245 VYZ', model: 'Toyota Supra', bengkel: 'Bengkel Jaya Motor', tahap: 1, total: 'Rp 550.000' };

function jobCard() {
  return html`
    <div class="jobcard" aria-label="Contoh kartu servis #${JOB.id}">
      <div class="jobcard-top">
        <div class="jobcard-veh">
          <span class="nopol">${JOB.nopol}</span>
          <span class="model">${JOB.model}</span>
          <span class="shop">${JOB.bengkel}</span>
        </div>
        <span class="jc-id">#${JOB.id}</span>
      </div>
      <ol class="jc-rail">
        ${ALUR.map(([ic, title, text], i) => {
          const state = i < JOB.tahap ? ' done' : i === JOB.tahap ? ' now' : '';
          return html`<li class="jc-step${state}">
            <span class="jc-dot" aria-hidden="true">${icon(i < JOB.tahap ? 'check' : ic, 12)}</span>
            <b>${title}</b>
            <span>${i === JOB.tahap ? 'Sedang dikerjakan' : i < JOB.tahap ? 'Selesai' : 'Menunggu'}</span>
          </li>`;
        })}
      </ol>
      <div class="jobcard-foot">
        <span class="jc-note">Estimasi biaya sudah disetujui customer</span>
        <span class="jc-total">${JOB.total}<small>invoice belum terbit</small></span>
      </div>
    </div>`;
}

export async function beranda() {
  const { stats, unggulan } = await api('/public/beranda');
  ctx.after.push(() => {
    if (!pendingSection) return;
    const el = document.getElementById(pendingSection);
    pendingSection = null;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  return html`
    <section class="hero-panel">
      <div class="hero2">
        <div class="hero-copy">
          <h1>Service motor dan mobil tanpa antre, transparan dari awal sampai selesai</h1>
          <p class="lead">Temukan bengkel terverifikasi di sekitar Anda, booking jadwal kedatangan, lalu pantau setiap tahap pengerjaan sampai invoice terbit.</p>
          <div class="hero-actions">
            <a class="btn primary hero-cta" href="#/cari">${icon('pin', 18)} Cari bengkel terdekat</a>
          </div>
        </div>
        <div class="hero-media">
          ${photo(IMG.hero, 'Mekanik sedang mengerjakan service kendaraan di bengkel', 'hero-photo', true)}
        </div>
      </div>
    </section>

    <section aria-label="Contoh kartu servis">
      ${jobCard()}
    </section>

    <section class="quick-cards" aria-label="Layanan utama">
      <a class="quick-card" href="#/cari">
        <span class="qicon">${icon('pin', 22)}</span>
        <div><h3>Cari bengkel</h3><p>Bengkel aktif dalam radius 5, 10, atau 25 km, diurutkan dari yang terdekat.</p></div>
        <span class="circle-arrow">${icon('chevron', 15)}</span>
      </a>
      <a class="quick-card" href="#/beranda" data-action="scrollSection" data-target="cara-kerja">
        <span class="qicon">${icon('clipboard', 22)}</span>
        <div><h3>Pantau progres</h3><p>Empat tahap yang sama bisa Anda lihat untuk booking sendiri setelah masuk.</p></div>
        <span class="circle-arrow">${icon('chevron', 15)}</span>
      </a>
      <a class="quick-card" href="${DASH()}">
        <span class="qicon">${icon('receipt', 22)}</span>
        <div><h3>Invoice transparan</h3><p>Rincian jasa dan suku cadang terlihat sejak awal, tanpa biaya tersembunyi.</p></div>
        <span class="circle-arrow">${icon('chevron', 15)}</span>
      </a>
    </section>

    <section class="stats-strip" aria-label="Statistik BengkelKu">
      <div class="stat-quiet"><div class="n">${stats.bengkel}</div><div class="l">Mitra bengkel aktif</div></div>
      <div class="stat-quiet"><div class="n">${stats.mekanik}</div><div class="l">Mekanik terdaftar</div></div>
      <div class="stat-quiet"><div class="n">${stats.layanan}</div><div class="l">Jenis layanan</div></div>
      <div class="stat-quiet">
        <div class="n">${stats.rating ? html`${icon('star', 18)}${stats.rating}` : '—'}</div>
        <div class="l">${stats.ulasan || 0} ulasan customer</div>
      </div>
    </section>

    <section class="section" id="cara-kerja">
      <div class="flow-strip">
        <div class="flow-intro">
          <h2>Alur Service di <span>BengkelKu</span></h2>
          <p>Proses service yang jelas, terpantau, dan tanpa ribet.</p>
        </div>
        <div class="flow-steps">
          ${ALUR.map(([ic, title, text]) => html`
            <article class="flow-step">
              <span class="ficon">${icon(ic, 20)}</span>
              <div><h3>${title}</h3><p>${text}</p></div>
            </article>`)}
        </div>
      </div>
      <div class="mitra-panel">
        <div>
          <span class="eyebrow">Untuk mitra bengkel</span>
          <h3>Punya bengkel? Bergabung dan jangkau lebih banyak pelanggan.</h3>
          <p>Daftarkan bengkel Anda, tunggu verifikasi Admin Platform, lalu kelola booking, mekanik, layanan, sparepart, dan invoice dari satu dashboard.</p>
        </div>
        <a class="btn primary" href="#/register/mitra">Daftar sebagai mitra</a>
      </div>
    </section>

    <section class="section" id="apa-itu">
      <div class="section-head">
        <span class="eyebrow">Apa itu BengkelKu</span>
        <h2>Satu platform untuk seluruh kebutuhan service kendaraan</h2>
        <p>BengkelKu mempertemukan pemilik motor dan mobil dengan bengkel tepercaya. Tidak perlu lagi menebak bengkel mana yang bagus atau antre lama — setiap tahap service tercatat dan bisa dipantau.</p>
      </div>
      <div class="feature-grid">
        ${FITUR.map(([ic, title, text]) => html`
          <article class="feature"><span class="fi">${icon(ic, 20)}</span><h3>${title}</h3><p>${text}</p></article>`)}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="eyebrow">Mitra terpercaya</span>
        <h2>Bengkel pilihan di sekitar Anda</h2>
        <p>Semua mitra sudah diverifikasi Admin Platform. Rating berasal dari customer yang benar-benar menyelesaikan service.</p>
      </div>
      ${unggulan.length
        ? html`<div class="partner-grid">${unggulan.map(partnerCard)}</div>`
        : emptyState('pin', 'Belum ada mitra aktif', 'Mitra bengkel akan tampil di sini setelah diverifikasi admin.')}
      <p class="more"><a class="btn ghost" href="#/cari">Lihat semua bengkel ${icon('chevron', 15)}</a></p>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="eyebrow">Untuk siapa</span>
        <h2>Empat peran, satu alur kerja</h2>
        <p>Setiap peran punya dashboard dan hak akses sendiri, dijaga di server agar data tidak bisa diakses peran lain.</p>
      </div>
      <div class="role-grid">
        ${PERAN.map(([ic, title, text]) => html`
          <article class="role-card"><span class="fi">${icon(ic, 20)}</span><h3>${title}</h3><p>${text}</p></article>`)}
      </div>
    </section>

    <section class="cta-band">
      <h2>Mulai dari bengkel terdekat</h2>
      <p>Daftar sebagai customer untuk mulai booking, atau daftarkan bengkel Anda sebagai mitra.</p>
      <div class="cta-actions">
        <a class="btn primary" href="#/register">Daftar sekarang</a>
        <a class="btn ghost light" href="#/login">Masuk</a>
      </div>
    </section>`;
}

/* ---------------- Cari Bengkel ---------------- */

function sortItems(items, sort) {
  const list = [...items];
  if (sort === 'rating') return list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.jml_rating - a.jml_rating);
  return list.sort((a, b) => (a.jarak_km ?? 1e9) - (b.jarak_km ?? 1e9));
}

function resultCard(b, i, rec = false) {
  return html`
    <article class="result-card${rec ? ' rekomendasi' : ''}">
      ${rec ? html`<span class="rec-badge">Rekomendasi</span>` : ''}
      ${photo(garagePhoto(b.id ?? i), `Bengkel ${b.nama}`, 'thumb')}
      <div class="result-main">
        <div class="row between" style="gap:8px">
          <h3>${b.nama}</h3>
          ${b.jarak_km != null ? html`<span class="dist-pill">${b.jarak_km} km</span>` : ''}
        </div>
        <p class="addr">${icon('pin', 13)} ${b.alamat}</p>
        <div class="result-meta">
          <span class="rating"><span class="stars">${stars(b.rating)}</span> ${b.rating ?? '—'} <span class="muted">(${b.jml_rating} ulasan)</span></span>
          <span>${icon('clock', 14)} ${b.jam_operasional}</span>
        </div>
        <div class="tags">${(b.layanan || []).slice(0, 4).map((l) => html`<span class="tag">${l.nama_servis}</span>`)}</div>
      </div>
      <div class="result-cta">
        <button class="btn primary" data-action="pilihBengkel" data-id="${b.id}">Pilih Bengkel ${icon('chevron', 15)}</button>
      </div>
    </article>`;
}

export async function cari() {
  const c = state.cariPub;
  const qs = new URLSearchParams({ lat: state.loc.lat, lng: state.loc.lng, radius: c.radius });
  if (c.jenis !== 'Semua') qs.set('jenis', c.jenis);
  const { items } = await api('/public/bengkel?' + qs);
  const list = sortItems(items, c.sort);
  if (list.length) {
    ctx.after.push(() => showSearchMap(document.getElementById('searchmap'), {
      loc: state.loc, radiusKm: c.radius, items: list, action: 'pilihBengkel',
      onPick: (ll) => { state.loc = { lat: ll.lat, lng: ll.lng, label: 'Titik yang Anda pilih di peta', real: false }; ctx.refresh(); },
    }));
  }
  return html`
    <div class="pagehead">
      <div>
        <h1>Cari Bengkel Terdekat</h1>
        <p class="muted">Masukkan data kendaraan dan keluhan Anda untuk menemukan bengkel aktif terdekat.</p>
      </div>
    </div>

    <form class="filter-bar" data-submit="cariSearch" role="search">
      <div class="filter-field">
        <label for="f-jenis">Jenis kendaraan</label>
        <select id="f-jenis" name="jenis" data-change="cariJenis">
          ${['Semua', 'Motor', 'Mobil'].map((j) => html`<option value="${j}" ${c.jenis === j ? raw('selected') : ''}>${j === 'Semua' ? 'Semua kendaraan' : j}</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="f-merk">Merk</label>
        <select id="f-merk" name="merk" data-change="vehicleSync">${merkOptions(c.jenis, c.merk)}</select>
        <input class="veh-lain" name="merk_lain" maxlength="60" placeholder="Tulis merk kendaraan" hidden>
      </div>
      <div class="filter-field">
        <label for="f-tipe">Tipe</label>
        <select id="f-tipe" name="tipe" data-change="vehicleSync">${tipeOptions(c.jenis, c.merk, c.tipe)}</select>
        <input class="veh-lain" name="tipe_lain" maxlength="60" placeholder="Tulis tipe kendaraan" hidden>
      </div>
      <div class="filter-field">
        <label for="f-nopol">Plat nomor</label>
        <input id="f-nopol" name="nopol" value="${c.nopol}" maxlength="12" placeholder="D 1234 AB">
      </div>
      <div class="filter-field">
        <label for="f-keluhan">Keluhan utama</label>
        <input id="f-keluhan" name="keluhan" value="${c.keluhan}" maxlength="120" placeholder="mis. mesin kasar, rem blong">
      </div>
      <div class="filter-field">
        <label for="f-radius">Radius pencarian</label>
        <select id="f-radius" name="radius" data-change="cariRadius">
          ${[5, 10, 25].map((r) => html`<option value="${r}" ${Number(c.radius) === r ? raw('selected') : ''}>${r} km</option>`)}
        </select>
      </div>
      <button class="btn primary" type="submit">${icon('search', 17)} Cari Bengkel</button>
      <p class="formnote">${icon('pin', 13)} ${state.loc.label} · <button class="linkbtn" type="button" data-action="cariUseLocation" style="padding:0;color:inherit">Gunakan lokasi saya</button></p>
    </form>

    <div class="search-layout">
      <section class="results" aria-label="Hasil pencarian bengkel">
        <div class="results-head">
          <div>
            <h2>Hasil Pencarian Bengkel</h2>
            <p>Ditemukan ${list.length} bengkel dalam radius ${c.radius} km dari lokasi Anda.</p>
          </div>
          <label class="results-sort">Urutkan
            <select data-change="cariSort" aria-label="Urutkan hasil">
              <option value="dekat" ${c.sort === 'dekat' ? raw('selected') : ''}>Terdekat</option>
              <option value="rating" ${c.sort === 'rating' ? raw('selected') : ''}>Rating tertinggi</option>
            </select>
          </label>
        </div>
        ${list.length
          ? html`<div class="result-list">${list.map((b, i) => resultCard(b, i, i === 0))}</div>`
          : emptyState('search', 'Belum ada bengkel ditemukan', `Tidak ada bengkel ${c.jenis === 'Semua' ? '' : c.jenis.toLowerCase() + ' '}dalam radius ${c.radius} km. Coba perbesar radius pencarian.`)}
      </section>
      <aside class="mapcard" aria-label="Peta bengkel">
        <div class="map-wrap">
          <div id="searchmap" class="map" role="region" aria-label="Peta bengkel di sekitar Anda"></div>
          ${list[0] ? html`
            <div class="map-detail">
              ${photo(garagePhoto(list[0].id), list[0].nama, 'thumb')}
              <div class="md-main">
                <h3>${list[0].nama}</h3>
                <p class="result-meta"><span class="rating"><span class="stars">${stars(list[0].rating)}</span> ${list[0].rating ?? '—'} <span class="muted">(${list[0].jml_rating} ulasan)</span></span></p>
                <p class="addr">${icon('pin', 12)} ${list[0].alamat}</p>
                <p class="addr">${icon('clock', 12)} ${list[0].jam_operasional}</p>
              </div>
              <div class="md-actions">
                <button class="btn ghost" data-action="lihatHasil">Lihat Detail</button>
                <button class="btn primary" data-action="pilihBengkel" data-id="${list[0].id}">Pilih Bengkel ${icon('chevron', 13)}</button>
              </div>
            </div>` : ''}
        </div>
        <div class="map-legend">
          <span><i class="legend-dot you"></i>Lokasi Anda</span>
          <span><i class="legend-dot shop"></i>Bengkel</span>
          <span>Radius ${c.radius} km</span>
        </div>
      </aside>
    </div>`;
}

// Nama rute lama tetap berfungsi.
export const partner = cari;

export function kontak() {
  return html`
    <div class="pagehead">
      <div>
        <h1>Kontak</h1>
        <p class="muted">Ada pertanyaan, kendala, atau ingin bekerja sama? Tim BengkelKu siap membantu.</p>
      </div>
    </div>
    <div class="contact-grid">
      <div>
        <div class="contact-cards">
          ${KONTAK.map((k) => html`
            <div class="contact-card">
              <div class="ci" aria-hidden="true">${icon(k.icon, 20)}</div>
              <b>${k.label}</b>
              <span>${k.href ? html`<a href="${k.href}">${k.value}</a>` : k.value}</span>
            </div>`)}
        </div>
        <div class="panel">
          <h2>Butuh bantuan cepat?</h2>
          <p class="muted">Untuk pertanyaan tentang booking tertentu, sertakan ID booking atau email akun Anda agar kami bisa menelusuri lebih cepat.</p>
          <p class="muted">Pesan di luar jam operasional akan dibalas pada hari kerja berikutnya.</p>
        </div>
      </div>
      <form class="panel" data-submit="kirimKontak">
        <h2>Kirim pesan</h2>
        <p class="muted">Isi formulir di bawah dan tim kami akan membalas melalui email.</p>
        <label for="k-nama">Nama</label>
        <input id="k-nama" name="nama" required maxlength="100" autocomplete="name">
        <label for="k-email">Email</label>
        <input id="k-email" name="email" type="email" required maxlength="150" autocomplete="email">
        <label for="k-topik">Topik</label>
        <select id="k-topik" name="topik">${TOPIK.map((t) => html`<option>${t}</option>`)}</select>
        <label for="k-pesan">Pesan</label>
        <textarea id="k-pesan" name="pesan" rows="6" required minlength="10" maxlength="1000" placeholder="Tuliskan pertanyaan atau kendala Anda (minimal 10 karakter)"></textarea>
        <button class="primary" type="submit">Kirim pesan</button>
      </form>
    </div>
    <section class="faq">
      <h2>Pertanyaan yang sering diajukan</h2>
      ${FAQ.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}
    </section>`;
}

// ---- Aksi halaman publik ----
export const views = { beranda, cari, partner, kontak };

actions.scrollSection = (el) => {
  const id = el.dataset.target;
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else { pendingSection = id; location.hash = '#/beranda'; }
};

actions.lihatHasil = () => {
  const el = document.querySelector('.result-list .result-card') || document.querySelector('.result-card');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

actions.cariJenis = (el) => { state.cariPub.jenis = el.value; state.cariPub.merk = ''; state.cariPub.tipe = ''; ctx.refresh(); };
actions.cariRadius = (el) => { state.cariPub.radius = Number(el.value); ctx.refresh(); };
actions.cariSort = (el) => { state.cariPub.sort = el.value; ctx.refresh(); };

actions.cariSearch = (form) => {
  const d = formData(form);
  const v = readVehicle(d, { nopolKey: 'nopol' });
  Object.assign(state.cariPub, {
    jenis: d.jenis || 'Semua',
    merk: v.merk,
    tipe: v.tipe || '',
    nopol: v.no_polisi,
    keluhan: (d.keluhan || '').trim(),
    radius: Number(d.radius) || 10,
  });
  ctx.refresh();
};

actions.cariUseLocation = async () => {
  try {
    const p = await getPosition();
    state.loc = { ...p, label: 'Lokasi Anda saat ini (GPS)', real: true };
    toast('Lokasi terdeteksi');
    ctx.refresh();
  } catch (e) {
    toast(e.message, 'error');
  }
};

actions.pilihBengkel = () => {
  const u = state.user;
  if (!u) {
    toast('Masuk dulu untuk booking servis di bengkel ini.');
    location.hash = '#/login';
    return;
  }
  if (u.role !== 'customer') {
    toast('Booking service hanya tersedia untuk akun customer.', 'error');
    return;
  }
  const c = state.cariPub;
  state.cari = {
    jenis: c.jenis === 'Semua' ? 'Motor' : c.jenis,
    keluhan: c.keluhan,
    id_kendaraan: '',
    k_merk: c.merk,
    k_tipe: c.tipe,
    k_nopol: c.nopol,
    k_tahun: '',
  };
  location.hash = '#/customer/cari';
};

actions.kirimKontak = async (form) => {
  const d = formData(form);
  const r = await post('/public/kontak', { nama: d.nama, email: d.email, topik: d.topik, pesan: d.pesan });
  form.reset();
  toast(r.message || 'Pesan terkirim');
};
