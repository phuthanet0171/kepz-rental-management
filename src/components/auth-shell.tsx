import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * โครงหน้าบัญชี: เข้าสู่ระบบ / ลืมรหัสผ่าน / ตั้งรหัสผ่านใหม่ / ส่งลิงก์ยืนยัน (เหลือง + GateScene) และหน้าสมัคร (ม่วง + PhonePreview)
 * - มือถือ: ภาพด้านบน แผ่นขาวขอบโค้งทับขึ้นมา · คอม: แผงภาพค้างอยู่กับที่ (flip = อยู่ขวา) ฟอร์มอีกฝั่ง
 * - คลาส gate ทำให้ GateScene ขยับตามช่องกรอกในหน้านี้ (app/gate-scene.css)
 */
export function AuthShell({
  title,
  art,
  tone = "yellow",
  flip = false,
  children,
}: {
  /** ข้อความใหญ่บนภาพ (ไม่ใช่ h1: แต่ละหน้าใส่ h1 เองใน children) */
  title: ReactNode;
  art: ReactNode;
  tone?: "yellow" | "lilac";
  flip?: boolean;
  children: ReactNode;
}) {
  const bg = tone === "yellow" ? "bg-brand" : "bg-[#c9bcfb]";
  return (
    <div
      className={clsx(
        "gate flex min-h-dvh flex-col lg:grid lg:bg-white lg:p-3",
        flip ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" : "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
        bg,
      )}
    >
      <div className={clsx("relative flex flex-col overflow-hidden lg:sticky lg:top-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-[2rem]", bg, flip && "lg:order-last")}>
        <div className="px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:px-11 lg:pt-8">
          <header className="flex items-center justify-between gap-3">
            <Link href="/welcome" className="-my-2 py-2 text-2xl font-bold tracking-tight lg:text-[1.7rem]" aria-label="Kepz หน้าแรก">
              kepz<span className={tone === "yellow" ? "text-white" : "text-[#f2555a]"}>.</span>
            </Link>
            <Link
              href="/welcome"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ink/[0.07] px-3.5 text-sm font-semibold text-ink/75 transition hover:bg-ink hover:text-brand"
            >
              <ArrowLeft className="size-4" /> หน้าแรก
            </Link>
          </header>
          <p className="mt-4 text-[1.9rem] leading-tight font-bold tracking-tight lg:mt-9 lg:text-5xl lg:leading-tight">{title}</p>
        </div>
        {art}
      </div>

      <div className="relative z-10 flex flex-1 flex-col rounded-t-[1.9rem] bg-white px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8 lg:rounded-none lg:px-10 lg:pb-5">
        <main className="flex flex-1 justify-center lg:items-center">
          <div className="w-full max-w-[25rem]">{children}</div>
        </main>
        <p className="mt-4 text-center text-sm text-muted">
          <Link href="/privacy" className="inline-flex min-h-11 items-center underline decoration-line decoration-2 underline-offset-4 hover:text-ink">
            นโยบายความเป็นส่วนตัว
          </Link>
        </p>
      </div>
    </div>
  );
}

/** ลิงก์สลับหน้าใต้ฟอร์ม เช่น "ยังไม่มีบัญชี? สมัครฟรี" */
export function AuthSwitch({ text, href, children }: { text: string; href: string; children: ReactNode }) {
  return (
    <p className="mt-1 text-center text-[15px] text-muted">
      {text}{" "}
      <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-brand decoration-[3px] underline-offset-4">
        {children}
      </Link>
    </p>
  );
}
