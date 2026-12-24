"use client";

import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** กล่องเมนูซ้าย: จอเตี้ยจนเมนูไม่พอ = เงาและปุ่ม "เมนูเพิ่มเติม" ที่ขอบล่าง บอกว่ายังมีเมนูต่อ (เลื่อนถึงท้ายแล้วหายไป) */
export function SidebarScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 8);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, []);

  return (
    <div className="relative -mr-2 flex min-h-0 flex-1 flex-col">
      <div ref={ref} className="sidebar-scroll min-h-0 flex-1 overflow-y-auto pr-2">
        {children}
      </div>
      <div
        className={clsx(
          "pointer-events-none absolute inset-x-0 bottom-0 flex h-16 items-end justify-center bg-gradient-to-t from-ink via-ink/85 to-transparent transition-opacity",
          more ? "opacity-100" : "opacity-0",
        )}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" })}
          className={clsx("flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25", more && "pointer-events-auto")}
        >
          เมนูเพิ่มเติม <ChevronDown className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
