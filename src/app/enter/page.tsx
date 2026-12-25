import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ShinyButton } from "@/components/ui/shiny-button";

export const metadata: Metadata = { title: "เข้าใช้งาน" };

/** รูปในกอง (public/rentals) เรียงจากล่างขึ้นบน · t = ตำแหน่งที่หยุด */
const PILE = [
  { art: "storage", t: "translate(-34%,-6%) rotate(-15deg)" },
  { art: "dress", t: "translate(32%,-12%) rotate(12deg)" },
  { art: "bike", t: "translate(-24%,16%) rotate(-7deg)" },
  { art: "stall", t: "translate(27%,15%) rotate(9deg)" },
  { art: "dorm", t: "translate(-9%,-14%) rotate(-4deg)" },
  { art: "meeting", t: "translate(8%,6%) rotate(6deg)" },
];

/**
 * หน้าเข้าใช้งาน: ปุ่มหน้าแรกพามาที่นี่ แล้วเลือกสมัคร เข้าสู่ระบบ หรือเข้าด้วย Google (เจ้าของเลือกแบบ "กองรูป" 25 ธ.ค. 2569)
 * - ปุ่มสมัครเด่นที่สุด: แสงรุ้งวิ่งรอบขอบแบบเดียวกับปุ่มหน้าแรก
 * - ปุ่ม Google ใส่ไว้เฉพาะ UI ก่อน (ยังไม่ผูกระบบล็อกอินจริง) · ดูขั้นตอนที่เหลือใน HANDOFF.md
 */
export default function EnterPage() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-ink side:flex-row">
      <header className="absolute inset-x-0 top-0 z-20 flex h-16 items-center justify-between px-5 pt-[env(safe-area-inset-top)] text-white box-content sm:px-8 lg:px-11">
        <Link href="/welcome" className="-my-2 py-2 text-2xl font-bold tracking-tight" aria-label="Kepz หน้าแรก">
          kepz<span className="text-brand">.</span>
        </Link>
        <Link href="/welcome" className="inline-flex min-h-11 items-center text-sm font-semibold underline decoration-2 underline-offset-[6px] side:text-ink">
          หน้าแรก
        </Link>
      </header>

      <div aria-hidden className="grid min-h-0 flex-1 place-items-center px-5 pt-[calc(5.5rem+env(safe-area-inset-top))] pb-8 side:flex-[1.15] side:py-10">
        <div className="photo-pile">
          {PILE.map(({ art, t }, i) => (
            <Image
              key={art}
              src={`/rentals/${art}.webp`}
              alt=""
              width={240}
              height={240}
              loading="eager"
              unoptimized
              draggable={false}
              style={{ "--i": i, "--t": t } as CSSProperties}
            />
          ))}
          <div className="photo-pile-name" style={{ "--i": PILE.length + 1, "--t": "rotate(-3deg)" } as CSSProperties}>
            <span>
              kepz<span className="text-white">.</span>
            </span>
          </div>
        </div>
      </div>

      <main className="relative z-10 grid justify-items-center gap-2.5 rounded-t-[1.9rem] bg-white px-5 pt-6 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center side:flex-1 side:content-center side:rounded-t-none side:rounded-l-[2.25rem] side:px-10 side:pt-8 sm:gap-3">
        <h1 className="text-[1.7rem] leading-tight font-bold tracking-tight lg:text-4xl">
          <span className="inline-block">มีอะไรให้เช่า</span> <span className="inline-block">เริ่มที่นี่</span>
        </h1>
        <p className="mb-1.5 text-muted lg:mb-3 lg:text-lg">
          <span className="inline-block">
            <strong className="font-semibold text-ink">สมัครฟรี</strong> หรือกลับเข้า
          </span>
          <span className="inline-block">กิจการของคุณ</span>
        </p>
        <span className="rainbow-glow enter-glow w-full max-w-[25rem]">
          <ShinyButton href="/signup" className="shiny-hero enter-free w-full">
            สมัครใช้งาน<b className="text-brand">ฟรี</b>
          </ShinyButton>
        </span>
        <Link
          href="/login"
          className="flex min-h-13 w-full max-w-[25rem] items-center justify-center rounded-full bg-canvas text-[16px] font-semibold ring-1 ring-line transition hover:bg-line active:scale-[0.98] sm:min-h-14 sm:text-[17px]"
        >
          เข้าสู่ระบบ
        </Link>
        <div aria-hidden className="flex w-full max-w-[25rem] items-center gap-3 py-0.5 text-xs font-medium text-muted">
          <span className="h-px flex-1 bg-line" />
          <span>หรือ</span>
          <span className="h-px flex-1 bg-line" />
        </div>
        {/* UI ปุ่มไว้ก่อน — ยังไม่ผูกระบบ Google OAuth (จะเชื่อมต่อภายหลัง ดู HANDOFF.md) */}
        <button
          type="button"
          className="flex min-h-13 w-full max-w-[25rem] items-center justify-center gap-2.5 rounded-full bg-white px-5 text-[16px] font-semibold whitespace-nowrap text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-[#dadce0] transition hover:bg-[#f8f9fa] hover:ring-[#c6c9ce] active:scale-[0.98] sm:min-h-14"
        >
          <GoogleMark className="size-5 shrink-0" />
          <span>ดำเนินการต่อด้วย Google</span>
        </button>
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line decoration-2 underline-offset-4 hover:text-ink">
          นโยบายความเป็นส่วนตัว
        </Link>
      </main>
    </div>
  );
}

/** ไอคอนตัว G 4 สีมาตรฐานของ Google */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}
