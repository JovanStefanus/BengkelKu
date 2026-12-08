import { api, post, del } from './api.js';
import { html, raw, actions, ctx, rupiah, tgl, badge, stars, toast, confirmDialog } from './ui.js';
import { icon } from './icons.js';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const angka = (n) => Number(n || 0).toLocaleString('id-ID');
const desimal = (n) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Ringkas nominal untuk label sumbu: 1.250.000 -> "1,25 jt", 750.000 -> "750 rb".
function ringkasNominal(n) {
  if (!n) return '0';
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jt`;
  return `${(n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
}

// Grafik batang bertumpuk: jasa (aksen) + sparepart (netral) per bulan.
// Setiap bulan punya track sendiri, jadi bulan tanpa pendapatan terbaca sebagai nol, bukan rusak.
function grafikPendapatan(rows) {
  if (!rows.length) return raw('');
  const W = 760, H = 268, padL = 54, padB = 30, padT = 22, padR = 8;
  const plotW = W - padL - padR;
  const plotH = H - padB - padT;
  const slot = plotW / rows.length;
  const bw = Math.min(56, slot * 0.46);
  const totals = rows.map((r) => r.servis + r.sparepart);
  const puncak = Math.max(...totals, 0);
  const langkah = 250000;
  const max = Math.max(Math.ceil(puncak / langkah) * langkah, langkah);
  const y = (v) => padT + plotH - (v / max) * plotH;
  const idxPuncak = totals.indexOf(Math.max(...totals));

  const kisi = [0, 0.5, 1].map((f) => {
    const gy = padT + plotH - f * plotH;
    return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="grid"/>` +
      `<text x="${padL - 10}" y="${gy + 4}" class="ylab" text-anchor="end">${ringkasNominal(max * f)}</text>`;
  }).join('');

  const batang = rows.map((r, i) => {
    const cx = padL + slot * i + slot / 2;
    const x = cx - bw / 2;
    // Track hanya untuk bulan yang berisi data: kolom pucat di bulan kosong membuat
    // grafik terbaca seperti barcode, bukan tren.
    if (!totals[i]) return '';
    const track = `<rect x="${x}" y="${padT}" width="${bw}" height="${plotH}" rx="4" class="track"/>`;
    const hServis = (r.servis / max) * plotH;
    const hPart = (r.sparepart / max) * plotH;
    const yServis = padT + plotH - hServis;
    const yPart = yServis - hPart;
    const jasa = r.servis
      ? `<rect x="${x}" y="${yServis}" width="${bw}" height="${hServis}" rx="${hPart ? 0 : 4}" class="bar-servis"/>`
      : '';
    const part = r.sparepart
      ? `<rect x="${x}" y="${yPart}" width="${bw}" height="${hPart}" rx="4" class="bar-part"/>`
      : '';
    return `<g><title>${BULAN[Number(r.bulan.slice(5, 7)) - 1]} ${r.bulan.slice(0, 4)}: jasa ${rupiah(r.servis)}, sparepart ${rupiah(r.sparepart)}</title>${track}${jasa}${part}</g>`;
  }).join('');

  const labelBulan = rows.map((r, i) => {
    const cx = padL + slot * i + slot / 2;
    const aktif = i === idxPuncak && puncak > 0;
    return `<text x="${cx}" y="${H - 8}" class="xlab${aktif ? ' is-peak' : ''}" text-anchor="middle">${BULAN[Number(r.bulan.slice(5, 7)) - 1]}</text>`;
  }).join('');

  const labelPuncak = puncak > 0
    ? `<text x="${padL + slot * idxPuncak + slot / 2}" y="${y(puncak) - 9}" class="peak" text-anchor="middle">${ringkasNominal(puncak)}</text>`
    : '';

  const awal = rows[0] ?? { bulan: '' };
  const akhir = rows[rows.length - 1] ?? { bulan: '' };
  const ket = `Pendapatan per bulan ${BULAN[Number(awal.bulan.slice(5, 7)) - 1]} sampai ${BULAN[Number(akhir.bulan.slice(5, 7)) - 1]} ${akhir.bulan.slice(0, 4)}`;
  return raw(`<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ket}. Nilai tertinggi ${rupiah(puncak)}." preserveAspectRatio="xMidYMid meet">${kisi}${batang}${labelPuncak}${labelBulan}</svg>`);
}

// Warna bar mengikuti makna badge status: selesai hijau, gagal merah, berjalan kuning.
const FILL_STATUS = {
  'Menunggu Verifikasi': 'wait', 'Menunggu Persetujuan': 'wait',
  'Diterima': 'run', 'Dikerjakan': 'run',
  'Selesai': 'done', 'Ditolak': 'bad', 'Dibatalkan': 'bad',
};

async function ringkasan() {
  const s = await api('/admin/stats');
  const bulanan = s.pendapatan_bulanan || [];
  const status = s.booking_per_status || [];
  const totalRentang = bulanan.reduce((t, r) => t + r.servis + r.sparepart, 0);
  const totalJasa = bulanan.reduce((t, r) => t + r.servis, 0);
  const totalPart = bulanan.reduce((t, r) => t + r.sparepart, 0);
  const totalBooking = status.reduce((t, r) => t + r.jumlah, 0);
  const selesai = status.find((r) => r.status === 'Selesai')?.jumlah || 0;
  const maxStatus = Math.max(...status.map((r) => r.jumlah), 1);
  const maxTrx = Math.max(...s.top_bengkel.map((b) => b.jml_transaksi), 1);
  const akhir = bulanan[bulanan.length - 1];
  const periode = akhir
    ? `${BULAN[Number(akhir.bulan.slice(5, 7)) - 1]} ${akhir.bulan.slice(0, 4)}`
    : '';

  return html`
    <div class="pagehead dash-head">
      <div><h1>Ringkasan Platform</h1><p class="muted">Seluruh mitra bengkel dan transaksi marketplace</p></div>
      ${periode ? html`<p class="period">${periode}</p>` : ''}
    </div>

    <div class="stats cards-mini">
      <div class="stat"><div class="l">Bengkel aktif</div><div class="n">${angka(s.bengkel_aktif)}</div></div>
      <div class="stat${s.bengkel_menunggu ? ' due' : ''}">
        <div class="l">Menunggu persetujuan</div>
        <div class="n">${angka(s.bengkel_menunggu)}</div>
        ${s.bengkel_menunggu ? html`<a class="stat-link" href="#/admin/bengkel">Tinjau</a>` : ''}
      </div>
      <div class="stat"><div class="l">Customer</div><div class="n">${angka(s.total_customer)}</div></div>
      <div class="stat"><div class="l">Mekanik aktif</div><div class="n">${angka(s.total_mekanik)}</div></div>
    </div>

    <div class="panel chart-panel">
      <div class="chart-head">
        <div>
          <h2>Pendapatan lunas</h2>
          <p class="muted">Jasa dan sparepart, enam bulan terakhir</p>
        </div>
        <div class="chart-figure">
          <span class="nf">${rupiah(totalRentang)}</span>
          <div class="legend">
            <span><i class="sw sw-servis"></i>Jasa ${rupiah(totalJasa)}</span>
            <span><i class="sw sw-part"></i>Sparepart ${rupiah(totalPart)}</span>
          </div>
        </div>
      </div>
      ${grafikPendapatan(bulanan)}
    </div>

    <div class="panel">
      <div class="chart-head">
        <div>
          <h2>Status booking</h2>
          <p class="muted">${angka(totalBooking)} booking, ${angka(selesai)} selesai</p>
        </div>
        <a class="quiet-link" href="#/admin/transaksi">Lihat transaksi</a>
      </div>
      <ol class="statuslist">
        ${status.map((r) => html`<li>
          ${badge(r.status)}
          <span class="sl-track"><span class="sl-fill f-${FILL_STATUS[r.status] || 'wait'}" style="width:${Math.round((r.jumlah / maxStatus) * 100)}%"></span></span>
          <span class="sl-count">${angka(r.jumlah)}</span>
        </li>`)}
      </ol>
    </div>

    <div class="panel">
      <div class="chart-head">
        <div>
          <h2>Bengkel teraktif</h2>
          <p class="muted">Berdasarkan jumlah transaksi lunas dan pesanan sparepart</p>
        </div>
        <a class="quiet-link" href="#/admin/transaksi">Lihat transaksi</a>
      </div>
      <ol class="toplist">
        ${s.top_bengkel.map((b) => html`<li title="${angka(b.jml_servis)} jasa, ${angka(b.jml_pesanan)} pesanan sparepart, ${rupiah(b.pendapatan)}">
          <span class="tl-name">${b.nama}</span>
          <span class="tl-track"><span class="tl-fill" style="width:${Math.round((b.jml_transaksi / maxTrx) * 100)}%"></span></span>
          <span class="tl-count">${angka(b.jml_transaksi)}</span>
          <span class="tl-rating">${b.rating ? html`${icon('star', 13)}${desimal(b.rating)}` : html`<span class="muted">Belum ada</span>`}</span>
        </li>`)}
      </ol>
      ${s.top_bengkel.length ? '' : html`<p class="empty">Belum ada bengkel dengan transaksi</p>`}
    </div>`;
}

async function bengkel() {
  const r = await api('/admin/bengkel');
  return html`
    <div class="pagehead"><div><h1>Mitra Bengkel</h1><p class="muted">Verifikasi pendaftaran dan pantau seluruh mitra</p></div></div>
    <div class="panel tablewrap"><table><thead><tr><th>Bengkel</th><th>Pemilik</th><th>Jenis</th><th>Mekanik</th><th>Rating</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.items.map((b) => html`<tr>
        <td><b>${b.nama}</b><br><span class="muted">${b.alamat}</span></td><td>${b.pemilik}<br><span class="muted">${b.pemilik_email}</span></td>
        <td>${b.jenis}</td><td>${b.jml_mekanik}</td><td>${b.rating ?? '—'}</td><td>${badge(b.status)}</td>
        <td>${b.status === 'Menunggu Persetujuan' ? html`<button class="primary sm" data-action="approveBengkel" data-id="${b.id}">Setujui</button> <button class="ghost sm danger" data-action="rejectBengkel" data-id="${b.id}">Tolak</button>`
          : b.status === 'Ditolak' ? html`<button class="ghost sm" data-action="approveBengkel" data-id="${b.id}">Setujui</button>`
          : html`<button class="ghost sm danger" data-action="rejectBengkel" data-id="${b.id}">Nonaktifkan</button>`}</td></tr>`)}</tbody></table></div>`;
}
actions.approveBengkel = async (el) => { await post(`/admin/bengkel/${el.dataset.id}/setujui`); toast('Bengkel disetujui dan kini tampil di pencarian'); ctx.refresh(); };
actions.rejectBengkel = async (el) => { if (!(await confirmDialog('Tolak / nonaktifkan bengkel ini? Bengkel tidak akan tampil di pencarian customer.', { title: 'Tolak bengkel', confirmLabel: 'Ya, tolak', danger: true }))) return; await post(`/admin/bengkel/${el.dataset.id}/tolak`); toast('Status bengkel diperbarui'); ctx.refresh(); };

async function transaksi() {
  const [bk, ps] = await Promise.all([api('/booking'), api('/pesanan')]);
  return html`
    <div class="pagehead"><div><h1>Transaksi</h1><p class="muted">Booking servis dan pesanan sparepart seluruh platform</p></div></div>
    <div class="panel tablewrap"><h2>Booking servis (terbaru)</h2><table><thead><tr><th>#</th><th>Customer</th><th>Bengkel</th><th>Mekanik</th><th>Layanan</th><th>Status</th><th>Invoice</th></tr></thead><tbody>
      ${bk.items.map((b) => html`<tr><td>${b.id}</td><td>${b.customer_nama}</td><td>${b.bengkel_nama}</td><td>${b.mekanik_nama || '—'}</td><td>${b.layanan.map((l) => l.nama_servis).join(', ')}</td><td>${badge(b.status)}</td>
        <td>${b.invoice_id ? html`${rupiah(b.invoice_total)} ${badge(b.invoice_status)}` : '—'}</td></tr>`)}</tbody></table></div>
    <div class="panel tablewrap"><h2>Pesanan sparepart (terbaru)</h2><table><thead><tr><th>#</th><th>Tanggal</th><th>Customer</th><th>Item</th><th>Status</th><th>Total</th></tr></thead><tbody>
      ${ps.items.length ? ps.items.map((p) => html`<tr><td>${p.id}</td><td>${tgl(p.tanggal)}</td><td>${p.customer_nama}</td><td>${p.lines.map((l) => `${l.nama} ×${l.qty} (${l.bengkel_nama})`).join('; ')}</td><td>${badge(p.status)}</td><td>${rupiah(p.total)}</td></tr>`)
        : html`<tr><td colspan="6" class="empty">Belum ada pesanan.</td></tr>`}</tbody></table></div>`;
}

async function moderasi() {
  const [sp, rt] = await Promise.all([api('/admin/sparepart'), api('/admin/rating')]);
  return html`
    <div class="pagehead"><div><h1>Moderasi</h1><p class="muted">Tinjau sparepart di marketplace dan ulasan customer</p></div></div>
    <div class="panel tablewrap"><h2>Sparepart</h2><table><thead><tr><th>Nama</th><th>Bengkel</th><th>Harga</th><th>Stok</th><th>Status</th><th></th></tr></thead><tbody>
      ${sp.items.map((s) => html`<tr><td>${s.nama}</td><td>${s.bengkel_nama}</td><td>${rupiah(s.harga_jual)}</td><td>${s.stok}</td>
        <td>${s.aktif ? badge('Aktif') : html`<span class="badge b-bad">Disembunyikan</span>`}</td>
        <td><button class="ghost sm" data-action="toggleSparepart" data-id="${s.id}">${s.aktif ? 'Sembunyikan' : 'Tampilkan'}</button></td></tr>`)}</tbody></table></div>
    <div class="panel tablewrap"><h2>Ulasan</h2><table><thead><tr><th>Bengkel</th><th>Customer</th><th>Skor</th><th>Ulasan</th><th></th></tr></thead><tbody>
      ${rt.items.length ? rt.items.map((r) => html`<tr><td>${r.bengkel_nama}</td><td>${r.customer_nama}</td><td><span class="stars">${stars(r.skor)}</span></td><td>${r.ulasan || '—'}</td>
        <td><button class="ghost sm danger" data-action="deleteRating" data-id="${r.id}">Hapus</button></td></tr>`) : html`<tr><td colspan="5" class="empty">Belum ada ulasan.</td></tr>`}</tbody></table></div>`;
}
actions.toggleSparepart = async (el) => { await post(`/admin/sparepart/${el.dataset.id}/toggle`); ctx.refresh(); };
actions.deleteRating = async (el) => { if (!(await confirmDialog('Hapus ulasan ini? Tindakan ini tidak dapat dibatalkan.', { title: 'Hapus ulasan', confirmLabel: 'Hapus', danger: true }))) return; await del(`/admin/rating/${el.dataset.id}`); toast('Ulasan dihapus'); ctx.refresh(); };

async function pengguna() {
  const r = await api('/admin/users');
  const label = { customer: 'Customer', mitra: 'Mitra Bengkel', mekanik: 'Mekanik', admin: 'Admin Platform' };
  return html`
    <div class="pagehead"><div><h1>Pengguna</h1><p class="muted">${r.items.length} akun terdaftar</p></div></div>
    <div class="panel tablewrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Terdaftar</th></tr></thead><tbody>
      ${r.items.map((u) => html`<tr><td>${u.nama}</td><td>${u.email}</td><td>${label[u.role]}</td><td>${tgl(u.created_at)}</td></tr>`)}</tbody></table></div>`;
}

export const views = { ringkasan, bengkel, transaksi, moderasi, pengguna };
