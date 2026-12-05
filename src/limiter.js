// Pembatas percobaan login sederhana (in-memory) per IP + email.
// `keyOf` bisa diganti agar middleware yang sama dipakai untuk endpoint lain,
// mis. asisten AI yang dibatasi per akun (bukan per email di body).
module.exports = function createLimiter({ windowMs = 15 * 60 * 1000, max = 10, keyOf, message } = {}) {
  const hits = new Map();
  const key = keyOf || ((req) => `${req.ip}|${String(req.body?.email || '').toLowerCase()}`);
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, 60 * 1000).unref();

  const middleware = (req, res, next) => {
    const k = key(req), now = Date.now();
    let h = hits.get(k);
    if (!h || h.reset < now) { h = { count: 0, reset: now + windowMs }; hits.set(k, h); }
    if (++h.count > max) {
      return res.status(429).json({ error: message || 'Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.' });
    }
    next();
  };
  middleware.clear = (req) => hits.delete(key(req));
  return middleware;
};
