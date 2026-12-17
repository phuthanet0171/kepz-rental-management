"use client";

import clsx from "clsx";
import { useOptimistic, useTransition } from "react";
import { toast } from "./toast";

/**
 * สวิตช์เปิด/ปิดที่มีผลทันที (ไม่มีปุ่มบันทึก) · เปลี่ยนให้เห็นก่อน แล้วค่อยบันทึก (optimistic)
 * บันทึกไม่สำเร็จ = สวิตช์เด้งกลับเอง พร้อมบอกเหตุล่างจอ · สำเร็จ = แจ้งสั้นๆ ว่าเปลี่ยนแล้ว
 * ใช้กับค่าที่เปลี่ยนกลับได้ง่ายเท่านั้น (ในฟอร์มที่มีปุ่มบันทึก ใช้ช่องติ๊กแทน)
 */
export function InstantSwitch({
  checked,
  label,
  onText,
  offText,
  save,
  className,
}: {
  checked: boolean;
  /** อ่านออกเสียงให้รู้ว่าสวิตช์นี้คืออะไร */
  label: string;
  /** ข้อความแจ้งเมื่อเปิด/ปิดสำเร็จ */
  onText: string;
  offText: string;
  save: (on: boolean) => Promise<{ error?: string } | null | undefined | void>;
  className?: string;
}) {
  const [on, setOn] = useOptimistic(checked);
  const [, start] = useTransition();
  const flip = () => {
    const next = !on;
    start(async () => {
      setOn(next);
      try {
        const res = await save(next);
        if (res && res.error) toast(res.error, { tone: "bad" });
        else toast(next ? onText : offText);
      } catch {
        toast("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง", { tone: "bad" });
      }
    });
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        flip();
      }}
      // พื้นที่กด 44px แม้ตัวสวิตช์จะเล็กกว่า
      className={clsx("relative z-10 grid h-11 w-14 shrink-0 place-items-center rounded-full", className)}
    >
      <span className={clsx("relative h-7 w-12 rounded-full transition-colors duration-200", on ? "bg-ok" : "bg-line")}>
        <span
          className={clsx(
            "absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}
