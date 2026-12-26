import clsx from "clsx";
import {
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FileSignature,
  Mail,
  MapPin,
  MessageCircle,
  NotebookPen,
  Phone,
  ReceiptText,
  TriangleAlert,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OtherBranchNote } from "@/components/branch-note";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PurgeButton, type PurgePreview } from "@/components/purge-button";
import { TenantAvatar } from "@/components/tenant-avatar";
import { ContractStatusBadge, InvoiceStatusBadge } from "@/components/status";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { CopyButton } from "@/components/ui/copy-button";
import { isOwner } from "@/lib/auth";
import { thRange, type BookingView } from "@/lib/bookings";
import { getBranches, getTypeCategories } from "@/lib/data";
import { baht, bahtTrim, contractCountText, money, thDate, todayTH } from "@/lib/format";
import { docFor } from "@/lib/rental-docs";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import { formatPhone, idNumberLabel, showIdNumber } from "@/lib/thai-validate";
import type { ContractView, InvoiceView, Tenant } from "@/lib/types";
import { BookingStatusBadge } from "../../bookings/booking-parts";
import { CardPhoto, IdNumberRow } from "./id-card-panel";
import { EditTenantButton } from "./tenant-actions";

export const metadata: Metadata = { title: "ข้อมูลผู้เช่า" };

/** บิลที่แสดงในหน้านี้ ที่เหลือกด "ดูอีก" */
const SHOWN = 6;

export default async function TenantPage({ params }: PageProps<"/tenants/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: tenantData }, { data: contractData }, { data: invoiceData }, { data: unpaidData }, bookingRes, branches, nav, owner, types] = await Promise.all([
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
    isOwner(),
    getTypeCategories(),
  ]);
  if (!tenantData) notFound();
  const { data: preview } = owner
    ? await supabase.rpc("purge_preview", { p_kind: "tenant", p_id: id }).single<PurgePreview>()
    : { data: null };
  const t = tenantData as Tenant;
  const branchOptions = branches.filter((b) => b.is_active || b.id === t.branch_id).map((b) => ({ id: b.id, name: b.name }));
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
  // บัตร: ผู้เช่าเก่าที่เพิ่มก่อนบังคับ อาจยังไม่มีเลขหรือรูป
  const cardState = t.id_card_path === undefined ? "off" : t.id_card_path ? "has" : "none";
  const missing = [!t.id_number && idNumberLabel(t), !company && cardState === "none" && "รูปบัตร"].filter(Boolean) as string[];

  // ใบขับขี่: แสดงเมื่อกิจการให้เช่ารถ หรือเคยแนบไว้แล้ว · กำลังเช่ารถอยู่แต่ไม่มีใบ = เตือน
  const carTypes = types.filter((x) => docFor(x.category, x.name) === "license");
  const showLicense = carTypes.length > 0 || Boolean(t.license_path);
  const licenseState = t.license_path === undefined ? "off" : t.license_path ? "has" : "none";
  const carNames = new Set(carTypes.map((x) => x.name));
  const rentsCar = [...active, ...openBookings].some((x) => carNames.has(x.unit_type_name));
  const licenseExpired = Boolean(t.license_path && t.license_expires_on && t.license_expires_on < todayTH());
  if (rentsCar && licenseState === "none") missing.push("ใบขับขี่");

  const canBook = nav.mode !== "month";
  const canContract = nav.mode !== "short";
  const actions: Quick[] = [
    ...(t.phone ? [{ href: `tel:${t.phone}`, icon: Phone, label: "โทร" }] : []),
    ...(t.line_id ? [{ href: lineUrl(t.line_id), icon: MessageCircle, label: "LINE", external: true }] : []),
    ...(canContract ? [{ href: `/contracts/new?tenant=${t.id}`, icon: FileSignature, label: "ทำสัญญา" }] : []),
    ...(canBook ? [{ href: `/bookings/new?tenant=${t.id}`, icon: CalendarPlus, label: "จองของ" }] : []),
  ];

  return (
    <>
      <OtherBranchNote branchId={t.branch_id} here={`/tenants/${t.id}`} />
      <PageHeader
        back={{ href: "/tenants", label: wordsOf(nav).people }}
        title="ข้อมูลผู้เช่า"
      />

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ซ้าย: ใคร ติดต่ออย่างไร บัตร */}
        <div className="contents lg:block lg:space-y-4">
          <Card className="card-dark order-1 overflow-hidden">
            <div className="flex items-center gap-4 p-4 sm:p-5">
              <TenantAvatar tenant={t} large />
              <div className="min-w-0">
                <h2 className="text-xl leading-snug font-bold break-words">{t.full_name}</h2>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge className={DARK_BADGE}>{renting.length ? `เช่าอยู่ ${renting.length} รายการ` : "ยังไม่ได้เช่า"}</Badge>
                  {company && <Badge className={DARK_BADGE}>นิติบุคคล</Badge>}
                  {branchName && <Badge className={DARK_BADGE}>{branchName}</Badge>}
                </div>
              </div>
            </div>
            <nav aria-label="ทำรายการ" className="flex border-t border-line">
              {actions.map((a) => (
                <QuickLink key={a.label} {...a} />
              ))}
              <EditTenantButton tenant={t} branches={branchOptions} className={QUICK} />
            </nav>
          </Card>

          <Card id="cards" className="order-4 scroll-mt-20">
            <CardHeader
              title={company ? "เลขผู้เสียภาษีและเอกสาร" : "บัตรประจำตัว"}
              action={
                missing.length ? (
                  <Badge tone="warn">ยังไม่ครบ</Badge>
                ) : cardState === "has" ? (
                  <Badge tone="ok">ครบแล้ว</Badge>
                ) : undefined
              }
            />
            <div className="space-y-3 p-4 sm:p-5">
              <IdNumberRow numberLabel={idNumberLabel(t)} number={t.id_number ? showIdNumber(t.id_number) : null} />
              <CardPhoto
                tenantId={t.id}
                kind="id"
                photoLabel={company ? "รูปหนังสือรับรอง" : idNumberLabel(t) === "เลขพาสปอร์ต" ? "รูปพาสปอร์ต" : "รูปบัตรประชาชน"}
                state={cardState}
                owner={owner}
              />
            </div>
            {showLicense && (
              <div className="space-y-3 border-t border-line p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">ใบขับขี่</div>
                    <div className="text-xs text-muted">
                      {t.license_path && t.license_expires_on ? `หมดอายุ ${thDate(t.license_expires_on)}` : "ใช้เมื่อเช่ารถ · แนบท้ายสัญญาให้เอง"}
                    </div>
                  </div>
                  {licenseExpired ? <Badge tone="bad">หมดอายุแล้ว</Badge> : t.license_path ? <Badge tone="ok">มีแล้ว</Badge> : null}
                </div>
                <CardPhoto tenantId={t.id} kind="license" photoLabel="รูปใบขับขี่" state={licenseState} owner={owner} />
              </div>
            )}
          </Card>

          <Card className="order-5">
            <CardHeader title="ข้อมูลติดต่อ" />
            <ul className="divide-y divide-line">
              <InfoRow icon={Phone} label="เบอร์โทร" copy={t.phone}>
                <a href={`tel:${t.phone}`} className="tap tabular underline-offset-2 hover:underline">
                  {formatPhone(t.phone)}
                </a>
              </InfoRow>
              {t.line_id && (
                <InfoRow icon={MessageCircle} label="LINE ID" copy={t.line_id}>
                  {t.line_id}
                </InfoRow>
              )}
              {t.email && (
                <InfoRow icon={Mail} label="อีเมล" copy={t.email}>
                  <a href={`mailto:${t.email}`} className="break-all underline-offset-2 hover:underline">
                    {t.email}
                  </a>
                </InfoRow>
              )}
              {t.address && (
                <InfoRow icon={MapPin} label="ที่อยู่" copy={t.address}>
                  <span className="whitespace-pre-line">{t.address}</span>
                </InfoRow>
              )}
              {(t.emergency_contact_name || t.emergency_contact_phone) && (
                <InfoRow icon={UsersRound} label={company ? "ผู้ติดต่อ" : "ผู้ติดต่อฉุกเฉิน"} copy={t.emergency_contact_phone}>
                  {t.emergency_contact_name}
                  {t.emergency_contact_phone && (
                    <a href={`tel:${t.emergency_contact_phone}`} className="tap mt-0! flex w-fit tabular text-sm font-normal text-muted underline-offset-2 hover:underline">
                      {formatPhone(t.emergency_contact_phone)}
                    </a>
                  )}
                </InfoRow>
              )}
              {t.note && (
                <InfoRow icon={NotebookPen} label="หมายเหตุ">
                  <span className="whitespace-pre-line">{t.note}</span>
                </InfoRow>
              )}
            </ul>
          </Card>
        </div>

        {/* ขวา: เงิน แล้วสิ่งที่เช่า */}
        <div className="contents lg:block lg:space-y-4">
          {owed.length > 0 ? (
            <section aria-label="ค้างจ่าย" className="order-2 rounded-card border border-bad/25 bg-bad-soft px-4 py-3 sm:px-5">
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
          ) : (
            <div className="order-2 flex items-center gap-2 rounded-card border border-ok/20 bg-ok-soft px-4 py-3 text-sm font-medium text-ok sm:px-5">
              <CircleCheck className="size-4.5 shrink-0" /> ไม่มียอดค้างจ่าย
            </div>
          )}

          {/* แตะแล้วเลื่อนไปช่องบัตรเลย (มือถืออยู่ล่างลงไป) */}
          {missing.length > 0 && (
            <a href="#cards" className="order-2 flex items-center gap-2 rounded-card bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95 sm:px-5">
              <TriangleAlert className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                ยังขาด <b>{missing.join(" และ ")}</b>
              </span>
              <span className="flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2">ไปเพิ่ม</span>
            </a>
          )}

          {(canContract || contracts.length > 0) && (
            <Card className="order-3">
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

          {(bookings.length > 0 || (canBook && !canContract)) && (
            <Card className="order-3">
              <CardHeader title="การจองของ" description={openBookings.length ? `ยังไม่ปิด ${openBookings.length} รายการ` : undefined} />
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
            <Card className="order-3">
              <CardHeader title="บิลล่าสุด" />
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

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <CalendarClock className="size-3.5" /> เพิ่มเมื่อ {thDate(t.created_at.slice(0, 10))}
        </span>
        {/* ปุ่มลบอยู่ล่างสุดของหน้า (แบบหน้าสาขา) กันกดพลาด */}
        {preview && <PurgeButton kind="tenant" id={t.id} name={t.full_name} preview={preview} />}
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
type Quick = { href: string; icon: LucideIcon; label: string; external?: boolean };

function QuickLink({ href, icon: Icon, label, external }: Quick) {
  const body = (
    <>
      <span className={clsx(QUICK_ICON, label === "โทร" ? "bg-brand text-[#111]" : "bg-white/12")}>
        <Icon className="size-5" strokeWidth={1.8} />
      </span>
      <span className="truncate">{label}</span>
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

function InfoRow({ icon: Icon, label, copy, children }: { icon: LucideIcon; label: string; copy?: string | null; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3 pr-2 pl-4 sm:pl-5">
      <Icon className="mt-2 size-4.5 shrink-0 text-muted" strokeWidth={1.8} />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted">{label}</div>
        <div className="font-medium break-words">{children}</div>
      </div>
      {copy && <CopyButton text={copy} label={`คัดลอก${label}`} />}
    </li>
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
