// Helper & aksi untuk pemilih kendaraan (merk -> tipe -> tahun).
// Dipakai form booking, Akun Saya, dan filter Cari Bengkel publik.
import { html, raw, toHtml, actions } from './ui.js';
import { MERK, TAHUN, LAIN, tipeDari } from './vehicle-data.js';

const selected = (v, s) => (String(v) === String(s) ? raw('selected') : '');

// Label tampilan, mis. "Honda Beat" (tipe boleh kosong untuk data lama).
export const labelKendaraan = (k = {}) => [k.merk, k.tipe].filter(Boolean).join(' ');

export function merkOptions(jenis, current = '', allowLain = true) {
  const list = MERK[jenis] || MERK.Motor;
  const custom = current && current !== LAIN && !list.includes(current);
  return html`
    <option value="">Pilih merk…</option>
    ${allowLain ? html`<option value="${LAIN}" ${selected(LAIN, current)}>Lainnya (tulis sendiri)…</option>` : ''}
    ${custom ? html`<option value="${current}" selected>${current}</option>` : ''}
    ${list.map((m) => html`<option value="${m}" ${selected(m, current)}>${m}</option>`)}`;
}

export function tipeOptions(jenis, merk, current = '', allowLain = true) {
  if (!merk) return html`<option value="">Pilih merk dulu</option>`;
  if (merk === LAIN) return html`<option value="${LAIN}" selected>Lainnya (tulis sendiri)…</option>`;
  const list = tipeDari(jenis, merk);
  const custom = current && current !== LAIN && !list.includes(current);
  return html`
    <option value="">Pilih tipe…</option>
    ${allowLain ? html`<option value="${LAIN}" ${selected(LAIN, current)}>Lainnya (tulis sendiri)…</option>` : ''}
    ${custom ? html`<option value="${current}" selected>${current}</option>` : ''}
    ${list.map((t) => html`<option value="${t}" ${selected(t, current)}>${t}</option>`)}`;
}

export const tahunOptions = (current = '') => html`
  <option value="">Tahun (opsional)</option>
  ${TAHUN.map((y) => html`<option value="${y}" ${selected(y, current)}>${y}</option>`)}`;

// Dipanggil dari atribut data-change pada select jenis/merk/tipe.
actions.vehicleSync = (el) => {
  const form = el.form || el.closest('form');
  if (!form) return;
  const p = form.dataset.vehPrefix || '';
  const field = (n) => form.elements.namedItem(p + n);
  const jenisEl = field('jenis'); const merkEl = field('merk'); const tipeEl = field('tipe');
  const jenis = jenisEl?.value || 'Motor';
  const allowLain = form.dataset.vehCustom !== 'false';

  if (el.name === p + 'jenis') {
    if (merkEl) merkEl.innerHTML = toHtml(merkOptions(jenis, '', allowLain));
    if (tipeEl) tipeEl.innerHTML = toHtml(tipeOptions(jenis, '', '', allowLain));
  } else if (el.name === p + 'merk') {
    if (tipeEl) tipeEl.innerHTML = toHtml(tipeOptions(jenis, merkEl.value, '', allowLain));
  }

  // Tampilkan kolom teks hanya saat pengguna memilih "Lainnya".
  const merkLain = field('merk_lain'); const tipeLain = field('tipe_lain');
  if (merkLain) {
    const show = merkEl?.value === LAIN;
    merkLain.hidden = !show; merkLain.required = show;
  }
  if (tipeLain) {
    const show = tipeEl?.value === LAIN;
    tipeLain.hidden = !show; tipeLain.required = show;
  }
};

// Baca nilai form menjadi payload kendaraan. prefix "k_" dipakai form booking
// yang menggabungkan data booking + kendaraan baru dalam satu form.
export function readVehicle(d, { prefix = '', nopolKey = 'no_polisi' } = {}) {
  const pick = (v) => (v == null ? '' : String(v).trim());
  const rawMerk = pick(d[prefix + 'merk']);
  const rawTipe = pick(d[prefix + 'tipe']);
  const merk = rawMerk === LAIN ? pick(d[prefix + 'merk_lain']) : rawMerk;
  const tipe = rawTipe === LAIN ? pick(d[prefix + 'tipe_lain']) : rawTipe;
  return {
    jenis: d[prefix + 'jenis'],
    merk,
    tipe: tipe || undefined,
    no_polisi: pick(d[prefix + nopolKey]),
    tahun: d[prefix + 'tahun'] || undefined,
  };
}
