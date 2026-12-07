const db = require('./db');

// Notifikasi in-app. Tidak pernah melempar error agar tidak menggagalkan aksi utama.
async function notify(idUser, judul, pesan, link = null) {
  if (!idUser) return;
  try {
    await db.run('INSERT INTO notifikasi (id_user, judul, pesan, link) VALUES (?, ?, ?, ?)', [idUser, judul, pesan, link]);
  } catch (e) { console.error('[notify]', e.message); }
}
const ownerOf = async (idBengkel) => (await db.get('SELECT id_pemilik FROM bengkel WHERE id = ?', [idBengkel]))?.id_pemilik;
const mekanikUser = async (idMekanik) => (await db.get('SELECT id_user FROM mekanik WHERE id = ?', [idMekanik]))?.id_user;
const admins = async () => (await db.all("SELECT id FROM users WHERE role = 'admin'")).map((r) => r.id);

module.exports = { notify, ownerOf, mekanikUser, admins };
