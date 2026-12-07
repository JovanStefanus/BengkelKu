// Uji asisten AI tanpa memanggil DeepSeek sungguhan.
// Penyedia tiruan meniru format OpenAI, jadi alur & konteks bisa diperiksa penuh:
// env AI_* harus diset SEBELUM server dimuat agar modul ai.js membaca nilainya.
const fs = require('fs');
const path = require('path');
const http = require('http');
if (fs.existsSync(path.join(__dirname, '..', '.env')) && process.loadEnvFile) process.loadEnvFile(path.join(__dirname, '..', '.env'));

process.env.LOGIN_RATE_MAX = '1000';
process.env.ADMIN_EMAIL = 'admin@bengkelku.id';
process.env.ADMIN_PASSWORD = 'admin12345';
process.env.NODE_ENV = 'test';

let lulus = 0, gagal = 0;
const check = (name, ok, extra = '') => {
  if (ok) { lulus++; console.log('  ok  -', name); }
  else { gagal++; console.log('  GAGAL -', name, extra); }
};

// Penyedia tiruan: merekam body permintaan lalu menjawab seperti DeepSeek.
let ditangkap = [];
const portPenyedia = 0;
function buatPenyedia(handler) {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        ditangkap.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || '{}') });
        handler(res);
      });
    });
    s.listen(portPenyedia, () => resolve(s));
  });
}

(async () => {
  // Fase 1: tanpa API key.
  const app = require(path.join(process.cwd(), 'server'));
  const db = require(path.join(process.cwd(), 'src/db'));
  const { reset } = require(path.join(process.cwd(), 'src/seed'));
  await app.locals.ready;
  await reset();
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  let cookie = '';
  const call = async (method, url, body) => {
    const r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => null) };
  };

  console.log('Tanpa API key');
  await call('POST', '/api/auth/login', { email: 'budi@example.com', password: 'password123', role: 'customer' });
  check('status -> enabled false', (await call('GET', '/api/asisten/status')).data?.enabled === false);
  check('chat -> 503', (await call('POST', '/api/asisten/chat', { pesan: 'halo' })).status === 503);
  check('riwayat tidak bocor saat fitur mati', (await call('POST', '/api/asisten/chat', { pesan: '' })).status === 503);

  console.log('Validasi & hak akses');
  const anon = await fetch(base + '/api/asisten/status');
  check('status butuh login (401)', anon.status === 401);

  server.close();

  // Fase 2: dengan API key + penyedia tiruan, server dimuat ulang.
  const penyedia = await buatPenyedia((res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'Coba **Bengkel Jaya Motor**, 2.5 km, Ganti Oli Rp 85.000.' } }] }));
  });
  process.env.AI_API_KEY = 'sk-uji';
  process.env.AI_BASE_URL = `http://127.0.0.1:${penyedia.address().port}`;
  process.env.AI_MODEL = 'deepseek-chat';

  for (const k of ['../server', '../src/ai', '../src/routes/asisten']) {
    try { delete require.cache[require.resolve(path.join(process.cwd(), 'src/routes/asisten'))]; } catch {}
  }
  delete require.cache[require.resolve(path.join(process.cwd(), 'src/ai.js'))];
  delete require.cache[require.resolve(path.join(process.cwd(), 'src/routes/asisten.js'))];
  delete require.cache[require.resolve(path.join(process.cwd(), 'server.js'))];

  const app2 = require(path.join(process.cwd(), 'server'));
  await app2.locals.ready;
  const server2 = app2.listen(0);
  const base2 = `http://127.0.0.1:${server2.address().port}`;
  cookie = '';
  const call2 = async (method, url, body) => {
    const r = await fetch(base2 + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => null) };
  };

  console.log('Dengan API key (penyedia tiruan)');
  await call2('POST', '/api/auth/login', { email: 'budi@example.com', password: 'password123', role: 'customer' });
  check('status -> enabled true', (await call2('GET', '/api/asisten/status')).data?.enabled === true);

  const r = await call2('POST', '/api/asisten/chat', {
    pesan: 'Bengkel mana untuk rem bunyi?',
    keluhan: 'rem bunyi',
    lat: -6.9175, lng: 107.6191,
    riwayat: [{ role: 'user', isi: 'halo' }],
  });
  check('chat 200 + jawaban', r.status === 200 && /Bengkel Jaya Motor/.test(r.data?.jawaban || ''), JSON.stringify(r.data));

  const body = ditangkap.at(-1)?.body || {};
  const semua = (body.messages || []).map((m) => m.content).join('\n');
  check('memanggil /chat/completions', ditangkap.at(-1)?.url === '/chat/completions');
  check('API key dikirim sebagai Bearer', ditangkap.at(-1)?.auth === 'Bearer sk-uji');
  check('model dari env', body.model === 'deepseek-chat');
  check('stream dimatikan', body.stream === false);
  check('aturan sistem terkirim', /ATURAN WAJIB/.test(semua));
  check('konteks memuat bengkel dari DB', /BENGKEL AKTIF TERDEKAT/.test(semua) && /Bengkel Jaya Motor/.test(semua));
  check('konteks memuat harga layanan', /Ganti Oli Rp 85\.000/.test(semua));
  check('konteks memuat booking milik user', /BOOKING MILIK USER INI/.test(semua));
  check('keluhan user ikut sebagai konteks', /rem bunyi/.test(semua));
  check('riwayat klien diteruskan', (body.messages || []).some((m) => m.content === 'halo'));
  check('pesan terakhir adalah pertanyaan baru', (body.messages || []).at(-1)?.content === 'Bengkel mana untuk rem bunyi?');

  console.log('Pembatasan input');
  const terlaluPanjang = await call2('POST', '/api/asisten/chat', { pesan: 'x'.repeat(700) });
  check('pesan > 600 karakter -> 400', terlaluPanjang.status === 400, String(terlaluPanjang.status));

  console.log('Galat penyedia');
  const penyedia401 = await buatPenyedia((res) => {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'invalid api key' } }));
  });
  process.env.AI_BASE_URL = `http://127.0.0.1:${penyedia401.address().port}`;
  delete require.cache[require.resolve(path.join(process.cwd(), 'src/ai.js'))];
  const ai = require(path.join(process.cwd(), 'src/ai.js'));
  let pesan = '';
  try { await ai.chat([{ role: 'user', content: 'x' }]); } catch (e) { pesan = e.message; }
  check('key ditolak -> pesan ramah, bukan detail mentah', /API key AI ditolak/.test(pesan), pesan);

  penyedia.close(); penyedia401.close(); server2.close();
  await db.end();
  console.log(`\n${lulus} lulus, ${gagal} gagal`);
  process.exit(gagal ? 1 : 0);
})();
