"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { goBackTo } from "@/components/shell/go-back";
import { NavTrail, readTrail } from "@/components/shell/nav-trail";
import { gateTarget } from "@/lib/nav-trail";

const PILL =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink/[0.08] pr-4 pl-3 text-[15px] font-semibold text-ink transition hover:bg-ink hover:text-brand active:scale-95";
const PILL_DARK =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 pr-4 pl-3 text-[15px] font-semibold text-white transition hover:bg-brand hover:text-ink active:scale-95";

/** หน้าที่มีหลายขั้นในหน้าเดียว (ใส่อีเมล → ใส่รหัส): ปุ่มย้อนกลับพาไปขั้นก่อนหน้าก่อน */
let step: (() => void) | null = null;
export function useBackStep(fn: (() => void) | null) {
  useEffect(() => {
    step = fn;
    return () => {
      if (step === fn) step = null;
    };
  });
}

/**
 * ปุ่มย้อนกลับของหน้าก่อนเข้าสู่ระบบ (มุมซ้ายบน · ไปหน้าแรกกดโลโก้มุมขวา)
 * - href = หน้าก่อนหน้าตามลำดับ เช่น เข้าสู่ระบบ → เข้าใช้งาน → หน้าแรก
 * - previous: หน้าที่เข้ามาได้จากหลายที่ (นโยบาย) กลับไปหน้าที่เพิ่งมา · เปิดตรงๆ จากลิงก์ = ไป href
 * - action: ต้องทำบางอย่างก่อนกลับ (หน้าชื่อจาก Google ต้องออกจากบัญชีนั้นก่อน)
 */
export function GateBack({ href, previous = false, action, dark = false }: { href: string; previous?: boolean; action?: () => Promise<void>; dark?: boolean }) {
  const router = useRouter();
  const cls = dark ? PILL_DARK : PILL;
  const inside = (
    <>
      <ArrowLeft className="size-5" /> ย้อนกลับ
    </>
  );
  return (
    <>
      <Suspense fallback={null}>
        <NavTrail />
      </Suspense>
      {action ? (
        <form action={action}>
          <button type="submit" className={cls}>
            {inside}
          </button>
        </form>
      ) : (
        <Link
          href={href}
          className={cls}
          onNavigate={(e) => {
            if (step) {
              e.preventDefault();
              step();
              return;
            }
            const target = gateTarget(readTrail(), previous ? null : href);
            if (!target) return;
            e.preventDefault();
            goBackTo(router, target);
          }}
        >
          {inside}
        </Link>
      )}
    </>
  );
}
