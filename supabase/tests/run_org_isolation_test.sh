#!/usr/bin/env bash
# ทดสอบการแยกข้อมูลระหว่างกิจการ บน PostgreSQL ชั่วคราวในเครื่อง (ไม่แตะ Supabase จริง)
# ต้องมี PostgreSQL 15 ขึ้นไป (initdb, pg_ctl, psql) และส่วนขยาย btree_gist, pgcrypto
# วิธีใช้:  bash supabase/tests/run_org_isolation_test.sh
#         PG_BIN=/usr/lib/postgresql/16/bin bash supabase/tests/run_org_isolation_test.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PG_BIN="${PG_BIN:-$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")}"
[ -x "$PG_BIN/initdb" ] || { echo "ไม่พบ PostgreSQL (initdb) ตั้งค่า PG_BIN ให้ชี้ไปที่โฟลเดอร์ bin"; exit 2; }

WORK="$(mktemp -d)"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  # PostgreSQL ไม่ยอมรันด้วย root
  chown postgres "$WORK"
  RUN_AS=(runuser -u postgres --)
fi
PORT="${PORT:-54329}"
cleanup() { "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
"${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=" -l "$WORK/log" -w start >/dev/null

PSQL=("$PG_BIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
echo "• จำลอง Supabase"
"${PSQL[@]}" -f "$HERE/supabase_stub.sql" >/dev/null
echo "• ติดตั้งฐานข้อมูล (setup_all.sql)"
"${PSQL[@]}" -f "$ROOT/supabase/setup_all.sql" >/dev/null 2>"$WORK/setup.err" || { cat "$WORK/setup.err"; exit 1; }
echo "• ทดสอบการแยกกิจการ"
"${PSQL[@]}" -f "$HERE/org_isolation_test.sql" 2> >(grep -v '^psql.*NOTICE' >&2)
