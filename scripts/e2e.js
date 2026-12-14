'use strict';
/**
 * End-to-end proof run for the Virtue Tap prototype.
 * Boots a throwaway server on :3100 with its own database, drives the whole flow
 * with a real browser (create card -> invite -> client sets password -> edits ->
 * public page updates), asserts the permanent link never changes, and captures
 * screenshots at phone and desktop widths.
 */
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || (3300 + Math.floor(Math.random() * 500)));
const BASE = `http://localhost:${PORT}`;
const DB = '/tmp/e2e-cards.db';
const OUT = process.env.SHOT_DIR || '/downloads/nfc-proof';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

// The edit step uploads a photo. Generate one if it is not already there, so the
// test runs from a clean checkout without any extra setup.
const PHOTO = process.env.E2E_PHOTO || '/tmp/rohan-photo.png';
function ensurePhoto(file) {
  if (fs.existsSync(file)) return file;
  const zlib = require('zlib');
  const w = 240, h = 240;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    for (let x = 0; x < w; x++) {
      raw[row + 1 + x * 3] = 90 + Math.floor((x * 80) / w);
      raw[row + 2 + x * 3] = 60 + Math.floor((y * 100) / h);
      raw[row + 3 + x * 3] = 200;
    }
  }
  let table = null;
  const crc32 = (buf) => {
    if (!table) {
      table = [];
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]));
  console.log('generated test photo:', file);
  return file;
}

const T0 = Date.now();
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const t = ((Date.now() - T0) / 1000).toFixed(1);
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${t}s] ${name}${detail ? '  — ' + detail : ''}`);
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  const t = Date.now();
  await page.screenshot({ path: file, fullPage: true });
  console.log(`shot: ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  return file;
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url + '/healthz');
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(DB + suffix, { force: true });

  const env = { ...process.env, PORT: String(PORT), BASE_URL: BASE, DB_PATH: DB, NODE_NO_WARNINGS: '1' };
  execFileSync('node', ['scripts/seed.js'], { cwd: ROOT, env, stdio: 'inherit' });

  const server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverDied = null;
  server.stdout.on('data', (d) => process.stdout.write('[srv] ' + d));
  server.stderr.on('data', (d) => { process.stdout.write('[srv:err] ' + d); if (/EADDRINUSE|Error:/.test(String(d))) serverDied = String(d).slice(0, 200); });
  server.on('exit', (code) => { if (!server.killed) serverDied = 'server exited with code ' + code; });
  try { await waitForServer(BASE); } catch (e) { throw new Error('server did not start on ' + BASE + (serverDied ? ' — ' + serverDied : '')); }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=2', '--hide-scrollbars']
  });

  try {
    /* ---------------------------------------------- 1. agency admin */
    const admin = await browser.newPage();
    admin.on('response', async (r) => {
      if (r.request().method() !== 'POST') return;
      let t = ''; try { t = (await r.text()).slice(0, 200); } catch {}
      console.log('  [POST]', r.url(), r.status(), t.replace(/\s+/g, ' '));
    });
    await admin.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
    await admin.goto(BASE + '/login', { waitUntil: 'load' });
    await admin.type('#email', 'admin@virtueworld.in');
    await admin.type('#password', 'Virtue@2026');
    await Promise.all([admin.waitForNavigation({ waitUntil: 'load' }), admin.click('form[action="/login"] button[type=submit]')]);
    check('admin signs in and lands on the console', admin.url().endsWith('/admin'), admin.url());
    await shot(admin, '01-admin-cards.png');

    /* ---------------------------------------------- 2. create a card */
    await admin.goto(BASE + '/admin/cards/new', { waitUntil: 'load' });
    await admin.type('#full_name', 'Rohan Mehta');
    await admin.type('#title', 'Brand Consultant');
    await admin.type('#company', 'Mehta Brand Studio');
    await admin.type('#phone', '+91 98661 30045');
    await admin.type('#email', 'rohan@mehtabrand.in');
    await admin.select('#accent', '#7c3aed');
    await Promise.all([admin.waitForNavigation({ waitUntil: 'load' }), admin.click('form[action="/admin/cards/new"] button[type=submit]')]);
    const cardUrl = admin.url();
    check('new card is created with its own permanent link', /\/admin\/cards\/card_/.test(cardUrl), cardUrl);

    const publicUrl = await admin.$eval('#puburl', (el) => el.value);
    const inviteUrl = await admin.$eval('#inv', (el) => el.value).catch(() => '');
    const slug = publicUrl.split('/c/')[1];
    check('card has a permanent public link', /^https?:\/\/.+\/c\/[a-z0-9]{4}-[a-z0-9]{4}$/.test(publicUrl), publicUrl);
    check('invite link was issued for the client', /\/claim\//.test(inviteUrl), inviteUrl);
    await shot(admin, '02-admin-card-detail.png');

    /* ---------------------------------------------- 3. client claims the invite */
    const ctx = await browser.createBrowserContext();
    const client = await ctx.newPage();
    await client.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
    await client.goto(inviteUrl, { waitUntil: 'load' });
    await shot(client, '03-client-invite.png');
    await client.type('#password', 'RohanCard#2026');
    await client.type('#password2', 'RohanCard#2026');
    await Promise.all([client.waitForNavigation({ waitUntil: 'load' }), client.click('form[action^="/claim/"] button[type=submit]')]);
    check('client sets a password and lands in their own editor', client.url().includes('/dashboard'), client.url());
    await shot(client, '04-client-dashboard.png');

    /* ---------------------------------------------- 4. client edits details */
    await client.$eval('#phone', (el) => { el.value = ''; });
    await client.type('#phone', '+91 98661 99999');
    await client.type('#about', 'Brand systems and packaging for D2C labels. Hyderabad, working pan-India.');
    await client.type('#email', 'rohan@mehtabrand.in');
    await client.type('#whatsapp', '+91 98661 99999');
    await client.type('#website', 'mehtabrand.in');
    await client.type('#instagram', '@mehtabrand');
    await client.type('#linkedin', 'in/rohan-mehta');
    const photoInput = await client.$('#photo');
    if (photoInput) await photoInput.uploadFile(ensurePhoto(PHOTO));
    await Promise.all([client.waitForNavigation({ waitUntil: 'load' }), client.click('form[action="/dashboard"] button[type=submit]')]);
    check('client edit saves', client.url().includes('m=saved'), client.url());

    /* ---------------------------------------------- 5. public page reflects the edit */
    const pub = await ctx.newPage();
    await pub.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await pub.goto(publicUrl, { waitUntil: 'load' });
    const bodyText = await pub.evaluate(() => document.body.innerText);
    check('public page shows the client\'s new phone number', bodyText.includes('98661 99999'), '');
    check('public page no longer shows the old number', !bodyText.includes('30045'), '');
    check('public page shows the new about line', bodyText.includes('Brand systems and packaging'), '');
    check('public page still lives at the same permanent link', pub.url() === publicUrl, pub.url());
    const imgSrc = await pub.$eval('.pub-avatar img', (el) => el.getAttribute('src')).catch(() => '');
    check('uploaded photo is served on the public page', /\/photo\//.test(imgSrc), imgSrc);
    await shot(pub, '05-public-card-mobile.png');

    await pub.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
    await pub.reload({ waitUntil: 'load' });
    await shot(pub, '06-public-card-desktop.png');

    /* ---------------------------------------------- 6. save-to-contacts */
    const vcf = await fetch(`${publicUrl}/vcard`).then(async (r) => ({
      type: r.headers.get('content-type'),
      disp: r.headers.get('content-disposition'),
      body: await r.text()
    }));
    const iphone = await fetch(`${publicUrl}/vcard`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } })
      .then(async (r) => ({ type: r.headers.get('content-type'), disp: r.headers.get('content-disposition') }));
    check('on iPhone the contact file opens inline, so Contacts pops out',
      /text\/vcard/.test(iphone.type) && /inline/.test(iphone.disp), `${iphone.type} · ${iphone.disp}`);
    check('on Android and desktop the same link saves a .vcf',
      /text\/vcard/.test(vcf.type) && /attachment/.test(vcf.disp), `${vcf.type} · ${vcf.disp}`);
    check('contact file holds the current details',
      vcf.body.includes('BEGIN:VCARD') && vcf.body.includes('TEL;TYPE=CELL,VOICE:+91 98661 99999') && vcf.body.includes('FN:Rohan Mehta'),
      '');
    check('contact file carries the card photo inside it', /PHOTO;ENCODING=b;TYPE=/.test(vcf.body), '');
    // structural check: every line is a folded continuation or a PROPERTY:value
    const badLine = vcf.body.split('\r\n').filter((l) => l && !/^[ \t]/.test(l) && !/^[A-Z0-9-]+(;[^:]*)?:/.test(l));
    check('contact file is well-formed vCard 3.0 (no broken lines)', badLine.length === 0, badLine.slice(0, 2).join(' | '));

    const direct = await fetch(`${BASE}/t/${slug}`).then(async (r) => ({ status: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition') }));
    check('straight-to-contact tag link serves the contact file', direct.status === 200 && /text\/vcard/.test(direct.type), `${direct.type} · ${direct.disp}`);

    // click the actual button in the browser and confirm a real file lands
    const dl = '/tmp/e2e-downloads';
    fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
    const cdp = await browser.target().createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true });
    const dlPage = await browser.newPage();
    await dlPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await dlPage.goto(publicUrl, { waitUntil: 'load' });
    await dlPage.click('.pub-save');
    let got = [];
    for (let i = 0; i < 30; i++) {
      got = fs.readdirSync(dl).filter((f) => f.endsWith('.vcf'));
      if (got.length) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!got.length) console.log('  download dir:', fs.readdirSync(dl).join(',') || '(empty)');
    check('tapping Save to contacts downloads a .vcf', got.length === 1, got.join(',') || 'none');
    if (got.length) {
      const saved = fs.readFileSync(path.join(dl, got[0]), 'utf8');
      check('downloaded contact opens with the new phone number', saved.includes('98661 99999'), '');
    }

    /* ---------------------------------------------- 7. QR */
    const qr = await fetch(`${BASE}/qr/${slug}.png?size=1200`);
    const qrBuf = Buffer.from(await qr.arrayBuffer());
    fs.writeFileSync(path.join(OUT, 'qr-1200.png'), qrBuf);
    check('print-size QR renders as a PNG', qr.ok && qrBuf.length > 2000, `${qrBuf.length} bytes`);
    const qrSvg = await fetch(`${BASE}/qr/${slug}.svg`).then((r) => r.text());
    check('vector QR renders as SVG', qrSvg.startsWith('<svg'), '');

    /* ---------------------------------------------- 8. client QR + tag screens */
    await client.goto(BASE + '/dashboard/qr', { waitUntil: 'load' });
    await shot(client, '07-client-qr-tag.png');
    await client.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await client.goto(BASE + '/dashboard', { waitUntil: 'load' });
    await shot(client, '08-client-dashboard-mobile.png');

    /* ---------------------------------------------- 9. admin tag + print sheet */
    const cardId = cardUrl.split('/admin/cards/')[1].split('?')[0];
    await admin.goto(`${BASE}/admin/cards/${cardId}/tag`, { waitUntil: 'load' });
    await shot(admin, '09-admin-write-tag.png');
    await admin.goto(`${BASE}/admin/cards/${cardId}/print`, { waitUntil: 'load' });
    await shot(admin, '10-print-sheet.png');

    /* ---------------------------------------------- 10. taps, pause, 404 */
    const before = await fetch(`${BASE}/c/${slug}`).then((r) => r.text());
    check('public page renders without a session', before.includes('Rohan Mehta'), '');
    const tapsNow = await admin.evaluate(async (u) => {
      const r = await fetch(u); return r.status;
    }, `${BASE}/healthz`);
    check('server healthy after the whole flow', tapsNow === 200, '');

    await admin.goto(BASE + '/admin', { waitUntil: 'load' });
    const tapsText = await admin.$eval('.table tbody tr td:nth-child(4)', (el) => el.textContent.trim());
    check('a tap from a real device was counted', Number(tapsText) >= 1, `taps=${tapsText}`);

    const missing = await fetch(`${BASE}/c/zzzz-zzzz`);
    check('unknown link returns a clean 404 page', missing.status === 404, String(missing.status));

    /* ---------------------------------------------- 11. pause flow */
    const cardPage = await browser.newPage();
    await cardPage.goto(`${BASE}/admin/cards/${cardId}`, { waitUntil: 'load' });
    await Promise.all([
      cardPage.waitForNavigation({ waitUntil: 'load' }),
      cardPage.evaluate(() => document.querySelector('form[action$="/status"] button').click())
    ]);
    const paused = await fetch(publicUrl);
    const pausedBody = await paused.text();
    check('paused card hides details but keeps the link alive', paused.status === 410 && pausedBody.includes('This card is paused'), String(paused.status));

    /* ---------------------------------------------- 12. agency overview with all cards */
    await admin.goto(BASE + '/admin', { waitUntil: 'load' });
    await admin.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
    await shot(admin, '11-admin-overview.png');
    await admin.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await admin.reload({ waitUntil: 'load' });
    await shot(admin, '12-admin-mobile.png');
  } finally {
    await browser.close();
    server.kill('SIGTERM');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) { console.log('FAILURES:', failed.map((f) => f.name).join('; ')); process.exitCode = 1; }
})().catch((e) => { console.error('E2E crashed:', e); process.exitCode = 1; });
