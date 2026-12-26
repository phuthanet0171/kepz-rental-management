import clsx from "clsx";
import { OtherBranchNote } from "@/components/branch-note";
import { FileText, Phone, Printer, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { HeroCard } from "@/components/hero-card";
import { DarkBadge, QUICK_BUTTON, QuickLinks, type Quick } from "@/components/quick-links";
import { MissingCardNote } from "@/components/missing-card-note";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import {
  BOOKING_MONEY_LABEL,
  BOOKING_RATE_LABEL,
  BOOKING_STATUS_LABEL,
  bookingMoney,
  durationText,
  isoToLocal,
  latePeriods,
  PERIOD_UNIT,
  round2,
  thDay,
  thTime,
  type BookingMoneyRow,
  type BookingView,
} from "@/lib/bookings";
import { baht, PAYMENT_METHOD_LABEL, thDate, thDateTime } from "@/lib/format";
import { bookingDiscount } from "@/lib/discount";
import { createClient } from "@/lib/supabase/server";
import { BookingSteps } from "./booking-steps";
import { CancelButton, DiscountButton, ExtendButton, HandOverButton, ReceiveButton, ReturnButton } from "./booking-actions";
import { formatPhone } from "@/lib/thai-validate";

export const metadata: Metadata = { title: "เช่าของรายวัน" };

export default async function BookingPage({ params, searchParams }: PageProps<"/bookings/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data } = await supabase.from("v_bookings").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = { ...(data as BookingView), discount: await bookingDiscount(supabase, id) };

  const paths = [...b.out_photos, ...b.in_photos];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("booking-photos").createSignedUrls(paths, 60 * 60);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  // ประวัติการรับ/คืนเงินทีละครั้ง (ยังไม่ได้รัน 0030 หรือการจองก่อนหน้านั้น = ไม่มี) · * = มีเลขใบเสร็จถ้ารัน 0035 แล้ว
  const { data: moneyRows } = await supabase.from("booking_payments").select("*").eq("booking_id", id).order("created_at");
  const moneyLog = (moneyRows ?? []) as BookingMoneyRow[];

  const open = b.status === "reserved" || b.status === "out";
  const due = Number(b.due_amount);
  // ใบเสร็จ 1 ใบต่อการรับเงิน 1 ครั้ง (คืนเงินไม่มีใบเสร็จ) · ปุ่มด้านบนเปิดใบล่าสุด ใบอื่นแตะในประวัติรับเงิน
  // การจองก่อน 0030 ไม่มีประวัติรายครั้ง: ใช้ใบสรุปการเช่าแทน
  const receipts = moneyLog.filter((m) => m.kind !== "refund");
  const receiptOf = (m: BookingMoneyRow) => `/print/booking/${b.id}/receipt/${m.id}`;
  const summaryHref = `/print/booking/${b.id}/summary`;
  const lastReceipt = receipts.at(-1);
  const receiptHref = lastReceipt ? receiptOf(lastReceipt) : bookingMoney(b).paid > 0 ? summaryHref : null;
  const hasSummary = moneyLog.length > 0 || Number(b.received_amount) > 0;
  // คืนช้า: บอกจำนวนวันและค่าปรับ ณ ตอนนี้ (คิดแบบเดียวกับกล่องรับคืน)
  const lateUnits = b.is_overdue ? latePeriods(b.end_at, new Date().toISOString(), b.rate_period) : 0;
  const lateFeeNow = round2(lateUnits * Number(b.late_fee_rate));

  const actions: Quick[] = [
    ...(b.tenant_phone ? [{ href: `tel:${b.tenant_phone}`, icon: Phone, label: "โทร", main: true }] : []),
    ...(receiptHref ? [{ href: receiptHref, icon: ReceiptText, label: "ใบเสร็จ" }] : []),
    // ใบสรุปการเช่า: ยอดทั้งหมด รับ เก็บเพิ่ม คืนมัดจำ ส่งให้ลูกค้าตอนจบงาน
    ...(!open && hasSummary && receiptHref !== summaryHref ? [{ href: summaryHref, icon: FileText, label: "ใบสรุป" }] : []),
    ...(b.status !== "cancelled" ? [{ href: `/print/booking/${b.id}`, icon: Printer, label: "ใบสัญญา" }] : []),
  ];

  return (
    <>
      <OtherBranchNote branchId={b.branch_id} here={`/bookings/${b.id}`} />
      <PageHeader
        back={{ href: "/bookings", label: "เช่าของรายวัน" }}
        title={<span className="break-words">{b.unit_code}</span>}
        subtitle={`${b.booking_no} · ${b.unit_type_name} · ${b.branch_name}`}
      />

      {sp.created === "1" && (
        <Alert tone="ok" className="mb-4">
          บันทึกการจองแล้ว{receiptHref && " · กดปุ่ม “ใบเสร็จ” เมื่อต้องการเปิด"}
        </Alert>
      )}

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ซ้าย: ใครเช่า รับ/คืนเมื่อไร ค้างเท่าไร และขั้นถัดไป */}
        <div className="space-y-4">
          <HeroCard
            title={b.tenant_name}
            href={`/tenants/${b.tenant_id}`}
            sub={b.tenant_phone ? <span className="tabular">{formatPhone(b.tenant_phone)}</span> : undefined}
            badge={<StatusBadge b={b} />}
            footer={
              <QuickLinks items={actions}>
                {open && <ExtendButton b={b} triggerClassName={QUICK_BUTTON} />}
              </QuickLinks>
            }
          >
            <dl className="mt-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-white/8 px-3.5 py-3">
              <When label="รับของ" iso={b.start_at} />
              <div className="rounded-full bg-white/12 px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
                <dt className="sr-only">ระยะเวลา</dt>
                <dd>{durationText(b.start_at, b.end_at, b.rate_period)}</dd>
              </div>
              <When label="คืนของ" iso={b.end_at} end bad={b.is_overdue} />
            </dl>
            {open && due > 0 && (
              <div className="mt-3 flex items-baseline justify-between gap-3">
                <span className="text-sm text-ink-2">ยังค้างรับ</span>
                <span className="tabular text-2xl font-bold text-warn">{baht(due)}</span>
              </div>
            )}
          </HeroCard>

          {b.is_overdue && (
            <div role="alert" className="rounded-card border border-bad/25 bg-bad-soft px-4 py-3 text-bad">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                <span>คืนช้า {lateUnits > 0 ? `${lateUnits} ${PERIOD_UNIT[b.rate_period]}` : "แล้ว"}</span>
                {lateFeeNow > 0 && <span className="tabular">ค่าปรับตอนนี้ {baht(lateFeeNow)}</span>}
              </div>
              {lateFeeNow > 0 && <p className="text-[13px]">ลดหรือไม่คิดก็ได้ ตอนกด “รับของคืน”</p>}
            </div>
          )}

          {/* ขั้นถัดไปเป็นปุ่มเหลืองปุ่มเดียว · ยกเลิกอยู่ท้ายหน้าแบบไม่เด่น */}
          {open && (
            <div className="space-y-2">
              {b.status === "reserved" && <HandOverButton b={b} />}
              {b.status === "out" && <ReturnButton b={b} nowLocal={isoToLocal(new Date())} />}
              {due > 0 && <ReceiveButton b={b} triggerClassName="btn btn-outline w-full" />}
            </div>
          )}

          {open && <MissingCardNote tenantId={b.tenant_id} unitId={b.unit_id} on={isoToLocal(b.start_at)} />}

          {b.status !== "cancelled" && (
            <Card className="px-2 py-3.5">
              <BookingSteps status={b.status} late={b.is_overdue} />
            </Card>
          )}
        </div>

        {/* ขวา: เงิน รายละเอียด สภาพของ */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="เงิน" action={open && <DiscountButton booking={b} />} />
            <div className="space-y-1 p-4 text-sm sm:p-5">
              <Line label="ค่าเช่า" value={baht(Number(b.rent_amount) + b.discount)} />
              {b.discount > 0 && <Line label="ส่วนลด" value={<span className="text-bad">− {baht(b.discount)}</span>} />}
              <Line label="มัดจำ" value={baht(b.deposit_amount)} />
              <Line label="รับจากผู้เช่าแล้ว" value={baht(b.received_amount)} strong />
              {open && due > 0 && <Line label="ค้างรับ" value={<span className="text-warn">{baht(due)}</span>} strong />}
              {b.status === "returned" && (
                <>
                  <div className="my-2 border-t border-line" />
                  {Number(b.late_fee) > 0 && <Line label="ค่าปรับคืนช้า" value={baht(b.late_fee)} />}
                  {Number(b.damage_fee) > 0 && <Line label="ค่าเสียหาย" value={baht(b.damage_fee)} />}
                  {Number(b.extra_received) > 0 ? (
                    <Line label="เก็บเพิ่มตอนรับคืน" value={<span className="text-bad">{baht(b.extra_received)}</span>} strong />
                  ) : (
                    <Line label="คืนเงินผู้เช่า" value={<span className="text-ok">{baht(b.refund_amount)}</span>} strong />
                  )}
                  <Line
                    label="รายได้จากการเช่าครั้งนี้"
                    value={baht(Number(b.rent_amount) + Number(b.late_fee) + Number(b.damage_fee))}
                    strong
                  />
                </>
              )}
              {b.status === "cancelled" && Number(b.received_amount) > 0 && (
                <>
                  <Line label="คืนเงินผู้เช่า" value={baht(b.refund_amount)} />
                  <Line label="เก็บไว้" value={baht(Number(b.received_amount) - Number(b.refund_amount))} strong />
                </>
              )}
              {moneyLog.length > 0 && (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="mb-1 text-xs font-semibold text-muted">
                    ประวัติรับ/คืนเงิน{receipts.length > 0 && " · แตะเพื่อพิมพ์ใบเสร็จ"}
                  </div>
                  {/* รับเงินแต่ละครั้ง = ใบเสร็จ 1 ใบ แตะแล้วเปิดใบนั้น · คืนเงินไม่มีใบเสร็จ */}
                  <ul className="-mx-2 text-[13px]">
                    {moneyLog.map((m) => {
                      const head = (
                        <span className="min-w-0 text-muted">
                          <span className="block">
                            {thDate(m.paid_on)} · {BOOKING_MONEY_LABEL[m.kind]} · {PAYMENT_METHOD_LABEL[m.method]}
                          </span>
                          {m.kind !== "refund" && (
                            <span className="mt-0.5 flex items-center gap-1 font-medium text-ink underline underline-offset-2">
                              <ReceiptText className="size-3.5 shrink-0" /> ใบเสร็จ {m.receipt_no ?? `ครั้งที่ ${receipts.indexOf(m) + 1}`}
                            </span>
                          )}
                        </span>
                      );
                      const amount = (
                        <span className={`tabular shrink-0 ${m.kind === "refund" ? "text-ok" : ""}`}>
                          {m.kind === "refund" ? "− " : ""}
                          {baht(m.amount)}
                        </span>
                      );
                      return (
                        <li key={m.id}>
                          {m.kind === "refund" ? (
                            <div className="flex justify-between gap-3 px-2 py-1.5">
                              {head}
                              {amount}
                            </div>
                          ) : (
                            <Link href={receiptOf(m)} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-canvas">
                              {head}
                              {amount}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="รายละเอียด" />
            <div className="p-4 sm:p-5">
              <DefinitionList
                items={[
                  {
                    label: "ของที่เช่า",
                    value: (
                      <Link href={`/units/${b.unit_id}`} className="tap underline underline-offset-2">
                        {b.unit_code}
                      </Link>
                    ),
                    full: true,
                  },
                  { label: "ราคา", value: `${baht(b.rate)} ${BOOKING_RATE_LABEL[b.rate_period]}` },
                  {
                    label: "คืนช้า ปรับ",
                    value: Number(b.late_fee_rate) > 0 ? `${baht(b.late_fee_rate)} ต่อ${PERIOD_UNIT[b.rate_period]}` : "ไม่ปรับ",
                  },
                  { label: "บันทึกเมื่อ", value: thDateTime(b.created_at) },
                  ...(b.note ? [{ label: "หมายเหตุ", value: <span className="whitespace-pre-line">{b.note}</span>, full: true }] : []),
                ]}
              />
            </div>
          </Card>

          {(b.picked_up_at || b.status === "returned") && (
            <Card>
              <CardHeader title="สภาพของ" description="เทียบตอนส่งกับตอนรับคืน" />
              <div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
                <Condition title="ตอนส่ง" at={b.picked_up_at} text={b.out_condition} photos={b.out_photos} urls={urls} />
                {b.status === "returned" && (
                  <Condition title="ตอนรับคืน" at={b.returned_at} text={b.in_condition} photos={b.in_photos} urls={urls} />
                )}
              </div>
            </Card>
          )}

          {b.status === "cancelled" && (
            <Card>
              <CardHeader title="ยกเลิกแล้ว" description={thDateTime(b.cancelled_at)} />
              <p className="p-4 text-sm sm:p-5">{b.cancel_reason || "ไม่ได้ระบุเหตุผล"}</p>
            </Card>
          )}
        </div>
      </div>

      {/* ยกเลิกเป็นปุ่มเงียบท้ายหน้า: ไม่อยู่ข้างปุ่มส่งของ จะได้ไม่กดพลาด */}
      {b.status === "reserved" && (
        <div className="mt-4 text-center lg:text-left">
          <CancelButton b={b} triggerClassName="btn btn-ghost text-bad" />
        </div>
      )}
    </>
  );
}

function StatusBadge({ b }: { b: BookingView }) {
  if (b.is_overdue) return <DarkBadge tone="bad">คืนช้า</DarkBadge>;
  if (b.is_late_pickup) return <DarkBadge tone="warn">ยังไม่มารับ</DarkBadge>;
  return <DarkBadge tone={b.status === "returned" ? "ok" : "plain"}>{BOOKING_STATUS_LABEL[b.status]}</DarkBadge>;
}

/** วันเวลารับ/คืนของ: วันที่เด่น เวลาอยู่บรรทัดล่าง */
function When({ label, iso, end, bad }: { label: string; iso: string; end?: boolean; bad?: boolean }) {
  return (
    <div className={clsx("min-w-0", end && "text-right")}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={clsx("font-semibold", bad && "text-bad")}>
        <span className="block text-sm sm:text-base">{thDay(iso)}</span>
        <span className="tabular block text-xs font-medium">{thTime(iso)} น.</span>
      </dd>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={strong ? "tabular font-semibold" : "tabular"}>{value}</span>
    </div>
  );
}

function Condition({
  title,
  at,
  text,
  photos,
  urls,
}: {
  title: string;
  at: string | null;
  text: string | null;
  photos: string[];
  urls: Map<string, string>;
}) {
  return (
    <div>
      <div className="text-sm font-semibold">{title}</div>
      <div className="text-xs text-muted">{thDateTime(at)}</div>
      <p className="mt-1.5 text-sm whitespace-pre-line">{text || "ไม่ได้บันทึก"}</p>
      {photos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((p) =>
            urls.get(p) ? (
              <a key={p} href={urls.get(p)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={urls.get(p)} alt={`รูป${title}`} className="size-24 rounded-xl object-cover" />
              </a>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
