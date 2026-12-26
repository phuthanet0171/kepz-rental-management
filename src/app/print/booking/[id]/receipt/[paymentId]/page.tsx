import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaidStamp, PaymentInfoBox, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, InfoBox, InfoGrid, SectionLabel, SignatureBoxes } from "@/components/print-kit";
import { bookingReceipt, durationText, type BookingMoneyRow, type BookingView } from "@/lib/bookings";
import { resolveContractTerms } from "@/lib/contract-template";
import { docBusiness, getSettings } from "@/lib/data";
import { money, PAYMENT_METHOD_LABEL, thDateLong, thDateTime } from "@/lib/format";
import { bookingDiscount } from "@/lib/discount";
import { createClient } from "@/lib/supabase/server";
import type { Branch, Tenant } from "@/lib/types";
import { Paper } from "../../../../doc";

export const metadata: Metadata = { title: "ใบเสร็จเช่าของรายวัน" };

/**
 * ใบเสร็จเช่าของรายวัน: 1 ใบต่อการรับเงิน 1 ครั้ง (รับค่าเช่า/มัดจำ หรือเก็บเพิ่มตอนรับคืน · คืนเงินไม่มีใบเสร็จ)
 * เลขที่ = booking_payments.receipt_no ชุดเดียวกับใบเสร็จค่าเช่ารายเดือน (0035)
 * ยังไม่ได้รัน 0035 = ยังไม่มีเลข ใช้ "เลขการจอง-ครั้งที่" แทนชั่วคราว
 */
export default async function PrintBookingReceiptPage({ params }: PageProps<"/print/booking/[id]/receipt/[paymentId]">) {
  const { id, paymentId } = await params;
  const supabase = await createClient();
  const [{ data }, { data: moneyRows }] = await Promise.all([
    supabase.from("v_bookings").select("*").eq("id", id).maybeSingle(),
    supabase.from("booking_payments").select("*").eq("booking_id", id).order("created_at"),
  ]);
  if (!data) notFound();
  const b = { ...(data as BookingView), discount: await bookingDiscount(supabase, id) };
  const log = (moneyRows ?? []) as BookingMoneyRow[];
  const r = bookingReceipt(b, log, paymentId);
  if (!r) notFound();
  const p = r.payment;

  const [{ data: tenantData }, { data: branchData }, settings] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", b.tenant_id).maybeSingle(),
    supabase.from("branches").select("*").eq("id", b.branch_id).maybeSingle(),
    getSettings(),
  ]);
  const t = tenantData as Tenant | null;
  const terms = resolveContractTerms(settings, branchData as Branch | null);
  const business = await docBusiness(settings);
  const payer = t?.full_name ?? b.tenant_name;
  const nth = log.filter((x) => x.kind !== "refund").findIndex((x) => x.id === p.id) + 1;
  const docNo = p.receipt_no || `${b.booking_no}-${nth}`;

  return (
    <Paper
      title={`ใบเสร็จ ${docNo}`}
      tone="receipt"
      share={{
        text: `ใบเสร็จรับเงิน ${docNo} ${business.name}\nเช่า ${b.unit_type_name} ${b.unit_code}\nได้รับเงิน ${money(r.total)} บาท แล้ว${r.remaining > 0 ? `\nคงค้างอีก ${money(r.remaining)} บาท` : ""}\nขอบคุณครับ/ค่ะ`,
      }}
    >
      <BrandHeader
        business={business}
        badge="RECEIPT"
        title="ใบเสร็จรับเงิน"
        meta={[
          { label: "เลขที่", value: docNo },
          { label: "วันที่รับเงิน", value: thDateLong(p.paid_on) },
          { label: "อ้างอิงการจอง", value: b.booking_no },
        ]}
      />

      <div className="mt-6 grid grid-cols-2 gap-4">
        <InfoBox title="ได้รับเงินจาก">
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
            <div>
              ชำระโดย <b>{PAYMENT_METHOD_LABEL[p.method]}</b>
            </div>
            {p.kind === "extra" && <div className="text-muted">ค่าใช้จ่ายตอนรับของคืนส่วนที่เกินเงินที่รับไว้</div>}
            {r.rows.some((x) => x.label.startsWith("เงินมัดจำ")) && (
              <div className="text-muted">เงินมัดจำคืนให้เมื่อคืนของครบและสภาพปกติ</div>
            )}
          </PaymentInfoBox>
          <PaidStamp partial={r.remaining > 0} className="mt-4 ml-3" />
        </div>
        <TotalsBox rows={r.rows} totalLabel={r.totalLabel} total={r.total} after={r.after} />
      </div>

      <SignatureBoxes
        items={[
          { role: "ผู้จ่ายเงิน", name: payer },
          { role: "ผู้รับเงิน", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`ใบเสร็จเลขที่ ${docNo}`} />
    </Paper>
  );
}
