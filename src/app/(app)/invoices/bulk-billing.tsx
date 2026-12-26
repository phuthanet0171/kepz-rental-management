"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DateTile } from "@/components/money-path";
import { Badge } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { dueAmount, type DueExtra } from "@/lib/due-bill";
import { rentLine } from "@/lib/due-date";
import { BILLING_CYCLE_LABEL, bahtTrim, thDate } from "@/lib/format";
import { VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import type { BillingDue } from "@/lib/types";
import { createInvoicesBulk } from "./actions";

/** จุด "ต้องออกบิล": เลือกไว้ให้ครบทุกใบ เอาติ๊กออกได้ แล้วออกทีเดียว (ถามยืนยันยอดก่อน) หรือออกทีละใบ */
export function BulkBilling({
  rows,
  today,
  showBranch = true,
  extras = {},
  taxes = {},
  children,
}: {
  rows: BillingDue[];
  today: string;
  /** ดูทุกสาขา = บอกชื่อสาขาในแต่ละแถว · เลือกสาขาไว้แล้ว = ไม่ต้อง */
  showBranch?: boolean;
  /** ค่าน้ำไฟ + ค่าปรับ ที่จะรวมในบิลของสัญญานั้น */
  extras?: Record<string, DueExtra>;
  /** ภาษีที่บิลจะได้ (ตามบิลล่าสุดของสัญญา) · ไม่มี = ไม่มีภาษี */
  taxes?: Record<string, TaxChoice>;
  /** ปุ่มอื่นข้างปุ่มออกบิล (จดมิเตอร์) */
  children?: React.ReactNode;
}) {
  // ค่าเช่าของรอบ: รอบรายเดือนที่ไม่เต็มเดือนคิดตามวัน · รายครึ่งปี/รายปีที่ไม่เต็มรอบ = null (ออกทีละใบ)
  const lines = new Map(rows.map((r) => [r.contract_id, rentLine(r)]));
  const amountOf = (r: BillingDue) => dueAmount(r, extras[r.contract_id], taxes[r.contract_id]);
  const selectable = rows.filter((r) => lines.get(r.contract_id));
  // จำเฉพาะที่เอาออก: บิลที่ถึงรอบเพิ่มมาทีหลังจะถูกเลือกไว้เหมือนกัน
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const chosen = selectable.filter((r) => !skipped.has(r.contract_id));
  const total = chosen.reduce((a, r) => a + amountOf(r), 0);
  const all = chosen.length === rows.length;

  const toggle = (id: string) =>
    setSkipped((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      {/* อยู่บนรายการและติดใต้หัวจอ: ติ๊กเลือกไปด้วย เห็นจำนวนใบไปด้วย */}
      <div className="page-actions sticky top-[calc(3.6rem+env(safe-area-inset-top))] z-20 -mx-4 -mt-4 mb-0 border-b border-line bg-surface p-3 px-4 lg:top-0 lg:-mx-5 lg:-mt-5 lg:px-5">
        {selectable.length > 0 && (
          <Sheet
            title={`ออกบิล ${chosen.length} ใบ`}
            description={`ลงวันที่ ${thDate(today)}`}
            triggerClassName="btn btn-primary"
            trigger={all ? `ออกบิลทั้ง ${rows.length} ใบ` : `ออกบิลที่เลือก ${chosen.length} ใบ`}
          >
            {(close) => (
              <ActionForm
                action={createInvoicesBulk}
                onSuccess={(s) => {
                  // รายการที่ออกแล้วหายไปจากหน้านี้ทันที จึงบอกผลเป็นข้อความเด้ง (บางใบไม่สำเร็จ = มี error มาด้วย)
                  toast(s.error ?? s.message ?? "ออกบิลแล้ว", s.error ? { tone: "bad", ms: 12000 } : { ms: 6000 });
                  close();
                }}
              >
                {chosen.length === 0 ? (
                  <p className="text-muted">ยังไม่ได้เลือกบิล ติ๊กที่ป้ายวันที่หน้ารายการก่อน</p>
                ) : (
                  <>
                    {chosen.map((r) => (
                      <input key={r.contract_id} type="hidden" name="contract_id" value={r.contract_id} />
                    ))}
                    <ul className="max-h-[45vh] divide-y divide-line overflow-y-auto">
                      {chosen.map((r) => (
                        <li key={r.contract_id} className="flex justify-between gap-3 py-2">
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            <b>{r.unit_code}</b> {r.tenant_name}
                          </span>
                          <span className="tabular shrink-0 font-semibold">{bahtTrim(amountOf(r))}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="flex justify-between gap-3 border-t-2 border-dashed border-ink pt-3 text-lg font-bold">
                      รวม <span className="tabular">{bahtTrim(total)}</span>
                    </p>
                    <SubmitButton className="btn btn-brand w-full" pendingText="กำลังออกบิล…">
                      ออกบิล {chosen.length} ใบ
                    </SubmitButton>
                  </>
                )}
              </ActionForm>
            )}
          </Sheet>
        )}
        {children}
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const line = lines.get(r.contract_id);
          const extra = extras[r.contract_id];
          const tax = taxes[r.contract_id];
          return (
            <li key={r.contract_id} className="money-row">
              {/* ทั้งป้ายวันที่คือพื้นที่กดของช่องติ๊ก */}
              <label className={line ? "row-tile cursor-pointer" : "row-tile"}>
                <DateTile date={r.period_start}>
                  {line && (
                    <input
                      type="checkbox"
                      checked={!skipped.has(r.contract_id)}
                      onChange={() => toggle(r.contract_id)}
                      className="mt-1.5 size-5 accent-ink"
                      aria-label={`เลือก ${r.unit_code} ${r.tenant_name}`}
                    />
                  )}
                </DateTile>
              </label>
              <div className="row-name">
                <b>{r.unit_code}</b> {r.tenant_name}
              </div>
              <div className="row-sub">
                รอบ {thDate(r.period_start)} – {thDate(r.period_end)}
                {r.billing_cycle !== "monthly" && ` · ${BILLING_CYCLE_LABEL[r.billing_cycle]}`}
                {showBranch && ` · ${r.branch_name}`}
                {line?.perDay && <span className="block">รอบไม่เต็มเดือน คิดค่าเช่า {line.quantity} วัน</span>}
                {extra && <span className="block font-medium text-ink-2">+ {extra.text}</span>}
                {/* ภาษีตามบิลก่อนหน้าของสัญญา: เห็นก่อนกดออกบิล (หน้านี้ไม่มีช่องเลือกภาษี) */}
                {(tax?.vat || tax?.wht) && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {tax.vat && <Badge tone="info">VAT {VAT_RATE}%</Badge>}
                    {tax.wht && <Badge tone="info">หัก ณ ที่จ่าย {WHT_RATE}%</Badge>}
                  </span>
                )}
                {!line && (
                  <span className="mt-1 flex items-start gap-1 text-warn">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> รอบไม่เต็ม ต้องตรวจยอดแล้วออกทีละใบ
                  </span>
                )}
              </div>
              <div className="row-sum tabular">{line ? bahtTrim(amountOf(r)) : "รอตรวจยอด"}</div>
              <div className="row-act">
                <Link href={`/invoices/new?contract=${r.contract_id}`} className="btn btn-brand" aria-label={`ออกบิล ${r.unit_code} ${r.tenant_name}`}>
                  ออกบิล
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
