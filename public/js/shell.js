// Kerangka halaman bersama: header publik, header dashboard, footer, dan judul halaman.
import { state } from './state.js';
import { html, currentTheme } from './ui.js';
import { icon } from './icons.js';

export const NAV = {
  customer: [['cari', 'Cari Bengkel'], ['marketplace', 'Marketplace'], ['riwayat', 'Cek Status']],
  mitra: [['ringkasan', 'Ringkasan'], ['booking', 'Booking'], ['pesanan', 'Pesanan'], ['mekanik', 'Mekanik'], ['sparepart', 'Sparepart'], ['layanan', 'Layanan'], ['keuangan', 'Keuangan'], ['profil', 'Profil']],
  mekanik: [['tugas', 'Tugas Saya']],
  admin: [['ringkasan', 'Ringkasan'], ['bengkel', 'Mitra Bengkel'], ['transaksi', 'Transaksi'], ['moderasi', 'Moderasi'], ['pengguna', 'Pengguna']],
};

const home = (u) => `#/${u ? u.role : 'beranda'}`;
const statusHref = (u) => (u ? (u.role === 'customer' ? '#/customer/riwayat' : home(u)) : '#/login');
const initial = (nama) => (String(nama || '?').trim()[0] || '?').toUpperCase();

function brand(href, tagline = '') {
  return html`<a class="brand" href="${href}" aria-label="MachineCare">
    <img class="brand-logo" src="/img/machinecare-logo.png" alt="MachineCare" width="190" height="51" decoding="async">
    ${tagline ? html`<span class="brand-divider" aria-hidden="true"></span><span class="brand-tag">${tagline}</span>` : ''}
  </a>`;
}

function themeButton(dark) {
  return html`<button class="iconbtn" data-action="toggleTheme" aria-label="Ganti tema terang/gelap" title="Ganti tema">${icon(dark ? 'sun' : 'moon', 18)}</button>`;
}

function bellButton(u, page) {
  const href = u ? `#/${u.role}/notifikasi` : '#/login';
  return html`<a class="iconbtn bell" href="${href}" aria-label="Notifikasi" title="Notifikasi" ${u && page === 'notifikasi' ? html`aria-current="page"` : ''}>
    ${icon('bell', 18)}<span class="count" id="bellcount" hidden></span>
  </a>`;
}

// Menu akun di header: Profil, Pengaturan (halaman Akun Saya), dan Log Out.
// `details/summary` dipakai supaya menu bisa dibuka-tutup tanpa JS dan tetap fokus-able.
function accountMenu(u) {
  return html`<details class="umenu">
    <summary class="umenu-btn" aria-label="Menu akun ${u.nama}">
      <span class="avatar">${initial(u.nama)}</span>
      <span class="umenu-name">${u.nama.split(' ')[0]}</span>
      ${icon('chevdown', 15)}
    </summary>
    <div class="umenu-panel">
      <a class="umenu-item" href="#/${u.role}/akun">${icon('user', 17)} Profil</a>
      <a class="umenu-item" href="#/${u.role}/akun">${icon('settings', 17)} Pengaturan</a>
      <button class="umenu-item danger" type="button" data-action="logout">${icon('logout', 17)} Log Out</button>
    </div>
  </details>`;
}

function navLinks(items, page) {
  return items.map(([k, l]) => html`<a href="${k}" ${k.endsWith(page) ? html`class="active" aria-current="page"` : ''}>${l}</a>`);
}

export function publicHeader(page) {
  const u = state.user;
  const dark = currentTheme() === 'dark';
  return html`
    <a class="skip" href="#konten" data-action="skipContent">Lewati ke konten</a>
    <header class="topbar">
      <div class="topbar-inner">
        ${brand(u ? home(u) : '#/beranda', 'Automotive Service Hub')}
        <nav class="nav" aria-label="Menu utama">
          <a href="#/beranda" ${page === 'beranda' ? html`class="active" aria-current="page"` : ''}>Beranda</a>
          <a href="#/cari" ${page === 'cari' || page === 'partner' ? html`class="active" aria-current="page"` : ''}>Cari Bengkel</a>
          <a href="#/beranda" data-action="scrollSection" data-target="cara-kerja">Cara Kerja</a>
          <a href="${statusHref(u)}">Cek Status</a>
          <a href="#/kontak" ${page === 'kontak' ? html`class="active" aria-current="page"` : ''}>Kontak</a>
        </nav>
        <div class="userbox">
          ${themeButton(dark)}
          ${bellButton(u, page)}
          ${u
            ? accountMenu(u)
            : html`<a class="pub-btn ghost" href="#/login">${icon('user', 16)} Masuk</a>
                   <a class="pub-btn primary" href="#/register">Daftar</a>`}
        </div>
      </div>
    </header>`;
}

export function roleHeader(page) {
  const u = state.user;
  const dark = currentTheme() === 'dark';
  const items = NAV[u.role].map(([k, l]) => [`#/${u.role}/${k}`, l]);
  return html`
    <a class="skip" href="#konten" data-action="skipContent">Lewati ke konten</a>
    <header class="topbar">
      <div class="topbar-inner">
        ${brand(`#/${u.role}/${NAV[u.role][0][0]}`, 'Automotive Service Hub')}
        <nav class="nav" aria-label="Menu utama">${navLinks(items, page)}</nav>
        <div class="userbox">
          ${themeButton(dark)}
          ${bellButton(u, page)}
          ${accountMenu(u)}
        </div>
      </div>
    </header>`;
}

export function siteFooter() {
  return html`
    <footer class="site-footer">
      <div class="foot-brand">${brand('#/beranda')}<p>Marketplace bengkel motor &amp; mobil — booking servis, pantau progres, beli sparepart.</p></div>
      <nav class="footlinks" aria-label="Tautan footer">
        <a href="#/beranda">Beranda</a><a href="#/cari">Cari Bengkel</a><a href="#/kontak">Kontak</a><a href="#/login">Masuk</a>
      </nav>
      <p class="foot-note">© ${new Date().getFullYear()} BengkelKu. Foto: Pexels. Data peta: © kontributor OpenStreetMap.</p>
    </footer>`;
}

export function pageHead(title, sub = '', right = '') {
  return html`<div class="pagehead"><div><h1>${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : ''}</div>${right}</div>`;
}
