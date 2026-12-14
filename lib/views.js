'use strict';
const { esc, initials, hostOf, fmtDate, fmtDay, digits } = require('./util');

/* ---------------------------------------------------------------- icons */
const ICON = {
  phone: '<path d="M6.6 3h2.1l1.5 3.6-1.9 1.3a11 11 0 0 0 5.2 5.2l1.3-1.9L18.4 12v2.1a2.4 2.4 0 0 1-2.6 2.4A14.6 14.6 0 0 1 4.2 5.6A2.4 2.4 0 0 1 6.6 3Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 5.5 8-5.5"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.2 2.3 3.3 5.4 3.3 8.6S14.2 18.3 12 20.6c-2.2-2.3-3.3-5.4-3.3-8.6S9.8 5.7 12 3.4Z"/>',
  whatsapp: '<path d="M12 3.6a8.2 8.2 0 0 0-7 12.5L4 20.4l4.4-1a8.2 8.2 0 1 0 3.6-15.8Z"/><path d="M9.2 8.6c.4-.1.8 0 1 .5l.6 1.2c.1.3 0 .6-.2.8l-.5.4c.5 1 1.2 1.7 2.2 2.1l.4-.5c.2-.2.5-.3.8-.2l1.2.6c.4.2.6.6.5 1-.1.7-.7 1.3-1.4 1.4-1.9.3-4.9-2.3-5.6-4.9-.2-.7.2-1.5 1-1.4Z"/>',
  instagram: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="16.9" cy="7.1" r=".9" fill="currentColor" stroke="none"/>',
  linkedin: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3"/><path d="M8 10.5V17M8 7.6v.1M11.8 17v-3.6a2.1 2.1 0 0 1 4.2 0V17M11.8 10.5V17"/>',
  x: '<path d="M4.6 4.2h3.9l4 5.3 4.6-5.3h2.3l-5.9 6.7 6.2 8.1h-3.9l-4.3-5.7-4.9 5.7H4.3l6.3-7.2L4.6 4.2Z"/>',
  save: '<path d="M12 4.5v10M8.2 11l3.8 3.8 3.8-3.8"/><path d="M4.8 17.5v1.2a1.6 1.6 0 0 0 1.6 1.6h11.2a1.6 1.6 0 0 0 1.6-1.6v-1.2"/>',
  share: '<circle cx="17.5" cy="6" r="2.4"/><circle cx="6.5" cy="12" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="m8.6 10.8 6.8-3.6M8.6 13.2l6.8 3.6"/>',
  qr: '<rect x="3.6" y="3.6" width="6.6" height="6.6" rx="1.4"/><rect x="13.8" y="3.6" width="6.6" height="6.6" rx="1.4"/><rect x="3.6" y="13.8" width="6.6" height="6.6" rx="1.4"/><path d="M13.8 13.8h2.6v2.6h-2.6zM17.8 17.8h2.6v2.6h-2.6zM13.8 20.4h.1M20.4 13.8v.1"/>',
  nfc: '<path d="M6.5 3.8h11a1.7 1.7 0 0 1 1.7 1.7v13a1.7 1.7 0 0 1-1.7 1.7h-11a1.7 1.7 0 0 1-1.7-1.7v-13a1.7 1.7 0 0 1 1.7-1.7Z"/><path d="M9.4 9.2a4.4 4.4 0 0 1 0 5.6M12.2 7.4a7.6 7.6 0 0 1 0 9.2"/>',
  copy: '<rect x="8.6" y="8.6" width="11" height="11" rx="2.2"/><path d="M15.4 5.4H6.6a2.2 2.2 0 0 0-2.2 2.2v8.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  out: '<path d="M15 5.5h2.6A1.9 1.9 0 0 1 19.5 7.4v9.2a1.9 1.9 0 0 1-1.9 1.9H15"/><path d="M11 8.5 14.5 12 11 15.5M4.5 12h10"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  print: '<path d="M7 8.5V4.5h10v4M7 17.5H5.6A1.6 1.6 0 0 1 4 15.9v-4.8A1.6 1.6 0 0 1 5.6 9.5h12.8A1.6 1.6 0 0 1 20 11.1v4.8a1.6 1.6 0 0 1-1.6 1.6H17"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>',
  eye: '<path d="M2.8 12S6 6.2 12 6.2 21.2 12 21.2 12 18 17.8 12 17.8 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.9"/>',
  tap: '<path d="M9 10.5V6.8a1.9 1.9 0 0 1 3.8 0v5.4"/><path d="M12.8 10.6V9.4a1.8 1.8 0 0 1 3.6 0v1.8M16.4 11.4v-.6a1.7 1.7 0 0 1 3.4 0v3.5a5.6 5.6 0 0 1-5.6 5.6h-1.6a5 5 0 0 1-3.6-1.5l-3-3a1.7 1.7 0 0 1 2.4-2.4L9 13.8"/>'
};

function icon(name, extra = '') {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICON[name] || ''}</svg>`;
}

function logo() {
  return `<svg class="logo" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="#14161a"/>
    <path d="M11 12.5h4.1l4.9 12 4.9-12H29l-7.1 16.4h-3.7L11 12.5Z" fill="#fff"/>
    <circle cx="29.4" cy="10.6" r="2.6" fill="#6f6af2"/>
  </svg>`;
}

/* ---------------------------------------------------------------- public card */
function socialLinks(card) {
  const out = [];
  const handle = (v) => {
    const s = String(v || '').trim();
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : 'https://' + s.replace(/^@/, '');
  };
  const ig = handle(card.instagram);
  const li = handle(card.linkedin);
  const xx = handle(card.x);
  if (ig) out.push({ icon: 'instagram', href: ig.startsWith('https://instagram.com') ? ig : (/^https?:\/\/(www\.)?instagram\.com/i.test(ig) ? ig : 'https://instagram.com/' + String(card.instagram).replace(/^@/, '')), label: 'Instagram' });
  if (li) out.push({ icon: 'linkedin', href: /linkedin\.com/i.test(li) ? li : 'https://linkedin.com/in/' + String(card.linkedin).replace(/^@/, ''), label: 'LinkedIn' });
  if (xx) out.push({ icon: 'x', href: /(^https?:\/\/(www\.)?(x|twitter)\.com)/i.test(xx) ? xx : 'https://x.com/' + String(card.x).replace(/^@/, ''), label: 'X' });
  return out;
}

function publicCard({ card, baseUrl, preview = false }) {
  const url = `${baseUrl}/c/${card.slug}`;
  const actions = [];
  if (card.phone) actions.push({ icon: 'phone', label: 'Call', value: card.phone, href: 'tel:' + digits(card.phone) });
  if (card.whatsapp) actions.push({ icon: 'whatsapp', label: 'WhatsApp', value: card.whatsapp, href: 'https://wa.me/' + digits(card.whatsapp).replace(/^\+/, '') });
  if (card.email) actions.push({ icon: 'mail', label: 'Email', value: card.email, href: 'mailto:' + card.email });
  if (card.website) actions.push({ icon: 'globe', label: 'Website', value: hostOf(card.website), href: /^https?:\/\//i.test(card.website) ? card.website : 'https://' + card.website });

  const socials = socialLinks(card);
  const avatar = card.photo
    ? `<img src="${esc(card.photo)}" alt="${esc(card.full_name)}">`
    : `<span aria-hidden="true">${esc(initials(card.full_name))}</span>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(card.full_name)}${card.company ? ' · ' + esc(card.company) : ''}</title>
<meta name="description" content="${esc([card.full_name, card.title, card.company].filter(Boolean).join(' · '))}">
<meta name="theme-color" content="${esc(card.accent)}">
<meta property="og:title" content="${esc(card.full_name)}">
<meta property="og:description" content="${esc([card.title, card.company].filter(Boolean).join(' · '))}">
<link rel="stylesheet" href="/style.css">
${card.photo ? `<link rel="preload" as="image" href="${esc(card.photo)}">` : ''}
</head>
<body class="pub" style="--accent:${esc(card.accent)}">
<main class="pub-wrap">
  <article class="pub-card">
    <div class="pub-hero">
      ${card.company ? `<div class="pub-hero-mark">${esc(card.company)}</div>` : ''}
    </div>
    <div class="pub-avatar">${avatar}</div>
    <div class="pub-id">
      <h1 class="pub-name">${esc(card.full_name)}</h1>
      ${card.title ? `<p class="pub-title">${esc(card.title)}</p>` : ''}
      ${card.company ? `<p class="pub-org">${esc(card.company)}</p>` : ''}
      ${card.about ? `<p class="pub-about">${esc(card.about)}</p>` : ''}
    </div>
    <div class="pub-body">
      <a class="pub-save" href="/c/${esc(card.slug)}/vcard">${icon('save')} Save to contacts</a>
      <p class="pub-save-hint">Adds name, title, phone, email and photo to your phone's contacts.</p>
      <div class="pub-actions">
        ${actions.map((a) => `
        <a class="pub-action" href="${esc(a.href)}"${a.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
          <span class="pub-action-ico">${icon(a.icon)}</span>
          <span class="pub-action-text">
            <span class="pub-action-label">${esc(a.label)}</span>
            <span class="pub-action-value">${esc(a.value)}</span>
          </span>
          <span class="pub-action-go">›</span>
        </a>`).join('')}
      </div>
      ${socials.length ? `<div class="pub-socials">
        ${socials.map((s) => `<a class="pub-social" href="${esc(s.href)}" target="_blank" rel="noopener" aria-label="${esc(s.label)}">${icon(s.icon)}</a>`).join('')}
      </div>` : ''}
      <button class="pub-share" type="button" data-share>${icon('share')} Share this card</button>
      <div class="pub-foot">Tap card · <strong>Virtue Tap</strong></div>
    </div>
  </article>
  ${preview ? '' : `<p class="pub-hint">Details stay live behind this one link. Change them any time; the link, the tag and the printed QR never change.</p>`}
</main>
<script>
document.querySelectorAll('[data-share]').forEach(function (b) {
  b.addEventListener('click', async function () {
    var url = ${JSON.stringify(url)};
    try {
      if (navigator.share) { await navigator.share({ title: document.title, url: url }); return; }
      await navigator.clipboard.writeText(url);
      b.textContent = 'Link copied';
    } catch (e) {}
  });
});
</script>
</body>
</html>`;
}

function disabledCard(card) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Card unavailable</title>
<link rel="stylesheet" href="/style.css"></head>
<body class="pub"><div class="pub-offline">
  <h1>This card is paused</h1>
  <p>The owner of this card has taken it offline. If you need to reach ${esc(card.full_name)}, ask them for a direct number.</p>
</div></body></html>`;
}

function notFoundCard() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Card not found</title>
<link rel="stylesheet" href="/style.css"></head>
<body class="pub"><div class="pub-offline">
  <h1>No card at this link</h1>
  <p>Check the link you were given. Every card link looks like <span class="kbd">/c/xxxx-xxxx</span>.</p>
</div></body></html>`;
}

/* ---------------------------------------------------------------- auth */
function authPage({ title, heading, sub, body, error, foot }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Virtue Tap</title>
<link rel="stylesheet" href="/style.css"></head>
<body class="auth">
<div class="auth-box">
  <div class="auth-brand">${logo()}<span>Virtue Tap</span></div>
  <div class="auth-card">
    <h1>${esc(heading)}</h1>
    ${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
    ${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    ${body}
  </div>
  ${foot ? `<div class="auth-foot">${foot}</div>` : ''}
</div>
</body></html>`;
}

function loginPage({ error, email = '', notice = '' }) {
  return authPage({
    title: 'Sign in',
    heading: 'Sign in',
    sub: 'Agency admin, or a card holder editing their own details.',
    error,
    foot: notice || 'Virtue Tap · prototype build',
    body: `
    <form method="post" action="/login" autocomplete="on">
      <div class="field">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" required value="${esc(email)}" autocomplete="username">
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" required autocomplete="current-password">
      </div>
      <div class="form-actions">
        <button class="btn btn-primary" type="submit" style="width:100%">Sign in</button>
      </div>
    </form>`
  });
}

/* ---------------------------------------------------------------- console shell */
function shell({ title, active, account, body, flash }) {
  const nav = account.role === 'admin'
    ? `<a href="/admin" class="${active === 'cards' ? 'on' : ''}">Cards</a>
       <a href="/admin/cards/new" class="${active === 'new' ? 'on' : ''}">New card</a>`
    : `<a href="/dashboard" class="${active === 'card' ? 'on' : ''}">My card</a>
       <a href="/dashboard/qr" class="${active === 'qr' ? 'on' : ''}">QR &amp; tag</a>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Virtue Tap</title>
<link rel="stylesheet" href="/style.css"></head>
<body>
<div class="app">
  <header class="topbar"><div class="topbar-inner">
    <a class="brand" href="${account.role === 'admin' ? '/admin' : '/dashboard'}">${logo()}
      <span>Virtue Tap<small>${account.role === 'admin' ? 'Agency console' : 'Card holder'}</small></span></a>
    <nav class="nav">${nav}</nav>
    <div class="topbar-right">
      <span class="who">Signed in as <b>${esc(account.name || account.email)}</b></span>
      <form method="post" action="/logout"><button class="btn btn-sm btn-ghost" type="submit">${icon('out')} <span class="signout-label">Sign out</span></button></form>
    </div>
  </div></header>
  <main class="page">
    ${flash || ''}
    ${body}
  </main>
</div>
</body></html>`;
}

function flashBlock(type, msg) {
  if (!msg) return '';
  const cls = type === 'error' ? 'err' : type === 'warn' ? 'warn' : 'ok';
  return `<div class="flash ${cls}">${icon(type === 'error' ? 'x' : 'check')} ${esc(msg)}</div>`;
}

/* ---------------------------------------------------------------- admin: list */
function adminList({ account, cards, flash, baseUrl }) {
  const rows = cards.map((c) => {
    const claimed = !!c.password_hash;
    return `<tr>
      <td class="c-name">
        <div class="cell-name">
          <span class="avatar-xs" style="background:${esc(c.accent)}1a;color:${esc(c.accent)}">${esc(initials(c.full_name))}</span>
          <span><b>${esc(c.full_name)}</b><span>${esc(c.title || '')}${c.company ? ' · ' + esc(c.company) : ''}</span></span>
        </div>
      </td>
      <td class="c-link"><span class="mono">/c/${esc(c.slug)}</span></td>
      <td class="c-status">${c.status === 'disabled'
        ? '<span class="tag off">Paused</span>'
        : (claimed ? '<span class="tag ok">Live</span>' : '<span class="tag warn">Invite pending</span>')}
        <span class="tag only-mobile">${c.taps} taps</span></td>
      <td class="c-taps">${c.taps}</td>
      <td class="c-last muted small">${fmtDay(c.last_tap_at)}</td>
      <td class="c-act" style="text-align:right"><a class="btn btn-sm" href="/admin/cards/${esc(c.id)}">Manage</a></td>
    </tr>`;
  }).join('');

  return shell({
    title: 'Cards', active: 'cards', account, flash,
    body: `
    <div class="page-head">
      <div>
        <h1>Cards</h1>
        <p>Every card has one permanent link. The client edits their own details; the link, the NFC tag and the printed QR stay the same.</p>
      </div>
      <div class="spacer"></div>
      <a class="btn btn-primary" href="/admin/cards/new">${icon('plus')} New card</a>
    </div>
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="k">Cards</div><div class="v">${cards.length}</div><div class="s">in this workspace</div></div>
      <div class="stat"><div class="k">Live</div><div class="v">${cards.filter((c) => c.password_hash && c.status === 'active').length}</div><div class="s">client signed in</div></div>
      <div class="stat"><div class="k">Pending</div><div class="v">${cards.filter((c) => !c.password_hash).length}</div><div class="s">invite not claimed</div></div>
      <div class="stat"><div class="k">Taps</div><div class="v">${cards.reduce((n, c) => n + c.taps, 0)}</div><div class="s">all cards, all time</div></div>
    </div>
    <div class="panel">
      ${cards.length ? `<table class="table">
        <thead><tr><th>Card</th><th>Permanent link</th><th>Status</th><th>Taps</th><th>Last tap</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table>` : `<div class="empty">No cards yet. Create the first one.</div>`}
    </div>`
  });
}

/* ---------------------------------------------------------------- admin: new card */
function adminNew({ account, flash, error, values = {} }) {
  const v = (k, d = '') => esc(values[k] ?? d);
  return shell({
    title: 'New card', active: 'new', account, flash,
    body: `
    <div class="page-head"><div>
      <h1>New card</h1>
      <p>Two things happen at once: the card gets its permanent link, and the client gets an invite to set their own password.</p>
    </div></div>
    ${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    <div class="grid two">
      <form class="panel panel-pad" method="post" action="/admin/cards/new">
        <div class="field-row">
          <div class="field"><label for="full_name">Full name</label><input id="full_name" name="full_name" type="text" required value="${v('full_name')}" placeholder="Ayesha Rao"></div>
          <div class="field"><label for="title">Title</label><input id="title" name="title" type="text" value="${v('title')}" placeholder="Founder"></div>
        </div>
        <div class="field-row">
          <div class="field"><label for="company">Company</label><input id="company" name="company" type="text" value="${v('company')}" placeholder="Rao Interiors"></div>
          <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" value="${v('phone')}" placeholder="+91 98490 00000"></div>
        </div>
        <div class="field">
          <label for="email">Client email (their login)</label>
          <input id="email" name="email" type="email" required value="${v('email')}" placeholder="ayesha@raointeriors.in">
          <div class="hint">This is the address they sign in with. One card per email in this prototype.</div>
        </div>
        <div class="field">
          <label for="accent">Card colour</label>
          <select id="accent" name="accent">
            ${['#4f46e5', '#0f766e', '#b91c1c', '#a16207', '#1d4ed8', '#7c3aed', '#0f172a'].map((c) => `<option value="${c}" ${values.accent === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">Create card &amp; invite</button>
          <a class="btn btn-ghost" href="/admin">Cancel</a>
        </div>
      </form>
      <div class="panel panel-pad">
        <h2 style="margin:0 0 12px;font-size:14px">What the client gets</h2>
        <div class="steps">
          <div class="step"><span class="n"></span><div><h3>A permanent link</h3><p>Something like <span class="kbd">virtuetap.in/c/k3f9-m2xq</span>. It never changes, so the tag is written once.</p></div></div>
          <div class="step"><span class="n"></span><div><h3>Their own login</h3><p>They set a password from the invite link and edit name, phone, email, socials, photo, colour.</p></div></div>
          <div class="step"><span class="n"></span><div><h3>A QR to print</h3><p>Generated from the same link. Download at print size, or print the sheet with the card.</p></div></div>
        </div>
      </div>
    </div>`
  });
}

/* ---------------------------------------------------------------- admin: card detail */
function adminCard({ account, card, inviteUrl, claimed, baseUrl, flash, taps7 }) {
  const publicUrl = `${baseUrl}/c/${card.slug}`;
  return shell({
    title: card.full_name, active: 'cards', account, flash,
    body: `
    <div class="page-head">
      <div>
        <h1>${esc(card.full_name)}</h1>
        <p>${esc([card.title, card.company].filter(Boolean).join(' · '))} · created ${fmtDay(card.created_at)}</p>
      </div>
      <div class="spacer"></div>
      <a class="btn" href="/c/${esc(card.slug)}" target="_blank">${icon('eye')} Open card</a>
      <a class="btn" href="/admin/cards/${esc(card.id)}/print">${icon('print')} Print sheet</a>
    </div>

    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="k">Status</div><div class="v" style="font-size:16px">${card.status === 'disabled' ? 'Paused' : (claimed ? 'Live' : 'Invite pending')}</div><div class="s">${claimed ? 'client can edit' : 'waiting on client'}</div></div>
      <div class="stat"><div class="k">Taps</div><div class="v">${card.taps}</div><div class="s">${taps7} in last 7 days</div></div>
      <div class="stat"><div class="k">Last tap</div><div class="v" style="font-size:15px">${fmtDay(card.last_tap_at)}</div><div class="s">${card.last_tap_at ? fmtDate(card.last_tap_at).split(', ')[1] : 'no taps yet'}</div></div>
      <div class="stat"><div class="k">Updated</div><div class="v" style="font-size:15px">${fmtDay(card.updated_at)}</div><div class="s">by client</div></div>
    </div>

    <div class="detail-grid">
      <div class="stack-14">
        <section class="panel">
          <div class="panel-head"><h2>Permanent link</h2><span class="hint">written to the tag once</span></div>
          <div class="panel-pad">
            <div class="copy-row">
              <input id="puburl" value="${esc(publicUrl)}" readonly>
              <button class="btn btn-sm" type="button" data-copy="puburl">${icon('copy')} Copy</button>
            </div>
            <p class="small muted" style="margin:10px 0 0">This is the URL that goes on the NFC tag and behind the QR. It is fixed: the client can change every field on their card and this stays the same.</p>
            <p class="small muted" style="margin:8px 0 0">Straight-to-contact version, for tags that should open the phone's add-contact sheet first: <span class="mono">/t/${esc(card.slug)}</span></p>
            <div class="divider"></div>
            <div class="row">
              <a class="btn btn-sm" href="/qr/${esc(card.slug)}.png?size=1200" download>${icon('qr')} QR (print, 1200px)</a>
              <a class="btn btn-sm" href="/qr/${esc(card.slug)}.svg" download>SVG</a>
              <a class="btn btn-sm" href="/admin/cards/${esc(card.id)}/tag">${icon('nfc')} Write to tag</a>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>Client access</h2><span class="hint">${claimed ? 'claimed' : 'not claimed'}</span></div>
          <div class="panel-pad">
            ${claimed ? `
              <p class="small" style="margin:0 0 12px">${esc(card.account_email)} has set a password and can edit this card. If they lose access, issue a fresh invite link.</p>
              <form method="post" action="/admin/cards/${esc(card.id)}/invite">
                <button class="btn btn-sm" type="submit">${icon('out')} Issue password reset link</button>
              </form>
              ${inviteUrl ? `<div class="copy-row" style="margin-top:12px"><input id="inv" value="${esc(inviteUrl)}" readonly><button class="btn btn-sm" type="button" data-copy="inv">${icon('copy')} Copy</button></div>
              <p class="small muted" style="margin:8px 0 0">One-time link, valid 7 days. Send it to the client yourself in this prototype; no email is sent.</p>` : ''}
            ` : `
              <p class="small" style="margin:0 0 12px">Send this one-time link to ${esc(card.account_email)}. They set a password and land in their own editor. It expires in 7 days and stops working once used.</p>
              <div class="copy-row"><input id="inv" value="${esc(inviteUrl || '')}" readonly><button class="btn btn-sm" type="button" data-copy="inv">${icon('copy')} Copy</button></div>
              <p class="small muted" style="margin:8px 0 0">In production this goes out by email automatically. The prototype stops at the link.</p>
            `}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2>Card settings</h2></div>
          <div class="panel-pad row">
            <form method="post" action="/admin/cards/${esc(card.id)}/status">
              <input type="hidden" name="status" value="${card.status === 'active' ? 'disabled' : 'active'}">
              <button class="btn btn-sm ${card.status === 'active' ? 'btn-danger' : ''}" type="submit">
                ${card.status === 'active' ? 'Pause this card' : 'Bring card back online'}
              </button>
            </form>
            <span class="small muted">Paused cards show "This card is paused" instead of the details. The link still resolves, so the tag is not wasted.</span>
          </div>
        </section>
      </div>

      <div class="stack-14">
        <section class="panel">
          <div class="panel-head"><h2>QR</h2></div>
          <div class="panel-pad">
            <div class="qr-frame"><img src="/qr/${esc(card.slug)}.png?size=600" alt="QR code for ${esc(card.full_name)}"></div>
            <p class="small muted" style="margin:12px 0 0">Scans to <span class="mono">/c/${esc(card.slug)}</span>. For print, use the 1200px PNG or the SVG.</p>
          </div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Live card</h2></div>
          <div class="panel-pad">
            <div class="mini-card" style="--mini:${esc(card.accent)}">
              <div class="mini-hero"></div>
              <div class="mini-body">
                <div class="mini-avatar">${esc(initials(card.full_name))}</div>
                <div class="mini-name">${esc(card.full_name)}</div>
                <div class="mini-role">${esc([card.title, card.company].filter(Boolean).join(' · '))}</div>
              </div>
            </div>
            <a class="btn btn-sm" style="margin-top:12px;width:100%" href="/c/${esc(card.slug)}" target="_blank">${icon('eye')} See what a tap shows</a>
          </div>
        </section>
      </div>
    </div>
    <script>
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var el = document.getElementById(b.getAttribute('data-copy'));
        try { await navigator.clipboard.writeText(el.value); } catch (e) { el.select(); document.execCommand('copy'); }
        var old = b.innerHTML; b.textContent = 'Copied';
        setTimeout(function () { b.innerHTML = old; }, 1400);
      });
    });
    </script>`
  });
}

/* ---------------------------------------------------------------- tag writer */
function tagPage({ account, card, baseUrl, flash }) {
  const pageUrl = `${baseUrl}/c/${card.slug}`;
  const vcfUrl = `${baseUrl}/t/${card.slug}`;
  return shell({
    title: 'Write tag', active: 'cards', account, flash,
    body: `
    <div class="page-head"><div>
      <h1>Write the tag</h1>
      <p>One URL goes onto the chip, once. After that the tag never needs rewriting, because the details behind the link can change forever.</p>
    </div></div>
    <div class="grid two">
      <section class="panel panel-pad">
        <h2 style="font-size:14px;margin:0 0 4px">What the tag should open</h2>
        <p class="small muted" style="margin:0 0 14px">Both links are permanent. Pick one, then write it.</p>
        <label class="opt">
          <input type="radio" name="target" value="${esc(pageUrl)}" checked>
          <span><b>Open the card page</b>
            <span class="d">Shows the full card, then the person taps Save to contacts. Best for most cards.</span>
            <span class="u">${esc(pageUrl)}</span></span>
        </label>
        <label class="opt">
          <input type="radio" name="target" value="${esc(vcfUrl)}">
          <span><b>Open the phone's contact card</b>
            <span class="d">Skips the page: the add-contact sheet appears on the first tap. Best for sales teams.</span>
            <span class="u">${esc(vcfUrl)}</span></span>
        </label>

        <div class="nfc-state" id="nfc-state" style="margin-top:16px"><span class="dot"></span><span id="nfc-label">Checking this browser for NFC…</span></div>
        <div id="nfc-panel" style="margin-top:12px"></div>

        <div class="divider"></div>
        <h2 style="font-size:13.5px;margin:0 0 10px">If this browser cannot write tags</h2>
        <div class="steps">
          <div class="step"><span class="n"></span><div><h3>Use Chrome on an Android phone</h3><p>Web NFC only exists in Chrome for Android, over HTTPS. Open this page there and tap the write button.</p></div></div>
          <div class="step"><span class="n"></span><div><h3>Or the NFC Tools app</h3><p>Install "NFC Tools" (wakdev), choose Write &gt; Add a record &gt; URL, paste the link above, then hold the phone to the tag.</p></div></div>
          <div class="step"><span class="n"></span><div><h3>Lock the tag only when the link is final</h3><p>Optional: make the tag read-only in the app so nobody can overwrite your card. Locking cannot be undone, so only do it once the link sits on the address you are keeping. A temporary host address will change later.</p></div></div>
        </div>
      </section>
      <section class="panel panel-pad">
        <h2 style="font-size:14px;margin:0 0 10px">What the chip holds</h2>
        <p class="small muted" style="margin:0 0 12px">A single NDEF URL record. A 20-character URL fits NTAG213 (144 bytes) with room to spare; NTAG215 or 216 only matter if you later want more than the link on the chip.</p>
        <div class="copy-row"><input id="puburl" value="${esc(pageUrl)}" readonly><button class="btn btn-sm" type="button" data-copy="puburl">${icon('copy')} Copy</button></div>
        <p class="small muted" style="margin:14px 0 0">Test the tag on two phones before the print run: one iPhone, one Android. Both should land on the card, and the Save button should add the contact.</p>
      </section>
    </div>
    <script>
    (function () {
      var label = document.getElementById('nfc-label');
      var dot = document.querySelector('#nfc-state .dot');
      var panel = document.getElementById('nfc-panel');
      var supported = 'NDEFReader' in window;
      dot.className = 'dot ' + (supported ? 'on' : 'off');
      label.textContent = supported ? 'NFC writer available in this browser' : 'No NFC writer in this browser';
      if (!supported) {
        panel.innerHTML = '<p class="small muted" style="margin:0">Open this page in Chrome on Android to write the tag directly, or use the NFC Tools app with the link you pick above.</p>';
        return;
      }
      var btn = document.createElement('button');
      btn.className = 'btn btn-primary'; btn.type = 'button';
      btn.textContent = 'Write the selected link to a tag';
      var out = document.createElement('p');
      out.className = 'small muted'; out.style.marginTop = '12px';
      panel.appendChild(btn); panel.appendChild(out);
      btn.addEventListener('click', async function () {
        var chosen = document.querySelector('input[name=target]:checked').value;
        try {
          var writer = new NDEFReader();
          out.textContent = 'Hold the phone against the tag…';
          await writer.write({ records: [{ recordType: 'url', data: chosen }] });
          out.textContent = 'Written: ' + chosen + '. Test it now.';
        } catch (e) {
          out.textContent = 'Write failed: ' + e.message;
        }
      });
    })();
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var el = document.getElementById(b.getAttribute('data-copy'));
        try { await navigator.clipboard.writeText(el.value); } catch (e) { el.select(); document.execCommand('copy'); }
        b.textContent = 'Copied';
      });
    });
    </script>`
  });
}

/* ---------------------------------------------------------------- print sheet */
function printSheet({ card, baseUrl }) {
  const publicUrl = `${baseUrl}/c/${card.slug}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Print sheet · ${esc(card.full_name)}</title>
<link rel="stylesheet" href="/style.css"></head>
<body>
<div class="app"><div class="page">
  <div class="page-head no-print">
    <div><h1>Print sheet</h1><p>Three QR sizes for the print floor. Print this page at 100% (no scaling) so the millimetre sizes hold.</p></div>
    <div class="spacer"></div>
    <button class="btn btn-primary" type="button" onclick="window.print()">Print</button>
  </div>
  <div class="sheet">
    <h1>${esc(card.full_name)} — ${esc(card.company || 'card')}</h1>
    <p class="small">${esc(publicUrl)} · slug ${esc(card.slug)}</p>
    <div class="sheet-qrs">
      <div class="sheet-qr"><img src="/qr/${esc(card.slug)}.png?size=1400" style="width:40mm;height:40mm" alt=""><div class="cap">40 mm · back of card</div></div>
      <div class="sheet-qr"><img src="/qr/${esc(card.slug)}.png?size=1400" style="width:30mm;height:30mm" alt=""><div class="cap">30 mm · insert</div></div>
      <div class="sheet-qr"><img src="/qr/${esc(card.slug)}.png?size=1400" style="width:22mm;height:22mm" alt=""><div class="cap">22 mm · small</div></div>
    </div>
    <p class="small" style="margin-top:26px">Scan with any phone camera. Test one print before the run: matte lamination over a QR scans better than gloss under office lights.</p>
  </div>
</div></div>
</body></html>`;
}

/* ---------------------------------------------------------------- client dashboard */
function dashboard({ account, card, baseUrl, flash, error, saved, tapCounts }) {
  const v = (k, d = '') => esc(card[k] ?? d);
  const publicUrl = `${baseUrl}/c/${card.slug}`;
  return shell({
    title: 'My card', active: 'card', account, flash,
    body: `
    <div class="page-head">
      <div>
        <h1>Your card</h1>
        <p>Everything here is live the moment you save. Your link, your NFC tag and your printed QR stay exactly the same.</p>
      </div>
      <div class="spacer"></div>
      <a class="btn" href="/c/${esc(card.slug)}" target="_blank">${icon('eye')} Open card</a>
      <a class="btn" href="/dashboard/qr">${icon('qr')} QR &amp; tag</a>
    </div>
    ${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    ${saved ? `<div class="flash ok">${icon('check')} Saved. Your card page already shows this.</div>` : ''}
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="k">Taps</div><div class="v">${card.taps}</div><div class="s">all time</div></div>
      <div class="stat"><div class="k">This week</div><div class="v">${tapCounts.week}</div><div class="s">last 7 days</div></div>
      <div class="stat"><div class="k">Last tap</div><div class="v" style="font-size:15px">${fmtDay(card.last_tap_at)}</div><div class="s">${card.last_tap_at ? 'someone opened it' : 'no taps yet'}</div></div>
      <div class="stat"><div class="k">Status</div><div class="v" style="font-size:16px">${card.status === 'active' ? 'Live' : 'Paused'}</div><div class="s">${card.status === 'active' ? 'public page is up' : 'agency paused it'}</div></div>
    </div>
    <div class="grid two">
      <form class="panel" id="cardform" method="post" action="/dashboard" enctype="multipart/form-data">
        <div class="panel-head"><h2>Details</h2><span class="hint">saves instantly</span></div>
        <div class="panel-pad">
          <div class="field-row">
            <div class="field"><label for="full_name">Full name</label><input id="full_name" name="full_name" type="text" required value="${v('full_name')}"></div>
            <div class="field"><label for="title">Title</label><input id="title" name="title" type="text" value="${v('title')}" placeholder="Founder"></div>
          </div>
          <div class="field-row">
            <div class="field"><label for="company">Company</label><input id="company" name="company" type="text" value="${v('company')}"></div>
            <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" value="${v('phone')}"></div>
          </div>
          <div class="field-row">
            <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" value="${v('email')}"></div>
            <div class="field"><label for="whatsapp">WhatsApp</label><input id="whatsapp" name="whatsapp" type="tel" value="${v('whatsapp')}" placeholder="+91 98490 00000"></div>
          </div>
          <div class="field"><label for="website">Website</label><input id="website" name="website" type="text" value="${v('website')}" placeholder="yourdomain.in"></div>
          <div class="field"><label for="about">One line about you</label><textarea id="about" name="about" maxlength="240" placeholder="What you do, in one line.">${v('about')}</textarea>
            <div class="hint">Up to 240 characters. Shows under your name.</div></div>
          <div class="field-row">
            <div class="field"><label for="instagram">Instagram</label><input id="instagram" name="instagram" type="text" value="${v('instagram')}" placeholder="@yourhandle"></div>
            <div class="field"><label for="linkedin">LinkedIn</label><input id="linkedin" name="linkedin" type="text" value="${v('linkedin')}" placeholder="in/your-name"></div>
          </div>
          <div class="field-row">
            <div class="field"><label for="x">X</label><input id="x" name="x" type="text" value="${v('x')}" placeholder="@yourhandle"></div>
            <div class="field"><label for="accent">Colour</label>
              <select id="accent" name="accent">
                ${['#4f46e5', '#0f766e', '#b91c1c', '#a16207', '#1d4ed8', '#7c3aed', '#0f172a'].map((c) => `<option value="${c}" ${card.accent === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="photo">Photo</label>
            <div class="row" style="gap:14px">
              <span class="avatar-xs" style="width:52px;height:52px;flex:0 0 52px;font-size:17px;background:${esc(card.accent)}1a;color:${esc(card.accent)}">
                ${card.photo ? `<img src="${esc(card.photo)}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover">` : esc(initials(card.full_name))}
              </span>
              <input id="photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp" style="font-size:12.5px">
            </div>
            <div class="hint">JPG, PNG or WebP, up to 5 MB. A big phone photo is shrunk in the browser before it saves, so it also fits inside the contact file. Square works best. Leave empty to keep the current photo.</div>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">Save changes</button>
            <span class="small muted">Public page: <span class="mono">/c/${esc(card.slug)}</span></span>
          </div>
        </div>
      </form>
      <script>
      // Phone photos are 2-4 MB. The contact file only carries a photo under 400 KB,
      // and the free database is small, so shrink the image here before it is sent.
      (function () {
        var form = document.getElementById('cardform');
        var input = document.getElementById('photo');
        if (!form || !input) return;
        var pending = null;
        input.addEventListener('change', function () {
          var f = input.files && input.files[0];
          if (!f || f.type.indexOf('image/') !== 0 || f.size <= 200 * 1024) return;
          pending = (async function () {
            try {
              var bmp = await createImageBitmap(f);
              var scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
              var w = Math.max(1, Math.round(bmp.width * scale));
              var h = Math.max(1, Math.round(bmp.height * scale));
              var c = document.createElement('canvas');
              c.width = w; c.height = h;
              c.getContext('2d').drawImage(bmp, 0, 0, w, h);
              var blob = null, q = 0.85;
              for (var i = 0; i < 6; i++) {
                blob = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); });
                if (!blob || blob.size <= 320 * 1024) break;
                q = Math.max(0.3, q - 0.15);
              }
              if (blob && blob.size < f.size) {
                var dt = new DataTransfer();
                dt.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
                input.files = dt.files;
              }
            } catch (e) { /* keep the file as chosen */ }
            pending = null;
          })();
        });
        form.addEventListener('submit', function (e) {
          if (pending) { e.preventDefault(); pending.then(function () { form.submit(); }); }
        });
      })();
      </script>
      <div class="stack-14">
        <section class="panel">
          <div class="panel-head"><h2>Your link</h2></div>
          <div class="panel-pad">
            <div class="copy-row"><input id="puburl" value="${esc(publicUrl)}" readonly><button class="btn btn-sm" type="button" data-copy="puburl">${icon('copy')} Copy</button></div>
            <p class="small muted" style="margin:10px 0 0">This is what is written on your card's chip. It never changes, even when you edit your details.</p>
          </div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Your card right now</h2></div>
          <div class="panel-pad">
            <div class="mini-card" style="--mini:${esc(card.accent)}">
              <div class="mini-hero"></div>
              <div class="mini-body">
                <div class="mini-avatar">${esc(initials(card.full_name))}</div>
                <div class="mini-name">${esc(card.full_name)}</div>
                <div class="mini-role">${esc([card.title, card.company].filter(Boolean).join(' · '))}</div>
              </div>
            </div>
            <a class="btn btn-sm" style="margin-top:12px;width:100%" href="/c/${esc(card.slug)}" target="_blank">${icon('eye')} Preview the public page</a>
          </div>
        </section>
      </div>
    </div>
    <script>
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var el = document.getElementById(b.getAttribute('data-copy'));
        try { await navigator.clipboard.writeText(el.value); } catch (e) { el.select(); document.execCommand('copy'); }
        b.textContent = 'Copied';
      });
    });
    </script>`
  });
}

/* ---------------------------------------------------------------- client QR page */
function dashboardQr({ account, card, baseUrl }) {
  const publicUrl = `${baseUrl}/c/${card.slug}`;
  return shell({
    title: 'QR & tag', active: 'qr', account,
    body: `
    <div class="page-head"><div>
      <h1>QR &amp; tag</h1>
      <p>Your card's QR and chip both point at the same permanent link. Download the QR for print, or write a tag yourself from an Android phone.</p>
    </div></div>
    <div class="grid two">
      <section class="panel panel-pad">
        <div class="qr-block">
          <div class="qr-frame"><img src="/qr/${esc(card.slug)}.png?size=600" alt="QR code"></div>
          <div>
            <div class="copy-row"><input id="puburl" value="${esc(publicUrl)}" readonly><button class="btn btn-sm" type="button" data-copy="puburl">${icon('copy')} Copy</button></div>
            <div class="row" style="margin-top:12px">
              <a class="btn btn-sm" href="/qr/${esc(card.slug)}.png?size=1200" download>${icon('qr')} PNG 1200px</a>
              <a class="btn btn-sm" href="/qr/${esc(card.slug)}.svg" download>SVG</a>
            </div>
            <p class="small muted" style="margin:12px 0 0">Print at 25 mm or larger. The QR never needs regenerating.</p>
          </div>
        </div>
      </section>
      <section class="panel panel-pad">
        <h2 style="font-size:14px;margin:0 0 10px">Write your own tag</h2>
        <p class="small muted" style="margin:0 0 12px">Chrome on Android can write the link straight to an NTAG213/215 chip. On iPhone, use the NFC Tools app. Your card also has a straight-to-contact link, <span class="mono">/t/${esc(card.slug)}</span>, which opens the phone's contact sheet on the first tap.</p>
        <div class="nfc-state" id="nfc-state"><span class="dot"></span><span id="nfc-label">Checking this browser…</span></div>
        <div id="nfc-panel" style="margin-top:12px"></div>
      </section>
    </div>
    <script>
    (function () {
      var url = ${JSON.stringify(publicUrl)};
      var label = document.getElementById('nfc-label');
      var dot = document.querySelector('#nfc-state .dot');
      var panel = document.getElementById('nfc-panel');
      var ok = 'NDEFReader' in window;
      dot.className = 'dot ' + (ok ? 'on' : 'off');
      label.textContent = ok ? 'NFC writer available' : 'No NFC writing in this browser';
      if (!ok) { panel.innerHTML = '<p class="small muted" style="margin:0">Open in Chrome on Android, or use the NFC Tools app with the link above.</p>'; return; }
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-primary'; btn.textContent = 'Write link to tag';
      var out = document.createElement('p'); out.className = 'small muted'; out.style.marginTop = '10px';
      panel.appendChild(btn); panel.appendChild(out);
      btn.addEventListener('click', async function () {
        try { var w = new NDEFReader(); out.textContent = 'Hold the phone to the tag…';
          await w.write({ records: [{ recordType: 'url', data: url }] });
          out.textContent = 'Written. Tap the tag to check.'; }
        catch (e) { out.textContent = 'Write failed: ' + e.message; }
      });
    })();
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var el = document.getElementById(b.getAttribute('data-copy'));
        try { await navigator.clipboard.writeText(el.value); } catch (e) { el.select(); document.execCommand('copy'); }
        b.textContent = 'Copied';
      });
    });
    </script>`
  });
}

module.exports = {
  icon, logo, publicCard, disabledCard, notFoundCard, loginPage, authPage,
  shell, flashBlock, adminList, adminNew, adminCard, tagPage, printSheet,
  dashboard, dashboardQr
};
