const router = require('express').Router();
const db = require('../db');
const { int } = require('../util');

// Tiap pengguna hanya bisa melihat dan menandai notifikasi miliknya.
router.get('/', async (req, res) => {
  const items = await db.all('SELECT id, judul, pesan, link, dibaca, created_at FROM notifikasi WHERE id_user = ? ORDER BY id DESC LIMIT 50', [req.user.id]);
  const unread = (await db.get('SELECT COUNT(*) AS n FROM notifikasi WHERE id_user = ? AND dibaca = 0', [req.user.id])).n;
  res.json({ items, unread });
});

router.get('/jumlah', async (req, res) => {
  res.json({ unread: (await db.get('SELECT COUNT(*) AS n FROM notifikasi WHERE id_user = ? AND dibaca = 0', [req.user.id])).n });
});

router.post('/baca', async (req, res) => {
  const id = int(req.body?.id, 1);
  if (id) await db.run('UPDATE notifikasi SET dibaca = 1 WHERE id = ? AND id_user = ?', [id, req.user.id]);
  else await db.run('UPDATE notifikasi SET dibaca = 1 WHERE id_user = ?', [req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
