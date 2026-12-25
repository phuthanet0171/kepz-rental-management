"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SIGNUP_OPEN } from "@/lib/features";

/**
 * แถบด้านบนหน้าแรก: โลโก้ + เข้าสู่ระบบ / เริ่มใช้งาน (เจ้าของสั่งเอาลิงก์ไปส่วนต่างๆ ออก 21 ธ.ค. 2569)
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
          ? "border-b-[3px] border-brand bg-ink text-white"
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

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/login"
            data-opening="menu"
            className={clsx(
              "rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold transition sm:px-5",
              // ปิดรับสมัคร: ไม่มีปุ่มเริ่มใช้งาน ปุ่มเข้าสู่ระบบจึงเป็นปุ่มหลัก (สีเหลือง) เมื่อแถบเป็นสีดำ
              solid && !SIGNUP_OPEN
                ? "border-brand bg-brand font-bold text-ink hover:border-white hover:bg-white"
                : solid
                  ? "border-white/35 text-white hover:border-brand hover:text-brand"
                  : "border-ink/30 text-ink hover:border-ink hover:bg-ink hover:text-brand",
            )}
          >
            เข้าสู่ระบบ
          </Link>
          {/* โผล่เมื่อเลื่อนพ้นส่วนบน (ส่วนบนมีปุ่มเริ่มใช้งานใหญ่อยู่แล้ว) */}
          {SIGNUP_OPEN && (
            <Link
              href="/signup"
              aria-hidden={!solid || undefined}
              tabIndex={solid ? undefined : -1}
              className={clsx(
                "rounded-full bg-brand px-4 py-2 text-sm font-bold text-ink transition-all duration-300 hover:bg-white sm:px-5",
                solid ? "animate-[fade-in_0.3s_ease-out]" : "hidden",
              )}
            >
              เริ่มใช้ฟรี
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
