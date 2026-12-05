import { post } from './api.js';
import { pickerMap } from './map.js';
import { state } from './state.js';
import { html, raw, toHtml, actions, toast, formData, getPosition, ctx } from './ui.js';
import { icon } from './icons.js';
import { publicHeader } from './shell.js';

const ROLES = [
  ['customer', 'Customer', 'Cari bengkel, booking servis & beli sparepart'],
  ['mitra', 'Mitra Bengkel', 'Kelola bengkel, mekanik & sparepart'],
  ['mekanik', 'Mekanik', 'Kerjakan servis yang ditugaskan'],
  ['admin', 'Admin Platform', 'Kelola seluruh mitra & marketplace'],
];
const REGISTERABLE = ['customer', 'mitra'];
const DEMO_PASSWORD = 'password123';
// Email akun demo. Passwordnya tidak ditulis di sini: admin memakai ADMIN_PASSWORD dari .env,
// jadi nilainya diambil dari /api/config saat mode demo aktif.
const DEMO_EMAILS = [
  ['Customer', 'budi@example.com', 'customer'],
  ['Mitra Bengkel', 'mitra1@example.com', 'mitra'],
  ['Mekanik', 'rudi@bengkelku.id', 'mekanik'],
  ['Admin Platform', 'admin@bengkelku.id', 'admin'],
];

function demoRows(role) {
  const fromServer = (state.cfg?.demoAccounts || []);
  return DEMO_EMAILS
    .filter(([, , r]) => r === role)
    .map(([label, email, r]) => {
      const server = fromServer.find((a) => a.role === r);
      const pass = server ? server.password : DEMO_PASSWORD;
      return { label, email: server ? server.email : email, pass };
    });
}

// Referensi: halaman auth memakai header publik, lalu kartu formulir di tengah.
const authShell = (content) => html`${publicHeader('')}<main id="konten" class="auth-main" tabindex="-1">${content}</main>`;

const roleCards = (selected, only) => html`
  <div class="roles" role="radiogroup" aria-label="Pilih peran">
    ${ROLES.filter(([k]) => !only || only.includes(k)).map(([k, l, d]) => html`
      <label class="role"><input type="radio" name="role" value="${k}" ${selected === k ? raw('checked') : ''} data-change="roleChange"><b>${l}</b><span>${d}</span></label>`)}
  </div>`;

function loginHint(role) {
  if (role === 'mekanik') return 'Akun mekanik dibuat oleh pemilik bengkel tempat Anda bekerja. Hubungi bengkel Anda jika belum punya akun.';
  if (role === 'admin') return 'Akun Admin Platform dibuat oleh pengembang sistem dan tidak tersedia untuk pendaftaran.';
  return '';
}

// Tab Masuk / Daftar seperti pada referensi: keduanya halaman terpisah, tab menandai yang aktif.
function authTabs(active, role) {
  return html`<div class="auth-tabs" role="tablist">
    <a class="auth-tab${active === 'login' ? ' active' : ''}" role="tab" aria-selected="${active === 'login'}" href="#/login/${role}">${icon('user', 17)} Masuk</a>
    ${REGISTERABLE.includes(role)
      ? html`<a class="auth-tab${active === 'register' ? ' active' : ''}" role="tab" aria-selected="${active === 'register'}" href="#/register/${role}">${icon('userplus', 17)} Daftar</a>`
      : html`<span class="auth-tab disabled" aria-disabled="true">${icon('userplus', 17)} Daftar</span>`}
  </div>`;
}

function demoBox(role) {
  if (!state.cfg?.demo) return '';
  const rows = demoRows(role);
  if (!rows.length) return '';
  return html`<details class="demo"><summary>Akun demo (klik untuk mengisi otomatis)</summary>
    <table><tbody>${rows.map((r) => html`<tr><td>${r.label}</td><td><button type="button" data-action="fillDemo" data-email="${r.email}" data-pass="${r.pass}">${r.email}</button></td></tr>`)}</tbody></table>
    <p class="muted">Password: ${rows[0].pass}</p>
  </details>`;
}

export function login(role = 'customer') {
  const current = ROLES.some(([k]) => k === role) ? role : 'customer';
  const others = ROLES.filter(([k]) => k !== current);
  const hint = loginHint(current);
  return authShell(html`<div class="auth-box">
      <h2>Selamat datang di MachineCare</h2>
      <p class="auth-sub">Masuk atau buat akun untuk mulai service kendaraan Anda.</p>
      ${authTabs('login', current)}
      <form data-submit="login" novalidate>
        <input type="hidden" name="role" value="${current}">
        ${hint ? html`<p class="hint">${hint}</p>` : ''}
        <label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" placeholder="Masukan email anda" required>
        <label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" placeholder="Masukan kata sandi anda" required>
        <p class="forgot"><a href="#/lupa">Lupa password?</a></p>
        <button class="primary block" type="submit">${icon('login', 18)} Masuk ke akun Anda</button>
      </form>
      <p class="switch">Belum punya akun? <a href="#/register/${REGISTERABLE.includes(current) ? current : 'customer'}">Daftar</a></p>
      <p class="switch role-switch">Masuk sebagai ${others.map(([k, l], i) => html`${i ? ' · ' : ''}<a href="#/login/${k}">${l}</a>`)}</p>
      ${demoBox(current)}
    </div>`);
}

export function register(role = 'customer') {
  const current = REGISTERABLE.includes(role) ? role : 'customer';
  if (current === 'mitra') ctx.after.push(initRegisterMap);
  return authShell(html`<div class="auth-box">
      <h2>Buat akun MachineCare</h2>
      <p class="auth-sub">Pendaftaran tersedia untuk Customer dan Mitra Bengkel. Akun mekanik dibuat oleh bengkel.</p>
      ${authTabs('register', current)}
      <form data-submit="register" novalidate>
        ${roleCards(current, REGISTERABLE)}
        <div class="grid2">
          <div><label for="nama">Nama lengkap</label><input id="nama" name="nama" required maxlength="100" autocomplete="name" placeholder="Nama sesuai identitas"></div>
          <div><label for="no_hp">No. HP</label><input id="no_hp" name="no_hp" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="08xxxxxxxxxx"></div>
        </div>
        <label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="username" placeholder="nama@email.com">
        <label for="password">Password (min. 8 karakter)</label><input id="password" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="Minimal 8 karakter">
        <div id="mitraFields" ${current === 'mitra' ? '' : raw('hidden')}>
          <p class="hint">Bengkel Anda berstatus <b>Menunggu Persetujuan</b> sampai diverifikasi Admin Platform, baru kemudian muncul di pencarian customer.</p>
          <label for="bnama">Nama bengkel</label><input id="bnama" name="bnama" maxlength="100">
          <label for="balamat">Alamat bengkel</label><input id="balamat" name="balamat" maxlength="250">
          <label for="bjenis">Melayani kendaraan</label>
          <select id="bjenis" name="bjenis"><option>Motor & Mobil</option><option>Motor</option><option>Mobil</option></select>
          <label>Lokasi bengkel di peta</label>
          <div id="regmap" class="map small" role="region" aria-label="Pilih lokasi bengkel di peta"></div>
          <p class="muted" style="margin:-6px 0 12px">Klik peta atau seret penanda untuk menentukan lokasi bengkel.</p>
          <div class="grid2">
            <div><label for="blat">Latitude</label><input id="blat" name="blat" inputmode="decimal" placeholder="-6.9175"></div>
            <div><label for="blng">Longitude</label><input id="blng" name="blng" inputmode="decimal" placeholder="107.6191"></div>
          </div>
          <button class="ghost" type="button" data-action="fillBengkelLoc" style="margin-bottom:14px">${icon('pin', 16)} Isi dari lokasi saya saat ini</button>
        </div>
        <button class="primary block" type="submit">${icon('userplus', 18)} Buat akun</button>
      </form>
      <p class="switch">Sudah punya akun? <a id="loginLink" href="#/login/${current}">Masuk</a></p>
    </div>`);
}

actions.roleChange = (el) => {
  const role = el.value;
  const hint = document.getElementById('roleHint');
  if (hint) { hint.textContent = loginHint(role); hint.hidden = !loginHint(role); }
  const reg = document.getElementById('regLink');
  if (reg) reg.hidden = !REGISTERABLE.includes(role);
  const ll = document.getElementById('loginLink');
  if (ll) ll.href = `#/login/${role}`;
  const mf = document.getElementById('mitraFields');
  if (mf) mf.hidden = role !== 'mitra';
  if (role === 'mitra') initRegisterMap();
};
function initRegisterMap() {
  pickerMap(document.getElementById('regmap'), document.getElementById('blat'), document.getElementById('blng'));
  setTimeout(() => window.dispatchEvent(new Event('resize')), 100); // peta di dalam blok yang baru ditampilkan perlu menghitung ulang ukurannya
}

actions.fillDemo = (el) => {
  const f = document.querySelector('form[data-submit="login"]');
  if (!f) return;
  f.email.value = el.dataset.email;
  f.password.value = el.dataset.pass;
};

actions.fillBengkelLoc = async () => {
  const p = await getPosition();
  const la = document.getElementById('blat'), ln = document.getElementById('blng');
  la.value = p.lat.toFixed(6); ln.value = p.lng.toFixed(6);
  la.dispatchEvent(new Event('change')); // memindahkan penanda di peta
  toast('Koordinat diisi dari lokasi Anda');
};

actions.login = async (form) => {
  const d = formData(form);
  if (!d.email || !d.password) throw new Error('Email dan password wajib diisi');
  await post('/auth/login', { email: d.email, password: d.password, role: d.role });
  state.user = null; // dimuat ulang dari /auth/me
  location.hash = '#/';
  ctx.refresh();
};

actions.register = async (form) => {
  const d = formData(form);
  const base = { nama: d.nama, email: d.email, password: d.password, no_hp: d.no_hp || undefined };
  if (d.role === 'mitra') {
    await post('/auth/register/mitra', { ...base, bengkel: { nama: d.bnama, alamat: d.balamat, jenis: d.bjenis, lat: d.blat, lng: d.blng } });
    toast('Pendaftaran berhasil. Bengkel Anda menunggu persetujuan admin.');
  } else {
    await post('/auth/register/customer', base);
    toast('Pendaftaran berhasil. Selamat datang di BengkelKu!');
  }
  state.user = null;
  location.hash = '#/';
  ctx.refresh();
};

// ---- Lupa & reset password ----
export function lupa() {
  return authShell(html`<div class="auth-box">
      <h2>Lupa password</h2>
      <p class="auth-sub">Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur ulang password, berlaku 30 menit.</p>
      <form data-submit="forgot" novalidate>
        <label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="username" placeholder="nama@email.com">
        <button class="primary block" type="submit">Kirim tautan reset</button>
      </form>
      <div id="devbox" class="hint" style="margin-top:16px" hidden></div>
      <p class="switch"><a href="#/login">Kembali ke login</a></p>
    </div>`);
}
export function reset(token) {
  return authShell(html`<div class="auth-box">
      <h2>Atur ulang password</h2>
      <p class="auth-sub">Buat password baru untuk akun Anda.</p>
      <form data-submit="resetPassword" data-token="${token || ''}" novalidate>
        <label for="np1">Password baru (min. 8 karakter)</label><input id="np1" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="Minimal 8 karakter">
        <label for="np2">Ulangi password baru</label><input id="np2" name="ulangi" type="password" required minlength="8" autocomplete="new-password" placeholder="Ulangi password baru">
        <button class="primary block" type="submit">Simpan password baru</button>
      </form>
      <p class="switch"><a href="#/lupa">Minta tautan baru</a> · <a href="#/login">Login</a></p>
    </div>`);
}
actions.forgot = async (form) => {
  const d = formData(form);
  if (!d.email) throw new Error('Email wajib diisi');
  const r = await post('/auth/lupa-password', { email: d.email });
  toast(r.message);
  const box = document.getElementById('devbox');
  if (r.dev_token && box) {
    box.hidden = false;
    box.innerHTML = toHtml(html`<b>Mode demo:</b> email tidak dikirim karena SMTP belum diatur. Gunakan tautan ini: <a href="#/reset/${r.dev_token}">Atur ulang password sekarang</a>`);
  }
};
actions.resetPassword = async (form) => {
  const d = formData(form);
  if (d.password !== d.ulangi) throw new Error('Konfirmasi password tidak sama');
  await post('/auth/reset-password', { token: form.dataset.token, password: d.password });
  toast('Password berhasil diubah. Silakan login dengan password baru.');
  location.hash = '#/login';
};
