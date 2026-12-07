// Impor bengkel motor/mobil di Bandung Raya dari OpenStreetMap.
//
// Sumber data (pilih dengan --source):
//   photon    (default) — indeks pencarian OpenStreetMap (photon.komoot.io), cepat & global
//   overpass  — Overpass API (lebih lengkap bila server tersedia)
//
// Data © kontributor OpenStreetMap, lisensi ODbL (https://www.openstreetmap.org/copyright).
//
// Pemakaian:
//   npm run import:osm
//   npm run import:osm -- --source overpass
//   npm run import:osm -- --limit 25
//   npm run import:osm -- --dry-run
//   npm run import:osm -- --file src/data/bengkel-bandung.json
//
// Setiap bengkel baru dibuatkan akun mitra, 1 mekanik, dan layanan contoh
// (harga layanan adalah contoh, bukan data dari OSM). Password akun demo: password123.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

if (fs.existsSync(path.join(__dirname, '..', '.env')) && process.loadEnvFile) {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
}

const db = require('./db');
const { haversine } = require('./util');
const { seedIfEmpty, DEMO_PASSWORD } = require('./seed');

const BBOX = '-6.99,107.49,-6.78,107.78'; // Bandung Raya
const BOUNDS = { minLat: -6.99, maxLat: -6.78, minLng: 107.49, maxLng: 107.78 };
const QUERY = `[out:json][timeout:120];
(
  node["shop"="car_repair"](${BBOX});
  way["shop"="car_repair"](${BBOX});
  relation["shop"="car_repair"](${BBOX});
  node["shop"="motorcycle_repair"](${BBOX});
  way["shop"="motorcycle_repair"](${BBOX});
  relation["shop"="motorcycle_repair"](${BBOX});
  node["amenity"="car_repair"](${BBOX});
  way["amenity"="car_repair"](${BBOX});
);
out center tags;`;

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const PHOTON_TERMS = ['bengkel', 'motor', 'mobil', 'service', 'servis', 'auto', 'garage', 'modifikasi'];
const PHOTON_BBOX = '107.49,-6.99,107.78,-6.78'; // minLng,minLat,maxLng,maxLat
const VALID_SHOP = new Set(['motorcycle_repair', 'car_repair']);

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

const LIMIT = Math.max(1, Math.min(200, Number(arg('--limit', 40)) || 40));
const DRY_RUN = process.argv.includes('--dry-run');
const FILE = arg('--file');
const SOURCE = (arg('--source', 'photon') || 'photon').toLowerCase();

const clean = (v) => (typeof v === 'string' ? v.trim() : '');
const normName = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => normName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'bengkel';
const SKIP_NAME = /stiker|wrapping|\blas\b/i; // bukan bengkel servis kendaraan

function jenisOf(tags) {
  if (tags.shop === 'motorcycle_repair') return 'Motor';
  if (tags.shop === 'car_repair' || tags.amenity === 'car_repair') return 'Mobil';
  return null;
}

// Nama bengkel di Indonesia biasanya menyebut kendaraannya; pakai itu bila lebih jelas dari tag.
function jenisByName(nama, fallback) {
  const n = normName(nama);
  const motor = /\bmotor\b/.test(n);
  const mobil = /\bmobil\b/.test(n);
  if (motor && mobil) return 'Motor & Mobil';
  if (mobil) return 'Mobil';
  if (motor) return 'Motor';
  return fallback;
}

function alamatOf(tags) {
  const full = clean(tags['addr:full']);
  if (full) return full;
  const street = clean(tags['addr:street']);
  const num = clean(tags['addr:housenumber']);
  const city = clean(tags['addr:city']) || clean(tags['addr:town']) || clean(tags['addr:suburb']) || 'Bandung';
  const line = street ? `${street}${num ? ` No. ${num}` : ''}` : '';
  return [line, city].filter(Boolean).join(', ') || 'Bandung, Jawa Barat';
}

function toRow(e) {
  const t = e.tags || {};
  const nama = clean(t.name);
  const jenis = jenisByName(nama, jenisOf(t));
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  if (!nama || SKIP_NAME.test(nama) || !jenis || typeof lat !== 'number' || typeof lng !== 'number') return null;
  return {
    osm: `${e.type}${e.id}`,
    nama: nama.slice(0, 100),
    alamat: alamatOf(t).slice(0, 250),
    lat,
    lng,
    jenis,
    jam: clean(t.opening_hours).slice(0, 100) || '08.00 - 17.00',
  };
}

// File JSON sederhana: [{ nama, alamat, lat, lng, jenis, jam? }]
function rowFromPlain(x = {}) {
  const nama = clean(x.nama || x.name);
  const jenis = ['Motor', 'Mobil', 'Motor & Mobil'].includes(x.jenis) ? x.jenis : jenisByName(nama, null);
  const lat = Number(x.lat);
  const lng = Number(x.lng);
  if (!nama || SKIP_NAME.test(nama) || !jenis || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const key = clean(x.osm) || `file${crypto.createHash('sha1').update(`${nama}|${lat}|${lng}`).digest('hex').slice(0, 8)}`;
  return {
    osm: key,
    nama: nama.slice(0, 100),
    alamat: (clean(x.alamat || x.address).slice(0, 250)) || 'Bandung, Jawa Barat',
    lat,
    lng,
    jenis,
    jam: clean(x.jam).slice(0, 100) || '08.00 - 17.00',
  };
}

// Konversi hasil Photon (GeoJSON OSM) menjadi elemen bergaya Overpass.
function photonElements(data) {
  const feats = Array.isArray(data.features) ? data.features : [];
  return feats
    .filter((f) => {
      const p = f.properties || {};
      return (p.osm_key === 'shop' && VALID_SHOP.has(p.osm_value)) || (p.osm_key === 'amenity' && p.osm_value === 'car_repair');
    })
    .map((f) => {
      const p = f.properties || {};
      const [lng, lat] = f.geometry?.coordinates || [];
      return {
        type: 'node',
        id: p.osm_id ?? `${Math.round((lat || 0) * 1e5)}${Math.round((lng || 0) * 1e5)}`,
        lat,
        lon: lng,
        tags: {
          name: p.name || '',
          shop: p.osm_key === 'shop' ? p.osm_value : undefined,
          amenity: p.osm_key === 'amenity' ? p.osm_value : undefined,
          'addr:street': p.street || '',
          'addr:housenumber': p.housenumber || '',
          'addr:city': p.city || '',
        },
      };
    })
    .filter((e) => typeof e.lat === 'number' && typeof e.lon === 'number'
      && e.lat >= BOUNDS.minLat && e.lat <= BOUNDS.maxLat
      && e.lon >= BOUNDS.minLng && e.lon <= BOUNDS.maxLng);
}

function loadRows(data) {
  if (Array.isArray(data)) return data.map(rowFromPlain).filter(Boolean);
  if (Array.isArray(data.elements)) return data.elements.map(toRow).filter(Boolean);
  if (Array.isArray(data.features)) return photonElements(data).map(toRow).filter(Boolean);
  return [];
}

function servicesFor(jenis) {
  if (jenis === 'Motor') return [['Servis Rutin', 90000, 60], ['Ganti Oli', 75000, 30], ['Setel Rantai & Rem', 60000, 45]];
  if (jenis === 'Mobil') return [['Servis Berkala', 250000, 120], ['Ganti Oli', 150000, 45], ['Spooring & Balancing', 175000, 60]];
  return [['Servis Rutin', 110000, 60], ['Ganti Oli', 90000, 30]];
}

async function fetchOverpass() {
  let lastErr;
  for (const url of ENDPOINTS) {
    try {
      console.log(`[overpass] Mengambil data dari ${url} ...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'BengkelKuDemo/1.0 (import bengkel OSM; demo@example.com)',
        },
        body: 'data=' + encodeURIComponent(QUERY),
        signal: AbortSignal.timeout(120000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      console.error(`[overpass] ${url} gagal: ${e.message}`);
    }
  }
  throw new Error(`Semua endpoint Overpass gagal. Terakhir: ${lastErr?.message}`);
}

async function fetchPhoton() {
  const elements = [];
  const seen = new Set();
  for (const term of PHOTON_TERMS) {
    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(term)}&bbox=${PHOTON_BBOX}&limit=50`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'BengkelKuDemo/1.0 (import bengkel OSM; demo@example.com)', Accept: 'application/json' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const found = photonElements(await res.json());
      let added = 0;
      for (const e of found) {
        const key = `${e.type}${e.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        elements.push(e);
        added += 1;
      }
      console.log(`[photon] "${term}": ${found.length} hasil, ${added} baru`);
    } catch (e) {
      console.error(`[photon] "${term}" gagal: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!elements.length) throw new Error('Photon tidak mengembalikan bengkel');
  return { elements };
}

function isDuplicate(row, list) {
  return list.some((x) => normName(x.nama) === normName(row.nama) && haversine(row.lat, row.lng, x.lat, x.lng) < 0.2);
}

(async () => {
  await db.initDb();
  await seedIfEmpty();

  const data = FILE
    ? JSON.parse(fs.readFileSync(FILE, 'utf8'))
    : SOURCE === 'overpass' ? await fetchOverpass() : await fetchPhoton();

  const valid = loadRows(data).sort((a, b) => a.nama.localeCompare(b.nama));
  const taken = await db.all('SELECT nama, lat, lng FROM bengkel');

  const rows = [];
  let duplicate = 0;
  for (const r of valid) {
    if (rows.length >= LIMIT) break;
    if (isDuplicate(r, taken)) { duplicate += 1; continue; }
    taken.push(r);
    rows.push(r);
  }

  console.log(`[osm] ${valid.length} bengkel valid, ${rows.length} baru, ${duplicate} duplikat dilewati.`);
  if (!rows.length) return;

  if (DRY_RUN) {
    rows.forEach((r) => console.log(`  - ${r.nama} | ${r.jenis} | ${r.alamat} | ${r.lat},${r.lng}`));
    console.log('[osm] Dry-run: tidak ada data yang ditulis.');
    return;
  }

  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  let imported = 0;
  await db.tx(async (t) => {
    for (const r of rows) {
      const ownerEmail = `osm-${slug(r.nama)}-${r.osm}@bengkelku.local`;
      if (await t.get('SELECT 1 FROM users WHERE email = ?', [ownerEmail])) continue;

      const uid = await t.insert('INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [`Mitra ${r.nama}`.slice(0, 100), ownerEmail, hash, 'mitra']);
      const bid = await t.insert('INSERT INTO bengkel (id_pemilik, nama, alamat, lat, lng, jenis, jam_operasional, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uid, r.nama, r.alamat, r.lat, r.lng, r.jenis, r.jam, 'Aktif']);

      const mekEmail = `osm-mek-${slug(r.nama)}-${r.osm}@bengkelku.local`;
      let mekUserId;
      const mekAda = await t.get('SELECT id FROM users WHERE email = ?', [mekEmail]);
      if (mekAda) {
        mekUserId = mekAda.id;
      } else {
        mekUserId = await t.insert('INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, ?)',
          [`Mekanik ${r.nama}`.slice(0, 100), mekEmail, hash, 'mekanik']);
      }
      await t.run('INSERT INTO mekanik (id_user, id_bengkel, nama, spesialisasi) VALUES (?, ?, ?, ?)',
        [mekUserId, bid, `Mekanik ${r.nama}`.slice(0, 100), 'Servis umum']);

      for (const [nama, harga, menit] of servicesFor(r.jenis))
        await t.run('INSERT INTO jenis_servis (id_bengkel, nama_servis, harga, estimasi_menit) VALUES (?, ?, ?, ?)', [bid, nama, harga, menit]);

      imported += 1;
      console.log(`  + ${r.nama} (${r.jenis}) · ${r.alamat}`);
    }
  });

  console.log(`[osm] Selesai: ${imported} bengkel ditambahkan. Data © kontributor OpenStreetMap (ODbL).`);
  console.log('[osm] Akun mitra/mekanik baru memakai password demo: ' + DEMO_PASSWORD);
  await db.end();
})().catch(async (e) => {
  console.error('[osm] Gagal:', e.message);
  try { await db.end(); } catch {}
  process.exitCode = 1;
});
