'use strict';
const crypto = require('crypto');

// Unambiguous alphabet: no 0/o, 1/l/i, u.
const ALPHABET = 'abcdefghjkmnpqrstvwxyz23456789';

function randomId(len) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

// Card id: opaque. Slug: the permanent, human-readable, never-changing public key.
function newCardId() { return 'card_' + randomId(14); }
function newSlug() { return randomId(4) + '-' + randomId(4); }
function newToken(n = 32) { return crypto.randomBytes(n).toString('base64url'); }
function nowIso() { return new Date().toISOString(); }
function plusDays(days) { return new Date(Date.now() + days * 864e5).toISOString(); }

function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function digits(value) { return String(value || '').replace(/[^\d+]/g, ''); }

function fmtDate(iso) {
  if (!iso) return 'never';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

function fmtDay(iso) {
  if (!iso) return 'never';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function initials(name) {
  return String(name || '')
    .trim().split(/\s+/).slice(0, 2)
    .map((w) => w[0] || '').join('').toUpperCase() || '?';
}

function normaliseUrl(url) {
  const v = String(url || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  return 'https://' + v;
}

function hostOf(url) {
  try { return new URL(normaliseUrl(url)).host.replace(/^www\./, ''); } catch { return String(url || ''); }
}

module.exports = { randomId, newCardId, newSlug, newToken, nowIso, plusDays, esc, digits, fmtDate, fmtDay, initials, normaliseUrl, hostOf };
