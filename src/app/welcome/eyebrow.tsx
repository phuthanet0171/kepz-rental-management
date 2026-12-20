import clsx from "clsx";
import type { ReactNode } from "react";

/** ป้ายเล็กเหนือหัวข้อแต่ละส่วน: บอกว่าส่วนนี้ตอบคำถามอะไร (หน้าตาเดียวกันทุกส่วน) */
export function Eyebrow({ children, tone = "light" }: { children: ReactNode; tone?: "light" | "dark" }) {
  return (
    <p
      className={clsx(
        "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold",
        tone === "dark" ? "bg-white/10 text-brand ring-1 ring-white/15" : "bg-ink text-brand",
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </p>
  );
}
