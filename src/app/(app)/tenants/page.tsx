import clsx from "clsx";
import { SwipeRow, type RowAction } from "@/components/ui/swipe-row";
import { Phone, Plus, Search } from "lucide-react";
import { words, wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { TenantAvatar } from "@/components/tenant-avatar";
import { fetchAll, getBranches } from "@/lib/data";
import { bahtTrim } from "@/lib/format";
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
  { key: "owing", label: "ค้างจ่าย" },
  { key: "renting", label: "เช่าอยู่" },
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

  const [everyone, contracts, bookings, unpaid, branches] = await Promise.all([
    fetchAll<Tenant>((from, to) => supabase.from("tenants").select("*").order("full_name").range(from, to)),
    fetchAll<Pick<ContractView, "tenant_id" | "unit_code" | "branch_id">>((from, to) =>
      supabase.from("v_contracts").select("tenant_id, unit_code, branch_id").eq("status", "active").order("id").range(from, to),
    ),
    // การจองที่ยังไม่ปิด (เช่ารายวัน) นับเป็นการเช่าอยู่ด้วย · ยังไม่ได้รัน 0020 = ไม่มี
    fetchAll<Pick<BookingView, "id" | "tenant_id" | "unit_code" | "due_amount" | "branch_id">>((from, to) =>
      supabase.from("v_bookings").select("id, tenant_id, unit_code, due_amount, branch_id").in("status", ["reserved", "out"]).order("id").range(from, to),
    ).catch(() => []),
    // บิลค้าง: ยอดค้างและปุ่มรับเงิน (รวมคนที่ย้ายออกแล้วแต่ยังจ่ายไม่ครบ)
    fetchAll<Pick<InvoiceView, "id" | "tenant_id" | "outstanding">>((from, to) =>
      supabase.from("v_invoices").select("id, tenant_id, outstanding").in("status", ["unpaid", "partial"]).order("due_date").order("id").range(from, to),
    ),
    getBranches({ activeOnly: true }),
  ]);

  // ผู้เช่าแต่ละรายเช่าอะไรอยู่ ที่สาขาไหน
  const active = new Map<string, { units: string[]; branches: Set<string> }>();
  for (const c of [...contracts, ...bookings]) {
    const a = active.get(c.tenant_id) ?? { units: [], branches: new Set<string>() };
    a.units.push(c.unit_code);
    a.branches.add(c.branch_id);
    active.set(c.tenant_id, a);
  }
  // ค้างเท่าไร และกดรับเงินได้ที่ไหน (บิล + เงินจองที่ยังรับไม่ครบ)
  const owed = new Map<string, { sum: number; links: string[] }>();
  const addOwed = (tenant: string, amount: number, link: string) => {
    if (amount <= 0) return;
    const o = owed.get(tenant) ?? { sum: 0, links: [] };
    owed.set(tenant, { sum: o.sum + amount, links: [...o.links, link] });
  };
  for (const i of unpaid) addOwed(i.tenant_id, Number(i.outstanding), `/invoices/${i.id}?pay=1`);
  for (const b of bookings) addOwed(b.tenant_id, Number(b.due_amount), `/bookings/${b.id}`);

  // ค้นหาได้ทั้งชื่อ เบอร์ (พิมพ์ขีดหรือไม่ก็ได้) LINE ID และเลขห้องที่เช่าอยู่
  const word = q.toLowerCase();
  const digits = q.replace(/[\s-]/g, "");
  const allTenants = !q
    ? everyone
    : everyone.filter(
        (t) =>
          [t.full_name, t.line_id, ...(active.get(t.id)?.units ?? [])].some((x) => x?.toLowerCase().includes(word)) ||
          (/^\d+$/.test(digits) && (t.phone ?? "").replace(/\D/g, "").includes(digits)),
      );

  // ผู้เช่าไม่มีสาขาของตัวเอง: นับตามที่เช่าอยู่ · ยังไม่ได้เช่าที่ไหน (เพิ่งเพิ่ม/ย้ายออกแล้ว) แสดงทุกสาขา จะได้ทำสัญญาต่อได้
  const inBranch = allTenants.filter((t) => !branch || !active.has(t.id) || active.get(t.id)!.branches.has(branch));
  const pick: Record<Show, (t: Tenant) => boolean> = {
    all: () => true,
    renting: (t) => active.has(t.id),
    owing: (t) => owed.has(t.id),
    none: (t) => !active.has(t.id),
  };
  const tenants = inBranch.filter(pick[show]);
  // ดูเฉพาะคนค้างจ่าย: ค้างมากขึ้นก่อน
  if (show === "owing") tenants.sort((a, b) => owed.get(b.id)!.sum - owed.get(a.id)!.sum);
  const owedSum = tenants.reduce((sum, t) => sum + (owed.get(t.id)?.sum ?? 0), 0);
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
      {/* หัวดำ: ชื่อหน้า ค้นหา และตัวกรองอยู่รวมกัน */}
      <section className="mb-3.5 rounded-3xl bg-coal p-4 text-white sm:p-5 [&_header]:mb-3.5" aria-label={`ค้นหาและกรอง${who}`}>
        <div className="[--color-muted:#cfcbbd]">
          <PageHeader
            title={who}
            inlineActions
            subtitle={`${tenants.length} ราย${show === "owing" && owedSum > 0 ? ` ค้างรวม ${bahtTrim(owedSum)}` : ""}${q ? ` ที่ตรงกับ “${q}”` : ""}`}
            actions={
              <>
                {/* ใบเสนอราคาอยู่ที่หน้าการเช่า (ขั้นก่อนทำสัญญา) และปุ่ม "ทำรายการใหม่" ที่เดียว */}
                <Link href="/tenants/new" className="btn btn-brand">
                  <Plus className="size-4" /> เพิ่ม{who}
                </Link>
              </>
            }
          />
        </div>

        {/* เลือกสาขาไว้ด้านบนแล้ว ไม่ต้องมีปุ่มสาขาซ้ำ */}
        {branches.length > 1 && !scope.id && (
          <nav className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
            {[{ id: null as string | null, name: "ทุกสาขา" }, ...branches].map((b) => (
              <Link
                key={b.id ?? "all"}
                href={href({ branch: b.id })}
                className={clsx(
                  "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                  branch === b.id ? "border-white bg-white font-semibold text-ink" : "border-white/20 text-white hover:border-white/50",
                )}
              >
                {b.name}
              </Link>
            ))}
          </nav>
        )}

        <form className="relative mb-3" action="/tenants">
          {show !== "all" && <input type="hidden" name="show" value={show} />}
          {branch && <input type="hidden" name="branch" value={branch} />}
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input
            name="q"
            defaultValue={q}
            placeholder="ค้นหาชื่อ เบอร์โทร หรือเลขห้อง"
            className="input pl-10"
            type="search"
            aria-label="ค้นหาชื่อ เบอร์โทร หรือเลขห้อง"
            enterKeyHint="search"
          />
        </form>

        <Tabs
          dark
          items={SHOWS.map((x) => ({
            href: href({ show: x.key }),
            label: x.label,
            active: show === x.key,
            count: x.key === "all" ? undefined : inBranch.filter(pick[x.key]).length,
          }))}
        />
      </section>

      {tenants.length === 0 ? (
        <Card>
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
        </Card>
      ) : (
        <ul className="name-cards grid gap-2.5 lg:grid-cols-2 lg:gap-3.5">
          {tenants.map((t) => {
            const a = active.get(t.id);
            const o = owed.get(t.id);
            // ค้างรายการเดียว = เปิดกล่องรับเงินเลย · หลายรายการ = หน้าผู้เช่า มีปุ่มรับเงินครบทุกรายการ
            const payHref = o ? (o.links.length === 1 ? o.links[0] : `/tenants/${t.id}`) : null;
            const actions: RowAction[] = [
              ...(payHref ? [{ label: "รับเงิน", href: payHref, icon: "wallet", tone: "brand" } as const] : []),
              ...(t.phone ? [{ label: "โทร", href: `tel:${t.phone}`, icon: "phone", tone: "ok" } as const] : []),
              { label: "ดูข้อมูล", href: `/tenants/${t.id}`, icon: "user", tone: "ink" },
            ];
            return (
              <SwipeRow
                key={t.id}
                title={t.full_name}
                actions={actions}
                itemClassName="soft-card rounded-[1.25rem] bg-surface"
                className="flex h-full items-center gap-2 pr-3 transition hover:bg-canvas/50 sm:gap-3 sm:pr-4"
              >
                <Link href={`/tenants/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 self-stretch py-3 pl-3 sm:pl-4">
                  <TenantAvatar tenant={t} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="line-clamp-2 min-w-0 leading-snug font-medium break-words">{t.full_name}</span>
                      {t.tenant_type === "company" && <Badge className="shrink-0 max-sm:hidden">นิติบุคคล</Badge>}
                    </div>
                    {/* ห้องมาก่อนเบอร์ ที่ไม่พอก็ขึ้นบรรทัดใหม่ ไม่ตัดเลขห้องทิ้ง */}
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted">
                      <span className={clsx(a && "font-medium text-ink-2")}>{a ? a.units.join(", ") : "ยังไม่ได้เช่า"}</span>
                      <span className="tabular whitespace-nowrap">{formatPhone(t.phone)}</span>
                    </div>
                    {o && <div className="tabular mt-1 w-fit rounded-full bg-bad-soft px-2.5 py-0.5 text-sm font-semibold text-bad">ค้าง {bahtTrim(o.sum)}</div>}
                  </div>
                </Link>
                {payHref && (
                  <Link href={payHref} className="btn btn-brand btn-sm min-h-10 shrink-0 px-3 text-sm" aria-label={`รับเงิน ${t.full_name}`}>
                    รับเงิน
                  </Link>
                )}
                {t.phone && (
                  <a
                    href={`tel:${t.phone}`}
                    aria-label={`โทรหา ${t.full_name}`}
                    // จอแคบมาก: แถวที่มีปุ่มรับเงินอยู่แล้ว เหลือที่ให้ชื่อ (โทรได้จากการปัดแถวหรือหน้าข้อมูล)
                    className={clsx(
                      "grid size-11 shrink-0 place-items-center rounded-full bg-canvas transition hover:bg-line active:scale-90",
                      payHref && "max-[359px]:hidden",
                    )}
                  >
                    <Phone className="size-[18px]" />
                  </a>
                )}
              </SwipeRow>
            );
          })}
        </ul>
      )}
    </>
  );
}
