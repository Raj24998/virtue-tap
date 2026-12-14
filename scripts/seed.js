'use strict';
/** Local demo data: the agency admin plus two cards. Uses DATABASE_URL if set. */
const bcrypt = require('bcryptjs');
const S = require('../lib/store');
const { newCardId, newSlug, newToken, nowIso } = require('../lib/util');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@virtueworld.in').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Virtue@2026';

async function upsertAdmin() {
  const existing = await S.get('SELECT * FROM accounts WHERE email = ?', [ADMIN_EMAIL]);
  const hash = bcrypt.hashSync(ADMIN_PASSWORD, 11);
  if (existing) {
    await S.run('UPDATE accounts SET password_hash = ?, role = ? WHERE id = ?', [hash, 'admin', existing.id]);
    return existing.id;
  }
  const id = 'acct_admin_' + newToken(6).replace(/[^a-z0-9]/gi, '');
  await S.run('INSERT INTO accounts (id, role, email, password_hash, name, created_at) VALUES (?,?,?,?,?,?)',
    [id, 'admin', ADMIN_EMAIL, hash, 'Virtue World', nowIso()]);
  return id;
}

async function makeCard(c) {
  const cardId = newCardId();
  let slug = newSlug();
  while (await S.get('SELECT 1 AS x FROM cards WHERE slug = ?', [slug])) slug = newSlug();
  const accountId = 'acct_' + newToken(6).replace(/[^a-z0-9]/gi, '');
  const ts = nowIso();
  await S.run('INSERT INTO accounts (id, role, email, password_hash, name, created_at) VALUES (?,?,?,?,?,?)',
    [accountId, 'client', c.email, c.claimed ? bcrypt.hashSync(c.password, 11) : null, c.full_name, ts]);
  await S.run(`INSERT INTO cards (id, slug, account_id, full_name, title, company, phone, email, whatsapp, website,
      instagram, linkedin, about, accent, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [cardId, slug, accountId, c.full_name, c.title, c.company, c.phone, c.email, c.whatsapp || '', c.website || '',
      c.instagram || '', c.linkedin || '', c.about || '', c.accent, ts, ts]);
  if (!c.claimed) {
    await S.run('INSERT INTO invites (token, account_id, card_id, expires_at, created_at) VALUES (?,?,?,?,?)',
      [newToken(24), accountId, cardId, new Date(Date.now() + 7 * 864e5).toISOString(), ts]);
  }
  return { cardId, slug, email: c.email };
}

(async () => {
  const info = await S.init();
  await upsertAdmin();
  const cards = await S.count('SELECT COUNT(*) AS n FROM cards');
  if (cards === 0) {
    const a = await makeCard({
      full_name: 'Ayesha Rao', title: 'Founder & Principal Designer', company: 'Rao Interiors',
      phone: '+91 98490 42110', email: 'ayesha@raointeriors.in', whatsapp: '+91 98490 42110',
      website: 'raointeriors.in', instagram: '@raointeriors', linkedin: 'in/ayesha-rao',
      about: 'Interiors for restaurants, cafes and homes across Hyderabad. Twelve years, 80+ spaces.',
      accent: '#0f766e', password: 'Card@2026', claimed: true
    });
    const b = await makeCard({
      full_name: 'Vikram Shetty', title: 'Director', company: 'Shetty Logistics',
      phone: '+91 90000 11223', email: 'vikram@shettylogistics.in', website: 'shettylogistics.in',
      accent: '#1d4ed8', password: 'Card@2026', claimed: false
    });
    console.log('seeded cards:', a.slug, b.slug);
  }
  console.log(`storage: ${info.driver}`);
  console.log(`admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log('client demo: ayesha@raointeriors.in / Card@2026');
  await S.close();
})().catch((err) => { console.error('seed failed:', err.message); process.exit(1); });
