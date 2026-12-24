import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaidStamp, PaymentInfoBox, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, InfoBox, InfoGrid, SectionLabel, SignatureBoxes, VoidBanner } from "@/components/print-kit";
import { resolveContractTerms } from "@/lib/contract-template";
import type { DailyFee } from "@/lib/daily-fees";
import { docBusiness, getSettings } from "@/lib/data";
import { money, PAYMENT_METHOD_LABEL, thDateLong } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch } from "@/lib/types";
import { Paper } from "../../doc";

export const metadata: Metadata = { title: "ใบเสร็จค่าเช่ารายวัน" };

/** ใบเสร็จค่าเช่ารายวันของสถานที่ (แผงตลาด ที่จอดรายวัน) */
export default async function PrintDailyReceiptPage({ params }: PageProps<"/print/daily/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("daily_fees").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const f = data as DailyFee;

  const [{ data: unitRow }, { data: branchData }, settings] = await Promise.all([
    supabase.from("v_units").select("code, unit_type_name").eq("id", f.unit_id).maybeSingle(),
    f.branch_id ? supabase.from("branches").select("*").eq("id", f.branch_id).maybeSingle() : Promise.resolve({ data: null }),
    getSettings(),
  ]);
  const unit = unitRow as { code: string; unit_type_name: string } | null;
  const branch = branchData as Branch | null;
  const terms = resolveContractTerms(settings, branch);
  const business = await docBusiness(settings);
  const amount = Number(f.amount);

  return (
    <Paper
      title={`ใบเสร็จ ${f.receipt_no}`}
      tone="receipt"
      share={{
        text: f.is_void
          ? `ใบเสร็จ ${f.receipt_no} (ยกเลิกแล้ว)`
          : `ใบเสร็จรับเงิน ${f.receipt_no} ${business.name}\nค่าเช่า${unit ? ` ${unit.code}` : ""} วันที่ ${thDateLong(f.fee_date)}\nได้รับเงิน ${money(amount)} บาท แล้ว ขอบคุณครับ/ค่ะ`,
      }}
    >
      {f.is_void && <VoidBanner reason={f.void_reason} />}
      <BrandHeader
        business={business}
        badge="RECEIPT"
        title="ใบเสร็จรับเงิน"
        meta={[
          { label: "เลขที่", value: f.receipt_no },
          { label: "วันที่", value: thDateLong(f.fee_date) },
        ]}
      />

      <div className="mt-6 grid grid-cols-2 gap-4">
        <InfoBox title="ได้รับเงินจาก">
          <InfoGrid
            labelWidth="w-20"
            rows={[
              { label: "ชื่อ", value: f.payer_name, wide: true },
              ...(f.payer_phone ? [{ label: "โทร", value: f.payer_phone, wide: true }] : []),
            ]}
          />
        </InfoBox>
        <InfoBox title="ค่าเช่า">
          <InfoGrid
            labelWidth="w-20"
            rows={[
              { label: "ที่เช่า", value: unit ? `${unit.code} (${unit.unit_type_name})` : "—", wide: true },
              { label: "สาขา", value: branch?.name ?? "—", wide: true },
              { label: "วันที่เช่า", value: thDateLong(f.fee_date), wide: true },
            ]}
          />
        </InfoBox>
      </div>

      <div className="mt-6 flex items-start justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1">
          <SectionLabel>การชำระเงิน</SectionLabel>
          <PaymentInfoBox>
            <div>
              ชำระโดย <b>{PAYMENT_METHOD_LABEL[f.method]}</b>
            </div>
            {f.note && <div className="text-muted">หมายเหตุ: {f.note}</div>}
          </PaymentInfoBox>
          {!f.is_void && <PaidStamp className="mt-4 ml-3" />}
        </div>
        <TotalsBox rows={[{ label: "ค่าเช่ารายวัน", value: amount }]} totalLabel="รับชำระ" total={amount} />
      </div>

      <SignatureBoxes
        items={[
          { role: "ผู้จ่ายเงิน", name: f.payer_name },
          { role: "ผู้รับเงิน", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`ใบเสร็จเลขที่ ${f.receipt_no}`} />
    </Paper>
  );
}
