import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaidStamp, PaymentInfoBox, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, InfoBox, InfoGrid, SectionLabel, SignatureBoxes } from "@/components/print-kit";
import { bookingMoney, durationText, type BookingMoneyRow, type BookingView } from "@/lib/bookings";
import { resolveContractTerms } from "@/lib/contract-template";
import { docBusiness, getSettings } from "@/lib/data";
import { dateOfTH, money, PAYMENT_METHOD_LABEL, thDate, thDateLong, thDateTime } from "@/lib/format";
import { bookingDiscount } from "@/lib/discount";
import { createClient } from "@/lib/supabase/server";
import type { Branch, Tenant } from "@/lib/types";
import { Paper } from "../../../doc";

export const metadata: Metadata = { title: "ใบสรุปการเช่า" };

const KIND_LABEL: Record<BookingMoneyRow["kind"], string> = { receive: "รับเงิน", extra: "เก็บเพิ่มตอนรับคืน", refund: "คืนเงินมัดจำ" };

/**
 * ใบสรุปการเช่าของรายวัน (1 ใบต่อ 1 การจอง · ไม่ใช่ใบเสร็จ ไม่มีเลขใบเสร็จ) ใช้ส่งให้ลูกค้าดูยอดทั้งหมด
 * ใบเสร็จออกแยกทีละครั้งที่รับเงิน: /print/booking/[id]/receipt/[paymentId] (เลขอยู่ในรายการชำระเงินด้านล่าง)
 * ยอดเปลี่ยนตามขั้น: จองไว้/กำลังเช่า = ค่าเช่า + มัดจำ ที่รับแล้ว · คืนแล้ว = ค่าเช่าสุทธิ หลังหักคืนมัดจำ · ยกเลิก = เงินที่ร้านเก็บไว้
 */
export default async function PrintBookingSummaryPage({ params }: PageProps<"/print/booking/[id]/summary">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("v_bookings").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = { ...(data as BookingView), discount: await bookingDiscount(supabase, id) };

  const [{ data: tenantData }, { data: branchData }, { data: moneyRows }, settings] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", b.tenant_id).maybeSingle(),
    supabase.from("branches").select("*").eq("id", b.branch_id).maybeSingle(),
    // ยังไม่ได้รัน 0030 = ไม่มีประวัติทีละครั้ง (ยอดรวมในการจองยังครบ)
    // * = มีเลขใบเสร็จด้วยถ้ารัน 0035 แล้ว
    supabase.from("booking_payments").select("*").eq("booking_id", id).order("created_at"),
    getSettings(),
  ]);
  const t = tenantData as Tenant | null;
  const branch = branchData as Branch | null;
  const log = (moneyRows ?? []) as BookingMoneyRow[];
  const terms = resolveContractTerms(settings, branch);
  const business = await docBusiness(settings);
  const m = bookingMoney(b);
  const lastPaid = log.filter((r) => r.kind !== "refund").at(-1)?.paid_on ?? dateOfTH(b.created_at);
  const payer = t?.full_name ?? b.tenant_name;

  return (
    <Paper
      title={`สรุปการเช่า ${b.booking_no}`}
      tone="receipt"
      share={{
        text: `สรุปการเช่า ${b.booking_no} ${business.name}\nเช่า ${b.unit_type_name} ${b.unit_code} ${thDateTime(b.start_at)} – ${thDateTime(b.end_at)}\n${m.totalLabel} ${money(m.total)} บาท${m.due > 0 ? ` · ค้าง ${money(m.due)} บาท` : ""} ขอบคุณครับ/ค่ะ`,
      }}
    >
      <BrandHeader
        business={business}
        badge="SUMMARY"
        title="ใบสรุปการเช่า"
        meta={[
          { label: "เลขที่การจอง", value: b.booking_no },
          { label: "วันที่", value: thDateLong(lastPaid) },
        ]}
      />

      <div className="mt-6 grid grid-cols-2 gap-4">
        <InfoBox title="ผู้เช่า">
          <InfoGrid
            labelWidth="w-20"
            rows={[
              { label: "ชื่อ", value: payer, wide: true },
              ...(b.tenant_phone ? [{ label: "โทร", value: b.tenant_phone, wide: true }] : []),
              ...(t?.id_number && t.tenant_type === "company" ? [{ label: "เลขภาษี", value: t.id_number, wide: true }] : []),
              ...(t?.address ? [{ label: "ที่อยู่", value: t.address, wide: true }] : []),
            ]}
          />
        </InfoBox>
        <InfoBox title="รายการเช่า">
          <InfoGrid
            labelWidth="w-20"
            rows={[
              { label: "ของที่เช่า", value: `${b.unit_code} (${b.unit_type_name})`, wide: true },
              { label: "สาขา", value: b.branch_name, wide: true },
              { label: "ช่วงเวลา", value: `${thDateTime(b.start_at)} – ${thDateTime(b.end_at)}`, wide: true },
              { label: "ระยะเวลา", value: durationText(b.start_at, b.end_at, b.rate_period), wide: true },
            ]}
          />
        </InfoBox>
      </div>

      <div className="mt-6 flex items-start justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1">
          <SectionLabel>การชำระเงิน</SectionLabel>
          <PaymentInfoBox>
            {log.length === 0 ? (
              <div>รับเงินรวม {money(b.received_amount)} บาท</div>
            ) : (
              <ul className="space-y-0.5">
                {log.map((r) => (
                  <li key={r.id} className="flex justify-between gap-4">
                    <span>
                      {thDate(r.paid_on)} · {KIND_LABEL[r.kind]} · {PAYMENT_METHOD_LABEL[r.method]}
                      {r.receipt_no && <span className="block text-muted">ใบเสร็จเลขที่ {r.receipt_no}</span>}
                    </span>
                    <span className="tabular">
                      {r.kind === "refund" ? "− " : ""}
                      {money(r.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {m.note && <div className="mt-1 text-muted">{m.note}</div>}
          </PaymentInfoBox>
          {m.paid > 0 && <PaidStamp partial={m.due > 0} className="mt-4 ml-3" />}
        </div>
        <TotalsBox rows={m.rows} totalLabel={m.totalLabel} total={m.total} after={m.after} />
      </div>

      <SignatureBoxes
        items={[
          { role: "ผู้จ่ายเงิน", name: payer },
          { role: "ผู้รับเงิน", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`สรุปการเช่า ${b.booking_no}`} />
    </Paper>
  );
}
