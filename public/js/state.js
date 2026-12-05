export const DEFAULT_LOC = { lat: -6.9175, lng: 107.6191, label: 'Pusat Kota Bandung (lokasi default — klik "Gunakan lokasi saya" untuk GPS)', real: false };
export const DEFAULT_CARI = { jenis: 'Motor', keluhan: '', id_kendaraan: '', k_merk: '', k_tipe: '', k_nopol: '', k_tahun: '' };
export const DEFAULT_CARI_PUB = { jenis: 'Semua', merk: '', tipe: '', nopol: '', keluhan: '', radius: 10, sort: 'dekat' };

function loadCart() {
  try { const c = JSON.parse(localStorage.getItem('bk_cart') || '[]'); return Array.isArray(c) ? c : []; } catch { return []; }
}

export const state = {
  user: null,
  cfg: { demo: false },
  loc: { ...DEFAULT_LOC },
  radius: 10,
  marketQ: '', marketKat: '',
  cart: loadCart(),
  kendaraan: [],
  market: new Map(),
  edit: null,
  cariPub: { ...DEFAULT_CARI_PUB },
  cari: { ...DEFAULT_CARI },
};
export const saveCart = () => localStorage.setItem('bk_cart', JSON.stringify(state.cart));
