import { api, post } from './api.js';
import { state, DEFAULT_LOC, DEFAULT_CARI, DEFAULT_CARI_PUB } from './state.js';
import { html, toHtml, actions, ctx, toast, skeleton, initTheme, toggleTheme, confirmDialog } from './ui.js';
import { icon } from './icons.js';
import { NAV, roleHeader } from './shell.js';
import * as auth from './auth-views.js';
import { views as customer } from './customer.js';
import { views as mitra } from './mitra.js';
import { views as mekanik } from './mekanik.js';
import { views as admin } from './admin.js';
import { notifikasi, akun } from './shared.js';
import { views as publicViews, publicShell } from './public-views.js';
import { initAsisten, resetAsisten } from './asisten.js';

initTheme();

// Halaman Notifikasi & Akun dimiliki semua peran; Customer punya versi Akun sendiri (dengan daftar kendaraan).
const VIEWS = {
  customer: { notifikasi, akun, ...customer },
  mitra: { notifikasi, akun, ...mitra },
  mekanik: { notifikasi, akun, ...mekanik },
  admin: { notifikasi, akun, ...admin },
};
const app = document.getElementById('app');
const setApp = (content) => { app.innerHTML = toHtml(content); };
const roleShell = (content, page) => html`${roleHeader(page)}<main id="konten" tabindex="-1">${content}</main>`;

let routing = 0;
let currentPage = null; // halaman yang sedang tampil (untuk fokus & reset gulir hanya saat berpindah)

const PUBLIC_PAGES = Object.keys(publicViews);

async function renderPublic(page, token, param) {
  try {
    ctx.after = [];
    if (page !== currentPage) setApp(publicShell(skeleton(), page));
    const content = await publicViews[page](param);
    if (token !== routing) return;
    const changed = page !== currentPage;
    currentPage = page;
    setApp(publicShell(content, page));
    if (changed) {
      window.scrollTo(0, 0);
      const h = app.querySelector('h1');
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
    ctx.after.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  } catch (err) {
    if (token !== routing) return;
    setApp(publicShell(html`<div class="alert err">Gagal memuat halaman: ${err.message}</div>`, page));
  }
}

async function route() {
  const token = ++routing; // abaikan hasil render lama jika pengguna berpindah halaman
  const [rawFirst, second, third] = location.hash.replace(/^#\/?/, '').split('/');
  const first = rawFirst || 'beranda';

  // Selalu ambil profil terbaru (peran & status bengkel) dari server.
  try { state.user = (await api('/auth/me')).user; } catch { state.user = null; }

  if (!state.user) {
    resetAsisten();
    if (PUBLIC_PAGES.includes(first)) { return renderPublic(first, token, third); }
    currentPage = null;
    if (!['login', 'register', 'lupa', 'reset'].includes(first)) { location.hash = '#/beranda'; return; }
    if (!('demoLoaded' in state)) { try { state.cfg = await api('/config'); } catch { /* abaikan */ } state.demoLoaded = true; }
    ctx.after = [];
    setApp(first === 'register' ? auth.register(second) : first === 'lupa' ? auth.lupa() : first === 'reset' ? auth.reset(second) : auth.login(second));
    ctx.after.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    return;
  }

  // Pengguna yang sudah login: hash kosong diarahkan ke dashboard perannya, halaman publik tetap bisa dibuka.
  if (rawFirst === '') { location.hash = `#/${state.user.role}/${NAV[state.user.role][0][0]}`; return; }
  if (PUBLIC_PAGES.includes(rawFirst)) { return renderPublic(rawFirst, token, third); }

  const role = state.user.role;
  const pages = VIEWS[role];
  if (first !== role || !pages[second]) { location.hash = `#/${role}/${NAV[role][0][0]}`; return; }

  const key = third ? `${second}/${third}` : second;
  try {
    ctx.after = [];
    if (key !== currentPage) {
      setApp(roleShell(skeleton(), second)); // skeleton saat halaman sedang diambil
    }
    const content = await pages[second](third);
    if (token !== routing) return;
    const changed = key !== currentPage;
    currentPage = key;
    setApp(roleShell(content, second));
    if (changed) {
      window.scrollTo(0, 0);
      const h = app.querySelector('h1'); // arahkan fokus ke judul demi pembaca layar
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
    ctx.after.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); // mis. inisialisasi peta setelah elemen ada di halaman
    refreshBell();
    initAsisten();
  } catch (err) {
    if (token !== routing) return;
    if (err.status === 401) { location.hash = '#/login'; return; }
    setApp(roleShell(html`<div class="alert err">Gagal memuat halaman: ${err.message}</div>`, second));
  }
}
// Angka notifikasi belum dibaca pada ikon lonceng.
async function refreshBell() {
  if (!state.user) return;
  try {
    const { unread } = await api('/notifikasi/jumlah');
    const el = document.getElementById('bellcount');
    if (el) { el.textContent = unread > 99 ? '99+' : String(unread); el.hidden = unread === 0; }
  } catch { /* abaikan */ }
}
setInterval(refreshBell, 30000);

// Render ulang halaman aktif tanpa menggulung ke atas (dipakai setelah aksi).
ctx.refresh = async () => {
  const y = window.scrollY;
  await route();
  window.scrollTo(0, y);
};

// Konfirmasi dulu sebelum keluar, seperti dialog pada referensi desain.
actions.logout = async () => {
  const ok = await confirmDialog('Anda akan keluar dari akun dan kembali ke halaman masuk.', {
    title: 'Keluar dari akun?', confirmLabel: 'Ya, keluar', cancelLabel: 'Batal', icon: icon('logout', 22),
  });
  if (!ok) return;
  await post('/auth/logout');
  state.user = null;
  currentPage = null;
  resetAsisten();
  state.cart = []; localStorage.removeItem('bk_cart');
  // Data pilihan pengguna sebelumnya tidak boleh terbawa ke pengguna berikutnya di browser yang sama.
  Object.assign(state, { loc: { ...DEFAULT_LOC }, radius: 10, marketQ: '', marketKat: '', edit: null, kendaraan: [], cariPub: { ...DEFAULT_CARI_PUB }, cari: { ...DEFAULT_CARI } });
  location.hash = '#/login';
  route();
};

// Lompat ke konten (skip link) tanpa mengubah URL.
actions.skipContent = () => {
  const m = document.getElementById('konten');
  if (m) { m.focus({ preventScroll: true }); m.scrollIntoView({ block: 'start' }); }
};
// Ganti tema tanpa memuat ulang halaman.
actions.toggleTheme = (el) => { el.innerHTML = toHtml(icon(toggleTheme() === 'dark' ? 'sun' : 'moon', 18)); };

async function run(fn, el, e, btn) {
  if (!fn) return;
  if (btn) btn.disabled = true;
  try { await fn(el, e); }
  catch (err) {
    if (err.status === 401 && state.user) { state.user = null; location.hash = '#/login'; }
    toast(err.message || 'Terjadi kesalahan', 'error');
  } finally { if (btn && btn.isConnected) btn.disabled = false; }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && !el.disabled) { e.preventDefault(); run(actions[el.dataset.action], el, e, el); }
});
// Menu akun (details) ditutup saat klik di luar atau menekan Escape.
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.umenu[open]').forEach((d) => {
    if (!d.contains(e.target)) d.open = false;
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  document.querySelectorAll('details.umenu[open]').forEach((d) => { d.open = false; });
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  run(actions[f.dataset.submit], f, e, f.querySelector('button[type=submit]'));
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) run(actions[el.dataset.change], el, e);
});
// Foto stok yang gagal dimuat dihapus agar fallback gradien CSS terlihat.
document.addEventListener('error', (e) => {
  if (e.target instanceof HTMLImageElement && e.target.closest('.photo')) e.target.remove();
}, true);

window.addEventListener('hashchange', route);
route();
