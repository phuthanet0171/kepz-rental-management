/**
 * ตัวแทนฐานข้อมูลในโหมดทดลอง: ตอบคำสั่งแบบเดียวกับ Supabase client จากข้อมูลสมมติ
 * อ่านได้ทุกอย่างที่แอปใช้ (select / filter / order / range / count / ความสัมพันธ์ซ้อน)
 * เขียนไม่ได้: insert / update / upsert / delete / rpc ที่แก้ข้อมูล / อัปโหลดไฟล์ ตอบเป็นข้อความโหมดทดลอง
 */
import { demoDb, nextBillingPeriod, type DemoDb } from "./data";
import { DEMO_SAVE_ERROR, DEMO_USER } from "./mode";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code: string } | null; count?: number | null };

const SAVE_ERR = { message: DEMO_SAVE_ERROR, code: "DEMO" };

/* ===== ความสัมพันธ์ระหว่างตาราง (many-to-one) ที่แอปใช้ใน select ซ้อน ===== */
const RELATIONS: Record<string, Record<string, (db: DemoDb, row: Row) => Row | undefined>> = {
  contracts: {
    units: (db, r) => db.units.find((u) => u.id === r.unit_id),
    tenants: (db, r) => db.tenants.find((x) => x.id === r.tenant_id),
  },
  units: {
    unit_types: (db, r) => db.unit_types.find((x) => x.code === r.unit_type_code),
    branches: (db, r) => db.branches.find((x) => x.id === r.branch_id),
  },
  payments: { invoices: (db, r) => db.invoices.find((x) => x.id === r.invoice_id) },
  bookings: { units: (db, r) => db.units.find((u) => u.id === r.unit_id) },
  booking_payments: { bookings: (db, r) => db.bookings.find((x) => x.id === r.booking_id) },
  invoices: { contracts: (db, r) => db.contracts.find((x) => x.id === r.contract_id) },
};

type Field = { name: string; alias: string; inner: boolean; children: Field[] | null };

/** แยก "a, b, alias:rel!inner(c, d)" เป็นโครงสร้าง */
function parseSelect(s: string): Field[] {
  const out: Field[] = [];
  let depth = 0;
  let cur = "";
  const push = () => {
    const tok = cur.trim();
    cur = "";
    if (!tok) return;
    const open = tok.indexOf("(");
    const head = open >= 0 ? tok.slice(0, open) : tok;
    const body = open >= 0 ? tok.slice(open + 1, tok.lastIndexOf(")")) : null;
    const [aliasPart, namePart] = head.includes(":") ? head.split(":") : [null, head];
    const inner = namePart.includes("!inner");
    const name = namePart.replace(/!.*$/, "").trim();
    out.push({ name, alias: (aliasPart ?? name).trim(), inner, children: body === null ? null : parseSelect(body) });
  };
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) push();
    else cur += ch;
  }
  push();
  return out;
}

function project(db: DemoDb, table: string, row: Row, fields: Field[]): Row | null {
  const all = fields.some((f) => f.name === "*" && !f.children);
  const out: Row = all ? { ...row } : {};
  for (const f of fields) {
    if (f.name === "*") continue;
    if (f.children) {
      const rel = RELATIONS[table]?.[f.name];
      const child = rel?.(db, row);
      if (!child) {
        if (f.inner) return null;
        out[f.alias] = null;
        continue;
      }
      const sub = project(db, f.name, child, f.children);
      if (sub === null && f.inner) return null;
      out[f.alias] = sub;
    } else {
      out[f.alias] = row[f.name];
    }
  }
  return out;
}

const get = (row: Row, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Row)[k] : undefined), row);

const like = (v: unknown, pattern: string) => {
  const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".")}$`, "i");
  return re.test(String(v ?? ""));
};

const cmp = (a: unknown, b: unknown) => (a === b ? 0 : a === null || a === undefined ? -1 : b === null || b === undefined ? 1 : a < b ? -1 : 1);

/** ตัวกรองแบบ PostgREST ใน .or("col.op.value,...") */
function orTest(row: Row, expr: string) {
  return expr.split(",").some((part) => {
    const [col, op, ...rest] = part.split(".");
    const val = rest.join(".");
    if (op === "eq") return String(get(row, col)) === val;
    if (op === "ilike" || op === "like") return like(get(row, col), val);
    if (op === "neq") return String(get(row, col)) !== val;
    return false;
  });
}

class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private from = 0;
  private to = Infinity;
  private fields: Field[] = [{ name: "*", alias: "*", inner: false, children: null }];
  private countMode = false;
  private head = false;
  private mode: "many" | "single" | "maybe" = "many";
  private write = false;

  constructor(
    private db: DemoDb,
    private table: string,
  ) {}

  select(cols = "*", opts?: { count?: string; head?: boolean }) {
    this.fields = parseSelect(cols);
    if (opts?.count) this.countMode = true;
    if (opts?.head) this.head = true;
    return this;
  }
  insert() {
    this.write = true;
    return this;
  }
  update() {
    this.write = true;
    return this;
  }
  upsert() {
    this.write = true;
    return this;
  }
  delete() {
    this.write = true;
    return this;
  }
  eq(c: string, v: unknown) {
    this.filters.push((r) => get(r, c) === v || String(get(r, c)) === String(v));
    return this;
  }
  neq(c: string, v: unknown) {
    this.filters.push((r) => get(r, c) !== v);
    return this;
  }
  in(c: string, vs: unknown[]) {
    const set = new Set(vs.map(String));
    this.filters.push((r) => set.has(String(get(r, c))));
    return this;
  }
  gt(c: string, v: unknown) {
    this.filters.push((r) => cmp(get(r, c), v) > 0);
    return this;
  }
  gte(c: string, v: unknown) {
    this.filters.push((r) => cmp(get(r, c), v) >= 0);
    return this;
  }
  lt(c: string, v: unknown) {
    this.filters.push((r) => cmp(get(r, c), v) < 0);
    return this;
  }
  lte(c: string, v: unknown) {
    this.filters.push((r) => cmp(get(r, c), v) <= 0);
    return this;
  }
  is(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) ?? null) === v);
    return this;
  }
  /** not(col, "is", null) / not(col, "eq", v) */
  not(c: string, op: string, v: unknown) {
    this.filters.push((r) => (op === "is" ? (get(r, c) ?? null) !== v : String(get(r, c)) !== String(v)));
    return this;
  }
  ilike(c: string, p: string) {
    this.filters.push((r) => like(get(r, c), p));
    return this;
  }
  like(c: string, p: string) {
    return this.ilike(c, p);
  }
  or(expr: string) {
    this.filters.push((r) => orTest(r, expr));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  range(a: number, b: number) {
    this.from = a;
    this.to = b;
    return this;
  }
  limit(n: number) {
    this.to = this.from + n - 1;
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }

  private run(): Result {
    if (this.write) return { data: null, error: SAVE_ERR, count: null };
    const src = this.db[this.table] ?? [];
    let rows = src
      .map((r) => project(this.db, this.table, r, this.fields) && { raw: r, out: project(this.db, this.table, r, this.fields)! })
      .filter((x): x is { raw: Row; out: Row } => Boolean(x))
      // กรองได้ทั้งคอลัมน์ของตาราง และคอลัมน์ของความสัมพันธ์ซ้อน (เช่น "invoices.contract_id")
      .filter((x) => this.filters.every((f) => f({ ...x.raw, ...x.out })));
    for (const o of [...this.orders].reverse()) {
      rows = [...rows].sort((a, b) => (o.asc ? 1 : -1) * cmp(get(a.raw, o.col), get(b.raw, o.col)));
    }
    const count = rows.length;
    const page = rows.slice(this.from, this.to + 1).map((x) => x.out);
    if (this.head) return { data: null, error: null, count };
    if (this.mode === "single") {
      return page.length === 1 ? { data: page[0], error: null } : { data: null, error: { message: "ไม่พบข้อมูล", code: "PGRST116" } };
    }
    if (this.mode === "maybe") return { data: page[0] ?? null, error: null };
    return { data: page, error: null, count: this.countMode ? count : null };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
}

/** rpc: อ่านได้บางตัว ที่เหลือคือการบันทึกซึ่งทำไม่ได้ในโหมดทดลอง */
function rpc(db: DemoDb, name: string, args: Row = {}) {
  let data: unknown = null;
  let error: Result["error"] = SAVE_ERR;
  if (name === "purge_preview") {
    data = { contracts: 0, active_contracts: 0, invoices: 0, payments: 0, paid_total: 0, units: 0 };
    error = null;
  } else if (name === "next_billing_period") {
    const p = nextBillingPeriod(db, args.p_contract_id as string);
    data = p ? [p] : [];
    error = null;
  }
  const res = { data, error };
  return {
    single: () => Promise.resolve({ data: Array.isArray(data) ? (data[0] ?? null) : data, error }),
    then: <A>(ok: (v: typeof res) => A) => Promise.resolve(res).then(ok),
  };
}

const bucket = () => ({
  createSignedUrl: async () => ({ data: null, error: null }),
  createSignedUrls: async () => ({ data: [], error: null }),
  upload: async () => ({ data: null, error: SAVE_ERR }),
  remove: async () => ({ data: null, error: null }),
});

const claims = { sub: DEMO_USER.id, email: DEMO_USER.email };
const user = { id: DEMO_USER.id, email: DEMO_USER.email, last_sign_in_at: null };

/** ใช้แทน Supabase client ทั้งฝั่งเซิร์ฟเวอร์ เบราว์เซอร์ และ admin */
export function createDemoClient() {
  const db = demoDb();
  const channel = {
    on: () => channel,
    subscribe: () => channel,
    unsubscribe: async () => "ok",
  };
  return {
    from: (table: string) => new Query(db, table),
    rpc: (name: string, args?: Row) => rpc(db, name, args),
    storage: { from: bucket },
    channel: () => channel,
    removeChannel: async () => "ok",
    auth: {
      getClaims: async () => ({ data: { claims }, error: null }),
      getUser: async () => ({ data: { user }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      signInWithPassword: async () => ({ data: { user }, error: null }),
      signOut: async () => ({ error: null }),
      updateUser: async () => ({ data: null, error: SAVE_ERR }),
      admin: {
        listUsers: async () => ({
          data: { users: db.app_users.map((u) => ({ id: u.user_id, email: u.email, last_sign_in_at: null })) },
          error: null,
        }),
        getUserById: async (id: string) => ({ data: { user: { id, email: db.app_users.find((u) => u.user_id === id)?.email ?? null } }, error: null }),
        createUser: async () => ({ data: null, error: SAVE_ERR }),
        updateUserById: async () => ({ data: null, error: SAVE_ERR }),
        deleteUser: async () => ({ data: null, error: SAVE_ERR }),
      },
    },
  };
}
