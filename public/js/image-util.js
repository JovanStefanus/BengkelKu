// Kompres gambar di browser sebelum dikirim ke server. Foto produk dari ponsel bisa
// beberapa MB; kita perkecil ke maksimal 640px dan JPEG kualitas 0.75 agar payload kecil.
// Hasilnya data URL yang disimpan apa adanya di kolom sparepart.gambar.
const MAX_SIDE = 640;
const QUALITY = 0.75;

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Gagal membaca file'));
    fr.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File bukan gambar yang valid'));
    img.src = src;
  });
}

// Mengembalikan data URL JPEG yang sudah diperkecil. Gambar asli tidak diunggah ke mana pun.
export async function compressImage(file, { maxSide = MAX_SIDE, quality = QUALITY } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('Pilih file gambar (JPG, PNG, atau WEBP)');
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran file terlalu besar (maks. 8 MB)');

  const raw = await readAsDataURL(file);
  const img = await loadImage(raw);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const cx = canvas.getContext('2d');
  // Latar putih agar PNG transparan tidak menjadi hitam saat diubah ke JPEG.
  cx.fillStyle = '#ffffff';
  cx.fillRect(0, 0, w, h);
  cx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}
