import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemsTable, PaidStamp, PartyBoxes, PaymentInfoBox, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, SectionLabel, SignatureBoxes, VoidBanner } from "@/components/print-kit";
import { resolveContractTerms } from "@/lib/contract-template";
import { docBusiness, getSettings } from "@/lib/data";
import { money, PAYMENT_METHOD_LABEL, thDateLong } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, InvoiceItem, InvoiceView, Payment, Tenant } from "@/lib/types";
import { Paper } from "../../doc";
import { roundMoney } from "@/lib/money";

export const metadata: Metadata = { title: "ใบเสร็จรับเงิน" };

export default async function PrintReceiptPage({ params }: PageProps<"/print/receipt/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: payData } = await supabase.from("payments").select("*").eq("id", id).maybeSingle();
  if (!payData) notFound();
  const p = payData as Payment;

  const [{ data: invData }, { data: itemData }, { data: payRows }, settings] = await Promise.all([
    supabase.from("v_invoices").select("*").eq("id", p.invoice_id).single(),
    supabase.from("invoice_items").select("*").eq("invoice_id", p.invoice_id).order("sort_order"),
    // ใบเสร็จอื่นของบิลเดียวกัน: ใช้คิดยอดที่รับไปแล้วก่อนหน้า และยอดคงค้างหลังรับครั้งนี้
    supabase.from("payments").select("id, amount, paid_on, created_at, is_void").eq("invoice_id", p.invoice_id),
    getSettings(),
  ]);
  const inv = invData as InvoiceView;
  const items = (itemData ?? []) as InvoiceItem[];
  const [{ data: tenantData }, { data: branchData }] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", inv.tenant_id).single(),
    supabase.from("branches").select("*").eq("id", inv.branch_id).maybeSingle(),
  ]);
  const tenant = tenantData as Tenant;
  const terms = resolveContractTerms(settings, branchData as Branch | null);
  const business = await docBusiness(settings);

  // VAT ตามอัตราที่ใช้ตอนออกใบวางบิล ยอดรับชำระรวม VAT แล้วเสมอ
  const rate = Number(inv.vat_rate);
  const isTaxInvoice = rate > 0;
  const amount = Number(p.amount);
  const total = Number(inv.total);
  // รับก่อนหน้าใบนี้ (ไม่นับใบที่ยกเลิก) → คงค้างหลังรับครั้งนี้
  type PayRow = { id: string; amount: number; paid_on: string; created_at: string; is_void: boolean };
  const others = ((payRows ?? []) as PayRow[]).filter((x) => x.id !== p.id && !x.is_void);
  const before = others
    .filter((x) => x.paid_on < p.paid_on || (x.paid_on === p.paid_on && x.created_at < p.created_at))
    .reduce((a, x) => a + Number(x.amount), 0);
  const remaining = Math.max(0, roundMoney(total - before - amount));
  // ใบเดียวจ่ายครบทั้งบิล = แสดงแบบเต็ม · ใบอื่น = แสดงยอดรับครั้งนี้เทียบกับยอดบิล
  const isFull = before === 0 && amount >= total;
  const settled = remaining <= 0;
  const hasWht = Number(inv.wht_rate) > 0;
  // แบ่งภาษีตามสัดส่วนยอดที่รับครั้งนี้ (ยอดรับ = ยอดหลังหัก ณ ที่จ่าย)
  const share = Number(inv.total) > 0 ? amount / Number(inv.total) : 0;
  const r2 = roundMoney;
  const whtPart = hasWht ? (isFull ? Number(inv.wht_amount) : r2(Number(inv.wht_amount) * share)) : 0;
  // เงินประกันไม่คิดภาษี แยกออกจากมูลค่าบริการ
  const depositSum = items.filter((it) => it.item_type === "deposit").reduce((a, it) => a + Number(it.amount), 0);
  const depositPart = depositSum > 0 ? (isFull ? depositSum : r2(depositSum * share)) : 0;
  const grossPart = r2(amount + whtPart - depositPart);
  const vatPart = isTaxInvoice ? (isFull ? Number(inv.vat_amount) : r2(Number(inv.vat_amount) * share)) : 0;

  const rows: { label: string; value: number | string }[] = [];
  if (!isFull) rows.push({ label: "ยอดตามใบวางบิล", value: inv.total });
  if (before > 0) rows.push({ label: "รับชำระก่อนหน้า", value: -before });
  if (isTaxInvoice) {
    rows.push({ label: isFull ? "มูลค่าบริการ" : "มูลค่าบริการ (รับครั้งนี้)", value: r2(grossPart - vatPart) });
    rows.push({ label: `ภาษีมูลค่าเพิ่ม ${rate}%`, value: vatPart });
  }
  if (hasWht) {
    rows.push({ label: isTaxInvoice ? "รวมเป็นเงิน" : "ค่าเช่าและบริการ", value: grossPart });
    rows.push({ label: `หัก ณ ที่จ่าย ${Number(inv.wht_rate)}%`, value: -whtPart });
  }
  if (depositPart > 0 && (isTaxInvoice || hasWht)) {
    rows.push({ label: isFull ? "เงินประกัน (ไม่คิดภาษี)" : "เงินประกัน (รับครั้งนี้)", value: depositPart });
  }

  return (
    <Paper
      title={`ใบเสร็จ ${p.receipt_no}`}
      tone="receipt"
      share={{
        text: p.is_void
          ? `ใบเสร็จ ${p.receipt_no} (ยกเลิกแล้ว)`
          : `ใบเสร็จรับเงิน ${p.receipt_no} ${business.name}\nได้รับเงิน ${money(amount)} บาท แล้ว${settled ? "" : `\nคงค้างอีก ${money(remaining)} บาท`}\nขอบคุณที่ชำระ`,
      }}
    >
      {p.is_void && <VoidBanner reason={p.void_reason} />}
      <BrandHeader
        business={business}
        badge={isTaxInvoice ? "RECEIPT / TAX INVOICE" : "RECEIPT"}
        title={isTaxInvoice ? "ใบเสร็จรับเงิน / ใบกำกับภาษี" : "ใบเสร็จรับเงิน"}
        meta={[
          { label: "เลขที่", value: p.receipt_no },
          { label: "วันที่รับเงิน", value: thDateLong(p.paid_on) },
          { label: "อ้างอิงใบวางบิล", value: inv.invoice_no },
        ]}
      />

      <PartyBoxes partyTitle="ได้รับเงินจาก" tenant={tenant} inv={inv} />
      <ItemsTable items={items} title={`รายการตามใบวางบิล ${inv.invoice_no}`} detailed={false} />

      {/* ใบเสร็จ: ซ้าย = วิธีชำระ (กล่องเทา) + ตราจ่ายแล้ว · ขวา = ยอดรับเงิน (กล่องดำ ตัวเลขเหลือง) ที่เดียว */}
      <div className="mt-6 flex items-start justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1">
          <SectionLabel>การชำระเงิน</SectionLabel>
          <PaymentInfoBox>
            <div>
              ชำระโดย <b>{PAYMENT_METHOD_LABEL[p.method]}</b>
            </div>
            {p.reference && <div className="text-muted">เลขอ้างอิง {p.reference}</div>}
            {p.note && <div className="text-muted">หมายเหตุ: {p.note}</div>}
          </PaymentInfoBox>
          {!p.is_void && <PaidStamp partial={!settled} className="mt-4 ml-3" />}
        </div>
        <TotalsBox
          rows={rows}
          totalLabel={isFull ? "รับชำระ" : "รับชำระครั้งนี้"}
          total={amount}
          after={isFull ? undefined : [{ label: settled ? "คงค้าง (ชำระครบแล้ว)" : "คงค้าง", value: remaining, strong: !settled }]}
        />
      </div>

      <SignatureBoxes
        items={[
          { role: "ผู้จ่ายเงิน", name: tenant.full_name },
          { role: "ผู้รับเงิน", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`ใบเสร็จเลขที่ ${p.receipt_no}`} />
    </Paper>
  );
}
