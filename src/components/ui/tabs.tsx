"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * แท็บกรองรายการ: เม็ดแยกกัน ปัดซ้ายขวาได้เต็มขอบจอ (ต่างจากแถบสลับหน้าใหญ่ข้างบน ไม่ดูซ้อนกัน 2 ชั้น)
 * เปิดหน้ามาที่แท็บท้ายๆ จะเลื่อนให้เห็นแท็บนั้นเอง
 */
export function Tabs({ items, dark }: { items: { href: string; label: ReactNode; active: boolean; count?: number }[]; /** อยู่ในการ์ดหัวดำ (ขอบการ์ดเว้น 16px) */ dark?: boolean }) {
  const strip = useRef<HTMLElement>(null);
  const at = items.findIndex((it) => it.active);
  useEffect(() => {
    const nav = strip.current;
    const tab = nav?.querySelector<HTMLElement>("[aria-current]");
    // เลื่อนเฉพาะแถบนี้ (scrollIntoView จะเลื่อนทั้งหน้าไปด้วย)
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [at]);

  return (
    <nav ref={strip} aria-label="กรองรายการ" className={clsx("no-scrollbar relative -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0", !dark && "mb-4")}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={it.active ? "page" : undefined}
          className={clsx(
            // สูง 40px ให้นิ้วกดง่ายบนมือถือ
            "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition",
            dark
              ? it.active
                ? "border-brand bg-brand text-ink"
                : "border-transparent bg-white/12 text-white hover:bg-white/20"
              : it.active
                ? "border-ink bg-ink text-white"
                : "border-line bg-surface text-ink-2 hover:border-ink/30",
          )}
        >
          {it.label}
          {it.count !== undefined && it.count > 0 && (
            <span
              className={clsx(
                "tabular min-w-5 rounded-full px-1.5 text-center text-xs font-semibold",
                dark ? (it.active ? "bg-ink/10 text-ink" : "bg-white/15 text-white") : it.active ? "bg-brand text-ink" : "bg-canvas text-ink-2",
              )}
            >
              {it.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
