import { Phone, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import { BOOKING_RATE_LABEL, durationText, isoToLocal, PERIOD_UNIT, thRange, type BookingView } from "@/lib/bookings";
import { baht, PAYMENT_METHOD_LABEL, thDate, thDateTime } from "@/lib/format";
import type { PaymentMethod } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { BookingStatusBadge } from "../booking-parts";
import { CancelButton, ExtendButton, HandOverButton, ReceiveButton, ReturnButton } from "./booking-actions";
import { formatPhone } from "@/lib/thai-validate";

export const metadata: Metadata = { title: "การจอง" };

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

  // ประวัติการรับ/คืนเงินทีละครั้ง (ยังไม่ได้รัน 0030 หรือการจองก่อนหน้านั้น = ไม่มี)
  const { data: moneyRows } = await supabase
    .from("booking_payments")
    .select("id, kind, amount, method, paid_on")
    .eq("booking_id", id)
    .order("created_at");
  const moneyLog = (moneyRows ?? []) as { id: string; kind: "receive" | "extra" | "refund"; amount: number; method: PaymentMethod; paid_on: string }[];

  const open = b.status === "reserved" || b.status === "out";
  const due = Number(b.due_amount);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/bookings", label: "การจอง" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {b.unit_code} <BookingStatusBadge b={b} />
          </span>
        }
        subtitle={`${b.booking_no} · ${b.unit_type_name} · ${b.branch_name}`}
      />

      {sp.created === "1" && (
        <Alert tone="ok" className="mb-4">
          บันทึกการจองแล้ว
        </Alert>
      )}
      {b.is_overdue && (
        <Alert tone="bad" className="mb-4">
          เลยเวลาคืนแล้ว ({thDateTime(b.end_at)}) ค่าปรับจะคิดให้ตอนกดรับคืน
        </Alert>
      )}

      {open && (
        <div className="mb-4 flex flex-wrap gap-2 *:flex-1 *:whitespace-nowrap sm:*:flex-none">
          {b.status === "reserved" && <HandOverButton b={b} />}
          {b.status === "out" && <ReturnButton b={b} nowLocal={isoToLocal(new Date())} />}
          {due > 0 && <ReceiveButton b={b} />}
          <ExtendButton b={b} />
          {b.status === "reserved" && <CancelButton b={b} />}
        </div>
      )}
      {b.status !== "cancelled" && (
        <div className="mb-4">
          <Link href={`/print/booking/${b.id}`} target="_blank" className="btn btn-outline w-full sm:w-auto">
            <Printer className="size-4" /> พิมพ์สัญญาเช่า ให้ผู้เช่าเซ็น
          </Link>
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
                    <a href={`tel:${b.tenant_phone}`} className="inline-flex items-center gap-1 underline underline-offset-2">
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
                <div className="mb-1 text-xs font-semibold text-muted">ประวัติรับ/คืนเงิน</div>
                <ul className="space-y-1 text-xs">
                  {moneyLog.map((m) => (
                    <li key={m.id} className="flex justify-between gap-3">
                      <span className="text-muted">
                        {thDate(m.paid_on)} · {m.kind === "refund" ? "คืนเงิน" : m.kind === "extra" ? "เก็บเพิ่ม" : "รับเงิน"} ·{" "}
                        {PAYMENT_METHOD_LABEL[m.method]}
                      </span>
                      <span className={`tabular ${m.kind === "refund" ? "text-ok" : ""}`}>
                        {m.kind === "refund" ? "− " : ""}
                        {baht(m.amount)}
                      </span>
                    </li>
                  ))}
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
