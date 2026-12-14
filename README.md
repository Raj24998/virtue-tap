# Virtue Tap

An NFC digital business card system: the agency creates a card, the client signs in
and edits their own details, and every card sits behind one permanent link that the
NFC tag and the printed QR carry once.

## The one rule

A card's public link never changes. It is written to the tag once and printed once
as a QR. Name, phone, email, photo, colour and socials are edited by the client
forever without touching the tag or the print.

## Run it locally

```bash
npm install
npm run seed     # admin + two demo cards, local SQLite file in data/cards.db
npm start        # http://localhost:3000
```

Logins after seeding: `admin@virtueworld.in` / `Virtue@2026` and
`ayesha@raointeriors.in` / `Card@2026`.

Environment:

| Variable | What it does |
| --- | --- |
| `PORT` | Port to listen on. Default 3000. Set by most hosts. |
| `BASE_URL` | The public address, e.g. `https://virtue-tap.onrender.com`. Every QR, tag link and contact file is built from it. **Set this in production.** If it is unset, links follow the host the request came in on, which is right for a quick test but should not be left to chance. |
| `DATABASE_URL` | A `postgres://` URL. When set, all data goes to Postgres. When unset, a local SQLite file is used. |
| `DB_PATH` | SQLite file path when `DATABASE_URL` is unset. Default `data/cards.db`. |
| `ADMIN_EMAIL` | Agency admin created on boot. Default `admin@virtueworld.in`. |
| `ADMIN_PASSWORD` | Password for that admin. **Set your own for anything public.** If unset the app uses the built-in demo password and says so on boot. |

## Where the data lives

Everything a client changes goes to the database named by `DATABASE_URL`: accounts,
cards, sessions, invites, tap counts, and the uploaded photos themselves (stored as
bytes in a `photos` table and served from `/photo/:id`). Nothing the client edits
lives on the host's disk, so a restart, a redeploy or a spin-down loses nothing.

Locally, the same code uses one SQLite file, which is convenient and needs no server.

## Deploy on Render, step by step

Free plan, no card. About 10 minutes of clicking, once.

Render deploys from a Git repository, so the code has to live in one first: a GitHub,
GitLab or Bitbucket repo connected to Render, or any public Git URL. On GitHub you can
create a repo and use **Add file → Upload files** to drop this folder in; no git command
line needed.

1. **Create a Postgres first.** Render dashboard → **New → Postgres**. Name it, pick
   the **Free** plan, the **same region** you will use for the web service, create it.
   Copy the **Internal Database URL** from its page.
2. **Create the web service.** **New → Web Service** → connect the repo (or use
   **Public Git repository**).
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance type:** Free
3. **Environment variables** on the web service:
   - `DATABASE_URL` = the Internal Database URL from step 1
   - `BASE_URL` = `https://<your-service-name>.onrender.com`
   - `ADMIN_EMAIL` = your work email
   - `ADMIN_PASSWORD` = a password you choose (12+ characters)
   - `NODE_VERSION` = `22`
4. **Deploy.** On boot the app creates its tables and the admin account, then serves.
   Open the URL, sign in at `/login`, create a card, send yourself the invite link.
5. **Prove persistence:** edit a card and upload a photo, then in the dashboard hit
   **Manual Deploy → Restart service**. The edit and the photo must still be there.

### What the free tiers cost you in limits

- **Render free web service** sleeps after 15 minutes with no traffic and wakes on the
  next visit (about a minute of cold start). Its local filesystem is wiped on every
  spin-down and redeploy, which is exactly why nothing is stored there.
- **750 free instance hours per workspace per month.** A spun-down service does not
  burn them; running all month does.
- **Render free Postgres expires 30 days after creation.** After that it is
  inaccessible unless you upgrade to a paid plan, and you get a 14-day grace period
  before Render deletes it and its data. It is also 1 GB with no backups, and a
  workspace can have only one at a time. Render's own docs say this plainly; do not put
  a paying client on a free database.
- **A free Postgres with no expiry:** Neon's free plan (no time limit, no card, 1 GB
  storage per project). Create the database there, copy its connection string into
  `DATABASE_URL` on Render, and the app uses it the same way. This is the right choice
  for anything that has to outlive a month.
- A free web instance is a small shared slice of CPU and memory. Plenty for cards; it
  is a demo or early-customer host, not a busy production one. Render may also restart
  a free service at any time, which is exactly why the data lives in Postgres.

## Routes

Public:
- `GET /c/:slug` — the card page a tap or QR lands on
- `GET /c/:slug/vcard` — the contact file (inline on iOS, download elsewhere)
- `GET /t/:slug` — straight to the contact file, for tags that should open Contacts first
- `GET /qr/:slug.png|.svg?size=1200` — print-size QR
- `GET /photo/:id` — a stored photo

Agency console:
- `GET /admin`, `GET /admin/cards/new`, `POST /admin/cards/new`
- `GET /admin/cards/:id` — permanent link, QR, invite link, pause, stats
- `GET /admin/cards/:id/tag` — NFC write page (Web NFC on Chrome for Android)
- `GET /admin/cards/:id/print` — print sheet with three QR sizes

Card holder:
- `GET/POST /dashboard` — edit details, upload a photo
- `GET /dashboard/qr` — QR and tag writing
- `GET /claim/:token` — invite link: set a password

## What is real, and what is not

Real: accounts, bcrypt passwords, sessions, single-use invite and reset links, card
creation, editing, photo upload, public page, vCard with the photo inside it, QR
PNG/SVG, tap counts, pause, NFC writing where the browser supports Web NFC, print
sheet, Postgres or SQLite storage.

Not built yet: automatic invite and reset emails (the admin copies the link; Brevo's
free 300 a day is the plug-in point), billing, more than one login per company,
per-client custom domains.

## When the deploy does not come up

- **Build fails on `npm install`** — check the Node version is 22 (`NODE_VERSION=22`).
  `node:sqlite` needs Node 22; Postgres works on 18+.
- **Log says `ECONNREFUSED` or `getaddrinfo ENOTFOUND` to the database** — the web
  service and the database are in different regions, or `DATABASE_URL` is not the
  database's **Internal Database URL**. Same region, and use the field labelled
  Internal Database URL.
- **Log says `SSL required` or `does not support SSL`** — the connection string has the
  wrong SSL setting for where it points. Render internal URLs need none, Render
  external and Neon URLs need `?sslmode=require`.
- **502 or a Render loading page for a minute** — the free service is waking up. Wait.
- **Every QR and invite link says `localhost`** — `BASE_URL` is not set.
- **The admin password is wrong after a redeploy** — every boot resets the admin
  password to `ADMIN_PASSWORD`. That is deliberate: it is how you recover access.

## Tests

- `npm run test:e2e` — boots a throwaway server on its own port and SQLite file,
  drives the whole flow in headless Chrome (create → invite → set password → edit →
  public page → vCard download → QR → pause) and asserts 26 checks. Screenshots land
  in `/downloads/nfc-proof`. It generates its own test photo, so it needs nothing but
  Chrome (`CHROME_PATH`, default `/usr/bin/google-chrome`).
- `scripts/pg-restart-test.sh` — the persistence proof: starts a real Postgres, creates
  a card, edits a field, uploads a photo, kills the app, restarts it against the same
  database, and checks the edit, the photo and the vCard are all still there. Point it
  at any database with `DATABASE_URL=...`, or let it start a local one (`pip install
  pgserver`, or a system Postgres on PATH).
