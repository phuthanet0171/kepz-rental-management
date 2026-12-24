"use client";

import { BadgeCheck, CalendarDays, FileText, PiggyBank, Wrench, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { IconSteps } from "@/components/ui/icon-steps";

const INFO: Record<string, { icon: LucideIcon; label: string }> = {
  "mo-date": { icon: CalendarDays, label: "วันย้ายออก" },
  "mo-bills": { icon: FileText, label: "บิลค้าง" },
  "mo-costs": { icon: Wrench, label: "ค่าใช้จ่าย" },
  "mo-deposit": { icon: PiggyBank, label: "เงินประกัน" },
  "mo-confirm": { icon: BadgeCheck, label: "ยืนยัน" },
};

/** แถบขั้นตอนค้างด้านบนของฟอร์มย้ายออก: บอกว่าดูอยู่ส่วนไหน กดเพื่อข้ามไปได้ · badId = ส่วนที่มีช่องต้องแก้ (แดง) */
export function MoveOutSteps({ ids, badId }: { ids: string[]; badId: string | null }) {
  const [at, setAt] = useState(0);
  const key = ids.join();

  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const list = key.split(",");
      const page = document.documentElement;
      // สุดหน้าแล้ว = ส่วนสุดท้าย (การ์ดท้ายเตี้ย เลื่อนขึ้นมาถึงเส้นวัดไม่ได้)
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= page.scrollHeight - 4) return setAt(list.length - 1);
      const line = window.innerHeight * 0.4;
      setAt(Math.max(0, list.findLastIndex((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line)));
    };
    const onScroll = () => {
      raf ||= requestAnimationFrame(measure);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);

  return (
    <div className="sticky top-[calc(3.5rem+3px+env(safe-area-inset-top))] z-20 -mx-4 border-b border-line bg-surface px-1 py-2.5 sm:mx-0 sm:rounded-card sm:border sm:px-3 lg:top-0">
      <IconSteps
        compact
        steps={ids.map((id, i) => ({
          key: id,
          ...INFO[id],
          state: id === badId ? "late" : i < at ? "done" : i > at ? "later" : badId ? "here" : "now",
          onClick: () =>
            document.getElementById(id)?.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
              block: "start",
            }),
        }))}
      />
    </div>
  );
}
