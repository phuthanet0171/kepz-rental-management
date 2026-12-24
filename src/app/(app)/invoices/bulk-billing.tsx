"use client";

import { AlertTriangle, FilePlus2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { rentLine } from "@/lib/due-date";
import { BILLING_CYCLE_LABEL, money, thDate } from "@/lib/format";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import type { BillingDue } from "@/lib/types";
import { createInvoicesBulk } from "./actions";

export function BulkBilling({
  rows,
  today,
  showBranch = true,
  extras = {},
  taxes = {},
}: {
  rows: BillingDue[];
  today: string;
  /** ดูทุกสาขา = บอกชื่อสาขาในแต่ละแถว · เลือกสาขาไว้แล้ว = ไม่ต้อง */
  showBranch?: boolean;
  /** ค่าน้ำไฟ + ค่าปรับ ที่จะรวมในบิลของสัญญานั้น */
  extras?: Record<string, { amount: number; text: string }>;
  /** ภาษีที่บิลจะได้ (ตามบิลล่าสุดของสัญญา) · ไม่มี = ไม่มีภาษี */
  taxes?: Record<string, TaxChoice>;
}) {
  // ค่าเช่าของรอบ: รอบรายเดือนที่ไม่เต็มเดือนคิดตามวัน · รายครึ่งปี/รายปีที่ไม่เต็มรอบ = null (ออกทีละใบ)
  const lines = new Map(rows.map((r) => [r.contract_id, rentLine(r)]));
  const amountOf = (r: BillingDue) => {
    const sum = (lines.get(r.contract_id)?.amount ?? 0) + (extras[r.contract_id]?.amount ?? 0);
    const t = taxes[r.contract_id];
    return t && (t.vat || t.wht) ? computeTax(sum, t, VAT_RATE).total : sum;
  };
  const selectable = rows.filter((r) => lines.get(r.contract_id));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const allChecked = selectable.length > 0 && selectable.every((r) => selected.has(r.contract_id));
  const total = rows.filter((r) => selected.has(r.contract_id)).reduce((a, r) => a + amountOf(r), 0);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <ActionForm action={createInvoicesBulk} onSuccess={() => setSelected(new Set())} className="space-y-0">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <label className="-my-2 flex min-h-11 cursor-pointer items-center gap-3 pr-3 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 accent-ink"
            checked={allChecked}
            disabled={selectable.length === 0}
            onChange={() => setSelected(allChecked ? new Set() : new Set(selectable.map((r) => r.contract_id)))}
          />
          เลือกทั้งหมด
        </label>
        <span className="text-xs text-muted">ออกใบวางบิลวันที่ {thDate(today)}</span>
      </div>

      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const line = lines.get(r.contract_id);
          const amount = amountOf(r);
          const extra = extras[r.contract_id];
          const overdue = r.period_start < today;
          return (
            <li key={r.contract_id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              {/* พื้นที่กดรอบช่องติ๊ก 44px (ช่องเล็กกดพลาดง่ายบนมือถือ) */}
              <label className="-m-2.5 grid size-11 shrink-0 cursor-pointer place-items-center">
                <input
                  type="checkbox"
                  name="contract_id"
                  value={r.contract_id}
                  checked={selected.has(r.contract_id)}
                  disabled={!line}
                  onChange={() => toggle(r.contract_id)}
                  className="size-5 accent-ink"
                  aria-label={`เลือก ${r.unit_code}`}
                />
              </label>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{r.unit_code}</span>
                  <span className="truncate text-sm text-muted">{r.tenant_name}</span>
                  {/* เรื่องปกติของบิลที่ถึงรอบ ไม่ใช้สีแดง (สีแดงเก็บไว้ให้ค้างชำระ/คืนช้า) */}
                  {overdue && <Badge>ถึงเวลาออกบิล</Badge>}
                  {/* ภาษีตามบิลก่อนหน้าของสัญญา: เห็นก่อนกดออกบิล (หน้านี้ไม่มีช่องเลือกภาษี) */}
                  {taxes[r.contract_id]?.vat && <Badge tone="info">VAT {VAT_RATE}%</Badge>}
                  {taxes[r.contract_id]?.wht && <Badge tone="info">หัก ณ ที่จ่าย {WHT_RATE}%</Badge>}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  รอบ {thDate(r.period_start)} – {thDate(r.period_end)} · {BILLING_CYCLE_LABEL[r.billing_cycle]}
                  {showBranch && ` · ${r.branch_name}`}
                </div>
                {line?.perDay && <div className="mt-0.5 text-xs text-muted">รอบไม่เต็มเดือน คิดค่าเช่า {line.quantity} วัน</div>}
                {extra && <div className="mt-0.5 text-xs font-medium text-ink-2">+ {extra.text}</div>}
                {!line && (
                  <div className="mt-1 flex items-center gap-1 text-xs text-warn">
                    <AlertTriangle className="size-3.5" /> รอบไม่เต็ม (ใกล้สิ้นสุดสัญญา) กรุณาตรวจยอดและออกบิลทีละรายการ
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="tabular font-semibold">{money(amount)}</span>
                <Link href={`/invoices/new?contract=${r.contract_id}`} className="btn btn-outline btn-sm">
                  <FilePlus2 className="size-3.5" /> ออกบิล
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {selected.size > 0 && (
        <div className="safe-bottom sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-surface px-4 py-3 shadow-[0_-8px_20px_-12px_rgba(0,0,0,0.25)] sm:px-5 lg:bottom-0">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm">
              เลือก <b>{selected.size}</b> รายการ · <b className="tabular">{money(total)}</b> บาท
            </div>
            <SubmitButton className="btn btn-primary" pendingText="กำลังออกบิล…">
              ออกบิลที่เลือก
            </SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}
