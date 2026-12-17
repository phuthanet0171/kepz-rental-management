"use client";

import { CircleHelp, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/**
 * ปุ่ม (?) ข้างชื่อช่อง: กดแล้วกางคำอธิบายภาษาพูดสั้นๆ พร้อมตัวอย่าง ใต้ชื่อช่อง (กดอีกครั้งเพื่อปิด)
 * กางเป็นกล่องในบรรทัด ไม่ลอยทับ จึงไม่ล้นจอบนมือถือ
 * ใช้ span role=button (ไม่ใช่ <button>) เพราะมักอยู่ใน <label> ของ Field:
 * <button> จะถูกนับเป็นช่องของ label แทนช่องกรอก · กดแล้ว preventDefault ไม่ให้ไปโฟกัสช่องกรอก (คีย์บอร์ดมือถือไม่เด้ง)
 */
export function Help({ children, example, label = "อธิบาย" }: { children: ReactNode; example?: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const toggle = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen((o) => !o);
  };
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(e)}
        className="-my-2 ml-0.5 inline-grid size-8 cursor-pointer place-items-center rounded-full align-middle text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
      >
        {open ? <X className="size-4" /> : <CircleHelp className="size-4" />}
      </span>
      {open && (
        <span
          id={id}
          role="note"
          onClick={(e) => e.preventDefault()}
          className="mt-1.5 mb-1 block rounded-xl bg-info-soft px-3 py-2.5 text-[13px] leading-relaxed font-normal text-ink"
        >
          {children}
          {example && (
            <span className="mt-1 block text-ink-2">
              <span className="font-semibold">ตัวอย่าง:</span> {example}
            </span>
          )}
        </span>
      )}
    </>
  );
}
