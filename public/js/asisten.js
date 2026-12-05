// Widget asisten AI. Hidup di luar #app (dipasang sekali ke <body>) supaya
// percakapan tidak hilang saat halaman dashboard berganti.
// API key tidak pernah ada di sini: semua panggilan lewat /api/asisten/chat.
import { api, post } from './api.js';
import { state } from './state.js';
import { icon } from './icons.js';

const SARAN = [
  'Bengkel mana yang cocok untuk rem bunyi?',
  'Bagaimana cara booking service?',
  'Kenapa booking saya belum diterima?',
];

let riwayat = [];        // [{ role, isi }]
let terbuka = false;
let sibuk = false;
let terpasang = false;
let akar = null;

function el(tag, cls, teks) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (teks != null) n.textContent = teks;
  return n;
}

// Isi pesan di-escape; hanya penanda sederhana yang diubah jadi elemen.
function isiPesan(teks) {
  const box = el('div', 'ai-text');
  const bagian = String(teks).split(/\n{2,}/);
  bagian.forEach((blok) => {
    const p = el('p');
    blok.split('\n').forEach((baris, i) => {
      if (i) p.appendChild(el('br'));
      // **tebal** dan `kode` — cukup untuk jawaban asisten.
      baris.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).forEach((potong) => {
        if (/^\*\*[^*]+\*\*$/.test(potong)) p.appendChild(el('strong', null, potong.slice(2, -2)));
        else if (/^`[^`]+`$/.test(potong)) p.appendChild(el('code', null, potong.slice(1, -1)));
        else if (potong) p.appendChild(document.createTextNode(potong));
      });
    });
    box.appendChild(p);
  });
  return box;
}

function gelembung(role, teks) {
  const row = el('div', `ai-msg ${role}`);
  if (role === 'assistant') {
    const av = el('span', 'ai-avatar');
    av.innerHTML = icon('wrench', 14).__raw;
    row.appendChild(av);
  }
  const bubble = el('div', 'ai-bubble');
  bubble.appendChild(isiPesan(teks));
  row.appendChild(bubble);
  return row;
}

function scrollBawah() {
  const body = akar.querySelector('.ai-body');
  body.scrollTop = body.scrollHeight;
}

function tambahPesan(role, teks) {
  akar.querySelector('.ai-body').appendChild(gelembung(role, teks));
  scrollBawah();
}

function tampilkanSibuk(on) {
  sibuk = on;
  const ind = akar.querySelector('.ai-typing');
  ind.hidden = !on;
  akar.querySelector('.ai-send').disabled = on;
  if (on) scrollBawah();
}

function pasang() {
  if (terpasang) return;
  terpasang = true;

  akar = el('div', 'ai-root');
  akar.innerHTML = `
    <button class="ai-fab" type="button" aria-label="Buka asisten BengkelKu" aria-expanded="false">
      ${icon('wrench', 20).__raw}
      <span class="ai-fab-label">Tanya asisten</span>
    </button>
    <section class="ai-panel" role="dialog" aria-modal="false" aria-label="Asisten BengkelKu" hidden>
      <header class="ai-head">
        <div class="ai-id">
          <span class="ai-avatar">${icon('wrench', 14).__raw}</span>
          <div><b>Asisten BengkelKu</b><span>Pemandu memilih bengkel</span></div>
        </div>
        <button class="ai-close" type="button" aria-label="Tutup asisten">${icon('chevron', 18).__raw}</button>
      </header>
      <div class="ai-body" aria-live="polite"></div>
      <div class="ai-typing" hidden><span></span><span></span><span></span></div>
      <form class="ai-form">
        <input class="ai-input" name="pesan" maxlength="600" autocomplete="off" placeholder="Tulis pertanyaan…" aria-label="Pesan untuk asisten">
        <button class="ai-send" type="submit" aria-label="Kirim">${icon('send', 17).__raw}</button>
      </form>
    </section>`;
  document.body.appendChild(akar);

  akar.querySelector('.ai-fab').addEventListener('click', () => bukaTutup(!terbuka));
  akar.querySelector('.ai-close').addEventListener('click', () => bukaTutup(false));
  akar.querySelector('.ai-form').addEventListener('submit', kirim);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && terbuka) bukaTutup(false);
  });

  // Sapaan awal: dua kalimat, menyebut apa yang bisa dilakukan.
  tampilkanSapaan();
}

function tampilkanSapaan() {
  const body = akar.querySelector('.ai-body');
  body.innerHTML = '';
  const row = gelembung('assistant', 'Halo. Saya bisa membantu memilih bengkel sesuai keluhan, menjelaskan alur booking, dan mengecek status service Anda.');
  body.appendChild(row);

  const chipWrap = el('div', 'ai-chips');
  SARAN.forEach((s) => {
    const b = el('button', 'ai-chip', s);
    b.type = 'button';
    b.addEventListener('click', () => kirimTeks(s));
    chipWrap.appendChild(b);
  });
  body.appendChild(chipWrap);
  riwayat = [];
}

function bukaTutup(next) {
  terbuka = next;
  akar.querySelector('.ai-panel').hidden = !next;
  akar.classList.toggle('open', next);
  const fab = akar.querySelector('.ai-fab');
  fab.setAttribute('aria-expanded', String(next));
  if (next) {
    akar.querySelector('.ai-input').focus();
    scrollBawah();
  }
}

async function kirimTeks(teks) {
  if (sibuk) return;
  const pesan = String(teks || '').trim();
  if (!pesan) return;

  // Chip saran hanya berguna di awal; sisipkan sebelum pesan pertama.
  akar.querySelector('.ai-chips')?.remove();

  tambahPesan('user', pesan);
  riwayat.push({ role: 'user', isi: pesan });
  akar.querySelector('.ai-input').value = '';
  tampilkanSibuk(true);

  try {
    const r = await post('/asisten/chat', {
      pesan,
      riwayat: riwayat.slice(-8),
      lat: state.loc?.lat,
      lng: state.loc?.lng,
    });
    tambahPesan('assistant', r.jawaban);
    riwayat.push({ role: 'assistant', isi: r.jawaban });
  } catch (e) {
    tambahPesan('assistant', e.message || 'Asisten sedang tidak bisa dihubungi. Coba lagi sebentar.');
  } finally {
    tampilkanSibuk(false);
  }
}

function kirim(e) {
  e.preventDefault();
  kirimTeks(akar.querySelector('.ai-input').value);
}

// Widget hanya untuk customer yang login dan hanya bila server punya API key.
// Kegagalan cek status tidak boleh mengganggu halaman.
export async function initAsisten() {
  if (!state.user || state.user.role !== 'customer') { resetAsisten(); return; }
  if (terpasang) return;
  try {
    const { enabled } = await api('/asisten/status');
    if (!enabled) return;
  } catch { return; }
  // Pengguna bisa berganti selama permintaan status berjalan.
  if (!state.user || state.user.role !== 'customer') return;
  pasang();
}

export function resetAsisten() {
  if (akar) { akar.remove(); akar = null; terpasang = false; terbuka = false; riwayat = []; }
}
