import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BillDuePanel, ItemsTable, LateFeeNote, PartyBoxes, PayToBox, type FootRow } from "@/components/bill-parts";
import { BrandHeader, DocFooter, SectionLabel, SignatureBoxes, VoidBanner } from "@/components/print-kit";
import { resolveContractTerms } from "@/lib/contract-template";
import { docBusiness, getSettings } from "@/lib/data";
import { promptpayIdFrom, promptpayQrSvg } from "@/lib/promptpay";
import { payLinkReady, payUrl } from "@/lib/pay-link";
import { lateFeesFor } from "@/lib/bill-extras";
import { money, thDateLong, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, InvoiceItem, InvoiceView, Tenant } from "@/lib/types";
import { Paper } from "../../doc";

export const metadata: Metadata = { title: "ใบวางบิล" };

export default async function PrintInvoicePage({ params }: PageProps<"/print/invoice/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: invData }, { data: itemData }, settings] = await Promise.all([
    supabase.from("v_invoices").select("*").eq("id", id).maybeSingle(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    getSettings(),
  ]);
  if (!invData) notFound();
  const inv = invData as InvoiceView;
  const items = (itemData ?? []) as InvoiceItem[];
  const [{ data: tenantData }, { data: branchData }] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", inv.tenant_id).single(),
    supabase.from("branches").select("*").eq("id", inv.branch_id).maybeSingle(),
  ]);
  const tenant = tenantData as Tenant;
  const terms = resolveContractTerms(settings, branchData as Branch | null);
  const business = await docBusiness(settings);
  const vat = Number(inv.vat_rate) > 0;
  const wht = Number(inv.wht_rate) > 0;
  const paid = Number(inv.paid_amount) > 0 && inv.status !== "void";
  // บัญชีรับชำระของสาขา (หรือค่ากลาง) ช่องเดียวกับในสัญญา · ข้อความเก่าในช่องทางชำระเงินใช้เมื่อยังไม่ได้ใส่บัญชี
  const payTo = terms.bank_account || settings.payment_instructions;

  // แถวสรุปใต้ตาราง: แสดงเฉพาะเมื่อมีภาษี/มีการชำระแล้ว (ยอดที่ต้องจ่ายอยู่ในแถบเหลืองด้านบนที่เดียว)
  const depositSum = items.filter((it) => it.item_type === "deposit").reduce((a, it) => a + Number(it.amount), 0);
  const taxBase = Number(inv.subtotal) - depositSum;
  const foot: FootRow[] = [];
  if (vat) {
    foot.push({ label: "มูลค่าก่อนภาษี", value: taxBase });
    foot.push({ label: `ภาษีมูลค่าเพิ่ม ${Number(inv.vat_rate)}%`, value: inv.vat_amount });
  }
  if (wht) {
    foot.push({ label: vat ? "รวมเป็นเงิน" : "ค่าเช่าและบริการ", value: taxBase + Number(inv.vat_amount) });
    foot.push({ label: `หัก ณ ที่จ่าย ${Number(inv.wht_rate)}%`, value: -Number(inv.wht_amount), tone: "bad" });
  }
  if (depositSum > 0 && (vat || wht)) foot.push({ label: "เงินประกัน (ไม่คิดภาษี)", value: depositSum });
  const isVoid = inv.status === "void";
  if (foot.length || paid || isVoid) foot.push({ label: wht ? "ยอดชำระสุทธิ" : "ยอดรวมทั้งสิ้น", value: inv.total, strong: true });
  if (paid) foot.push({ label: "ชำระแล้ว", value: -Number(inv.paid_amount) });
  const due = paid ? Number(inv.outstanding) : Number(inv.total);
  const showDue = !isVoid && due > 0;
  // พิมพ์/ส่งซ้ำหลังเลยกำหนด: บอกว่าเกินกำหนดแล้ว และค่าปรับที่สะสม (ยังไม่ได้รัน 0028 = ไม่มีค่าปรับ บอกแค่เกินกำหนด)
  const overdueDays = showDue && inv.is_overdue ? Number(inv.days_overdue) || 0 : 0;
  const late =
    overdueDays > 0 && inv.contract_id
      ? ((await lateFeesFor(supabase, [inv.contract_id], todayTH())).get(inv.contract_id) ?? []).find((f) => f.invoice_id === inv.id && f.open)
      : undefined;
  // มีเลขพร้อมเพย์ในบัญชีรับเงิน → ใส่ QR พร้อมยอดที่ต้องชำระ
  const ppId = showDue ? promptpayIdFrom(payTo) : null;
  const qr = ppId ? { svg: await promptpayQrSvg(ppId, due), amount: due } : null;
  // ลิงก์ให้ผู้เช่าเปิดดูบิล สแกนจ่าย และแนบสลิปเอง (ต่อท้ายข้อความตอนกดแชร์)
  const link = showDue && payLinkReady() ? await payUrl(inv.id) : null;

  return (
    <Paper
      title={`ใบวางบิล ${inv.invoice_no}`}
      tone="bill"
      share={{
        text: isVoid
          ? `ใบวางบิล ${inv.invoice_no} (ยกเลิกแล้ว)`
          : showDue
            ? `ใบวางบิล ${inv.invoice_no} ${business.name}\nยอดที่ต้องชำระ ${money(due)} บาท\nครบกำหนด ${thDateLong(inv.due_date)}${overdueDays > 0 ? ` (เกินกำหนดแล้ว ${overdueDays} วัน)` : ""}${qr ? "\nสแกน QR ในบิลเพื่อจ่ายพร้อมเพย์ได้เลย" : ""}${link ? `\nดูบิลและแนบสลิปได้ที่ ${link}` : ""}`
            : `ใบวางบิล ${inv.invoice_no} ${business.name}\nชำระครบแล้ว ขอบคุณที่ชำระ`,
      }}
    >
      {isVoid && <VoidBanner reason={inv.void_reason} />}
      <BrandHeader
        business={business}
        badge="BILLING NOTE"
        title="ใบวางบิล"
        meta={[
          { label: "เลขที่", value: inv.invoice_no },
          { label: "วันที่ออก", value: thDateLong(inv.issue_date) },
          // วันครบกำหนดอยู่ในแถบดำด้านบนแล้ว ไม่ต้องซ้ำ
          ...(showDue ? [] : [{ label: "ครบกำหนดชำระ", value: thDateLong(inv.due_date) }]),
        ]}
      />

      {!isVoid && (
        <BillDuePanel
          label={paid ? "ยอดคงค้างที่ต้องชำระ" : wht ? "ยอดชำระสุทธิ" : "ยอดที่ต้องชำระ"}
          amount={due}
          dueDate={inv.due_date}
          settled={!showDue}
          overdueDays={overdueDays}
        />
      )}
      {late && <LateFeeNote rate={late.rate} amount={late.amount} agreed={late.agreed} />}

      <PartyBoxes partyTitle="ผู้เช่า" tenant={tenant} inv={inv} />
      <ItemsTable items={items} foot={foot} />

      {(payTo || inv.note) && (
        <div className="mt-6 space-y-4 break-inside-avoid">
          {payTo && showDue && <PayToBox text={payTo} qr={qr} />}
          {inv.note && (
            <div className="text-[14.5px]">
              <SectionLabel>หมายเหตุ</SectionLabel>
              <div>{inv.note}</div>
            </div>
          )}
        </div>
      )}

      <SignatureBoxes
        items={[
          { role: "ผู้รับวางบิล", name: tenant.full_name },
          { role: "ผู้วางบิล", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`ใบวางบิลเลขที่ ${inv.invoice_no}`} />
    </Paper>
  );
}
