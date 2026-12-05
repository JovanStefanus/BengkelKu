// Foto stok (Pexels) dengan fallback gradien bila gagal dimuat.
import { raw, esc } from './ui.js';

const url = (id, w = 640) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

export const IMG = {
  hero: url(4489732, 1200),
  garage: [url(3807517), url(3807277), url(3806288), url(4489794), url(2244746), url(6872141)],
  cars: [url(170811), url(210019), url(116675), url(1149137)],
  motos: [url(2116475), url(1413412), url(2611688)],
};

export const garagePhoto = (id = 0) => IMG.garage[Math.abs(Number(id) || 0) % IMG.garage.length];
export const vehiclePhoto = (id = 0, jenis = 'Motor') => {
  const list = jenis === 'Mobil' ? IMG.cars : IMG.motos;
  return list[Math.abs(Number(id) || 0) % list.length];
};

export function photo(src, alt, cls = '', priority = false) {
  const loading = priority ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  return raw(`<div class="photo${cls ? ' ' + cls : ''}"><img src="${esc(src)}" alt="${esc(alt)}" ${loading} decoding="async"></div>`);
}
