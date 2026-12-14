'use strict';
/**
 * Virtue Tap — NFC digital business card system
 *
 * The one design rule everything follows: a card's public link is permanent.
 * The NFC tag and the printed QR carry that link once. All the fields behind it
 * are edited by the client and can change forever.
 *
 * Storage: set DATABASE_URL to a Postgres URL for a deploy that survives
 * restarts and redeploys. Without it the app uses a local SQLite file, which is
 * what development uses. Uploaded photos live in the same database, so nothing
 * the client changes is lost when a host recycles the disk.
 */
const path = require('path');
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');

const S = require('./lib/store');
const { newCardId, newSlug, newToken, nowIso, plusDays, esc, normaliseUrl } = require('./lib/util');
const V = require('./lib/views');

const PORT = Number(process.env.PORT || 3000);
const BASE_URL_ENV = (process.env.BASE_URL || '').replace(/\/$/, '');
const IS_HTTPS = BASE_URL_ENV.startsWith('https://');

/* Every QR, tag link, invite link and vCard is built from BASE_URL. When it is not
 * set, those links follow the host the request came in on, so a forgotten env var
 * never quietly produces localhost links on a real deploy. */
function baseUrlFor(req) {
  if (BASE_URL_ENV) return BASE_URL_ENV;
  if (!req) return `http://localhost:${PORT}`;
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : `http://localhost:${PORT}`;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false, limit: '200kb' }));

/* ---------------------------------------------------------------- security basics */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-inline'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "base-uri 'none'"
  ].join('; '));
  next();
});

// Same-origin check on every state change (CSRF defence without per-form tokens).
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  const origin = req.get('origin');
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return res.status(403).send('Cross-site request blocked.');
  if (origin && !(BASE_URL_ENV || '').startsWith(origin)) {
    const host = req.get('host');
    try { if (new URL(origin).host !== host) return res.status(403).send('Cross-site request blocked.'); } catch { return res.status(403).send('Bad origin.'); }
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', index: false }));

/* ---------------------------------------------------------------- cookies + sessions */
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function setSessionCookie(res, token, maxAgeSec, req) {
  const bits = [`sid=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (IS_HTTPS || (req && req.secure)) bits.push('Secure');
  res.append('Set-Cookie', bits.join('; '));
}

app.use(async (req, res, next) => {
  req.account = null;
  const token = parseCookies(req).sid;
  if (token) {
    try {
      const row = await S.get(`SELECT s.token, s.expires_at, a.id, a.role, a.email, a.name
        FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token = ?`, [token]);
      if (row && new Date(row.expires_at) > new Date()) {
        req.account = { id: row.id, role: row.role, email: row.email, name: row.name, session: token };
      } else if (row) {
        await S.run('DELETE FROM sessions WHERE token = ?', [token]);
      }
    } catch (err) {
      console.error('session lookup failed', err.message);
    }
  }
  next();
});

async function createSession(accountId) {
  const token = newToken(32);
  await S.run('INSERT INTO sessions (token, account_id, csrf, expires_at, created_at) VALUES (?,?,?,?,?)',
    [token, accountId, newToken(16), plusDays(7), nowIso()]);
  return token;
}

/* ---------------------------------------------------------------- flash via query */
function flashFrom(req) {
  const map = {
    saved: ['ok', 'Saved. Your public card already shows this.'],
    created: ['ok', 'Card created. Send the invite link to your client.'],
    invited: ['ok', 'Fresh invite link issued. The old one no longer works.'],
    paused: ['ok', 'Card paused. The link still resolves, the details are hidden.'],
    active: ['ok', 'Card is back online.'],
    password: ['ok', 'Password set. You are signed in.'],
    photoerr: ['error', 'That photo could not be used. JPG, PNG or WebP, up to 5 MB.'],
    denied: ['error', 'That link has expired or was already used. Ask the agency for a new one.'],
    badlogin: ['error', 'Email or password is wrong.'],
    rate: ['error', 'Too many attempts. Wait a minute and try again.']
  };
  const f = map[req.query.m];
  return f ? V.flashBlock(f[0], f[1]) : '';
}

/* ---------------------------------------------------------------- uploads (stored in the database) */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new Error('Photo must be JPG, PNG or WebP.'), ok);
  }
});

/* ---------------------------------------------------------------- helpers */
async function findCardBySlug(slug) {
  return S.get(`SELECT c.*, a.email AS account_email, a.password_hash
    FROM cards c LEFT JOIN accounts a ON a.id = c.account_id WHERE c.slug = ?`, [slug]);
}

async function findCardById(id) {
  return S.get(`SELECT c.*, a.email AS account_email, a.password_hash
    FROM cards c LEFT JOIN accounts a ON a.id = c.account_id WHERE c.id = ?`, [id]);
}

async function cardForAccount(accountId) {
  return S.get('SELECT * FROM cards WHERE account_id = ?', [accountId]);
}

async function latestInvite(cardId) {
  return S.get('SELECT * FROM invites WHERE card_id = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
    [cardId, nowIso()]);
}

async function issueInvite(cardId, accountId) {
  await S.run('UPDATE invites SET used_at = ? WHERE card_id = ? AND used_at IS NULL', [nowIso(), cardId]);
  const token = newToken(24);
  await S.run('INSERT INTO invites (token, account_id, card_id, expires_at, created_at) VALUES (?,?,?,?,?)',
    [token, accountId, cardId, plusDays(7), nowIso()]);
  return token;
}

async function tapCountsFor(cardId) {
  const week = await S.count('SELECT COUNT(*) AS n FROM taps WHERE card_id = ? AND ts > ?',
    [cardId, new Date(Date.now() - 7 * 864e5).toISOString()]);
  return { week };
}

async function photoFor(card) {
  if (!card || !card.photo) return null;
  const id = String(card.photo).startsWith('/photo/') ? String(card.photo).slice(7) : null;
  if (!id) return null;
  return S.get('SELECT mime, bytes FROM photos WHERE id = ?', [id]);
}

function requireAuth(role) {
  return (req, res, next) => {
    if (!req.account) return res.redirect('/login');
    if (role && req.account.role !== role) return res.redirect(req.account.role === 'admin' ? '/admin' : '/dashboard');
    next();
  };
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ---------------------------------------------------------------- auth routes */
app.get('/', (req, res) => {
  if (!req.account) return res.redirect('/login');
  res.redirect(req.account.role === 'admin' ? '/admin' : '/dashboard');
});

app.get('/login', (req, res) => {
  if (req.account) return res.redirect(req.account.role === 'admin' ? '/admin' : '/dashboard');
  res.send(V.loginPage({ error: req.query.m === 'badlogin' ? 'Email or password is wrong.' : '', email: String(req.query.e || '') }));
});

const attempts = new Map();
app.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const key = email || 'blank';
  const rec = attempts.get(key) || { n: 0, until: 0 };
  if (Date.now() < rec.until) return res.redirect('/login?m=rate');
  const account = await S.get('SELECT * FROM accounts WHERE email = ?', [email]);
  const ok = account && account.password_hash && bcrypt.compareSync(password, account.password_hash);
  if (!ok) {
    rec.n += 1;
    if (rec.n >= 5) { rec.n = 0; rec.until = Date.now() + 60_000; }
    attempts.set(key, rec);
    return res.redirect('/login?m=badlogin&e=' + encodeURIComponent(email));
  }
  attempts.delete(key);
  const token = await createSession(account.id);
  setSessionCookie(res, token, 7 * 86400, req);
  res.redirect(account.role === 'admin' ? '/admin' : '/dashboard');
}));

app.post('/logout', wrap(async (req, res) => {
  if (req.account) await S.run('DELETE FROM sessions WHERE token = ?', [req.account.session]);
  res.append('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.redirect('/login');
}));

/* ---------------------------------------------------------------- photos */
app.get('/photo/:id', wrap(async (req, res) => {
  const row = await S.get('SELECT mime, bytes FROM photos WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).send('Not found');
  res.setHeader('Content-Type', row.mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes));
}));

/* ---------------------------------------------------------------- public card */
app.get('/c/:slug', wrap(async (req, res) => {
  const card = await findCardBySlug(req.params.slug);
  if (!card) return res.status(404).send(V.notFoundCard());
  if (card.status === 'disabled') return res.status(410).send(V.disabledCard(card));
  if (req.query.open === 'vcard') return res.redirect(302, `${baseUrlFor(req)}/t/${card.slug}`);

  // Tap counting: one tap per device per minute, and never from the console itself.
  const ua = String(req.get('user-agent') || '');
  const isPreview = req.query.preview === '1' || (req.account && req.account.role === 'admin');
  if (!isPreview && !/bot|crawl|spider|preview|facebookexternalhit|slackbot|whatsapp/i.test(ua)) {
    const recent = await S.get('SELECT 1 AS x FROM taps WHERE card_id = ? AND ua = ? AND ts > ? LIMIT 1',
      [card.id, ua.slice(0, 180), new Date(Date.now() - 60_000).toISOString()]);
    if (!recent) {
      await S.run('INSERT INTO taps (card_id, ts, ua, source) VALUES (?,?,?,?)',
        [card.id, nowIso(), ua.slice(0, 180), String(req.query.src || 'direct').slice(0, 24)]);
      await S.run('UPDATE cards SET taps = taps + 1, last_tap_at = ? WHERE id = ?', [nowIso(), card.id]);
    }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.send(V.publicCard({ card, baseUrl: baseUrlFor(req) }));
}));

/* ---------------------------------------------------------------- vCard
 * This is what makes a tap turn into a real contact on the phone.
 * Served as text/vcard: iOS Safari and Android Chrome both hand it to the
 * contacts app. The photo travels inside the file, read from the database.
 */
function vcardEsc(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function foldLine(line, width = 72) {
  if (line.length <= width) return line;
  const parts = [];
  for (let i = 0; i < line.length; i += width) parts.push((i === 0 ? '' : ' ') + line.slice(i, i + width));
  return parts.join('\r\n');
}

async function buildVCard(card, base) {
  const url = `${base}/c/${card.slug}`;
  const parts = String(card.full_name).trim().split(/\s+/);
  const first = parts.shift() || '';
  const last = parts.join(' ');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'PRODID:-//Virtue World//Virtue Tap//EN',
    `N:${vcardEsc(last)};${vcardEsc(first)};;;`,
    `FN:${vcardEsc(card.full_name)}`,
    card.company ? `ORG:${vcardEsc(card.company)}` : '',
    card.title ? `TITLE:${vcardEsc(card.title)}` : '',
    card.phone ? `TEL;TYPE=CELL,VOICE:${vcardEsc(card.phone)}` : '',
    card.whatsapp && card.whatsapp !== card.phone ? `TEL;TYPE=CELL:${vcardEsc(card.whatsapp)}` : '',
    card.email ? `EMAIL;TYPE=WORK,INTERNET:${vcardEsc(card.email)}` : '',
    card.website ? `URL:${vcardEsc(normaliseUrl(card.website))}` : '',
    `URL;TYPE=Card:${vcardEsc(url)}`,
    card.instagram ? `X-SOCIALPROFILE;TYPE=instagram:${vcardEsc(card.instagram)}` : '',
    card.linkedin ? `X-SOCIALPROFILE;TYPE=linkedin:${vcardEsc(card.linkedin)}` : '',
    card.x ? `X-SOCIALPROFILE;TYPE=x:${vcardEsc(card.x)}` : '',
    card.about ? `NOTE:${vcardEsc(card.about)}` : '',
    `REV:${new Date().toISOString()}`
  ].filter(Boolean);

  const photo = await photoFor(card);
  if (photo && photo.bytes && Buffer.from(photo.bytes).length <= 400_000) {
    const type = photo.mime === 'image/png' ? 'PNG' : photo.mime === 'image/webp' ? 'WEBP' : 'JPEG';
    lines.push(foldLine(`PHOTO;ENCODING=b;TYPE=${type}:${Buffer.from(photo.bytes).toString('base64')}`));
  }

  lines.push('END:VCARD');
  return lines.join('\r\n') + '\r\n';
}

async function sendVCard(req, res, card) {
  const ua = String(req.get('user-agent') || '');
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const inline = ios || req.query.inline === '1';
  const safe = String(card.full_name).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'contact';
  const body = await buildVCard(card, baseUrlFor(req));
  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${safe}.vcf"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(body);
}

app.get('/c/:slug/vcard', wrap(async (req, res) => {
  const card = await findCardBySlug(req.params.slug);
  if (!card || card.status === 'disabled') return res.status(404).send('Not found');
  await sendVCard(req, res, card);
}));

// Short tap route: an NFC tag pointed here opens the phone's add-contact sheet
// straight away instead of the card page. Same permanent slug.
app.get('/t/:slug', wrap(async (req, res) => {
  const card = await findCardBySlug(req.params.slug);
  if (!card || card.status === 'disabled') return res.status(404).send('Not found');
  await sendVCard(req, res, card);
}));

/* ---------------------------------------------------------------- QR */
app.get('/qr/:file', wrap(async (req, res) => {
  const m = String(req.params.file).match(/^([a-z0-9-]{4,40})\.(png|svg)$/);
  if (!m) return res.status(404).send('Not found');
  const card = await findCardBySlug(m[1]);
  if (!card) return res.status(404).send('Not found');
  const url = `${baseUrlFor(req)}/c/${card.slug}`;
  const size = Math.min(2000, Math.max(200, Number(req.query.size) || 600));
  if (m[2] === 'svg') {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14161a', light: '#ffffff' } });
    res.setHeader('Content-Type', 'image/svg+xml');
    return res.send(svg);
  }
  const png = await QRCode.toBuffer(url, { type: 'png', width: size, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#14161a', light: '#ffffff' } });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(png);
}));

/* ---------------------------------------------------------------- invite claim */
app.get('/claim/:token', wrap(async (req, res) => {
  const inv = await S.get('SELECT * FROM invites WHERE token = ?', [req.params.token]);
  if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) return res.redirect('/login?m=denied');
  const card = await findCardById(inv.card_id);
  const account = await S.get('SELECT * FROM accounts WHERE id = ?', [inv.account_id]);
  res.send(V.authPage({
    title: 'Set your password',
    heading: `Set a password, ${String(card.full_name).split(' ')[0]}`,
    sub: `You are setting up the card for ${card.company || 'your business'}. After this you can edit your own details any time.`,
    body: `
      <form method="post" action="/claim/${encodeURIComponent(req.params.token)}">
        <div class="field"><label for="email">Email</label>
          <input id="email" type="email" value="${esc(account.email)}" readonly></div>
        <div class="field"><label for="password">New password</label>
          <input id="password" name="password" type="password" minlength="8" required autocomplete="new-password">
          <div class="hint">At least 8 characters.</div></div>
        <div class="field"><label for="password2">Repeat password</label>
          <input id="password2" name="password2" type="password" minlength="8" required autocomplete="new-password"></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit" style="width:100%">Set password &amp; open my card</button></div>
      </form>`,
    foot: 'Link valid for 7 days, single use.'
  }));
}));

app.post('/claim/:token', wrap(async (req, res) => {
  const inv = await S.get('SELECT * FROM invites WHERE token = ?', [req.params.token]);
  if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) return res.redirect('/login?m=denied');
  const p1 = String(req.body.password || '');
  const p2 = String(req.body.password2 || '');
  const retry = (heading, error) => res.status(400).send(V.authPage({
    title: 'Set your password', heading, sub: 'Type the same password twice.', error,
    body: `<a class="btn btn-primary" href="/claim/${encodeURIComponent(req.params.token)}" style="width:100%">Try again</a>`
  }));
  if (p1.length < 8) return retry('Password too short', 'Password must be at least 8 characters.');
  if (p1 !== p2) return retry('Passwords do not match', 'Passwords do not match.');
  const hash = bcrypt.hashSync(p1, 11);
  await S.run('UPDATE accounts SET password_hash = ? WHERE id = ?', [hash, inv.account_id]);
  await S.run('UPDATE invites SET used_at = ? WHERE token = ?', [nowIso(), inv.token]);
  const token = await createSession(inv.account_id);
  setSessionCookie(res, token, 7 * 86400, req);
  res.redirect('/dashboard?m=password');
}));

/* ---------------------------------------------------------------- admin */
app.get('/admin', requireAuth('admin'), wrap(async (req, res) => {
  const cards = await S.all(`SELECT c.*, a.email AS account_email, a.password_hash FROM cards c
    LEFT JOIN accounts a ON a.id = c.account_id ORDER BY c.created_at DESC`);
  res.send(V.adminList({ account: req.account, cards, flash: flashFrom(req), baseUrl: baseUrlFor(req) }));
}));

app.get('/admin/cards/new', requireAuth('admin'), (req, res) => {
  res.send(V.adminNew({ account: req.account, flash: flashFrom(req) }));
});

app.post('/admin/cards/new', requireAuth('admin'), wrap(async (req, res) => {
  const full_name = String(req.body.full_name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!full_name || !email.includes('@')) {
    return res.status(400).send(V.adminNew({ account: req.account, error: 'Name and a valid client email are required.', values: req.body }));
  }
  if (await S.get('SELECT 1 AS x FROM accounts WHERE email = ?', [email])) {
    return res.status(409).send(V.adminNew({ account: req.account, error: 'That email already has an account. One card per email in this build.', values: req.body }));
  }
  const cardId = newCardId();
  const accountId = 'acct_' + newToken(9).replace(/[^a-z0-9]/gi, '').slice(0, 12);
  let slug = newSlug();
  while (await S.get('SELECT 1 AS x FROM cards WHERE slug = ?', [slug])) slug = newSlug();
  const ts = nowIso();
  await S.run('INSERT INTO accounts (id, role, email, password_hash, name, created_at) VALUES (?,?,?,?,?,?)',
    [accountId, 'client', email, null, full_name, ts]);
  await S.run(`INSERT INTO cards (id, slug, account_id, full_name, title, company, phone, email, accent, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [cardId, slug, accountId, full_name, String(req.body.title || '').trim(), String(req.body.company || '').trim(),
      String(req.body.phone || '').trim(), '', String(req.body.accent || '#4f46e5'), ts, ts]);
  await issueInvite(cardId, accountId);
  res.redirect('/admin/cards/' + cardId + '?m=created');
}));

app.get('/admin/cards/:id', requireAuth('admin'), wrap(async (req, res) => {
  const card = await findCardById(req.params.id);
  if (!card) return res.status(404).send('Not found');
  const inv = await latestInvite(card.id);
  res.send(V.adminCard({
    account: req.account, card, baseUrl: baseUrlFor(req),
    inviteUrl: inv ? `${baseUrlFor(req)}/claim/${inv.token}` : '',
    claimed: !!card.password_hash,
    flash: flashFrom(req),
    taps7: (await tapCountsFor(card.id)).week
  }));
}));

app.post('/admin/cards/:id/invite', requireAuth('admin'), wrap(async (req, res) => {
  const card = await findCardById(req.params.id);
  if (!card) return res.status(404).send('Not found');
  await issueInvite(card.id, card.account_id);
  res.redirect('/admin/cards/' + card.id + '?m=invited');
}));

app.post('/admin/cards/:id/status', requireAuth('admin'), wrap(async (req, res) => {
  const card = await findCardById(req.params.id);
  if (!card) return res.status(404).send('Not found');
  const status = req.body.status === 'disabled' ? 'disabled' : 'active';
  await S.run('UPDATE cards SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), card.id]);
  res.redirect('/admin/cards/' + card.id + '?m=' + (status === 'disabled' ? 'paused' : 'active'));
}));

app.get('/admin/cards/:id/tag', requireAuth('admin'), wrap(async (req, res) => {
  const card = await findCardById(req.params.id);
  if (!card) return res.status(404).send('Not found');
  res.send(V.tagPage({ account: req.account, card, baseUrl: baseUrlFor(req), flash: flashFrom(req) }));
}));

app.get('/admin/cards/:id/print', requireAuth('admin'), wrap(async (req, res) => {
  const card = await findCardById(req.params.id);
  if (!card) return res.status(404).send('Not found');
  res.send(V.printSheet({ card, baseUrl: baseUrlFor(req) }));
}));

/* ---------------------------------------------------------------- client dashboard */
app.get('/dashboard', requireAuth('client'), wrap(async (req, res) => {
  const card = await cardForAccount(req.account.id);
  if (!card) return res.status(404).send('No card is linked to this account.');
  res.send(V.dashboard({
    account: req.account, card, baseUrl: baseUrlFor(req),
    flash: flashFrom(req), error: '', saved: req.query.m === 'saved',
    tapCounts: await tapCountsFor(card.id)
  }));
}));

app.post('/dashboard', requireAuth('client'), (req, res, next) => {
  upload.single('photo')(req, res, (err) => {
    if (err) return res.redirect('/dashboard?m=photoerr');
    next();
  });
}, wrap(async (req, res) => {
  const card = await cardForAccount(req.account.id);
  if (!card) return res.status(404).send('No card.');
  const b = req.body;
  const clean = (v, max = 120) => String(v || '').trim().slice(0, max);
  const full_name = clean(b.full_name, 80) || card.full_name;

  let photo = card.photo;
  if (req.file) {
    // The image goes into the database, not onto a disk a host can recycle.
    const photoId = newToken(12).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
    await S.run('INSERT INTO photos (id, card_id, mime, bytes, created_at) VALUES (?,?,?,?,?)',
      [photoId, card.id, req.file.mimetype, req.file.buffer, nowIso()]);
    const previous = card.photo;
    photo = '/photo/' + photoId;
    if (previous && String(previous).startsWith('/photo/')) {
      await S.run('DELETE FROM photos WHERE id = ? AND card_id = ?', [String(previous).slice(7), card.id]);
    }
  }

  await S.run(`UPDATE cards SET full_name=?, title=?, company=?, phone=?, email=?, website=?, whatsapp=?,
      instagram=?, linkedin=?, x=?, about=?, accent=?, photo=?, updated_at=? WHERE id=?`,
    [full_name, clean(b.title), clean(b.company), clean(b.phone, 30), clean(b.email, 120), clean(b.website, 160),
      clean(b.whatsapp, 30), clean(b.instagram, 120), clean(b.linkedin, 160), clean(b.x, 80),
      clean(b.about, 240), /^#[0-9a-f]{6}$/i.test(b.accent) ? b.accent : card.accent, photo, nowIso(), card.id]);
  res.redirect('/dashboard?m=saved');
}));

app.get('/dashboard/qr', requireAuth('client'), wrap(async (req, res) => {
  const card = await cardForAccount(req.account.id);
  if (!card) return res.status(404).send('No card.');
  res.send(V.dashboardQr({ account: req.account, card, baseUrl: baseUrlFor(req) }));
}));

/* ---------------------------------------------------------------- misc */
app.get('/healthz', wrap(async (req, res) => {
  const cards = await S.count('SELECT COUNT(*) AS n FROM cards');
  const photos = await S.count('SELECT COUNT(*) AS n FROM photos');
  res.json({ ok: true, driver: S.driver, base_url: baseUrlFor(req), cards, photos });
}));

app.use((req, res) => res.status(404).send(V.notFoundCard()));

app.use((err, req, res, next) => {
  console.error('request failed:', err && err.message);
  if (res.headersSent) return next(err);
  res.status(500).send('Something broke on our side. Try again in a moment.');
});

/* ---------------------------------------------------------------- start */
async function start() {
  const info = await S.init();
  console.log(`storage: ${info.driver}${info.path ? ' (' + info.path + ')' : ''}`);
  if (!BASE_URL_ENV) {
    console.log('BASE_URL is not set: links follow the request host (set BASE_URL to pin them).');
  }
  app.listen(PORT, () => {
    console.log(`Virtue Tap on ${BASE_URL_ENV || 'http://localhost:' + PORT} (port ${PORT})`);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = { app, start };
