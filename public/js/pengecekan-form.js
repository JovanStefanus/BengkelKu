// Form laporan pengecekan teknis, dipakai bersama oleh dashboard Mitra dan Mekanik.
// Setiap temuan bisa diberi kondisi, rekomendasi, status, dan estimasi biaya.
import { html, raw, rupiah, actions, toast, ctx } from './ui.js';
import { post } from './api.js';
import { icon } from './icons.js';

const KONDISI_OPTS = ['Harus Diganti', 'Perlu Dicek', 'Masih Bagus'];

// Nomor urut baris temuan yang sedang ditampilkan; dipakai agar id input unik.
let rowSeq = 0;

function cekRow(it = {}) {
  const id = `ck${++rowSeq}`;
  return html`
    <div class="cek-row" data-cek-row>
      <div><label for="${id}-nama">Temuan</label>
        <input id="${id}-nama" name="nama" value="${it.nama || ''}" maxlength="80" placeholder="mis. Oli Mesin" required></div>
      <div><label for="${id}-status">Status</label>
        <select id="${id}-status" name="status" data-change="cekRowTone">
          ${KONDISI_OPTS.map((v) => html`<option value="${v}" ${(it.status || 'Harus Diganti') === v ? raw('selected') : ''}>${v}</option>`)}
        </select></div>
      <div><label for="${id}-biaya">Estimasi (Rp)</label>
        <input id="${id}-biaya" name="estimasi_biaya" type="number" min="0" step="1000" value="${it.estimasi_biaya ?? 0}" data-change="cekSum"></div>
      <button class="ghost sm danger row-del" type="button" data-action="cekRowDel" aria-label="Hapus temuan">${icon('arrow', 15)}</button>
      <div class="full"><label for="${id}-kondisi">Kondisi</label>
        <input id="${id}-kondisi" name="kondisi" value="${it.kondisi || ''}" maxlength="300" placeholder="Deskripsi kondisi yang ditemukan"></div>
      <div class="full"><label for="${id}-rekomendasi">Rekomendasi</label>
        <input id="${id}-rekomendasi" name="rekomendasi" value="${it.rekomendasi || ''}" maxlength="300" placeholder="Tindakan yang disarankan"></div>
    </div>`;
}

// Form lengkap untuk satu booking. `b` adalah objek booking hasil API (memuat `pengecekan`).
export function pengecekanForm(b) {
  const cek = b.pengecekan;
  const items = cek && cek.items.length ? cek.items : [{}];
  rowSeq = 0;
  return html`
    <div class="cek-form">
      <h3 style="margin-bottom:10px">${cek ? 'Ubah laporan pengecekan' : 'Isi laporan pengecekan teknis'}</h3>
      <form data-submit="savePengecekan" data-id="${b.id}">
        <div class="cek-rows">${items.map(cekRow)}</div>
        <div class="actions" style="margin:0 0 12px">
          <button class="ghost sm" type="button" data-action="cekRowAdd">＋ Tambah temuan</button>
        </div>
        <label for="cek-catatan">Catatan teknis (opsional)</label>
        <textarea id="cek-catatan" name="catatan_teknis" rows="2" maxlength="500"
          placeholder="Ringkasan kondisi kendaraan dan saran perawatan">${cek ? (cek.catatan_teknis || '') : ''}</textarea>
        <p class="cek-total">Total estimasi: <b data-cek-total>${rupiah(items.reduce((s, it) => s + Number(it.estimasi_biaya || 0), 0))}</b></p>
        <button class="primary sm" type="submit">${icon('check', 15)} Simpan & minta persetujuan customer</button>
      </form>
    </div>`;
}

// Membaca semua baris temuan dari form menjadi array untuk API.
function collect(form) {
  return [...form.querySelectorAll('[data-cek-row]')].map((row) => {
    const get = (n) => row.querySelector(`[name="${n}"]`)?.value ?? '';
    return {
      nama: get('nama').trim(),
      kondisi: get('kondisi').trim(),
      rekomendasi: get('rekomendasi').trim(),
      status: get('status'),
      estimasi_biaya: Number(get('estimasi_biaya')) || 0,
    };
  }).filter((it) => it.nama);
}

function sumRows(container) {
  const total = [...container.querySelectorAll('[name="estimasi_biaya"]')]
    .reduce((s, el) => s + (Number(el.value) || 0), 0);
  const out = container.querySelector('[data-cek-total]');
  if (out) out.textContent = rupiah(total);
}

// Aksi dipanggil lewat delegasi di app.js (data-action / data-change / data-submit).
actions.cekRowAdd = (el) => {
  const form = el.closest('form');
  const box = form.querySelector('.cek-rows');
  // Baris baru dibuat ulang tiap klik agar id input tetap unik.
  box.insertAdjacentHTML('beforeend', cekRow({}).__raw);
  box.lastElementChild.querySelector('input[name="nama"]')?.focus();
};

actions.cekRowDel = (el) => {
  const row = el.closest('[data-cek-row]');
  const form = el.closest('form');
  const rows = form.querySelectorAll('[data-cek-row]');
  if (rows.length <= 1) return; // sisakan satu baris agar form tidak kosong
  row.remove();
  sumRows(form);
};

actions.cekSum = (el) => sumRows(el.closest('form'));

actions.cekRowTone = (el) => {
  const row = el.closest('[data-cek-row]');
  row.dataset.tone = el.value;
  if (el.value === 'Masih Bagus') {
    const biaya = row.querySelector('[name="estimasi_biaya"]');
    if (biaya && Number(biaya.value) > 0) { biaya.value = 0; sumRows(el.closest('form')); }
  }
};

actions.savePengecekan = async (form) => {
  const items = collect(form);
  if (!items.length) throw new Error('Tambahkan minimal satu temuan pengecekan');
  await post(`/booking/${form.dataset.id}/pengecekan`, { items, catatan_teknis: form.querySelector('[name="catatan_teknis"]').value.trim() });
  toast('Laporan pengecekan tersimpan. Menunggu persetujuan customer.');
  ctx.refresh();
};
