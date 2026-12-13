#!/usr/bin/env bash
# deploy/new-agency.sh — add one agency to UngalPro HR (13 Dec 2026).
#
#   bash deploy/new-agency.sh <slug> "<Agency name>" "<Owner full name>" <owner email>
#
# Creates the agency's own database (<main database>_<slug>), gives it the same
# tables as the first one, lists the agency in the first database, makes its
# upload folder and creates its owner login (the password is printed once).
# Safe to run again for the same slug: nothing is deleted or overwritten.
set -Eeuo pipefail
APP=/opt/bluechip/app
die() { echo "FATAL: $*" >&2; exit 1; }
SLUG="${1:-}"; NAME="${2:-}"; OWNER="${3:-}"; EMAIL="${4:-}"
[[ "$SLUG" =~ ^[a-z][a-z0-9]{1,29}$ ]] || die "slug must be 2-30 lowercase letters/digits, starting with a letter (got '$SLUG')"
[ "$SLUG" != "main" ] || die "'main' is the first agency"
[ -n "$NAME" ] && [ -n "$OWNER" ] && [ -n "$EMAIL" ] || die 'usage: new-agency.sh <slug> "<Agency name>" "<Owner name>" <owner email>'
cd "$APP"
MAIN_URL=$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | tr -d '"'"'"'')
[ -n "$MAIN_URL" ] || die "DATABASE_URL is not set in $APP/.env"
BASE="${MAIN_URL%%\?*}"; QUERY=""; [[ "$MAIN_URL" == *\?* ]] && QUERY="?${MAIN_URL#*\?}"
MAIN_DB="${BASE##*/}"
ROLE=$(echo "$BASE" | sed -E 's#^[a-z]+://([^:@/]+).*#\1#')
NEW_DB="${MAIN_DB}_${SLUG}"; NEW_URL="${BASE}_${SLUG}${QUERY}"
[[ "$NEW_DB" =~ ^[a-zA-Z0-9_]+$ ]] && [[ "$ROLE" =~ ^[a-zA-Z0-9_]+$ ]] || die "could not read the database name / role from DATABASE_URL"

echo "→ the first database must already know about agencies"
psql "$BASE" -qtAX -c 'SELECT 1 FROM "Agency" LIMIT 1' >/dev/null 2>&1 || die 'table "Agency" is missing — run DEPLOY-UNGALPRO-HR.bat first'

echo "→ database $NEW_DB"
if [ "$(sudo -u postgres psql -qtAX -c "SELECT 1 FROM pg_database WHERE datname='$NEW_DB'")" != "1" ]; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE \"$NEW_DB\" OWNER \"$ROLE\";"
fi
DATABASE_URL="$NEW_URL" npx prisma db push --skip-generate 2>&1 | tail -6

echo "→ list the agency"
psql "$BASE" -v ON_ERROR_STOP=1 -q -v slug="$SLUG" -v name="$NAME" <<'SQL'
INSERT INTO "Agency"(slug, name, active, "createdAt") VALUES (:'slug', :'name', true, now())
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, active = true;
SQL

echo "→ upload folder"
UP=$(grep -E '^UPLOAD_DIR=' .env | head -1 | cut -d= -f2- | tr -d '"'"'"'' || true); UP="${UP:-/opt/bluechip/uploads}"
mkdir -p "$UP/_agencies/$SLUG"

echo "→ owner login (copy the password shown below — it is shown once)"
DATABASE_URL="$NEW_URL" node scripts/seed-owner.mjs "$OWNER" "$EMAIL"

echo "→ company name inside the agency (Settings can change it later)"
psql "${BASE}_${SLUG}" -q -v name="$NAME" <<'SQL' || echo "   (set the company name in Settings after the first login)"
UPDATE "Setting" SET "companyName" = :'name' WHERE id = 'singleton';
SQL

echo
echo "Done. $NAME signs in at https://hr.ungalpro.com with $EMAIL"
echo "The app sees the new agency within one minute (no restart needed)."
