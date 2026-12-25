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
 * หน้าเข้าใช้งาน: ปุ่มหน้าแรกพามาที่นี่ แล้วเลือกสมัครหรือเข้าสู่ระบบ (เจ้าของเลือกแบบ "กองรูป" 25 ธ.ค. 2569)
 * - ปุ่มสมัครเด่นที่สุด: แสงรุ้งวิ่งรอบขอบแบบเดียวกับปุ่มหน้าแรก
 * - ปุ่มเข้าด้วย Google จะเพิ่มเมื่อเจ้าของตั้งค่า Google และ Supabase เสร็จ (ไม่ใส่ปุ่มที่กดแล้วใช้ไม่ได้)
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

      <main className="relative z-10 grid justify-items-center gap-3 rounded-t-[1.9rem] bg-white px-5 pt-7 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center side:flex-1 side:content-center side:rounded-t-none side:rounded-l-[2.25rem] side:px-10">
        <h1 className="text-[1.7rem] leading-tight font-bold tracking-tight lg:text-4xl">
          <span className="inline-block">มีอะไรให้เช่า</span> <span className="inline-block">เริ่มที่นี่</span>
        </h1>
        <p className="mb-2 text-muted lg:mb-4 lg:text-lg">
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
          className="flex min-h-14 w-full max-w-[25rem] items-center justify-center rounded-full bg-canvas text-[17px] font-semibold ring-1 ring-line transition hover:bg-line active:scale-[0.98]"
        >
          เข้าสู่ระบบ
        </Link>
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line decoration-2 underline-offset-4 hover:text-ink">
          นโยบายความเป็นส่วนตัว
        </Link>
      </main>
    </div>
  );
}
