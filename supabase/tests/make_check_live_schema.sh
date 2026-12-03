#!/usr/bin/env bash
# สร้างรายการ "ของที่ควรมี" ใน check_live_schema.sql ใหม่จาก setup_all.sql
# รันทุกครั้งที่เพิ่ม/แก้ไฟล์ใน supabase/migrations (ต้องมี PostgreSQL ในเครื่อง เหมือน run_org_isolation_test.sh)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PG_BIN="${PG_BIN:-$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")}"
WORK="$(mktemp -d)"; RUN_AS=()
if [ "$(id -u)" = "0" ]; then chown postgres "$WORK"; RUN_AS=(runuser -u postgres --); fi
PORT="${PORT:-54328}"
cleanup() { "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
"${RUN_AS[@]}" "$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
"${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=" -l "$WORK/log" -w start >/dev/null
PSQL=("$PG_BIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -f "$HERE/supabase_stub.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT/supabase/setup_all.sql" >/dev/null 2>"$WORK/err" || { cat "$WORK/err"; exit 1; }
"${PSQL[@]}" -At -F '|' > "$WORK/expected.txt" <<'SQL'
select 'policy', tablename || '.' || policyname from pg_policies where schemaname = 'public'
union all select 'storage_policy', policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
union all select 'trigger', c.relname || '.' || t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
union all select 'function', p.proname from pg_proc p left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
  where p.pronamespace = 'public'::regnamespace and d.objid is null
union all select 'view', viewname from pg_views where schemaname = 'public'
union all select 'index', indexname from pg_indexes where schemaname = 'public'
union all select 'constraint', conrelid::regclass::text || '.' || conname from pg_constraint
  where connamespace = 'public'::regnamespace and contype in ('x', 'c', 'u', 'f')
union all select 'bucket', id from storage.buckets
union all select 'extension', extname from pg_extension where extname in ('btree_gist', 'pgcrypto')
union all select 'rls', relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity
order by 1, 2;
SQL
python3 - "$WORK/expected.txt" "$HERE/check_live_schema.sql" <<'PY'
import sys
rows = [l.rstrip("\n").split("|", 1) for l in open(sys.argv[1], encoding="utf-8") if l.strip()]
q = lambda s: "'" + s.replace("'", "''") + "'"
vals = ",\n    ".join(f"({q(k)}, {q(v)})" for k, v in rows)
p = sys.argv[2]
s = open(p, encoding="utf-8").read()
a = s.index("  values\n") + len("  values\n")
b = s.index("\n),\nactual(kind, name) as (")
s = s[:a] + "    " + vals + s[b:]
open(p, "w", encoding="utf-8").write(s)
print(f"check_live_schema.sql: {len(rows)} รายการ")
PY
