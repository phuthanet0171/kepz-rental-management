"use client";

import clsx from "clsx";
import { PickChips } from "@/components/ui/pick-chips";
import { discountAmount, NO_DISCOUNT, type Discount } from "@/lib/discount";
import { money } from "@/lib/format";

const UNITS = [
  ["baht", "บาท"],
  ["percent", "%"],
] as const;

/** กรอกส่วนลด: เลือกบาทหรือ % · มีปุ่มลัด % · บอกทันทีว่าลดกี่บาท (ตอนจอง ออกบิล และในหน้าบิล) */
export function DiscountField({
  base,
  max = base,
  of = "ค่าเช่า",
  value,
  onChange,
  autoFocus,
  optional = false,
}: {
  /** % คิดจากยอดนี้ (ค่าเช่า ไม่รวมค่าน้ำไฟและค่าปรับ) */
  base: number;
  /** ลดได้ไม่เกินเท่านี้ */
  max?: number;
  of?: string;
  value: Discount;
  onChange: (d: Discount) => void;
  autoFocus?: boolean;
  /** ว่าง = ไม่ลด (มีปุ่ม "ไม่ลด") */
  optional?: boolean;
}) {
  const amount = discountAmount(value, base);
  const over = amount > max;
  return (
    <fieldset className="min-w-0">
      <legend className="label">ส่วนลด</legend>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          required={!optional}
          autoFocus={autoFocus}
          placeholder="0"
          aria-label={value.unit === "percent" ? "ส่วนลดกี่เปอร์เซ็นต์" : "ส่วนลดกี่บาท"}
          aria-invalid={over}
          className="input tabular min-w-0 flex-1"
          value={value.text}
          onChange={(e) => onChange({ ...value, text: e.target.value.replace(/[^\d.]/g, "") })}
        />
        <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-line/60 p-1">
          {UNITS.map(([unit, label]) => (
            <button
              key={unit}
              type="button"
              aria-pressed={value.unit === unit}
              onClick={() => unit !== value.unit && onChange({ unit, text: "" })}
              className={clsx("min-h-10 min-w-12 rounded-lg px-2 text-sm font-medium transition", value.unit === unit ? "bg-surface font-semibold shadow-sm" : "text-ink-2")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <PickChips
        label="ส่วนลดที่ใช้บ่อย"
        options={[
          ...(optional ? [{ key: "0", label: "ไม่ลด", on: amount === 0, pick: () => onChange(NO_DISCOUNT) }] : []),
          ...["5", "10", "20"].map((p) => ({
            key: p,
            label: `${p}%`,
            on: value.unit === "percent" && value.text === p,
            pick: () => onChange({ unit: "percent", text: p }),
          })),
        ]}
      />
      {amount > 0 && (
        <p className={clsx("mt-2 text-[13px]", over ? "font-medium text-bad" : "text-ink-2")}>
          {over ? `ลดได้ไม่เกิน ${money(max)} บาท` : `ลด ${money(amount)} บาท${value.unit === "percent" ? ` จาก${of} ${money(base)}` : ""}`}
        </p>
      )}
    </fieldset>
  );
}
