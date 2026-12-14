'use strict';
/**
 * Make sure there is an agency admin to sign in with, and that the schema exists.
 * Safe to run on every boot: it creates nothing if an admin already exists.
 *
 * Env: ADMIN_EMAIL (default admin@virtueworld.in), ADMIN_PASSWORD (default Virtue@2026).
 * Set ADMIN_PASSWORD in the host's environment for anything public.
 */
const bcrypt = require('bcryptjs');
const S = require('../lib/store');
const { newToken, nowIso } = require('../lib/util');

const EMAIL = (process.env.ADMIN_EMAIL || 'admin@virtueworld.in').trim().toLowerCase();
const PASSWORD = process.env.ADMIN_PASSWORD || 'Virtue@2026';
const NAME = process.env.ADMIN_NAME || 'Virtue World';

if (!process.env.ADMIN_PASSWORD) {
  console.warn('ADMIN_PASSWORD is not set: the admin password is the built-in default from the README. Set ADMIN_PASSWORD in the host environment before the URL is public.');
}

(async () => {
  const info = await S.init();
  const existing = await S.get('SELECT id FROM accounts WHERE email = ?', [EMAIL]);
  if (existing) {
    if (process.env.ADMIN_PASSWORD) {
      await S.run('UPDATE accounts SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(PASSWORD, 11), existing.id]);
      console.log(`admin ${EMAIL} password reset from ADMIN_PASSWORD`);
    } else {
      console.log(`admin ${EMAIL} already exists`);
    }
  } else {
    await S.run('INSERT INTO accounts (id, role, email, password_hash, name, created_at) VALUES (?,?,?,?,?,?)',
      ['acct_admin_' + newToken(6).replace(/[^a-z0-9]/gi, ''), 'admin', EMAIL, bcrypt.hashSync(PASSWORD, 11), NAME, nowIso()]);
    console.log(`admin ${EMAIL} created`);
  }
  console.log(`storage: ${info.driver}`);
  await S.close();
})().catch((err) => { console.error('bootstrap failed:', err.message); process.exit(1); });
