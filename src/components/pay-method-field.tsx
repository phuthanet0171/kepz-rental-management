import { ArtIcon } from "@/components/art-icon";

/** ช่องทางรับเงิน 3 แบบ (ค่าที่ส่ง = ค่าที่ฐานข้อมูลรับ) */
const METHODS = [
  ["transfer", "โอน / พร้อมเพย์", "transfer"],
  ["cash", "เงินสด", "cash"],
  ["credit_card", "บัตรเครดิต", "card"],
] as const;
export type PayMethod = (typeof METHODS)[number][0];

/**
 * เลือกวิธีรับ/คืนเงิน (ส่งค่าเป็น name="method") · ใช้ทุกที่ที่รับหรือคืนเงิน: บิล การจอง ค่าที่รายวัน เงินประกัน
 * ใส่ value + onChange เมื่อฟอร์มต้องรู้ว่าเลือกอะไรอยู่ (เช่น เปลี่ยนชื่อช่องเลขอ้างอิง)
 */
export function PayMethodField({
  label = "วิธีรับเงิน",
  name = "method",
  defaultValue = "transfer",
  value,
  onChange,
}: {
  label?: string;
  name?: string;
  /** ค่าที่เลือกไว้ก่อน (เก็บค่าแผงรายวันส่วนใหญ่เป็นเงินสด) */
  defaultValue?: PayMethod;
  value?: PayMethod;
  onChange?: (method: PayMethod) => void;
}) {
  return (
    // ไม่ใช้ Field เพราะเป็น <label> ครอบทั้งก้อน: แตะโดนช่องว่างระหว่างปุ่มแล้วเด้งไปเลือกปุ่มแรก
    <div>
      <span className="label" aria-hidden="true">
        {label}
        <span className="ml-0.5 text-bad">*</span>
      </span>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={label} aria-required="true">
        {METHODS.map(([v, text, art]) => (
          <label key={v} className="flex cursor-pointer">
            <input
              type="radio"
              name={name}
              value={v}
              {...(value ? { checked: value === v, onChange: () => onChange?.(v) } : { defaultChecked: v === defaultValue })}
              className="peer sr-only"
            />
            <span className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-line px-1 py-2 text-center text-[13px] leading-tight font-medium transition sm:text-sm peer-checked:border-ink peer-checked:bg-brand-soft peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
              <ArtIcon name={art} className="size-9" />
              {/* จอ 320 ตัดบรรทัดได้เฉพาะตรงช่องว่าง ไม่ตัดกลางคำ */}
              <span>
                {text.split(" ").flatMap((word, i) => [
                  i > 0 && " ",
                  <span key={i} className="whitespace-nowrap">
                    {word}
                  </span>,
                ])}
              </span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
