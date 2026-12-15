"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { periodSuffix } from "@/lib/bookings";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { baht } from "@/lib/format";
import { addItems } from "./actions";

export type AddItemType = {
  code: string;
  name: string;
  price: number;
  rate_period: string | null;
  /** รหัสที่ระบบจะตั้งให้ชิ้นถัดไป เช่น E-11 */
  next: string;
};

/**
 * เพิ่มของให้เช่า (ชุด อุปกรณ์ รถ) แบบกรอกฟอร์ม ไม่ต้องเข้าไปจัดผัง
 * ใส่จำนวนให้ระบบตั้งรหัสต่อจากของเดิม หรือพิมพ์ชื่อเองทีละบรรทัด
 */
export function AddItemsButton({
  branchId,
  branchName,
  types,
  unitWord,
  iconOnly = false,
  triggerClassName,
}: {
  branchId: string;
  branchName?: string;
  types: AddItemType[];
  unitWord: string;
  iconOnly?: boolean;
  triggerClassName?: string;
}) {
  const [typeCode, setTypeCode] = useState(types[0]?.code ?? "");
  const [named, setNamed] = useState(false);
  const type = types.find((t) => t.code === typeCode) ?? types[0];
  if (!type) return null;
  const label = `เพิ่ม${unitWord}`;
  return (
    <Sheet
      title={label}
      description={branchName ? `สาขา ${branchName}` : undefined}
      triggerClassName={triggerClassName ?? (iconOnly ? "btn btn-brand size-10 min-h-0 shrink-0 p-0" : "btn btn-brand")}
      trigger={
        iconOnly ? (
          <Plus className="size-5" aria-label={label} />
        ) : (
          <>
            <Plus className="size-4" /> {label}
          </>
        )
      }
    >
      {(close) => (
        <ActionForm action={addItems} onSuccess={close}>
          <input type="hidden" name="branch_id" value={branchId} />
          {types.length > 1 ? (
            <Field label="ประเภท" required>
              <select name="unit_type_code" value={typeCode} onChange={(e) => setTypeCode(e.target.value)} className="input">
                {types.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.name} — {baht(t.price)}
                    {periodSuffix(t.rate_period)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <input type="hidden" name="unit_type_code" value={type.code} />
          )}

          <div className="inline-flex w-full rounded-xl bg-line/50 p-1 text-sm font-medium">
            {(
              [
                [false, "ให้ระบบตั้งรหัส"],
                [true, "ตั้งชื่อเอง"],
              ] as const
            ).map(([v, text]) => (
              <button
                key={text}
                type="button"
                onClick={() => setNamed(v)}
                aria-pressed={named === v}
                className={`flex-1 rounded-lg px-3 py-2 transition ${named === v ? "bg-ink text-white shadow-sm" : "text-muted hover:text-ink"}`}
              >
                {text}
              </button>
            ))}
          </div>

          {named ? (
            <Field label={`ชื่อหรือรหัส${unitWord} (บรรทัดละ 1 ${unitWord})`} required hint="เช่น ชุดไทย-01 · ไม่เกิน 20 ตัวอักษร เพิ่มได้ครั้งละ 100">
              <textarea name="names" required rows={5} className="input uppercase" placeholder={`${type.next}\n…`} />
            </Field>
          ) : (
            <Field label={`จำนวน (${unitWord})`} required hint={`รหัสจะเริ่มที่ ${type.next} และเรียงต่อไป`}>
              <input name="count" type="number" inputMode="numeric" required min={1} max={100} defaultValue={1} className="input tabular" />
            </Field>
          )}

          <Field
            label={`ราคาเฉพาะ${unitWord}เหล่านี้ (บาท${periodSuffix(type.rate_period)})`}
            hint={`เว้นว่าง = ใช้ราคาตามประเภท ${baht(type.price)}${periodSuffix(type.rate_period)}`}
          >
            <input name="price" type="number" inputMode="decimal" min={0} step="0.01" className="input tabular" />
          </Field>
          <Field label="หมายเหตุ">
            <input name="note" maxLength={200} className="input" placeholder="เช่น ไซซ์ M สีแดง" />
          </Field>
          <SubmitButton className="btn btn-primary w-full" pendingText="กำลังเพิ่ม…">
            บันทึก
          </SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}
