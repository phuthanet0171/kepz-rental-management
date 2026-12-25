"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";
import { START_HREF } from "@/lib/features";

/**
 * แถบด้านบนหน้าแรก: โลโก้ + ปุ่มเริ่มใช้งาน (เจ้าของสั่งเอาลิงก์ไปส่วนต่างๆ ออก 21 ธ.ค. 2569)
 * - อยู่บนพื้นเหลือง: โปร่ง ไม่มีพื้นหลัง ให้หัวข้อเด่น
 * - เลื่อนพ้นส่วนบนแล้ว: กลายเป็นแถบดำขอบล่างเหลือง แบบเดียวกับหัวแอปจริง
 */
export function TopBar() {
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={clsx(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300",
        solid
          ? "border-b-[3px] border-brand bg-carbon text-white"
          : "border-b-[3px] border-transparent bg-transparent text-ink",
      )}
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <nav
        className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6"
        aria-label="เมนูหลัก"
      >
        <Link
          href="#top"
          data-opening="logo"
          className="text-2xl font-bold tracking-tight"
          aria-label="Kepz กลับขึ้นบนสุด"
        >
          kepz<span className={solid ? "text-brand" : "text-white"}>.</span>
        </Link>

        {/* โผล่เมื่อเลื่อนพ้นส่วนบน (ส่วนบนมีปุ่มเริ่มใช้งานใหญ่อยู่แล้ว) */}
        <Link
          href={START_HREF}
          className={clsx(
            "ml-auto min-h-10 items-center rounded-full bg-brand px-5 text-sm font-bold text-ink transition-colors hover:bg-white",
            solid ? "inline-flex animate-[fade-in_0.3s_ease-out]" : "hidden",
          )}
        >
          เริ่มใช้งาน
        </Link>
      </nav>
    </header>
  );
}
