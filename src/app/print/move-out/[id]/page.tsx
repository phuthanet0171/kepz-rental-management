import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemsTable, type FootRow, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, InfoBox, InfoGrid, SectionLabel, SignatureBoxes } from "@/components/print-kit";
import { resolveContractTerms } from "@/lib/contract-template";
import { docBusiness, getSettings } from "@/lib/data";
import { fmtMeter, METER_LABEL } from "@/lib/meter-calc";
import { money, PAYMENT_METHOD_LABEL, thDateLong } from "@/lib/format";
import type { MoveOutSummary } from "@/lib/move-out";
import { createClient } from "@/lib/supabase/server";
import type { Branch, ContractView, InvoiceItem, InvoiceView, Tenant } from "@/lib/types";
import { Paper } from "../../doc";
import { roundMoney } from "@/lib/money";

export const metadata: Metadata = { title: "ใบสรุปการย้ายออก" };

type MoveOutRow = {
  contract_id: string;
  moved_out_on: string;
  final_invoice_id: string | null;
  deposit_before: number;
  settled: number;
  refund: number;
  still_owed: number;
  summary: Partial<MoveOutSummary> | null;
};

/** ใบสรุปการย้ายออก / คืนเงินประกัน (id = เลขสัญญา) ให้ผู้เช่าและผู้ให้เช่าเซ็นรับทราบ */
export default async function PrintMoveOutPage({ params }: PageProps<"/print/move-out/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: moData }, { data: cData }, settings] = await Promise.all([
    supabase.from("move_outs").select("*").eq("contract_id", id).maybeSingle(),
    supabase.from("v_contracts").select("*").eq("id", id).maybeSingle(),
    getSettings(),
  ]);
  if (!moData || !cData) notFound();
  const mo = moData as MoveOutRow;
  const c = cData as ContractView;
  const s = mo.summary ?? {};

  const [{ data: invData }, { data: itemData }, { data: tenantData }, { data: branchData }] = await Promise.all([
    mo.final_invoice_id
      ? supabase.from("v_invoices").select("*").eq("id", mo.final_invoice_id).maybeSingle()
      : Promise.resolve({ data: null }),
    mo.final_invoice_id
      ? supabase.from("invoice_items").select("*").eq("invoice_id", mo.final_invoice_id).order("sort_order")
      : Promise.resolve({ data: [] }),
    supabase.from("tenants").select("*").eq("id", c.tenant_id).single(),
    supabase.from("branches").select("*").eq("id", c.branch_id).maybeSingle(),
  ]);
  const inv = invData as InvoiceView | null;
  const items = (itemData ?? []) as InvoiceItem[];
  const tenant = tenantData as Tenant;
  const terms = resolveContractTerms(settings, branchData as Branch | null);
  const business = await docBusiness(settings);

  const before = Number(mo.deposit_before);
  const settled = Number(mo.settled);
  const refund = Number(mo.refund);
  const owed = Number(mo.still_owed);
  const waiting = Math.max(0, roundMoney(before - settled - refund));
  const unpaid = s.unpaid ?? [];
  const meters = s.meters ?? [];
  const cancelled = (s.status ?? c.status) === "cancelled";
  // ค่าเช่าที่จ่ายเกินและเกินค่าใช้จ่ายในบิลสุดท้าย: คืนเป็นเงินแยกจากเงินประกัน
  const creditCash = Number(s.rent_credit?.extra ?? 0);

  const foot: FootRow[] = [];
  if (inv) {
    if (Number(inv.vat_rate) > 0) {
      foot.push({ label: "มูลค่าก่อนภาษี", value: inv.subtotal });
      foot.push({ label: `ภาษีมูลค่าเพิ่ม ${Number(inv.vat_rate)}%`, value: inv.vat_amount });
    }
    if (Number(inv.wht_rate) > 0) foot.push({ label: `หัก ณ ที่จ่าย ${Number(inv.wht_rate)}%`, value: -Number(inv.wht_amount) });
    foot.push({ label: `รวมบิลสุดท้าย (${inv.invoice_no})`, value: inv.total, strong: true });
  }

  const rows: { label: string; value: number }[] = [{ label: "เงินประกันที่ถือไว้", value: before }];
  if (settled > 0) rows.push({ label: "หักชำระบิลค้าง / บิลสุดท้าย", value: -settled });
  const big =
    refund > 0
      ? { label: "คืนเงินประกัน", value: refund }
      : waiting > 0
        ? { label: "เงินประกันรอคืน", value: waiting }
        : owed > 0
          ? { label: "ผู้เช่าค้างชำระ", value: owed }
          : { label: "คงเหลือ", value: 0 };
  const after: { label: string; value: number; strong?: boolean }[] = [];
  if (refund > 0 && waiting > 0) after.push({ label: "เงินประกันรอคืน", value: waiting });
  if (big.label !== "ผู้เช่าค้างชำระ" && owed > 0) after.push({ label: "ผู้เช่ายังค้างชำระ", value: owed, strong: true });
  if (creditCash > 0) after.push({ label: "คืนค่าเช่าส่วนที่จ่ายเกิน", value: creditCash, strong: true });

  return (
    <Paper title={`ใบสรุปการย้ายออก ${c.contract_no}`}>
      <BrandHeader
        business={business}
        badge="MOVE-OUT"
        title="ใบสรุปการย้ายออก"
        meta={[
          { label: "สัญญาเลขที่", value: c.contract_no },
          { label: "วันที่ย้ายออก", value: thDateLong(mo.moved_out_on) },
          { label: "ห้อง / ช่อง", value: c.unit_code },
        ]}
      />

      <InfoBox title="ข้อมูลการเช่า" className="mt-7">
        <InfoGrid
          rows={[
            { label: "ผู้เช่า", value: tenant.full_name },
            { label: "โทร", value: tenant.phone },
            { label: "ห้อง / สาขา", value: `${c.unit_code} · ${c.branch_name}` },
            { label: "ค่าเช่าต่อเดือน", value: `${money(c.monthly_rent)} บาท` },
            { label: "ระยะสัญญา", value: `${thDateLong(c.start_date)} – ${thDateLong(c.end_date)}`, wide: true },
            {
              label: "ประเภท",
              value: cancelled ? "ยกเลิกสัญญาก่อนกำหนด" : "สิ้นสุดสัญญา / ย้ายออกตามปกติ",
              wide: !s.note,
              highlight: true,
            },
            ...(s.note ? [{ label: "หมายเหตุ", value: s.note }] : []),
          ]}
        />
      </InfoBox>

      {unpaid.length > 0 && (
        <section className="mt-6 break-inside-avoid">
          <SectionLabel>บิลที่ค้างก่อนย้ายออก</SectionLabel>
          <table className="w-full text-[14.5px]">
            <tbody>
              {unpaid.map((u) => (
                <tr key={u.invoice_no} className="border-b border-ink/10">
                  <td className="py-1.5">
                    {u.invoice_no}
                    {u.waived ? <span className="block text-[13px] text-muted">ไม่เก็บเงินประกันที่ยังไม่จ่าย</span> : null}
                    {u.credit ? <span className="block text-[13px] text-muted">หักค่าเช่าหลังวันย้ายออก</span> : null}
                  </td>
                  <td className="tabular py-1.5 text-right font-medium">
                    {money(u.outstanding)}
                    {u.waived ? <span className="block text-[13px] font-normal text-muted">−{money(u.waived)}</span> : null}
                    {u.credit ? <span className="block text-[13px] font-normal text-muted">−{money(u.credit)}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {items.length > 0 ? (
        <ItemsTable items={items} title="ค่าใช้จ่ายตอนย้ายออก" detailed={false} foot={foot} />
      ) : (
        <p className="mt-6 text-[14.5px] text-muted">ไม่มีค่าใช้จ่ายเพิ่มตอนย้ายออก</p>
      )}
      {meters.length > 0 && (
        <p className="mt-2 text-[13px] text-muted">
          เลขมิเตอร์:{" "}
          {meters
            .map((m) => `${METER_LABEL[m.kind]} ${fmtMeter(m.from)} → ${fmtMeter(m.to)} (${fmtMeter(m.usage)} หน่วย)`)
            .join(" · ")}
        </p>
      )}

      <div className="mt-6 flex items-start justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1 text-[14.5px] leading-relaxed">
          <SectionLabel>เงินประกัน</SectionLabel>
          {refund > 0 ? (
            <p>
              คืนเงินประกัน <b>{money(refund)} บาท</b> วันที่ {thDateLong(mo.moved_out_on)}
              {s.refund_method && (
                <>
                  {" "}
                  โดย <b>{PAYMENT_METHOD_LABEL[s.refund_method]}</b>
                </>
              )}
              {s.refund_reference && <span className="text-muted"> · อ้างอิง {s.refund_reference}</span>}
            </p>
          ) : waiting > 0 ? (
            <p>ยังไม่ได้คืนเงินประกัน {money(waiting)} บาท</p>
          ) : (
            <p>{before > 0 ? "เงินประกันหักชำระค่าใช้จ่ายครบแล้ว" : "ไม่มีเงินประกันคงเหลือ"}</p>
          )}
          {owed > 0 && <p className="mt-1 font-semibold text-bad">ผู้เช่ายังค้างชำระ {money(owed)} บาท</p>}
          {creditCash > 0 && (
            <p className="mt-1">
              คืนค่าเช่าส่วนที่จ่ายเกิน <b>{money(creditCash)} บาท</b>
              {s.rent_credit?.discount ? <span className="text-muted"> (หักในบิลสุดท้ายแล้ว {money(s.rent_credit.discount)} บาท)</span> : null}
            </p>
          )}
          <p className="mt-3 text-[13px] text-muted">ผู้เช่าได้ตรวจสอบรายการข้างต้นและส่งคืนห้อง/พื้นที่เช่าเรียบร้อยแล้ว</p>
        </div>
        <TotalsBox rows={rows} totalLabel={big.label} total={big.value} after={after.length ? after : undefined} />
      </div>

      <SignatureBoxes
        items={[
          { role: "ผู้เช่า", name: tenant.full_name },
          { role: "ผู้ให้เช่า", name: terms.lessor_name },
        ]}
      />
      <DocFooter business={business} right={`สัญญาเลขที่ ${c.contract_no}`} />
    </Paper>
  );
}
