#!/usr/bin/env bash
# Persistence proof for the deployed path.
#
# Creates a card, edits a field, uploads a photo, kills the app, starts it again
# against the same database, and checks the edit, the photo and the vCard are all
# still there. This is the thing a sleeping or redeploying host must not break.
#
#   bash scripts/pg-restart-test.sh                  # starts a throwaway local Postgres
#   DATABASE_URL=postgres://... bash scripts/pg-restart-test.sh   # test a real database
#
# Local mode needs a Postgres server. It uses whichever is available:
#   - python3 with pgserver (pip install pgserver; bundles Postgres, nothing to configure)
#   - or a system Postgres (initdb + pg_ctl on PATH, e.g. /usr/lib/postgresql/16/bin)
set -u
cd "$(dirname "$0")/.."
PORT="${PORT:-3399}"
BASE="http://localhost:$PORT"
TMP="${TMPDIR:-/tmp}/virtue-tap-test"
# A previous run can leave its throwaway Postgres alive; that would make the next run
# fail and, worse, quietly fall back to SQLite and report a false pass.
pkill -f "$TMP/pgdata" > /dev/null 2>&1; sleep 1
rm -rf "$TMP"; mkdir -p "$TMP"
LOCAL_PG=""
PGPY=""
cleanup_pg() {
  if [ -n "$PGPY" ]; then kill "$PGPY" > /dev/null 2>&1; fi
  if [ "$LOCAL_PG" = "pgserver" ]; then pkill -f "$TMP/pgdata" > /dev/null 2>&1; fi
}
trap cleanup_pg EXIT

if [ -z "${DATABASE_URL:-}" ]; then
  if python3 -c "import pgserver" >/dev/null 2>&1; then
    echo "starting a throwaway Postgres with pgserver…"
    python3 - "$TMP" <<'PY' > "$TMP/pguri" 2>"$TMP/pg.log" &
import sys, time, pgserver
srv = pgserver.get_server(sys.argv[1] + "/pgdata")
print(srv.get_uri(), flush=True)
time.sleep(900)
PY
    for _ in $(seq 1 60); do [ -s "$TMP/pguri" ] && break; sleep 0.5; done
    export DATABASE_URL="$(head -1 "$TMP/pguri")"
    LOCAL_PG="pgserver"
    PGPY=$!
  elif command -v initdb >/dev/null 2>&1 && command -v pg_ctl >/dev/null 2>&1; then
    PGPORT="${PGPORT:-55432}"
    echo "starting a throwaway Postgres with initdb/pg_ctl on port $PGPORT…"
    initdb -D "$TMP/pgdata" -U postgres -A trust > "$TMP/initdb.log" 2>&1 || { cat "$TMP/initdb.log"; exit 2; }
    pg_ctl -D "$TMP/pgdata" -o "-p $PGPORT -k $TMP -c listen_addresses=127.0.0.1" -l "$TMP/pg.log" -w start > /dev/null 2>&1 || { cat "$TMP/pg.log"; exit 2; }
    export DATABASE_URL="postgres://postgres@127.0.0.1:$PGPORT/postgres"
    LOCAL_PG="pg_ctl"
  else
    echo "No DATABASE_URL set, and no local Postgres found."
    echo "Either point it at a database:  DATABASE_URL=postgres://user:pass@host/db bash scripts/pg-restart-test.sh"
    echo "or install one that needs no setup:  pip install pgserver"
    exit 2
  fi
fi

export BASE_URL="$BASE" PORT NODE_NO_WARNINGS=1
echo "database: $DATABASE_URL"

case "${DATABASE_URL:-}" in
  postgres://*|postgresql://*) ;;
  *)
    echo "No Postgres connection string resolved, so the run is aborting."
    echo "A SQLite run would prove nothing about a deploy; see $TMP/pg.log."
    exit 2;;
esac

# A photo to upload, generated if there is nothing to use.
PHOTO="$TMP/photo.png"
python3 - "$PHOTO" <<'PY'
import sys, zlib, struct
def png(path, w=64, h=64, rgb=(90, 60, 200)):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    def chunk(t, d):
        c = t + d
        return struct.pack('>I', len(d)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
png(sys.argv[1])
PY

echo "== boot 1: schema + admin + demo data"
node scripts/bootstrap.js
node scripts/seed.js | tail -2
setsid nohup node server.js > "$TMP/app1.log" 2>&1 < /dev/null &
for _ in $(seq 1 60); do curl -sf "$BASE/healthz" > "$TMP/h1.json" && break; sleep 0.5; done
cat "$TMP/h1.json"; echo
grep -q '"driver":"postgres"' "$TMP/h1.json" || { echo "FAIL  app is not talking to Postgres: $(cat "$TMP/h1.json" 2>/dev/null)"; exit 1; }

echo "== create a card, claim it, edit it, upload a photo"
curl -s -c "$TMP/jar" -o /dev/null -X POST "$BASE/login" \
  -d "email=admin@virtueworld.in&password=Virtue@2026" -H "Origin: $BASE"
LOC=$(curl -s -b "$TMP/jar" -c "$TMP/jar" -o /dev/null -D - -X POST "$BASE/admin/cards/new" \
  -d "full_name=Restart Test&email=restart@test.in&title=Director&company=Testco&accent=%231d4ed8" \
  -H "Origin: $BASE" | grep -i '^location:' | tr -d '\r' | awk '{print $2}')
CARDID=$(echo "$LOC" | sed 's#/admin/cards/##; s#?.*##')
PAGE=$(curl -s -b "$TMP/jar" "$BASE/admin/cards/$CARDID")
SLUG=$(echo "$PAGE" | grep -o '/c/[a-z0-9-]*' | head -1 | sed 's#/c/##')
CLAIM=$(echo "$PAGE" | grep -o "http[^\"]*/claim/[A-Za-z0-9_-]*" | head -1)
echo "card=$CARDID slug=$SLUG"

curl -s -c "$TMP/cjar" -o /dev/null -X POST "$CLAIM" \
  -d "password=Restart#2026&password2=Restart#2026" -H "Origin: $BASE"
curl -s -b "$TMP/cjar" -c "$TMP/cjar" -o /dev/null -X POST "$BASE/dashboard" \
  -F "full_name=Restart Test" -F "title=Director" -F "company=Testco" -F "phone=+91 90000 55555" \
  -F "about=Edited before the restart" -F "accent=#1d4ed8" -F "photo=@$PHOTO" -H "Origin: $BASE"
PHOTOSRC=$(curl -s "$BASE/c/$SLUG" | grep -o '/photo/[A-Za-z0-9]*' | head -1)
echo "photo=$PHOTOSRC"

echo "== kill the app: this is the spin-down / redeploy"
pkill -f "node server.js"; sleep 1

echo "== boot 2: same database, nothing on local disk"
setsid nohup node server.js > "$TMP/app2.log" 2>&1 < /dev/null &
for _ in $(seq 1 60); do curl -sf "$BASE/healthz" > "$TMP/h2.json" && break; sleep 0.5; done
cat "$TMP/h2.json"; echo
grep -q '"driver":"postgres"' "$TMP/h2.json" || { echo "FAIL  app came back on SQLite instead of Postgres"; exit 1; }

fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (got $2, wanted $3)"; fail=1; fi; }
check "edited phone survived"      "$(curl -s "$BASE/c/$SLUG" | grep -c '90000 55555')" 1
check "edited about survived"      "$(curl -s "$BASE/c/$SLUG" | grep -c 'Edited before the restart')" 1
check "photo still served"         "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$PHOTOSRC")" 200
check "vCard still has the phone"  "$(curl -s "$BASE/c/$SLUG/vcard" | grep -c 'TEL;TYPE=CELL,VOICE:+91 90000 55555')" 1
check "vCard still carries photo"  "$(curl -s "$BASE/c/$SLUG/vcard" | grep -c 'PHOTO;ENCODING=b')" 1

pkill -f "node server.js"
if [ "$LOCAL_PG" = "pg_ctl" ]; then pg_ctl -D "$TMP/pgdata" -m fast stop > /dev/null 2>&1; fi
[ "$fail" = 0 ] && echo "all persistence checks passed" || echo "persistence checks FAILED"
exit "$fail"
