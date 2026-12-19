import clsx from "clsx";
import { Check, FileText, Phone, Printer, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import {
  BOOKING_MONEY_LABEL,
  BOOKING_RATE_LABEL,
  bookingMoney,
  durationText,
  isoToLocal,
  latePeriods,
  PERIOD_UNIT,
  round2,
  thRange,
  type BookingMoneyRow,
  type BookingView,
} from "@/lib/bookings";
import { baht, PAYMENT_METHOD_LABEL, thDate, thDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { BookingStatusBadge } from "../booking-parts";
import { CancelButton, ExtendButton, HandOverButton, OpenReceiptOnLoad, ReceiveButton, ReturnButton } from "./booking-actions";
import { formatPhone } from "@/lib/thai-validate";

export const metadata: Metadata = { title: "เช่าของรายวัน" };

export default async function BookingPage({ params, searchParams }: PageProps<"/bookings/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data } = await supabase.from("v_bookings").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = data as BookingView;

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
  const receiptLabel = receipts.length > 1 ? "ใบเสร็จล่าสุด" : "ใบเสร็จ";
  const hasSummary = moneyLog.length > 0 || Number(b.received_amount) > 0;
  // คืนช้า: บอกจำนวนวันและค่าปรับ ณ ตอนนี้ (คิดแบบเดียวกับกล่องรับคืน)
  const lateUnits = b.is_overdue ? latePeriods(b.end_at, new Date().toISOString(), b.rate_period) : 0;
  const lateFeeNow = round2(lateUnits * Number(b.late_fee_rate));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/bookings", label: "เช่าของรายวัน" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {/* รหัสชิ้น + ชื่อผู้เช่า: คนส่วนใหญ่จำการจองจากชื่อลูกค้า */}
            {b.unit_code} · {b.tenant_name} <BookingStatusBadge b={b} />
          </span>
        }
        subtitle={`${b.booking_no} · ${b.unit_type_name} · ${b.branch_name}`}
      />

      {sp.created === "1" && (
        <Alert tone="ok" className="mb-4">
          บันทึกการจองแล้ว
        </Alert>
      )}
      {/* จองใหม่พร้อมรับเงิน: เปิดใบเสร็จของเงินที่รับทันที (เฉพาะรายการรับเงินของการจองนี้) */}
      {typeof sp.receipt === "string" && receipts.some((m) => m.id === sp.receipt) && (
        <OpenReceiptOnLoad bookingId={b.id} paymentId={sp.receipt} />
      )}
      {b.is_overdue && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-card bg-bad-soft px-4 py-3 text-bad">
          <div className="min-w-[14rem] flex-1">
            <div className="font-semibold">
              คืนช้า {lateUnits > 0 ? `${lateUnits} ${PERIOD_UNIT[b.rate_period]}` : "แล้ว"}
              {lateFeeNow > 0 && ` · ค่าปรับตอนนี้ ${baht(lateFeeNow)}`}
            </div>
            <div className="text-sm">ต้องคืน {thDateTime(b.end_at)} · ค่าปรับคิดให้อัตโนมัติตอนกด “รับของคืน”</div>
          </div>
          {b.tenant_phone && (
            <a href={`tel:${b.tenant_phone}`} className="btn btn-danger max-sm:w-full">
              <Phone className="size-4" /> โทรหาผู้เช่า
            </a>
          )}
        </div>
      )}

      <BookingSteps status={b.status} />

      {open && (
        <div className="mb-4 flex flex-wrap gap-2 *:whitespace-nowrap">
          {/* ขั้นถัดไปเป็นปุ่มหลักปุ่มเดียว · อย่างอื่นเป็นปุ่มรอง · ยกเลิกอยู่ท้ายสุดแบบไม่เด่น */}
          <div className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">
            {b.status === "reserved" && <HandOverButton b={b} />}
            {b.status === "out" && <ReturnButton b={b} nowLocal={isoToLocal(new Date())} />}
          </div>
          {due > 0 && <ReceiveButton b={b} />}
          <ExtendButton b={b} />
          {receiptHref && (
            <Link href={receiptHref} target="_blank" className="btn btn-outline">
              <ReceiptText className="size-4" /> {receiptLabel}
            </Link>
          )}
          <Link href={`/print/booking/${b.id}`} target="_blank" className="btn btn-outline">
            <Printer className="size-4" /> พิมพ์ใบสัญญา
          </Link>
        </div>
      )}
      {!open && (receiptHref || hasSummary || b.status !== "cancelled") && (
        <div className="mb-4 flex flex-wrap gap-2 *:flex-1 *:whitespace-nowrap sm:*:flex-none">
          {receiptHref && (
            <Link href={receiptHref} target="_blank" className="btn btn-brand">
              <ReceiptText className="size-4" /> {receipts.length > 1 ? "ใบเสร็จล่าสุด" : "พิมพ์ใบเสร็จ"}
            </Link>
          )}
          {/* ใบสรุปการเช่า: ยอดทั้งหมด รับ เก็บเพิ่ม คืนมัดจำ ส่งให้ลูกค้าตอนจบงาน */}
          {hasSummary && receiptHref !== summaryHref && (
            <Link href={summaryHref} target="_blank" className="btn btn-outline">
              <FileText className="size-4" /> ใบสรุปการเช่า
            </Link>
          )}
          {b.status !== "cancelled" && (
            <Link href={`/print/booking/${b.id}`} target="_blank" className="btn btn-outline">
              <Printer className="size-4" /> พิมพ์ใบสัญญาเช่า
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="รายละเอียด" />
          <div className="p-4 sm:p-5">
            <DefinitionList
              items={[
                {
                  label: "ผู้เช่า",
                  value: (
                    <Link href={`/tenants/${b.tenant_id}`} className="underline underline-offset-2">
                      {b.tenant_name}
                    </Link>
                  ),
                },
                {
                  label: "เบอร์โทร",
                  value: (
                    <a href={`tel:${b.tenant_phone}`} className="tabular inline-flex items-center gap-1 whitespace-nowrap underline underline-offset-2">
                      <Phone className="size-3.5" /> {formatPhone(b.tenant_phone)}
                    </a>
                  ),
                },
                { label: "ช่วงเวลา", value: thRange(b.start_at, b.end_at), full: true },
                { label: "ระยะเวลา", value: durationText(b.start_at, b.end_at, b.rate_period) },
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

        <Card>
          <CardHeader title="เงิน" />
          <div className="space-y-1 p-4 text-sm sm:p-5">
            <Line label="ค่าเช่า" value={baht(b.rent_amount)} />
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
                <Line label="ร้านเก็บไว้" value={baht(Number(b.received_amount) - Number(b.refund_amount))} strong />
              </>
            )}
            {moneyLog.length > 0 && (
              <div className="mt-3 border-t border-line pt-3">
                <div className="mb-1 text-xs font-semibold text-muted">
                  ประวัติรับ/คืนเงิน{receipts.length > 0 && " · แตะเพื่อพิมพ์ใบเสร็จ"}
                </div>
                {/* รับเงินแต่ละครั้ง = ใบเสร็จ 1 ใบ แตะแล้วเปิดใบนั้น · คืนเงินไม่มีใบเสร็จ */}
                <ul className="-mx-2 text-xs">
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
                          <Link href={receiptOf(m)} target="_blank" className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-canvas">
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

        {(b.picked_up_at || b.status === "returned") && (
          <Card className="lg:col-span-2">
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
          <Card className="lg:col-span-2">
            <CardHeader title="ยกเลิกแล้ว" description={thDateTime(b.cancelled_at)} />
            <p className="p-4 text-sm sm:p-5">{b.cancel_reason || "ไม่ได้ระบุเหตุผล"}</p>
          </Card>
        )}
      </div>

      {/* ยกเลิกเป็นปุ่มเงียบท้ายหน้า: ไม่อยู่ข้างปุ่มส่งของ จะได้ไม่กดพลาด */}
      {b.status === "reserved" && (
        <div className="mt-6 border-t border-line pt-4">
          <CancelButton b={b} triggerClassName="btn btn-ghost btn-sm text-bad" />
        </div>
      )}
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

/** ขั้นของการเช่ารายวัน: จองไว้ → ส่งของแล้ว → รับคืนแล้ว (บอกว่าตอนนี้อยู่ตรงไหน ขั้นต่อไปคืออะไร) */
function BookingSteps({ status }: { status: BookingView["status"] }) {
  if (status === "cancelled") return null;
  const steps = ["จองไว้", "ส่งของแล้ว", "รับคืนแล้ว"];
  const at = status === "reserved" ? 0 : status === "out" ? 1 : 2;
  return (
    <ol aria-label="ขั้นตอน" className="mb-4 flex items-center gap-2 text-sm">
      {steps.map((label, i) => (
        <li key={label} className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={clsx(
              "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold",
              i <= at ? "bg-ink text-white" : "border-2 border-line text-muted",
            )}
          >
            {i < at || at === 2 ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
          </span>
          <span className={clsx("truncate", i === at ? "font-semibold" : "text-muted")} aria-current={i === at ? "step" : undefined}>
            {label}
          </span>
          {i < steps.length - 1 && <span aria-hidden className={clsx("h-px flex-1", i < at ? "bg-ink" : "bg-line")} />}
        </li>
      ))}
    </ol>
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
