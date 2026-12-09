import { api, post, del } from './api.js';
import { showSearchMap } from './map.js';
import { profilSection, passwordSection } from './shared.js';
import { state, saveCart, DEFAULT_LOC, DEFAULT_CARI } from './state.js';
import { html, raw, actions, ctx, rupiah, tgl, badge, stars, toast, formData, localDateTimeMin, getPosition, confirmDialog, emptyState } from './ui.js';
import { icon } from './icons.js';
import { photo, garagePhoto } from './images.js';
import { merkOptions, tipeOptions, tahunOptions, labelKendaraan, readVehicle } from './vehicle-ui.js';
import { pageHead } from './shell.js';

// ---------- Cari bengkel & booking ----------
const cocokJenis = (b) => b.jenis === 'Motor & Mobil' || b.jenis === state.cari.jenis;

async function cari() {
  const kv = await api('/customer/kendaraan');
  state.kendaraan = kv.items;

  const { lat, lng } = state.loc;
  const bk = await api(`/customer/bengkel?lat=${lat}&lng=${lng}&radius=${state.radius}`);
  const items = bk.items.filter(cocokJenis);
  ctx.after.push(() => showSearchMap(document.getElementById('searchmap'), {
    loc: state.loc, radiusKm: state.radius, items,
    onPick: (ll) => { state.loc = { lat: ll.lat, lng: ll.lng, label: 'Titik yang Anda pilih di peta', real: false }; ctx.refresh(); },
  }));
  const c = state.cari;
  return html`
    <div class="pagehead">
      <div><h1>Cari Bengkel Terdekat</h1><p class="muted">Masukkan data kendaraan dan keluhan Anda untuk menemukan bengkel aktif terdekat.</p></div>
    </div>

    <form class="filter-bar" data-submit="customerSearch" role="search">
      <div class="filter-field">
        <label for="c-jenis">Jenis kendaraan</label>
        <select id="c-jenis" name="jenis" data-change="customerJenis">
          ${['Motor', 'Mobil'].map((j) => html`<option value="${j}" ${c.jenis === j ? raw('selected') : ''}>${j}</option>`)}
        </select>
      </div>
      <div class="filter-field"><label for="c-merk">Merk</label>
        <select id="c-merk" name="merk" data-change="vehicleSync">${merkOptions(c.jenis, c.k_merk)}</select>
        <input class="veh-lain" name="merk_lain" maxlength="60" placeholder="Tulis merk kendaraan" hidden>
      </div>
      <div class="filter-field"><label for="c-tipe">Tipe</label>
        <select id="c-tipe" name="tipe" data-change="vehicleSync">${tipeOptions(c.jenis, c.k_merk, c.k_tipe)}</select>
        <input class="veh-lain" name="tipe_lain" maxlength="60" placeholder="Tulis tipe kendaraan" hidden>
      </div>
      <div class="filter-field"><label for="c-nopol">Plat nomor</label><input id="c-nopol" name="nopol" value="${c.k_nopol}" maxlength="12" placeholder="D 1234 AB"></div>
      <div class="filter-field"><label for="c-keluhan">Keluhan utama</label><input id="c-keluhan" name="keluhan" value="${c.keluhan}" maxlength="120" placeholder="mis. mesin kasar, rem blong"></div>
      <div class="filter-field">
        <label for="c-radius">Radius pencarian</label>
        <select id="c-radius" name="radius" data-change="cariSetRadius">${[5, 10, 25].map((r) => html`<option value="${r}" ${state.radius === r ? raw('selected') : ''}>${r} km</option>`)}</select>
      </div>
      <button class="btn primary" type="submit">${icon('search', 17)} Cari Bengkel</button>
      <p class="formnote">${icon('pin', 13)} ${state.loc.label} · <button class="linkbtn" type="button" data-action="useLocation" style="padding:0;color:inherit">Gunakan lokasi saya</button></p>
    </form>

    <div class="search-layout">
      <section class="results" aria-label="Hasil pencarian bengkel">
        <div class="results-head">
          <div><h2>Hasil Pencarian Bengkel</h2><p>Ditemukan ${items.length} bengkel dalam radius ${state.radius} km dari lokasi Anda.</p></div>
        </div>
        ${items.length
          ? html`<div class="result-list">${items.map((b, i) => bengkelCard(b, i, i === 0))}</div>`
          : emptyState('search', 'Belum ada bengkel yang cocok', `Tidak ada bengkel ${c.jenis.toLowerCase()} dalam radius ${state.radius} km. Coba perbesar radius atau ubah pencarian.`)}
      </section>
      <aside class="mapcard" aria-label="Peta bengkel">
        <div class="map-wrap">
          <div id="searchmap" class="map" role="region" aria-label="Peta bengkel di sekitar Anda"></div>
          ${items[0] ? html`
            <div class="map-detail">
              ${photo(garagePhoto(items[0].id), items[0].nama, 'thumb')}
              <div class="md-main">
                <h3>${items[0].nama}</h3>
                <p class="result-meta"><span class="rating"><span class="stars">${stars(items[0].rating)}</span> ${items[0].rating ?? '—'} <span class="muted">(${items[0].jml_rating} ulasan)</span></span></p>
                <p class="addr">${icon('pin', 12)} ${items[0].alamat}</p>
                <p class="addr">${icon('clock', 12)} ${items[0].jam_operasional}</p>
              </div>
              <div class="md-actions">
                <button class="btn ghost" data-action="lihatHasil">Lihat Detail</button>
                <button class="btn primary" data-action="toggleBook" data-id="${items[0].id}">Pilih Bengkel ${icon('chevron', 13)}</button>
              </div>
            </div>` : ''}
        </div>
        <div class="map-legend">
          <span><i class="legend-dot you"></i>Lokasi Anda</span>
          <span><i class="legend-dot shop"></i>Bengkel</span>
          <span>Radius ${state.radius} km</span>
        </div>
      </aside>
    </div>`;
}

function bengkelCard(b, i = 0, rec = false) {
  const c = state.cari;
  const cocok = state.kendaraan.filter((k) => k.jenis === c.jenis && (b.jenis === 'Motor & Mobil' || k.jenis === b.jenis));
  const selectedId = cocok.find((k) => String(k.id) === String(c.id_kendaraan)) ? String(c.id_kendaraan) : '';
  return html`
  <article class="result-card${rec ? ' rekomendasi' : ''}" id="bk-${b.id}">
    ${rec ? html`<span class="rec-badge">Rekomendasi</span>` : ''}
    ${photo(garagePhoto(b.id ?? i), `Bengkel ${b.nama}`, 'thumb')}
    <div class="result-main">
      <div class="row between" style="gap:8px"><h3>${b.nama}</h3><span class="dist-pill">${b.jarak_km} km</span></div>
      <p class="addr">${icon('pin', 13)} ${b.alamat}</p>
      <div class="result-meta">
        <span class="rating"><span class="stars">${stars(b.rating)}</span> ${b.rating ?? 'Belum ada rating'} <span class="muted">(${b.jml_rating} ulasan)</span></span>
        <span>${icon('clock', 14)} ${b.jam_operasional}</span>
        <span>${icon('wrench', 14)} ${b.jml_mekanik} mekanik aktif</span>
      </div>
      <div class="tags">${b.layanan.map((l) => html`<span class="tag">${l.nama_servis} · ${rupiah(l.harga)}</span>`)}</div>
    </div>
    <div class="result-cta">
      <button class="btn primary" data-action="toggleBook" data-id="${b.id}">Pilih Bengkel ${icon('chevron', 15)}</button>
    </div>
    <form class="bookform" id="bf-${b.id}" data-submit="submitBooking" data-veh-prefix="k_" hidden>
      <input type="hidden" name="id_bengkel" value="${b.id}">
      <fieldset class="svc-picker">
        <legend>Layanan yang dibutuhkan <span class="svc-opt">pilih satu atau lebih</span></legend>
        <div class="svc-options">
          ${b.layanan.map((l) => html`<label class="svc-option">
            <input type="checkbox" name="id_servis" value="${l.id}" data-change="pickServis" data-harga="${l.harga}">
            <span class="svc-tick" aria-hidden="true">${icon('check', 15)}</span>
            <span class="svc-text"><span class="svc-name">${l.nama_servis}</span><span class="svc-price">${rupiah(l.harga)}</span></span>
          </label>`)}
        </div>
      </fieldset>
      <label class="svc-option other">
        <input type="checkbox" name="lain" value="1" data-change="toggleLain">
        <span class="svc-tick" aria-hidden="true">${icon('check', 15)}</span>
        <span class="svc-text"><span class="svc-name">Layanan lainnya</span><span class="svc-price">Tidak ada di daftar</span></span>
      </label>
      <div class="othersvc" hidden>
        <label for="lain-${b.id}">Sebutkan layanan yang dibutuhkan</label>
        <input id="lain-${b.id}" name="layanan_lain" maxlength="120" placeholder="mis. las bodi, bongkar mesin, servis AC">
      </div>
      <p class="svc-total" data-svc-total>Belum ada layanan dipilih</p>
      <div class="grid2">
        <div><label>Kendaraan</label>
          <select name="id_kendaraan" data-change="kendaraanChange">
            <option value="" ${selectedId ? '' : raw('selected')}>＋ Kendaraan baru…</option>
            ${cocok.map((k) => html`<option value="${k.id}" ${selectedId === String(k.id) ? raw('selected') : ''}>${labelKendaraan(k)} • ${k.no_polisi}</option>`)}
          </select></div>
        <div><label>Jadwal kedatangan</label><input type="datetime-local" name="tanggal" min="${localDateTimeMin()}"></div>
      </div>
      <div class="newveh" ${selectedId ? raw('hidden') : ''}>
        <div class="veh-grid">
          <div><label>Jenis</label><select name="k_jenis"><option>${c.jenis}</option></select></div>
          <div><label>Merk</label><select name="k_merk" data-change="vehicleSync">${merkOptions(c.jenis, c.k_merk)}</select></div>
          <div><label>Tipe</label><select name="k_tipe" data-change="vehicleSync">${tipeOptions(c.jenis, c.k_merk, c.k_tipe)}</select></div>
          <div><label>No. polisi</label><input name="k_nopol" maxlength="12" value="${c.k_nopol}" placeholder="D 1234 AB"></div>
          <div><label>Tahun</label><select name="k_tahun">${tahunOptions(c.k_tahun)}</select></div>
        </div>
        <input class="veh-lain" name="k_merk_lain" maxlength="60" placeholder="Tulis merk kendaraan (mis. Harley-Davidson)" hidden>
        <input class="veh-lain" name="k_tipe_lain" maxlength="60" placeholder="Tulis tipe/model kendaraan" hidden>
        <p class="formnote">Merk atau tipe tidak ada di daftar? Pilih “Lainnya (tulis sendiri)…” lalu isi kolom yang muncul.</p>
      </div>
      <label>Keluhan</label><textarea name="keluhan" rows="2" maxlength="500" placeholder="Jelaskan keluhan kendaraan Anda">${c.keluhan}</textarea>
      <p class="muted" style="margin-bottom:10px">Mekanik akan ditugaskan oleh pihak bengkel setelah booking Anda diterima.</p>
      <button class="primary" type="submit">Kirim booking ke ${b.nama}</button>
    </form>
  </article>`;
}

actions.useLocation = async () => {
  try {
    const p = await getPosition();
    state.loc = { ...p, label: 'Lokasi Anda saat ini (GPS)', real: true };
    toast('Lokasi terdeteksi');
  } catch (e) {
    state.loc = { ...DEFAULT_LOC };
    toast(e.message + ' Memakai lokasi default.', 'error');
  }
  ctx.refresh();
};
actions.focusBengkel = (el) => {
  const form = document.getElementById('bf-' + el.dataset.id);
  if (form) form.hidden = false;
  document.getElementById('bk-' + el.dataset.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
};
actions.setRadius = (el) => { state.radius = Number(el.value); ctx.refresh(); };
actions.toggleBook = (el) => {
  const f = document.getElementById('bf-' + el.dataset.id);
  f.hidden = !f.hidden;
  if (!f.hidden) f.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};
actions.kendaraanChange = (el) => {
  const form = el.closest('form');
  const box = form.querySelector('.newveh');
  const show = el.value === '';
  box.hidden = !show;
  // Saat memakai kendaraan tersimpan, nonaktifkan field kendaraan baru agar
  // tidak ikut tervalidasi/terkirim (mis. kolom "Lainnya" yang required).
  box.querySelectorAll('input, select').forEach((f) => { f.disabled = !show; });
};
actions.toggleLain = (el) => {
  const form = el.closest('form');
  const box = form.querySelector('.othersvc');
  box.hidden = !el.checked;
  if (el.checked) box.querySelector('input')?.focus();
  actions.pickServis(el);
};

// Total berjalan dari layanan yang dicentang, supaya customer tahu perkiraan biaya
// sebelum mengirim booking (layanan lain belum berharga, jadi tidak dijumlahkan).
actions.pickServis = (el) => {
  const form = el.closest('form');
  const out = form.querySelector('[data-svc-total]');
  if (!out) return;
  const picked = [...form.querySelectorAll('input[name="id_servis"]:checked')];
  const total = picked.reduce((s, c) => s + (Number(c.dataset.harga) || 0), 0);
  const lain = form.querySelector('input[name="lain"]').checked;
  if (!picked.length && !lain) {
    out.textContent = 'Belum ada layanan dipilih';
    out.classList.remove('on');
    return;
  }
  out.classList.add('on');
  out.textContent = 'Perkiraan biaya ' + rupiah(total) + (lain ? ' + layanan lain (disesuaikan bengkel)' : '');
};

// Filter bar: memperbarui data kendaraan lalu memuat ulang hasil.
actions.customerSearch = (form) => {
  const d = formData(form);
  const v = readVehicle(d, { nopolKey: 'nopol' });
  state.cari = {
    ...state.cari,
    jenis: d.jenis === 'Mobil' ? 'Mobil' : 'Motor',
    keluhan: (d.keluhan || '').trim(),
    k_merk: v.merk,
    k_tipe: v.tipe || '',
    k_nopol: v.no_polisi,
  };
  state.radius = Number(d.radius) || state.radius;
  ctx.refresh();
};
actions.customerJenis = (el) => {
  state.cari.jenis = el.value === 'Mobil' ? 'Mobil' : 'Motor';
  state.cari.k_merk = '';
  state.cari.k_tipe = '';
  ctx.refresh();
};
actions.cariSetRadius = (el) => { state.radius = Number(el.value); };

actions.submitBooking = async (form) => {
  const d = formData(form);
  const lain = d.lain === '1' ? (d.layanan_lain || '').trim() : '';
  const body = { id_bengkel: d.id_bengkel, id_servis: [].concat(d.id_servis || []), tanggal: d.tanggal ? new Date(d.tanggal).toISOString() : '', keluhan: d.keluhan, lat: state.loc.lat, lng: state.loc.lng };
  if (d.id_kendaraan) body.id_kendaraan = d.id_kendaraan;
  else body.kendaraan = readVehicle(d, { prefix: 'k_', nopolKey: 'nopol' });
  if (d.lain === '1' && lain.length < 3) throw new Error('Sebutkan layanan lainnya (minimal 3 karakter)');
  if (lain) body.layanan_lain = lain;
  if (!body.id_servis.length && !lain) throw new Error('Pilih minimal satu layanan, atau tandai "Layanan lainnya"');
  if (!d.tanggal) throw new Error('Pilih jadwal kedatangan');
  await post('/booking', body);
  state.cari = { ...DEFAULT_CARI };
  toast('Booking terkirim. Menunggu konfirmasi bengkel.');
  location.hash = '#/customer/riwayat';
};

// ---------- Marketplace sparepart ----------
async function marketplace() {
  const qs = new URLSearchParams({ lat: state.loc.lat, lng: state.loc.lng });
  if (state.marketQ) qs.set('q', state.marketQ);
  if (state.marketKat) qs.set('kategori', state.marketKat);
  const data = await api('/customer/sparepart?' + qs);
  state.market = new Map(data.items.map((s) => [s.id, s]));
  const total = state.cart.reduce((s, c) => s + c.harga * c.qty, 0);
  return html`
    ${pageHead('Marketplace Sparepart', 'Belanja sparepart dari berbagai bengkel tanpa harus booking service')}
    <form class="panel toolbar" data-submit="marketSearch">
      <input name="q" placeholder="Cari sparepart (mis. oli, kampas)" value="${state.marketQ}" style="max-width:300px;margin:0" maxlength="60">
      <select name="kategori" style="width:auto;margin:0"><option value="">Semua kategori</option>
        ${data.kategori.map((k) => html`<option ${state.marketKat === k ? raw('selected') : ''}>${k}</option>`)}</select>
      <button class="ghost" type="submit">${icon('search', 15)} Cari</button>
    </form>
    <div class="market">
      <div class="spgrid">
        ${data.items.length ? data.items.map((s) => html`
          <div class="sp">
            ${s.gambar
              ? html`<img class="sp-photo" src="${s.gambar}" alt="${s.nama}" loading="lazy">`
              : photo(garagePhoto(s.id), s.nama, 'sp-photo')}
            <b>${s.nama}</b>
            <span class="muted">${s.kategori} · ${s.bengkel_nama}${s.jarak_km !== null ? ` · ${s.jarak_km} km` : ''}</span>
            <span class="price">${rupiah(s.harga_jual)}</span>
            <span class="muted">${s.stok > 0 ? 'Stok ' + s.stok : 'Stok habis'}</span>
            <button class="ghost sm" data-action="addCart" data-id="${s.id}" ${s.stok > 0 ? '' : raw('disabled')}>＋ Keranjang</button>
          </div>`) : html`<div class="panel empty" style="grid-column:1/-1">Sparepart tidak ditemukan.</div>`}
      </div>
      <aside class="panel cart">
        <h2>Keranjang</h2>
        ${state.cart.length ? html`
          <ul>${state.cart.map((c) => html`<li><span>${c.nama}<br><span class="muted">${c.bengkel_nama} · ${rupiah(c.harga)}</span></span>
            <span class="qty"><button class="ghost sm" data-action="cartDec" data-id="${c.id}" aria-label="Kurangi">−</button>${c.qty}<button class="ghost sm" data-action="cartInc" data-id="${c.id}" aria-label="Tambah">＋</button></span></li>`)}</ul>
          <p><b>Total: ${rupiah(total)}</b></p>
          <form data-submit="checkout">
            <label>Metode pembayaran</label>
            <select name="metode"><option>QRIS</option><option>Transfer Bank</option><option>E-Wallet</option><option>Bayar di Tempat</option></select>
            <button class="primary block" type="submit">Checkout</button>
          </form>` : html`<p class="muted">Keranjang masih kosong.</p>`}
      </aside>
    </div>`;
}

actions.marketSearch = (form) => { const d = formData(form); state.marketQ = (d.q || '').trim(); state.marketKat = d.kategori || ''; ctx.refresh(); };
actions.addCart = (el) => {
  const s = state.market.get(Number(el.dataset.id));
  if (!s) return;
  const ex = state.cart.find((c) => c.id === s.id);
  if (ex) { if (ex.qty >= s.stok) return toast('Jumlah melebihi stok tersedia', 'error'); ex.qty += 1; }
  else state.cart.push({ id: s.id, nama: s.nama, bengkel_nama: s.bengkel_nama, harga: s.harga_jual, qty: 1 });
  saveCart(); ctx.refresh();
};
actions.cartInc = (el) => { const c = state.cart.find((x) => x.id === Number(el.dataset.id)); const s = state.market.get(c.id); if (s && c.qty >= s.stok) return toast('Jumlah melebihi stok tersedia', 'error'); c.qty += 1; saveCart(); ctx.refresh(); };
actions.cartDec = (el) => { const c = state.cart.find((x) => x.id === Number(el.dataset.id)); c.qty -= 1; if (c.qty <= 0) state.cart = state.cart.filter((x) => x !== c); saveCart(); ctx.refresh(); };
actions.checkout = async (form) => {
  const d = formData(form);
  await post('/pesanan', { items: state.cart.map((c) => ({ id_sparepart: c.id, qty: c.qty })), metode: d.metode });
  state.cart = []; saveCart();
  toast('Pesanan berhasil dibuat');
  location.hash = '#/customer/riwayat';
};

// ---------- Cek status: daftar & detail tracking ----------
async function riwayat(id) {
  const [bk, ps] = await Promise.all([api('/booking'), api('/pesanan')]);
  if (id) {
    const b = bk.items.find((x) => String(x.id) === String(id));
    if (!b) return html`${pageHead('Detail service tidak ditemukan')}<a class="btn ghost" href="#/customer/riwayat">${icon('arrow', 15)} Kembali ke Cek Status</a>`;
    return tracking(b);
  }
  return html`
    ${pageHead('Riwayat & Cek Status', 'Pantau status service dan pesanan sparepart Anda')}
    <h2>Booking service</h2>
    ${bk.items.length ? bk.items.map(bookingCard) : emptyState('tools', 'Belum ada booking', 'Mulai dari menu Cari Bengkel untuk booking service pertama Anda.')}
    <h2 style="margin-top:22px">Pesanan sparepart</h2>
    ${ps.items.length ? ps.items.map((p) => html`
      <div class="card"><div class="row between"><div><b>Pesanan #${p.id}</b> <span class="muted">· ${tgl(p.tanggal)} · ${p.metode_pembayaran}</span></div><div>${badge(p.status)} <b>${rupiah(p.total)}</b></div></div>
        <div class="tablewrap"><table><tbody>${p.lines.map((l) => html`<tr><td>${l.nama} × ${l.qty}</td><td class="muted">${l.bengkel_nama}</td><td>${badge(l.status)}</td><td>${rupiah(l.subtotal)}</td></tr>`)}</tbody></table></div></div>`)
      : emptyState('receipt', 'Belum ada pesanan sparepart', 'Belanja sparepart di menu Marketplace Sparepart.')}`;
}

function bookingCard(b) {
  return html`
  <article class="card">
    <div class="row between">
      <div><h3>${b.bengkel_nama} <span class="muted">#${b.id}</span></h3><p class="muted">${labelKendaraan({ merk: b.kendaraan_merk, tipe: b.kendaraan_tipe })} • ${b.kendaraan_nopol} · Jadwal ${tgl(b.tanggal_booking)}</p></div>
      <div>${badge(b.status)}</div>
    </div>
    <p class="meta">Layanan: ${[...b.layanan.map((l) => l.nama_servis), b.layanan_lain ? `${b.layanan_lain} (layanan lain)` : ''].filter(Boolean).join(', ') || '—'} · Mekanik: ${b.mekanik_nama || 'belum ditugaskan'}${b.jarak_km !== null ? ` · Jarak ${b.jarak_km} km` : ''}</p>
    <p class="muted">Keluhan: ${b.keluhan}</p>
    ${b.sparepart.length ? html`<p class="muted">Sparepart dipakai: ${b.sparepart.map((s) => `${s.nama} ×${s.qty}`).join(', ')}</p>` : ''}
    ${b.invoice_id ? html`<p><b>Invoice: ${rupiah(b.invoice_total)}</b> ${badge(b.invoice_status)} ${b.invoice_metode ? html`<span class="muted">via ${b.invoice_metode}</span>` : ''}</p>` : ''}
    <div class="actions">
      <a class="btn ghost sm" href="#/customer/riwayat/${b.id}">${b.status === 'Menunggu Persetujuan' ? 'Tinjau & setujui' : 'Lihat progres'} ${icon('chevron', 14)}</a>
      ${b.status === 'Menunggu Verifikasi' ? html`<button class="ghost sm danger" data-action="cancelBooking" data-id="${b.id}">Batalkan booking</button>` : ''}
      ${b.invoice_status === 'Belum Lunas' ? html`
        <form class="inline" data-submit="payBooking" data-id="${b.id}">
          <select name="metode"><option>QRIS</option><option>Transfer Bank</option><option>E-Wallet</option></select>
          <button class="primary sm" type="submit">Bayar ${rupiah(b.invoice_total)}</button></form>` : ''}
      ${b.status === 'Selesai' && !b.rating_skor && b.invoice_status === 'Lunas' ? html`
        <form class="inline" data-submit="rateBooking" data-id="${b.id}">
          <select name="skor"><option value="5">★★★★★ 5</option><option value="4">★★★★ 4</option><option value="3">★★★ 3</option><option value="2">★★ 2</option><option value="1">★ 1</option></select>
          <input name="ulasan" placeholder="Ulasan singkat (opsional)" maxlength="300">
          <button class="ghost sm" type="submit">Kirim rating</button></form>` : ''}
      ${b.status === 'Selesai' && !b.rating_skor && b.invoice_status !== 'Lunas' ? html`
        <span class="muted">${icon('info', 14)} Rating tersedia setelah tagihan lunas.</span>` : ''}
      ${b.rating_skor ? html`<span class="muted">Rating Anda: <span class="stars">${stars(b.rating_skor)}</span></span>` : ''}
    </div>
  </article>`;
}

const TRACK = {
  'Menunggu Verifikasi': { idx: 0, note: 'Booking menunggu konfirmasi bengkel' },
  'Diterima': { idx: 1, note: 'Kendaraan diterima, pengecekan sedang dilakukan' },
  'Menunggu Persetujuan': { idx: 1, note: 'Hasil pengecekan siap, menunggu persetujuan Anda' },
  'Dikerjakan': { idx: 2, note: 'Pengerjaan service sedang berlangsung' },
  'Selesai': { idx: 3, note: 'Service selesai, kendaraan siap diambil' },
  'Ditolak': { idx: -1, note: 'Booking ditolak bengkel' },
  'Dibatalkan': { idx: -1, note: 'Booking dibatalkan' },
};

const namaKendaraan = (b) => `${labelKendaraan({ merk: b.kendaraan_merk, tipe: b.kendaraan_tipe })} (${b.kendaraan_nopol})`;

// Kondisi temuan: teks tenang + satu titik status, bukan badge berwarna.
const KONDISI_UI = {
  'Harus Diganti': { cls: 's-bad', label: 'Harus diganti' },
  'Masih Bagus': { cls: 's-ok', label: 'Masih bagus' },
  'Perlu Dicek': { cls: 's-wait', label: 'Perlu dicek' },
};
const kondisiUi = (s) => KONDISI_UI[s] || KONDISI_UI['Perlu Dicek'];

const waHref = (hp, text) => {
  const digits = String(hp || '').replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits.startsWith('0') ? '62' + digits.slice(1) : digits}?text=${encodeURIComponent(text)}`;
};

// Nomor job sheet dipotong per kelompok supaya tidak patah di kolom sempit.
const jobSheet = (b) => {
  const n = String(b.id).padStart(5, '0');
  return `CC-${new Date(b.created_at || Date.now()).getFullYear()}-${n}`;
};

// Halaman tracking: ringkasan kendaraan, empat tahap, lembar pengecekan teknis,
// lalu biaya & persetujuan. Warna hanya dipakai untuk satu angka yang menentukan.
function tracking(b) {
  const t = TRACK[b.status] || TRACK['Menunggu Verifikasi'];
  const selesai = b.status === 'Selesai';
  const cek = b.pengecekan;
  const cekItems = cek ? cek.items : [];
  const disetujui = cek && cek.status === 'Disetujui';
  const butuhPersetujuan = b.status === 'Menunggu Persetujuan';
  const ditutup = ['Ditolak', 'Dibatalkan'].includes(b.status);

  // Biaya: temuan berbiaya dari laporan; tanpa laporan, harga layanan saat booking.
  const estimasi = cek
    ? cekItems.reduce((s, i) => s + i.estimasi_biaya, 0)
    : b.layanan.reduce((s, l) => s + l.harga, 0);
  const subtotal = [...b.layanan.map((l) => l.harga), ...b.sparepart.map((s) => s.harga * s.qty)].reduce((a, n) => a + n, 0);
  const total = b.invoice_total ?? estimasi;
  const lunas = b.invoice_status === 'Lunas';
  const temuanBerbiaya = cekItems.filter((i) => i.estimasi_biaya > 0);
  const jumlahBiaya = temuanBerbiaya.length;
  const biayaLabel = b.invoice_id ? 'Total tagihan' : 'Total estimasi';
  // Rincian invoice mengikuti komposisi tagihan sebenarnya: jasa + sparepart.
  const invoiceLines = [
    ...b.layanan.map((l) => ({ nama: l.nama_servis, harga: l.harga })),
    ...(b.layanan_lain ? [{ nama: b.layanan_lain, harga: 0 }] : []),
    ...b.sparepart.map((s) => ({ nama: s.nama, qty: s.qty, harga: s.harga * s.qty })),
  ];
  const jumlahItem = b.invoice_id ? invoiceLines.length : jumlahBiaya;

  const diterima = !['Menunggu Verifikasi', 'Ditolak', 'Dibatalkan'].includes(b.status);
  // Booking lama bisa saja tidak punya laporan pengecekan, jadi teks tahap
  // mengikuti status, bukan sekadar ada/tidaknya laporan.
  const cekSelesai = !!cek || ['Dikerjakan', 'Selesai'].includes(b.status);
  const langkah = [
    ['car', diterima ? 'Kendaraan tiba' : 'Menunggu kendaraan', diterima ? tgl(b.created_at) : `Jadwal ${tgl(b.tanggal_booking)}`],
    ['clipboard', 'Pengecekan', cekSelesai
      ? (butuhPersetujuan ? 'Menunggu persetujuan' : 'Selesai')
      : (diterima ? 'Sedang berjalan' : 'Belum mulai')],
    ['tools', 'Pengerjaan', b.status === 'Dikerjakan' ? 'Sedang berjalan' : (selesai ? 'Selesai' : (disetujui ? 'Disetujui' : 'Menunggu persetujuan'))],
    ['flag', 'Siap diambil', b.invoice_id ? 'Invoice terbit' : (selesai ? 'Menunggu invoice' : 'Belum')],
  ];

  const wa = waHref(b.bengkel_hp, `Halo ${b.bengkel_nama}, saya ingin bertanya tentang service ${jobSheet(b)} (${namaKendaraan(b)}).`);

  return html`
    <div class="track-head">
      <a class="backbtn" href="#/customer/riwayat" aria-label="Kembali ke Cek Status">${icon('arrow', 18)}</a>
      <div>
        <h1>Laporan pengecekan</h1>
        <p class="muted">${b.bengkel_nama} · ${jobSheet(b)}</p>
      </div>
    </div>

    <section class="veh-banner" aria-label="Ringkasan kendaraan">
      <div class="vb-model">
        <h2>${labelKendaraan({ merk: b.kendaraan_merk, tipe: b.kendaraan_tipe })}</h2>
        <span class="vb-sub">${b.kendaraan_tahun ? `Tahun ${b.kendaraan_tahun}` : ''}${b.kendaraan_tahun ? ' · ' : ''}${b.kendaraan_jenis}</span>
      </div>
      <div class="vb-plate">${b.kendaraan_nopol}</div>
      <dl class="vb-meta">
        <div><dt>Service</dt><dd class="mono">${jobSheet(b)}</dd></div>
        <div><dt>${diterima ? 'Masuk' : 'Jadwal'}</dt><dd>${diterima ? tgl(b.created_at) : tgl(b.tanggal_booking)}</dd></div>
      </dl>
    </section>

    <ol class="track-steps" aria-label="Tahap service">
      ${langkah.map(([ic, title, sub], i) => {
        const now = !selesai && !ditutup && i === t.idx;
        const done = selesai || (!ditutup && i < t.idx);
        return html`<li class="tstep${done ? ' done' : ''}${now ? ' now' : ''}">
          <span class="tdot" aria-hidden="true">${icon(done ? 'check' : ic, 16)}</span>
          <div class="tstep-text"><b>${title}</b><span>${sub || '—'}</span></div>
        </li>`;
      })}
    </ol>

    <div class="cek-layout">
      <section class="sheet" aria-label="Hasil pengecekan teknis">
        <header class="sheet-head">
          <div>
            <h2>Hasil pengecekan teknis</h2>
            ${cek ? html`<p class="muted">${cekItems.length} temuan · diperbarui ${tgl(cek.updated_at)}</p>` : ''}
          </div>
          ${cek ? html`<span class="sheet-stamp">${disetujui ? 'Disetujui' : 'Menunggu persetujuan'}</span>` : ''}
        </header>

        ${cekItems.length ? html`
          <ol class="sheet-rows">
            ${cekItems.map((it, i) => {
              const u = kondisiUi(it.status);
              return html`<li class="sheet-row ${u.cls}">
                <span class="sheet-no mono">${String(i + 1).padStart(2, '0')}</span>
                <div class="sheet-body">
                  <div class="sheet-title">
                    <h3>${it.nama}</h3>
                    <span class="cond"><i aria-hidden="true"></i>${u.label}</span>
                  </div>
                  ${it.kondisi ? html`<p><span class="k">Kondisi</span> ${it.kondisi}</p>` : ''}
                  ${it.rekomendasi ? html`<p><span class="k">Rekomendasi</span> ${it.rekomendasi}</p>` : ''}
                </div>
                <span class="sheet-amt mono">${it.estimasi_biaya > 0 ? rupiah(it.estimasi_biaya) : '—'}</span>
              </li>`;
            })}
          </ol>` : html`
          <div class="sheet-empty">${icon('clipboard', 16)}
            <span>${ditutup ? 'Laporan tidak tersedia karena booking ini ditutup.'
              : selesai ? 'Bengkel tidak melampirkan laporan pengecekan untuk booking ini.'
              : ['Diterima', 'Menunggu Persetujuan'].includes(b.status)
              ? 'Kendaraan sedang diperiksa. Hasil pengecekan muncul di sini.'
              : 'Laporan muncul setelah kendaraan diterima bengkel.'}</span></div>`}

        ${cek && cek.catatan_teknis ? html`
          <div class="sheet-note"><h4>Catatan teknisi</h4><p>${cek.catatan_teknis}</p></div>` : ''}
      </section>

      <aside class="cost" aria-label="Rincian biaya dan persetujuan">
        <h2>Rincian biaya</h2>
        ${b.invoice_id ? html`
          <ul class="cost-lines">
            ${invoiceLines.map((l) => html`
              <li><span>${l.nama}${l.qty ? ` × ${l.qty}` : ''}</span><span class="mono">${l.harga > 0 ? rupiah(l.harga) : '—'}</span></li>`)}
          </ul>`
          : cekItems.length ? html`
          <ul class="cost-lines">
            ${(temuanBerbiaya.length ? temuanBerbiaya : cekItems).map((it) => html`
              <li><span>${it.nama}</span><span class="mono">${it.estimasi_biaya > 0 ? rupiah(it.estimasi_biaya) : '—'}</span></li>`)}
          </ul>`
          : html`<ul class="cost-lines">
            ${b.layanan.map((l) => html`<li><span>${l.nama_servis}</span><span class="mono">${rupiah(l.harga)}</span></li>`)}
            ${b.layanan_lain ? html`<li><span>${b.layanan_lain}</span><span class="mono">—</span></li>` : ''}
          </ul>`}

        <div class="cost-total">
          <span>${biayaLabel}${jumlahItem ? ` · ${jumlahItem} item` : ''}</span>
          <b class="mono">${rupiah(b.invoice_id ? total : estimasi)}</b>
        </div>
        ${b.invoice_id ? html`<p class="cost-sub">Subtotal jasa &amp; sparepart ${rupiah(subtotal)}</p>` : ''}

        ${b.invoice_id ? html`
          <div class="pay-block ${lunas ? 'is-paid' : ''}">
            <div class="pay-line">
              <span>${badge(b.invoice_status)}</span>
              <span class="muted">${lunas
                ? `Dibayar ${b.invoice_tanggal ? tgl(b.invoice_tanggal) : ''}${b.invoice_metode ? ` · ${b.invoice_metode}` : ''}`
                : 'Belum dibayar'}</span>
            </div>
            ${lunas ? '' : html`<form class="pay-form" data-submit="payBooking" data-id="${b.id}">
              <select name="metode" aria-label="Metode pembayaran"><option>QRIS</option><option>Transfer Bank</option><option>E-Wallet</option></select>
              <button class="btn primary" type="submit">Bayar</button>
            </form>`}
          </div>` : selesai ? html`
          <p class="cost-hint">Menunggu bengkel menerbitkan invoice. Tombol pembayaran muncul di sini.</p>` : ''}

        <div class="cost-actions">
          ${butuhPersetujuan ? html`
            <button class="btn primary block" data-action="approveJob" data-id="${b.id}" data-total="${estimasi}">Setujui pengerjaan</button>
            <p class="cost-hint">Bengkel mulai bekerja setelah Anda menyetujui.</p>`
            : disetujui ? html`<p class="cost-done">${icon('check', 16)} Anda menyetujui estimasi ini${cek.disetujui_at ? ` · ${tgl(cek.disetujui_at)}` : ''}</p>`
            : ditutup ? html`<p class="cost-hint">Booking ${b.status.toLowerCase()}, tidak ada pengerjaan.</p>`
            : selesai ? html`<p class="cost-done">${icon('check', 16)} Servis selesai dikerjakan</p>`
            : b.status === 'Dikerjakan' ? html`<p class="cost-done">${icon('check', 16)} Pengerjaan sedang berlangsung</p>`
            : b.status === 'Menunggu Verifikasi' ? html`<p class="cost-hint">Menunggu bengkel mengonfirmasi booking.</p>`
            : html`<p class="cost-hint">Menunggu hasil pengecekan sebelum pengerjaan.</p>`}
          ${wa ? html`<a class="btn ghost block" href="${wa}" target="_blank" rel="noopener noreferrer">${icon('phone', 16)} Tanya teknisi</a>`
            : html`<button class="btn ghost block" data-action="askTeknisi">${icon('phone', 16)} Tanya teknisi</button>`}
        </div>
      </aside>
    </div>

    ${selesai ? html`
      <section class="rate-card" aria-label="Penilaian layanan">
        <div class="rate-intro">
          <h2>Nilai layanan ${b.bengkel_nama}</h2>
          <p class="muted">Penilaian membantu bengkel lain di sekitar Anda.</p>
        </div>
        ${b.rating_skor ? html`
          <div class="rate-done">
            <div class="rate-num"><span class="stars" aria-hidden="true">${stars(b.rating_skor)}</span><span class="rate-score mono">${b.rating_skor}/5</span></div>
            ${b.rating_ulasan ? html`<p class="muted">“${b.rating_ulasan}”</p>` : ''}
          </div>`
          : !b.invoice_id ? html`<p class="rate-locked">Penilaian terbuka setelah invoice terbit.</p>`
          : !lunas ? html`<p class="rate-locked">Lunasi tagihan ${rupiah(total)} untuk menilai.</p>`
          : html`<form class="rate-form" data-submit="rateBooking" data-id="${b.id}">
            <fieldset class="rate-stars">
              <legend>Rating</legend>
              <div class="rate-inputs">
                ${[5, 4, 3, 2, 1].map((n, i) => html`<input type="radio" id="rt-${n}" name="skor" value="${n}" ${i === 0 ? raw('checked') : ''}><label for="rt-${n}" title="${n} bintang" aria-label="${n} bintang">${icon('star', 22)}</label>`)}
              </div>
            </fieldset>
            <label for="rt-ulasan">Ulasan</label>
            <textarea id="rt-ulasan" name="ulasan" rows="3" maxlength="300" placeholder="Kondisi kendaraan, hasil kerja, waktu pengerjaan" data-change="rateCount"></textarea>
            <div class="rate-count"><span id="rt-count">0</span>/300</div>
            <button class="btn primary block" type="submit">Kirim penilaian</button>
          </form>`}
      </section>` : ''}`;
}

actions.cancelBooking = async (el) => { if (!(await confirmDialog('Batalkan booking ini? Tindakan ini tidak dapat dibatalkan.', { title: 'Batalkan booking', confirmLabel: 'Ya, batalkan', danger: true }))) return; await post(`/booking/${el.dataset.id}/batal`); toast('Booking dibatalkan'); ctx.refresh(); };
actions.approveJob = async (el) => {
  const total = el.dataset.total ? rupiah(Number(el.dataset.total)) : 'estimasi ini';
  if (!(await confirmDialog(`Setujui pengerjaan dengan total estimasi ${total}? Bengkel akan mulai mengerjakan sesuai rincian pengecekan.`, { title: 'Setujui pengerjaan', confirmLabel: 'Ya, setujui', icon: icon('check', 22) }))) return;
  await post(`/booking/${el.dataset.id}/setujui`);
  toast('Pengerjaan disetujui. Bengkel akan segera mengerjakan.');
  ctx.refresh();
};
// Bengkel belum mengisi nomor HP: arahkan customer ke halaman kontak.
actions.askTeknisi = () => { toast('Nomor bengkel belum tersedia. Hubungi lewat menu Kontak.', 'error'); location.hash = '#/kontak'; };
actions.payBooking = async (form) => { await post(`/booking/${form.dataset.id}/bayar`, formData(form)); toast('Pembayaran berhasil (simulasi)'); ctx.refresh(); };
actions.rateBooking = async (form) => { await post(`/booking/${form.dataset.id}/rating`, formData(form)); toast('Terima kasih atas penilaian Anda'); ctx.refresh(); };
// Hitungan karakter ulasan (maks 300, sama dengan batas di server).
actions.rateCount = (el) => {
  const out = document.getElementById('rt-count');
  if (out) out.textContent = String(el.value.length);
};

// ---------- Akun saya (profil, kendaraan, password) ----------
async function akun() {
  const kv = await api('/customer/kendaraan');
  return html`
    ${pageHead('Akun Saya', `${state.user.nama} · Customer`)}
    ${profilSection()}
    <div class="panel">
      <h2>Kendaraan saya</h2>
      <div class="tablewrap"><table><thead><tr><th>Jenis</th><th>Merk / model</th><th>No. polisi</th><th>Tahun</th><th></th></tr></thead><tbody>
        ${kv.items.length ? kv.items.map((k) => html`<tr><td>${k.jenis}</td><td>${labelKendaraan(k)}</td><td>${k.no_polisi}</td><td>${k.tahun ?? '—'}</td>
          <td><button class="ghost sm danger" data-action="delVehicle" data-id="${k.id}">Hapus</button></td></tr>`) : html`<tr><td colspan="5" class="empty">Belum ada kendaraan tersimpan.</td></tr>`}
      </tbody></table></div>
      <form data-submit="addVehicle" data-veh-prefix="" style="margin-top:14px">
        <label>Tambah kendaraan</label>
        <div class="veh-grid">
          <select name="jenis" data-change="vehicleSync" aria-label="Jenis kendaraan"><option>Motor</option><option>Mobil</option></select>
          <select name="merk" data-change="vehicleSync" aria-label="Merk kendaraan" required>${merkOptions('Motor', '')}</select>
          <select name="tipe" data-change="vehicleSync" aria-label="Tipe kendaraan">${tipeOptions('Motor', '', '')}</select>
          <input name="no_polisi" placeholder="No. polisi (D 1234 AB)" required maxlength="12">
          <select name="tahun" aria-label="Tahun kendaraan">${tahunOptions()}</select>
        </div>
        <input class="veh-lain" name="merk_lain" placeholder="Tulis merk kendaraan (mis. Harley-Davidson)" maxlength="60" hidden>
        <input class="veh-lain" name="tipe_lain" placeholder="Tulis tipe/model kendaraan" maxlength="60" hidden>
        <p class="formnote">Merk atau tipe tidak ada di daftar? Pilih “Lainnya (tulis sendiri)…” lalu isi kolom yang muncul.</p>
        <div class="actions"><button class="primary sm" type="submit">Tambah</button></div>
      </form>
    </div>
    ${passwordSection()}`;
}
actions.addVehicle = async (form) => { await post('/customer/kendaraan', readVehicle(formData(form))); toast('Kendaraan ditambahkan'); ctx.refresh(); };
actions.delVehicle = async (el) => { if (!(await confirmDialog('Hapus kendaraan ini dari daftar Anda?', { title: 'Hapus kendaraan', confirmLabel: 'Hapus', danger: true }))) return; await del(`/customer/kendaraan/${el.dataset.id}`); toast('Kendaraan dihapus'); ctx.refresh(); };

export const views = { cari, marketplace, riwayat, akun };
