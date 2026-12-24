"use client";

import clsx from "clsx";
import { ChevronDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { TaxPicker, TaxSummary } from "@/components/tax-picker";
import { Alert, Card, CardHeader, Field, FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { PickChips } from "@/components/ui/pick-chips";
import { addDays, ITEM_TYPE_LABEL, money, thDate } from "@/lib/format";
import { dueDateFor, rentForRange, type DueRule, type RentLine } from "@/lib/due-date";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import type { ItemType } from "@/lib/types";
import { createInvoice } from "../actions";
import { DateInput } from "@/components/ui/date-input";
import { roundMoney } from "@/lib/money";

type LateRef = { invoice_id: string; until: string; days: number };
type Row = {
  key: number;
  item_type: ItemType;
  description: string;
  quantity: string;
  unit_price: string;
  /** ค่าเช่าคิดรายวัน (รอบไม่เต็มเดือน) */
  perDay?: boolean;
  /** ผู้ใช้แก้จำนวน/ราคาเองแล้ว = เปลี่ยนรอบบิลไม่คิดทับ */
  edited?: boolean;
  /** ยอดคิดใหม่ให้ตามรอบบิลที่เลือกเอง */
  auto?: boolean;
  /** ค่าน้ำ/ค่าไฟ จากเลขมิเตอร์เหล่านี้ */
  meter_ids?: string[];
  /** ค่าปรับจ่ายช้าที่ระบบคิดให้ */
  late_ref?: LateRef;
  late_label?: string;
};

type Suggested = { item_type: ItemType; description: string; quantity: number; unit_price: number };
export type InvoiceSuggestions = {
  utilities: (Suggested & { meter_ids: string[] })[];
  meterIdsNoCharge: string[];
  late: (Suggested & { late_ref: LateRef; label: string })[];
  problems: string[];
};

export function InvoiceForm({
  contractId,
  unitCode,
  monthlyRent,
  nextPeriod,
  contractStart,
  contractEnd,
  today,
  defaultTax,
  hasTaxId,
  dueRule,
  rent,
  suggestions,
}: {
  contractId: string;
  unitCode: string;
  monthlyRent: number;
  nextPeriod: { start: string; end: string; months: number; partial: boolean } | null;
  contractStart: string;
  contractEnd: string;
  today: string;
  defaultTax: TaxChoice;
  hasTaxId: boolean;
  /** กติกาวันครบกำหนด (ของสาขาหรือค่ากลาง) */
  dueRule?: DueRule;
  /** ค่าเช่ารอบถัดไปที่ระบบคิดให้ (null = ให้ตรวจยอดเอง) */
  rent?: RentLine | null;
  suggestions?: InvoiceSuggestions;
}) {
  const [hasPeriod, setHasPeriod] = useState(Boolean(nextPeriod));
  const [periodStart, setPeriodStart] = useState(nextPeriod?.start ?? "");
  const [periodEnd, setPeriodEnd] = useState(nextPeriod?.end ?? "");
  const [issue, setIssue] = useState(today);
  const defaultDue = nextPeriod ? dueDateFor(dueRule, nextPeriod.start, today) : today;
  const [due, setDue] = useState(defaultDue);
  // เลื่อนวันออกบิลเลยวันครบกำหนด = ครบกำหนดเลื่อนตาม (ฐานข้อมูลไม่รับวันครบกำหนดก่อนวันออกบิล)
  const changeIssue = (v: string) => {
    setIssue(v);
    if (v && due < v) setDue(v);
  };
  const [tax, setTax] = useState<TaxChoice>(defaultTax);
  const rentDesc = (s: string, e: string) => `ค่าเช่า ${unitCode}${s && e ? ` (${thDate(s)} – ${thDate(e)})` : ""}`;
  const [rows, setRows] = useState<Row[]>(() => {
    const out: Row[] = [];
    if (nextPeriod) {
      out.push(
        rent
          ? {
              key: 1,
              item_type: "rent",
              description: rent.description,
              quantity: String(rent.quantity),
              unit_price: String(rent.unit_price),
              perDay: rent.perDay,
            }
          : {
              key: 1,
              item_type: "rent",
              description: rentDesc(nextPeriod.start, nextPeriod.end),
              quantity: String(nextPeriod.months),
              unit_price: String(monthlyRent),
            },
      );
    }
    for (const u of suggestions?.utilities ?? [])
      out.push({
        key: out.length + 1,
        item_type: u.item_type,
        description: u.description,
        quantity: String(u.quantity),
        unit_price: String(u.unit_price),
        meter_ids: u.meter_ids,
      });
    for (const l of suggestions?.late ?? [])
      out.push({
        key: out.length + 1,
        item_type: l.item_type,
        description: l.description,
        quantity: String(l.quantity),
        unit_price: String(l.unit_price),
        late_ref: l.late_ref,
        late_label: l.label,
      });
    if (!out.length) out.push({ key: 1, item_type: "other", description: "", quantity: "1", unit_price: "" });
    return out;
  });
  const [seq, setSeq] = useState(rows.length + 1);
  // ค่าปรับที่ระบบคิดให้แล้วถูกลบออก = ยกเว้นค่าปรับช่วงนั้น (ระบบจะไม่เสนออีก)
  const [waived, setWaived] = useState<Row[]>([]);
  const removeRow = (r: Row) => {
    setRows((rs) => rs.filter((x) => x.key !== r.key));
    if (r.late_ref) setWaived((w) => [...w, r]);
  };
  const restoreRow = (r: Row) => {
    setWaived((w) => w.filter((x) => x.key !== r.key));
    setRows((rs) => [...rs, r]);
  };

  // เปลี่ยนรอบบิลเอง: ค่าเช่าคิดใหม่ตามช่วงวันที่ให้ (เฉพาะรายการที่ยังไม่ได้แก้จำนวน/ราคาเอง)
  const changePeriod = (s: string, e: string) => {
    setPeriodStart(s);
    setPeriodEnd(e);
    const line = rentForRange({ unit_code: unitCode, start: s, end: e, monthly_rent: monthlyRent });
    const auto = s === nextPeriod?.start && e === nextPeriod?.end && rent ? rent : line;
    setRows((rs) =>
      rs.map((r) => {
        if (r.item_type !== "rent" || !r.description.startsWith(`ค่าเช่า ${unitCode}`)) return r;
        if (r.edited || !auto) return { ...r, description: rentDesc(s, e) };
        return { ...r, description: auto.description, quantity: String(auto.quantity), unit_price: String(auto.unit_price), perDay: auto.perDay, auto: true };
      }),
    );
  };
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = (item_type: ItemType) => {
    const description =
      item_type === "late_fee" ? "ค่าปรับชำระล่าช้า" : item_type === "discount" ? "ส่วนลด" : item_type === "rent" ? rentDesc(periodStart, periodEnd) : "";
    setRows((rs) => [
      ...rs,
      { key: seq, item_type, description, quantity: "1", unit_price: item_type === "rent" ? String(monthlyRent) : "" },
    ]);
    setSeq((s) => s + 1);
  };

  const amountOf = (r: Row) => {
    const a = roundMoney((Number(r.quantity) || 0) * (Number(r.unit_price) || 0));
    return r.item_type === "discount" ? -a : a;
  };
  const depositSum = rows.filter((r) => r.item_type === "deposit").reduce((a, r) => a + amountOf(r), 0);
  const sum = rows.reduce((a, r) => a + amountOf(r), 0) - depositSum;
  const t = computeTax(sum, tax, undefined, depositSum);
  const total = t.total;
  const hasRent = rows.some((r) => r.item_type === "rent");

  const meterNoCharge = suggestions?.meterIdsNoCharge ?? [];
  const itemsJson = JSON.stringify(
    rows.map((r, i) => ({
      item_type: r.item_type,
      description: r.description,
      quantity: Number(r.quantity),
      unit_price: Number(r.unit_price),
      // เลขมิเตอร์ที่ใช้ 0 หน่วย ผูกไปกับรายการแรกของบิล (บันทึกว่าคิดแล้ว)
      ...(r.meter_ids || (i === 0 && meterNoCharge.length)
        ? { meter_ids: [...(r.meter_ids ?? []), ...(i === 0 ? meterNoCharge : [])] }
        : {}),
      ...(r.late_ref ? { late_ref: r.late_ref } : {}),
    })),
  );
  const waivedJson = JSON.stringify(waived.map((r) => r.late_ref));

  return (
    <ActionForm action={createInvoice} className="space-y-5">
      <input type="hidden" name="contract_id" value={contractId} />
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="late_waived" value={waivedJson} />

      {nextPeriod?.partial && rent?.perDay && (
        <Alert tone="info">
          รอบนี้ไม่เต็มเดือน ({thDate(nextPeriod.start)} – {thDate(nextPeriod.end)}) ระบบคิดค่าเช่าตามจำนวนวันให้แล้ว แก้ได้ถ้าตกลงกันเป็นอย่างอื่น
        </Alert>
      )}
      {nextPeriod?.partial && !rent?.perDay && (
        <Alert tone="warn">
          รอบนี้ไม่เต็มรอบ (สัญญาสิ้นสุด {thDate(contractEnd)}) ระบบคิดเศษเดือนเป็น 1 เดือน กรุณาตรวจและแก้ยอดค่าเช่าให้ถูกต้อง
        </Alert>
      )}
      {(suggestions?.utilities.length || suggestions?.late.length) ? (
        <Alert tone="info">
          ระบบใส่{suggestions.utilities.length ? "ค่าน้ำค่าไฟจากเลขมิเตอร์" : ""}
          {suggestions.utilities.length && suggestions.late.length ? "และ" : ""}
          {suggestions.late.length ? "ค่าปรับจ่ายช้า" : ""}ให้แล้ว ตรวจแล้วแก้หรือลบได้
        </Alert>
      ) : null}
      {suggestions?.problems.map((p) => (
        <Alert key={p} tone="warn">
          {p} — ยังไม่ใส่ในบิลนี้ แก้เลขที่หน้าจดมิเตอร์ก่อน
        </Alert>
      ))}
      {!nextPeriod && (
        <Alert tone="info">ออกใบวางบิลค่าเช่าครบทุกรอบตามสัญญาแล้ว ใบนี้ใช้สำหรับค่าใช้จ่ายอื่น เช่น ค่าปรับหรือค่าเสียหาย</Alert>
      )}

      <Card>
        <CardHeader title="รอบบิลและวันที่" />
        <div className="space-y-4 p-4 sm:p-5">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              name="has_period"
              checked={hasPeriod}
              onChange={(e) => setHasPeriod(e.target.checked)}
              className="size-5 accent-ink"
            />
            <span className="text-sm font-medium">เป็นบิลค่าเช่าตามรอบ</span>
          </label>
          {hasPeriod && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="รอบบิลตั้งแต่" required>
                <DateInput
                  name="period_start"
                 
                  required
                  min={contractStart}
                  max={contractEnd}
                  value={periodStart}
                  onChange={(e) => changePeriod(e.target.value, periodEnd)}
                  className="input"
                />
              </Field>
              <Field label="ถึง" required>
                <DateInput
                  name="period_end"
                 
                  required
                  min={periodStart || contractStart}
                  max={contractEnd}
                  value={periodEnd}
                  onChange={(e) => changePeriod(periodStart, e.target.value)}
                  className="input"
                />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="วันที่ออกบิล" required>
              <DateInput name="issue_date" required value={issue} onChange={(e) => changeIssue(e.target.value)} className="input" />
            </Field>
            <div>
              <Field label="ครบกำหนดชำระ" required>
                <DateInput name="due_date" required min={issue} value={due} onChange={(e) => setDue(e.target.value)} className="input" />
              </Field>
              {issue && (
                <PickChips
                  label="ปุ่มลัดวันครบกำหนด"
                  options={[
                    ...(defaultDue >= issue ? [{ key: "rule", label: "ตามที่ตั้งไว้", iso: defaultDue }] : []),
                    ...[3, 7, 15].map((n) => ({ key: String(n), label: `${n} วัน`, iso: addDays(issue, n) })),
                  ]
                    .filter((o, i, all) => all.findIndex((x) => x.iso === o.iso) === i)
                    .map((o) => ({ key: o.key, label: o.label, on: due === o.iso, pick: () => setDue(o.iso) }))}
                />
              )}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="รายการ" />
        <div className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.key} className="space-y-3 px-4 py-4 sm:px-5">
              <div className="flex items-center gap-2">
                <select
                  value={r.item_type}
                  onChange={(e) => update(r.key, { item_type: e.target.value as ItemType })}
                  className="input w-auto"
                  aria-label="ประเภทรายการ"
                >
                  {(Object.keys(ITEM_TYPE_LABEL) as ItemType[]).map((t) => (
                    <option key={t} value={t}>
                      {ITEM_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
                <span className={`tabular ml-auto font-semibold ${r.item_type === "discount" ? "text-bad" : ""}`}>
                  {money(amountOf(r))}
                </span>
                <button
                  type="button"
                  onClick={() => removeRow(r)}
                  disabled={rows.length === 1}
                  className="btn btn-ghost size-10 min-h-0 p-0 text-muted"
                  aria-label="ลบรายการ"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <input
                value={r.description}
                onChange={(e) => update(r.key, { description: e.target.value })}
                placeholder="รายละเอียด"
                required
                className="input"
                aria-label="รายละเอียด"
              />
              {r.auto && <p className="text-xs text-muted">คิดค่าเช่าใหม่ตามวันที่เลือกให้แล้ว แก้ได้</p>}
              {r.late_ref && <p className="text-xs text-muted">ระบบคิดให้: {r.late_label} · ลบรายการนี้ = ยกเว้นค่าปรับช่วงนี้</p>}
              {r.meter_ids && <p className="text-xs text-muted">จากเลขมิเตอร์ที่จดไว้ · ลบรายการนี้ = เก็บไว้คิดในบิลถัดไป</p>}
              <div className="grid grid-cols-2 gap-3">
                <Field label={r.item_type === "rent" ? (r.perDay ? "จำนวน (วัน)" : "จำนวน (เดือน)") : "จำนวน"}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.01}
                    step="0.01"
                    required
                    value={r.quantity}
                    onChange={(e) => update(r.key, { quantity: e.target.value, edited: true, auto: false })}
                    className="input tabular"
                  />
                </Field>
                <Field label="ราคาต่อหน่วย (บาท)">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.01}
                    step="0.01"
                    required
                    value={r.unit_price}
                    onChange={(e) => update(r.key, { unit_price: e.target.value, edited: true, auto: false })}
                    className="input tabular"
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
        {waived.length > 0 && (
          <div className="space-y-2 border-t border-line bg-canvas/60 px-4 py-3 text-sm sm:px-5">
            {waived.map((r) => (
              <div key={r.key} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-muted">ยกเว้นค่าปรับ {r.late_label}</span>
                <button type="button" onClick={() => restoreRow(r)} className="btn btn-ghost btn-sm">
                  <RotateCcw className="size-3.5" /> ใส่คืน
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3 sm:px-5">
          {!hasRent && hasPeriod && (
            <button type="button" onClick={() => addRow("rent")} className="btn btn-outline btn-sm">
              <Plus className="size-3.5" /> ค่าเช่า
            </button>
          )}
          <button type="button" onClick={() => addRow("late_fee")} className="btn btn-outline btn-sm">
            <Plus className="size-3.5" /> ค่าปรับ
          </button>
          <button type="button" onClick={() => addRow("other")} className="btn btn-outline btn-sm">
            <Plus className="size-3.5" /> ค่าใช้จ่ายอื่น
          </button>
          <button type="button" onClick={() => addRow("discount")} className="btn btn-outline btn-sm">
            <Plus className="size-3.5" /> ส่วนลด
          </button>
        </div>
        <TaxSummary t={t} choice={tax} className="rounded-b-card border-t border-line bg-canvas/60 px-4 py-4 sm:px-5" />
      </Card>

      <Card id="invoice-tax" className="scroll-mt-24">
        <CardHeader title="ภาษี" description="เลือกให้ตรงกับผู้เช่ารายนี้ ใบถัดไปของสัญญานี้จะใช้ค่าเดียวกันให้อัตโนมัติ" />
        <div className="space-y-3 p-4 sm:p-5">
          <TaxPicker value={tax} onChange={setTax} />
          {tax.vat && !hasTaxId && (
            <Alert tone="warn">ยังไม่ได้กรอกเลขประจำตัวผู้เสียภาษีของกิจการ กรุณากรอกที่ ตั้งค่า → ข้อมูลกิจการ ก่อนออกบิลแบบมี VAT</Alert>
          )}
        </div>
      </Card>

      <Field label="หมายเหตุในใบวางบิล">
        <textarea name="note" rows={2} className="input min-h-0" />
      </Field>

      <FormActions
        summary={
          // มือถือ: การ์ดภาษีอยู่ท้ายฟอร์ม แต่ปุ่มออกบิลติดล่างจอตั้งแต่แรก จึงบอกภาษีที่เลือกไว้ตรงนี้ แตะเพื่อเลื่อนไปแก้
          <button
            type="button"
            onClick={() => document.getElementById("invoice-tax")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            className="-my-1 flex min-h-9 w-full items-center justify-between gap-3 text-left"
          >
            <span className="text-muted">ภาษี</span>
            <span className="flex min-w-0 items-center gap-1">
              <b className={clsx("truncate", !tax.vat && !tax.wht && "font-medium text-muted")}>
                {[
                  tax.vat ? `VAT ${VAT_RATE}%${tax.inclusive ? " รวมในราคา" : ""}` : "ไม่มี VAT",
                  tax.wht ? `หัก ณ ที่จ่าย ${WHT_RATE}%` : "ไม่หัก ณ ที่จ่าย",
                ].join(" · ")}
              </b>
              <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
            </span>
          </button>
        }
      >
        <SubmitButton className="btn btn-primary sm:min-w-48" pendingText="กำลังออกใบวางบิล…">
          ออกใบวางบิล {money(total)} บาท
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
