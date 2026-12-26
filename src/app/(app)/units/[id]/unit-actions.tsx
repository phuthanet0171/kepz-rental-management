"use client";

import { Pencil, Trash2 } from "lucide-react";
import { periodSuffix } from "@/lib/bookings";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { baht } from "@/lib/format";
import type { UnitType, UnitView } from "@/lib/types";
import { ITEM_TERMS_SQL_TEXT, type ItemTerms } from "@/lib/item-terms";
import { deleteUnit, updateUnit } from "../actions";

export function EditUnitButton({
  unit,
  unitTypes,
  terms,
  triggerClassName = "btn btn-outline",
}: {
  unit: UnitView;
  unitTypes: UnitType[];
  /** ของที่จองรายวัน: มัดจำ/ค่าปรับของชิ้นนี้ (own null = ยังไม่ได้รัน 0045) และของแบบ */
  terms?: { own: ItemTerms | null; type: { deposit: number; late_fee: number } };
  triggerClassName?: string;
}) {
  const occupied = unit.status === "occupied";
  return (
    <Sheet
      title={`แก้ไขข้อมูล ${unit.code}`}
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Pencil className="size-4" /> แก้ไข
        </>
      }
    >
      {(close) => (
        <ActionForm action={updateUnit} onSuccess={close}>
          <input type="hidden" name="id" value={unit.id} />
          <Field label="รหัส" required hint="ให้ตรงกับป้ายที่ติดไว้จริง">
            <input name="code" required maxLength={20} defaultValue={unit.code} className="input uppercase" />
          </Field>
          <Field label="ประเภท" required>
            <select name="unit_type_code" defaultValue={unit.unit_type_code} className="input">
              {unitTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name} — {baht(t.default_monthly_price)}{periodSuffix(t.rate_period)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={`ราคาเฉพาะชิ้นนี้ (บาท${periodSuffix(unitTypes.find((t) => t.code === unit.unit_type_code)?.rate_period)})`}
            hint="เว้นว่างเพื่อใช้ราคาของสาขาตามประเภท ราคาที่เปลี่ยนใช้กับสัญญา/การจองใหม่เท่านั้น"
          >
            <input
              name="monthly_price"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              defaultValue={unit.monthly_price ?? ""}
              className="input tabular"
            />
          </Field>
          {terms?.own && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="มัดจำ (บาท)" hint={`เว้นว่าง = ${baht(terms.type.deposit)} ตามแบบ`}>
                <input name="deposit" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={terms.own.deposit ?? ""} placeholder={String(terms.type.deposit)} className="input tabular" />
              </Field>
              <Field label="คืนช้า ปรับวันละ" hint={`เว้นว่าง = ${baht(terms.type.late_fee)} ตามแบบ`}>
                <input name="late_fee" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={terms.own.late_fee ?? ""} placeholder={String(terms.type.late_fee)} className="input tabular" />
              </Field>
            </div>
          )}
          {terms && !terms.own && <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] text-warn">{ITEM_TERMS_SQL_TEXT}</p>}
          <Field label="หมายเหตุ">
            <input name="note" defaultValue={unit.note ?? ""} className="input" />
          </Field>
          <label className="flex items-center gap-3 rounded-xl border border-line p-3">
            <input
              type="checkbox"
              name="is_maintenance"
              defaultChecked={unit.is_maintenance}
              disabled={occupied}
              className="size-5 accent-ink"
            />
            <span>
              <span className="block text-sm font-medium">ปิดปรับปรุง</span>
              <span className="block text-xs text-muted">ห้องจะไม่ถูกนับเป็นห้องว่างและทำสัญญาใหม่ไม่ได้</span>
            </span>
          </label>
          {occupied && <input type="hidden" name="is_maintenance" value={unit.is_maintenance ? "on" : ""} />}
          <label className="flex items-center gap-3 rounded-xl border border-line p-3">
            <input
              type="checkbox"
              name="is_active"
              defaultChecked={unit.is_active}
              disabled={occupied}
              className="size-5 accent-ink"
            />
            <span>
              <span className="block text-sm font-medium">เปิดใช้งาน</span>
              <span className="block text-xs text-muted">ปิดเมื่อเลิกใช้ถาวร ประวัติเดิมยังอยู่</span>
            </span>
          </label>
          {occupied && <input type="hidden" name="is_active" value="on" />}
          <SubmitButton className="btn btn-primary w-full">บันทึก</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function DeleteUnitButton({ unit, item = false }: { unit: UnitView; item?: boolean }) {
  // item = ของให้เช่ารายวัน (ไม่ใช่ห้อง)
  const noun = item ? "รายการ" : "ห้อง";
  return (
    <Sheet
      title={`ลบ${noun} ${unit.code}`}
      triggerClassName="btn btn-danger btn-sm min-h-10"
      trigger={
        <>
          <Trash2 className="size-3.5" /> ลบ{noun}นี้
        </>
      }
    >
      {() => (
        <ActionForm action={deleteUnit}>
          <input type="hidden" name="id" value={unit.id} />
          <p className="text-sm text-ink-2">
            ลบได้เฉพาะ{noun}ที่ไม่เคยมี{item ? "การจอง" : "สัญญาเช่า"} การลบ<b>กู้คืนไม่ได้</b>
          </p>
          <SubmitButton className="btn w-full bg-bad text-white hover:bg-bad/90" pendingText="กำลังลบ…">
            ยืนยันลบ{noun} {unit.code}
          </SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}
