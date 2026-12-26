import clsx from "clsx";
import {
  ChevronDown,
  ChevronRight,
  FileSignature,
  MessageCircle,
  Phone,
  ReceiptText,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OtherBranchNote } from "@/components/branch-note";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { TenantAvatar } from "@/components/tenant-avatar";
import { ContractStatusBadge, InvoiceStatusBadge } from "@/components/status";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { thRange, type BookingView } from "@/lib/bookings";
import { getBranches, getTypeCategories } from "@/lib/data";
import { baht, bahtTrim, contractCountText, money, thDate, todayTH } from "@/lib/format";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { ContractView, InvoiceView, Tenant } from "@/lib/types";
import { BookingStatusBadge } from "../../bookings/booking-parts";
import { tenantCards } from "./cards";

export const metadata: Metadata = { title: "ผู้เช่า" };

/** บิลที่แสดงในหน้านี้ ที่เหลือกด "ดูอีก" */
const SHOWN = 6;

/** ผู้เช่า 1 คน: การ์ดดำ (ใคร + ปุ่มลัด) · ค้างจ่าย · ด้านล่างมีแค่สัญญา การจองของ บิล · ข้อมูลส่วนตัวและบัตรอยู่ที่ปุ่ม "ข้อมูลผู้เช่า" */
export default async function TenantPage({ params }: PageProps<"/tenants/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: tenantData }, { data: contractData }, { data: invoiceData }, { data: unpaidData }, bookingRes, branches, nav, types] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_contracts").select("*").eq("tenant_id", id).order("start_date", { ascending: false }),
    supabase
      .from("v_invoices")
      .select("*")
      .eq("tenant_id", id)
      .neq("status", "void")
      .order("issue_date", { ascending: false })
      .limit(20),
    // บิลค้างทุกใบ (ไม่จำกัด 20 ใบล่าสุด)
    supabase.from("v_invoices").select("*").eq("tenant_id", id).in("status", ["unpaid", "partial"]).order("due_date"),
    // ของที่จอง/ยืมไป (เช่ารายวัน)
    supabase.from("v_bookings").select("*").eq("tenant_id", id).order("start_at", { ascending: false }).limit(10),
    getBranches(),
    getNavContext(),
    getTypeCategories(),
  ]);
  if (!tenantData) notFound();
  const t = tenantData as Tenant;
  const branchName = branches.length > 1 ? branches.find((b) => b.id === t.branch_id)?.name : undefined;
  const contracts = (contractData ?? []) as ContractView[];
  const invoices = (invoiceData ?? []) as InvoiceView[];
  const bookings = (bookingRes.data ?? []) as BookingView[];
  const company = t.tenant_type === "company";

  const active = contracts.filter((c) => c.status === "active");
  const openBookings = bookings.filter((b) => b.status === "reserved" || b.status === "out");
  const renting = [...active.map((c) => c.unit_code), ...openBookings.map((b) => b.unit_code)];
  // ค้างจ่ายอะไรบ้าง: บิลที่ยังไม่ครบ + เงินจองที่ยังรับไม่ครบ · แต่ละรายการมีปุ่มรับเงินของตัวเอง
  const owed: Owed[] = [
    ...((unpaidData ?? []) as InvoiceView[]).map((i) => ({
      href: `/invoices/${i.id}?pay=1`,
      code: i.unit_code,
      amount: Number(i.outstanding),
      note: i.is_overdue ? `เลยกำหนด ${i.days_overdue} วัน` : `ครบกำหนด ${thDate(i.due_date)}`,
    })),
    ...openBookings.map((b) => ({
      href: `/bookings/${b.id}`,
      code: b.unit_code,
      amount: Number(b.due_amount),
      note: `เงินจอง วันรับของ ${thDate(b.start_at.slice(0, 10))}`,
    })),
  ].filter((x) => x.amount > 0);
  const owedSum = owed.reduce((sum, x) => sum + x.amount, 0);
  const { missing } = tenantCards(t, types, [...active, ...openBookings].map((x) => x.unit_type_name), todayTH());

  const canBook = nav.mode !== "month";
  const canContract = nav.mode !== "short";
  const actions: Quick[] = [
    ...(t.phone ? [{ href: `tel:${t.phone}`, icon: Phone, label: "โทร" }] : []),
    ...(t.line_id ? [{ href: lineUrl(t.line_id), icon: MessageCircle, label: "LINE", external: true }] : []),
    ...(canContract ? [{ href: `/contracts/new?tenant=${t.id}`, icon: FileSignature, label: "ทำสัญญา" }] : []),
    { href: `/tenants/${t.id}/info`, icon: UserRound, label: "ข้อมูลผู้เช่า", alert: missing.length ? `ยังขาด ${missing.join(" และ ")}` : undefined },
  ];

  return (
    <>
      <OtherBranchNote branchId={t.branch_id} here={`/tenants/${t.id}`} />
      <PageHeader
        back={{ href: "/tenants", label: wordsOf(nav).people }}
        title="ผู้เช่า"
      />

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ซ้าย: ใคร ปุ่มลัด และเงินที่ค้าง */}
        <div className="space-y-4">
          <Card className="card-dark overflow-hidden">
            <div className="flex items-center gap-4 p-4 sm:p-5">
              <TenantAvatar tenant={t} large />
              <div className="min-w-0">
                <h2 className="text-xl leading-snug font-bold break-words">{t.full_name}</h2>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge className={DARK_BADGE}>{renting.length ? `เช่าอยู่ ${renting.length} รายการ` : "ยังไม่ได้เช่า"}</Badge>
                  {owed.length === 0 && <Badge className={DARK_BADGE}>ไม่มียอดค้าง</Badge>}
                  {company && <Badge className={DARK_BADGE}>นิติบุคคล</Badge>}
                  {branchName && <Badge className={DARK_BADGE}>{branchName}</Badge>}
                </div>
              </div>
            </div>
            <nav aria-label="ทำรายการ" className="flex border-t border-line">
              {actions.map((a) => (
                <QuickLink key={a.label} {...a} />
              ))}
            </nav>
          </Card>

          {owed.length > 0 && (
            <section aria-label="ค้างจ่าย" className="rounded-card border border-bad/25 bg-bad-soft px-4 py-3 sm:px-5">
              {owed.length > 1 && (
                <div className="flex items-baseline justify-between gap-3 border-b border-bad/15 pb-2 text-bad">
                  <span className="text-sm font-medium">ค้างจ่าย {owed.length} รายการ</span>
                  <span className="tabular text-2xl font-bold">{bahtTrim(owedSum)}</span>
                </div>
              )}
              <ul className="divide-y divide-bad/15">
                {owed.map((x) => (
                  <li key={x.href} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      {owed.length === 1 && <div className="text-sm font-medium text-bad">ค้างจ่าย</div>}
                      <div className={clsx("tabular font-bold", owed.length === 1 ? "text-2xl text-bad" : "text-base")}>
                        {owed.length > 1 && <span className="mr-2 font-semibold">{x.code}</span>}
                        {bahtTrim(x.amount)}
                      </div>
                      <div className="text-[13px] text-ink-2">
                        {owed.length === 1 && `${x.code} `}
                        {x.note}
                      </div>
                    </div>
                    <Link href={x.href} className="btn btn-brand shrink-0" aria-label={`รับเงิน ${x.code} ${bahtTrim(x.amount)}`}>
                      รับเงิน
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* ขวา: มีแค่สัญญา การจองของ บิล */}
        <div className="space-y-4">
          {(canContract || contracts.length > 0) && (
            <Card>
              <CardHeader title="สัญญาเช่า" description={contracts.length ? contractCountText(contracts) : undefined} />
              {contracts.length === 0 ? (
                <Empty text="ยังไม่มีสัญญาเช่า" href={`/contracts/new?tenant=${t.id}`} cta="ทำสัญญาแรก" />
              ) : (
                <ul className="divide-y divide-line">
                  {contracts.map((c) => (
                    <Row
                      key={c.id}
                      href={`/contracts/${c.id}`}
                      code={c.unit_code}
                      title={c.branch_name}
                      sub={
                        <>
                          <span className="whitespace-nowrap">{thDate(c.start_date)} –</span>{" "}
                          <span className="whitespace-nowrap">{thDate(c.ended_on ?? c.end_date)}</span> · <span className="whitespace-nowrap">{baht(c.monthly_rent)}/เดือน</span>
                        </>
                      }
                      dim={c.status !== "active"}
                    >
                      <ContractStatusBadge status={c.status} expiring={c.is_expiring} />
                      {Number(c.outstanding) > 0 && <span className="tabular text-xs font-medium text-bad">ค้าง {baht(c.outstanding)}</span>}
                    </Row>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {(canBook || bookings.length > 0) && (
            <Card>
              <CardHeader
                title="การจองของ"
                description={openBookings.length ? `ยังไม่ปิด ${openBookings.length} รายการ` : undefined}
                action={
                  canBook && bookings.length > 0 ? (
                    <Link href={`/bookings/new?tenant=${t.id}`} className="btn btn-outline btn-sm">
                      จองเพิ่ม
                    </Link>
                  ) : undefined
                }
              />
              {bookings.length === 0 ? (
                <Empty text="ยังไม่เคยจองของ" href={`/bookings/new?tenant=${t.id}`} cta="จองครั้งแรก" />
              ) : (
                <ul className="divide-y divide-line">
                  {bookings.map((b) => (
                    <Row
                      key={b.id}
                      href={`/bookings/${b.id}`}
                      code={b.unit_code}
                      title={b.unit_type_name}
                      sub={thRange(b.start_at, b.end_at)}
                      dim={b.status === "returned" || b.status === "cancelled"}
                    >
                      <BookingStatusBadge b={b} />
                    </Row>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {(canContract || invoices.length > 0) && (
            <Card>
              <CardHeader title="บิล" />
              {invoices.length === 0 ? (
                <p className="flex items-center gap-2 px-4 py-5 text-sm text-muted sm:px-5">
                  <ReceiptText className="size-4" /> ยังไม่มีบิล
                </p>
              ) : (
                <>
                  <BillRows invoices={invoices.slice(0, SHOWN)} />
                  {invoices.length > SHOWN && (
                    <details className="group border-t border-line">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1.5 text-sm font-medium text-ink-2 select-none hover:bg-canvas/50 group-open:hidden [&::-webkit-details-marker]:hidden">
                        ดูอีก {invoices.length - SHOWN} บิล <ChevronDown className="size-4" />
                      </summary>
                      <BillRows invoices={invoices.slice(SHOWN)} />
                    </details>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

/** ลิงก์เปิดแชต LINE: ไอดีทั่วไปใช้ ~ นำหน้า · บัญชีทางการขึ้นต้นด้วย @ */
function lineUrl(id: string) {
  const v = id.trim();
  return `https://line.me/R/ti/p/${v.startsWith("@") ? "" : "~"}${encodeURIComponent(v)}`;
}

const QUICK =
  "group flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 py-3 text-xs font-medium hover:bg-white/5";
const DARK_BADGE = "bg-white/12! text-white! ring-transparent!";
const QUICK_ICON = "grid size-11 place-items-center rounded-full transition group-active:scale-90";

type Owed = { href: string; code: string; amount: number; note: string };
type Quick = { href: string; icon: LucideIcon; label: string; external?: boolean; /** จุดเตือนบนปุ่ม พร้อมข้อความบอกว่าขาดอะไร */ alert?: string };

function QuickLink({ href, icon: Icon, label, external, alert }: Quick) {
  const body = (
    <>
      <span className={clsx("relative", QUICK_ICON, label === "โทร" ? "bg-brand text-[#111]" : "bg-white/12")}>
        <Icon className="size-5" strokeWidth={1.8} />
        {alert && (
          <span title={alert} className="absolute -top-0.5 -right-0.5 grid size-4.5 place-items-center rounded-full bg-bad text-xs font-bold text-[#111]">
            <span aria-hidden>!</span>
            <span className="sr-only">{alert}</span>
          </span>
        )}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
  if (/^(tel|https):/.test(href))
    return (
      <a href={href} className={QUICK} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {body}
      </a>
    );
  return (
    <Link href={href} className={QUICK}>
      {body}
    </Link>
  );
}

function Row({ href, code, title, sub, dim, children }: { href: string; code: string; title: ReactNode; sub: ReactNode; dim?: boolean; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5">
        <span className={clsx("tabular grid h-10 min-w-14 shrink-0 place-items-center rounded-lg px-2 text-sm font-bold", dim ? "bg-canvas text-muted" : "bg-brand-soft")}>
          {code}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{title}</div>
          <div className="text-xs text-muted">{sub}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">{children}</div>
        <ChevronRight className="size-4 shrink-0 text-muted max-sm:hidden" />
      </Link>
    </li>
  );
}

function BillRows({ invoices }: { invoices: InvoiceView[] }) {
  return (
    <ul className="divide-y divide-line">
      {invoices.map((i) => (
        <Row key={i.id} href={`/invoices/${i.id}`} code={i.unit_code} title={i.invoice_no} sub={`ครบกำหนด ${thDate(i.due_date)}`}>
          <span className="tabular font-semibold">{money(i.total)}</span>
          <InvoiceStatusBadge status={i.status} overdue={i.is_overdue} days={i.days_overdue} />
        </Row>
      ))}
    </ul>
  );
}

function Empty({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
      <span className="text-sm text-muted">{text}</span>
      <Link href={href} className="btn btn-outline btn-sm">
        {cta}
      </Link>
    </div>
  );
}
