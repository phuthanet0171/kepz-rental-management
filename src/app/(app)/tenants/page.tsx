import clsx from "clsx";
import { RowMenuButton, SwipeRow, type RowAction } from "@/components/ui/swipe-row";
import { Phone, Plus, Search, Wallet } from "lucide-react";
import { words, wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { fetchAll, getBranches } from "@/lib/data";
import { baht, initialOf } from "@/lib/format";
import { getBranchScope, pageBranchInfo } from "@/lib/branch-scope";
import { createClient } from "@/lib/supabase/server";
import type { BookingView } from "@/lib/bookings";
import type { ContractView, InvoiceView, Tenant } from "@/lib/types";
import { formatPhone } from "@/lib/thai-validate";

export async function generateMetadata(): Promise<Metadata> {
  return { title: wordsOf(await getNavContext()).people };
}

const SHOWS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "renting", label: "เช่าอยู่" },
  { key: "owing", label: "ค้างชำระ" },
  { key: "none", label: "ยังไม่ได้เช่า" },
] as const;
type Show = (typeof SHOWS)[number]["key"];

export default async function TenantsPage({ searchParams }: PageProps<"/tenants">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const show: Show = SHOWS.some((x) => x.key === sp.show) ? (sp.show as Show) : "all";
  const [{ branch }, scope] = await Promise.all([pageBranchInfo(sp.branch), getBranchScope()]);
  const supabase = await createClient();
  const { mode } = await getNavContext();
  const who = words(mode).people;

  const [allTenants, contracts, bookings, unpaid, branches] = await Promise.all([
    fetchAll<Tenant>((from, to) => {
      let query = supabase.from("tenants").select("*").order("full_name").range(from, to);
      if (q) {
        const safe = q.replace(/[,()*%\\]/g, " ");
        query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%,line_id.ilike.%${safe}%`);
      }
      return query;
    }),
    fetchAll<Pick<ContractView, "tenant_id" | "unit_code" | "outstanding" | "branch_id">>((from, to) =>
      supabase.from("v_contracts").select("tenant_id, unit_code, outstanding, branch_id").eq("status", "active").order("id").range(from, to),
    ),
    // การจองที่ยังไม่ปิด (เช่ารายวัน) นับเป็นการเช่าอยู่ด้วย · ยังไม่ได้รัน 0020 = ไม่มี
    fetchAll<Pick<BookingView, "tenant_id" | "unit_code" | "due_amount" | "branch_id">>((from, to) =>
      supabase.from("v_bookings").select("tenant_id, unit_code, due_amount, branch_id").in("status", ["reserved", "out"]).order("id").range(from, to),
    ).catch(() => []),
    // บิลค้าง: ใช้ทำปุ่มรับเงินด่วน (มีบิลเดียว = เปิดกล่องรับชำระของบิลนั้นเลย)
    fetchAll<Pick<InvoiceView, "id" | "tenant_id">>((from, to) =>
      supabase.from("v_invoices").select("id, tenant_id").in("status", ["unpaid", "partial"]).order("due_date").order("id").range(from, to),
    ),
    getBranches({ activeOnly: true }),
  ]);

  // ผู้เช่าแต่ละรายเช่าอะไรอยู่ ที่สาขาไหน ค้างเท่าไร
  const active = new Map<string, { units: string[]; outstanding: number; branches: Set<string> }>();
  for (const c of [...contracts, ...bookings.map((b) => ({ ...b, outstanding: b.due_amount }))]) {
    const a = active.get(c.tenant_id) ?? { units: [], outstanding: 0, branches: new Set<string>() };
    a.units.push(c.unit_code);
    a.outstanding += Number(c.outstanding);
    a.branches.add(c.branch_id);
    active.set(c.tenant_id, a);
  }
  const bills = new Map<string, string[]>();
  for (const i of unpaid) bills.set(i.tenant_id, [...(bills.get(i.tenant_id) ?? []), i.id]);

  // ผู้เช่าไม่มีสาขาของตัวเอง: นับตามที่เช่าอยู่ · ยังไม่ได้เช่าที่ไหน (เพิ่งเพิ่ม/ย้ายออกแล้ว) แสดงทุกสาขา จะได้ทำสัญญาต่อได้
  const inBranch = allTenants.filter((t) => !branch || !active.has(t.id) || active.get(t.id)!.branches.has(branch));
  const pick: Record<Show, (t: Tenant) => boolean> = {
    all: () => true,
    renting: (t) => active.has(t.id),
    owing: (t) => (active.get(t.id)?.outstanding ?? 0) > 0,
    none: (t) => !active.has(t.id),
  };
  const tenants = inBranch.filter(pick[show]);
  const href = (p: { show?: Show; branch?: string | null }) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    const s = p.show ?? show;
    if (s !== "all") u.set("show", s);
    const b = p.branch === undefined ? branch : p.branch;
    if (b) u.set("branch", b);
    const str = u.toString();
    return str ? `/tenants?${str}` : "/tenants";
  };

  return (
    <>
      <PageHeader
        title={who}
        subtitle={`${tenants.length} ราย${q ? ` ที่ตรงกับ “${q}”` : ""}`}
        actions={
          <>
            {/* ใบเสนอราคาอยู่ที่หน้าการเช่า (ขั้นก่อนทำสัญญา) และปุ่ม "ทำรายการใหม่" ที่เดียว */}
            <Link href="/tenants/new" className="btn btn-primary">
              <Plus className="size-4" /> เพิ่ม{who}
            </Link>
          </>
        }
      />

      {/* เลือกสาขาไว้ด้านบนแล้ว ไม่ต้องมีปุ่มสาขาซ้ำ */}
      {branches.length > 1 && !scope.id && (
        <nav className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
          {[{ id: null as string | null, name: "ทุกสาขา" }, ...branches].map((b) => (
            <Link
              key={b.id ?? "all"}
              href={href({ branch: b.id })}
              className={clsx(
                "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                branch === b.id ? "border-ink bg-ink font-semibold text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}

      <Tabs
        items={SHOWS.map((x) => ({
          href: href({ show: x.key }),
          label: x.label,
          active: show === x.key,
          count: x.key === "all" ? undefined : inBranch.filter(pick[x.key]).length,
        }))}
      />

      <form className="relative mb-4" action="/tenants">
        {show !== "all" && <input type="hidden" name="show" value={show} />}
        {branch && <input type="hidden" name="branch" value={branch} />}
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <input
          name="q"
          defaultValue={q}
          placeholder="ค้นหาชื่อ เบอร์โทร หรือ LINE ID"
          className="input pl-10"
          type="search"
                aria-label="ค้นหาชื่อ เบอร์โทร หรือ LINE ID"
          enterKeyHint="search"
        />
      </form>

      <Card>
        {tenants.length === 0 ? (
          <EmptyState
            scene={q || show !== "all" || branch ? "find" : "vacant"}
            title={q || show !== "all" || branch ? `ไม่พบ${who}ในรายการนี้` : `ยังไม่มี${who}`}
            description={
              q
                ? "ลองค้นหาด้วยคำอื่น"
                : show === "all" && !branch
                  ? `เก็บชื่อและเบอร์${who}ไว้ที่เดียว ใช้ตอนทำสัญญา ส่งบิล และโทรตาม`
                  : undefined
            }
            action={
              !q && show === "all" && !branch ? (
                <Link href="/tenants/new" className="btn btn-primary">
                  <Plus className="size-4" /> เพิ่ม{who}คนแรก
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
          {/* คอมกว้าง: หัวคอลัมน์ให้ไล่อ่านแนวตั้งได้ (ความกว้างตรงกับคอลัมน์ในแถว) */}
          <div className="hidden items-center gap-3 border-b border-line py-2 pr-[3.25rem] pl-5 text-xs font-semibold text-muted lg:flex">
            <span className="w-10" />
            <span className="flex-1">ชื่อ</span>
            <span className="w-36">เบอร์โทร</span>
            <span className="w-40">เช่าอยู่</span>
            <span className="w-32 text-right">สถานะ / ยอดค้าง</span>
            <span className="ml-3 w-28" />
          </div>
          <ul className="divide-y divide-line">
            {tenants.map((t) => {
              const a = active.get(t.id);
              const owe = bills.get(t.id) ?? [];
              const payHref =
                owe.length === 1 ? `/invoices/${owe[0]}?pay=1` : owe.length > 1 ? `/invoices?tab=unpaid&q=${encodeURIComponent(t.full_name)}` : null;
              const actions: RowAction[] = [
                ...(payHref ? [{ label: "รับเงิน", href: payHref, icon: "wallet", tone: "brand" } as const] : []),
                ...(t.phone ? [{ label: "โทร", href: `tel:${t.phone}`, icon: "phone", tone: "ok" } as const] : []),
                { label: "ดูข้อมูล", href: `/tenants/${t.id}`, icon: "user", tone: "ink" },
              ];
              return (
                <SwipeRow key={t.id} title={t.full_name} actions={actions} className="flex items-center transition hover:bg-canvas/50">
                  <Link href={`/tenants/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 sm:pl-5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold">
                      {initialOf(t.full_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{t.full_name}</span>
                        {t.tenant_type === "company" && <Badge>นิติบุคคล</Badge>}
                      </div>
                      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted lg:hidden">
                        <Phone className="size-3 shrink-0" />
                        <span className="tabular shrink-0 whitespace-nowrap">{formatPhone(t.phone)}</span>
                        {a ? (
                          <span className="min-w-0 truncate">· {a.units.join(", ")}</span>
                        ) : (
                          <span className="min-w-0 truncate sm:hidden">· ยังไม่ได้เช่า</span>
                        )}
                      </div>
                      {/* มือถือ: ยอดค้างเป็นบรรทัดที่ 3 ใต้เบอร์ ชื่อจะได้ไม่ถูกตัด */}
                      {a && a.outstanding > 0 && (
                        <div className="tabular text-xs font-medium text-bad sm:hidden">ค้าง {baht(a.outstanding)}</div>
                      )}
                    </div>
                    {/* คอมกว้าง: เบอร์และห้องแยกเป็นคอลัมน์ */}
                    <span className="tabular hidden w-36 shrink-0 text-sm whitespace-nowrap text-ink-2 lg:block">{formatPhone(t.phone)}</span>
                    <span className="hidden w-40 shrink-0 truncate text-sm text-ink-2 lg:block">{a ? a.units.join(", ") : "–"}</span>
                    {/* มือถือ: ไม่มีป้าย (บรรทัดล่างบอกห้องที่เช่า / ยังไม่ได้เช่า แล้ว) เหลือที่ให้ชื่อเต็ม */}
                    <div className="flex shrink-0 flex-col items-end gap-1 max-sm:hidden lg:w-32">
                      {a ? <Badge tone="ok">เช่าอยู่ {a.units.length}</Badge> : <Badge>ยังไม่ได้เช่า</Badge>}
                      {a && a.outstanding > 0 && (
                        <span className="tabular text-xs font-medium text-bad">ค้าง {baht(a.outstanding)}</span>
                      )}
                    </div>
                    {!payHref && <span className="w-2 lg:hidden" />}
                  </Link>
                  {/* คอมกว้าง: เว้นที่ปุ่มรับเงินไว้ทุกแถว คอลัมน์จะได้ตรงกัน */}
                  {!payHref && <span className="ml-3 hidden w-28 shrink-0 lg:block" />}
                  {payHref && (
                    <Link
                      href={payHref}
                      className="btn btn-brand btn-sm ml-2 size-10 shrink-0 p-0 sm:ml-3 sm:w-auto sm:px-3 lg:w-28"
                      aria-label={`รับเงิน ${t.full_name}`}
                      title={owe.length > 1 ? `ค้าง ${owe.length} บิล` : "รับเงิน"}
                    >
                      <Wallet className="size-4" /> <span className="max-sm:sr-only">รับเงิน</span>
                    </Link>
                  )}
                  <RowMenuButton className="mr-1 ml-0.5 sm:mr-3 sm:ml-1" />
                </SwipeRow>
              );
            })}
          </ul>
          </>
        )}
      </Card>
    </>
  );
}
