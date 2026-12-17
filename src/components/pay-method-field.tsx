import { Field } from "@/components/ui";

const METHODS = [
  ["transfer", "โอน / พร้อมเพย์"],
  ["cash", "เงินสด"],
  ["credit_card", "บัตรเครดิต"],
] as const;

/**
 * เลือกวิธีรับ/คืนเงิน (ส่งค่าเป็น name="method") หน้าตาเดียวกับกล่องรับชำระบิล
 * ใช้กับเงินจากการจอง: ตอนจอง ส่งของ รับเพิ่ม รับคืน และยกเลิก
 */
export function PayMethodField({
  label = "วิธีรับเงิน",
  name = "method",
  defaultValue = "transfer",
}: {
  label?: string;
  name?: string;
  /** ค่าที่เลือกไว้ก่อน (เก็บค่าแผงรายวันส่วนใหญ่เป็นเงินสด) */
  defaultValue?: (typeof METHODS)[number][0];
}) {
  return (
    <Field label={label} required>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={label}>
        {METHODS.map(([v, text]) => (
          <label key={v} className="cursor-pointer">
            <input type="radio" name={name} value={v} defaultChecked={v === defaultValue} className="peer sr-only" />
            <span className="block rounded-xl border-2 border-line px-2 py-2.5 text-center text-sm font-medium transition peer-checked:border-ink peer-checked:bg-brand-soft peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
              {text}
            </span>
          </label>
        ))}
      </div>
    </Field>
  );
}
