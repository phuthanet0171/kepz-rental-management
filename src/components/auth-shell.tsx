import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { sriracha } from "@/lib/hand-font";
import { AuthShowcase } from "./auth-showcase";

/**
 * โครงหน้าเข้าสู่ระบบ (และหน้าสมัคร ถ้าเปิดภายหลัง)
 * - คอม: ซ้ายแผงเหลืองแสดงหน้าจอจริงของ Kepz (จอคอม + มือถือ) สลับตามงาน · ขวาฟอร์มบนพื้นขาว
 * - มือถือ: แถบเหลืองด้านบนมีจอมือถือจริง 3 จอ แล้วแผ่นขาวขอบโค้งเลื่อนทับขึ้นมา ฟอร์มอยู่ใกล้นิ้ว
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${sriracha.variable} flex min-h-dvh flex-col bg-brand lg:grid lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)] lg:bg-white`}
    >
      {/* มือถือ: หน้าจอจริง 3 จอบนแถบเหลือง */}
      <div className="relative overflow-hidden lg:hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_115%,rgb(255_255_255/0.6),transparent_55%)]" />
        <div className="relative px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
          <Header tone="yellow" />
        </div>
        <PhoneFan />
      </div>

      <div className="relative z-10 -mt-8 flex flex-1 flex-col rounded-t-[2rem] bg-white px-5 pt-9 pb-[max(2.5rem,env(safe-area-inset-bottom))] shadow-[0_-18px_36px_-22px_rgb(0_0_0/0.45)] sm:px-8 lg:mt-0 lg:min-h-dvh lg:rounded-none lg:px-12 lg:pt-8 lg:pb-8 lg:shadow-none xl:px-16">
        <div className="hidden lg:block">
          <Header tone="white" />
        </div>
        <main className="flex flex-1 justify-center lg:items-center lg:py-8">
          <div className="intro w-full max-w-[24rem]">{children}</div>
        </main>
        <p className="mt-8 flex flex-wrap items-center justify-center gap-x-3 text-sm text-muted lg:mt-6 lg:justify-between">
          <span className="hidden lg:inline">ระบบจัดการธุรกิจให้เช่า · ห้อง ที่จอด รถ และสิ่งของ</span>
          <Link href="/privacy" className="-my-2 py-2 underline decoration-line decoration-2 underline-offset-4 hover:text-ink">
            นโยบายความเป็นส่วนตัว
          </Link>
        </p>
      </div>

      <aside className="hidden p-3 lg:sticky lg:top-0 lg:order-first lg:block lg:h-dvh">
        <AuthShowcase />
      </aside>
    </div>
  );
}

function Header({ tone }: { tone: "yellow" | "white" }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <Link href="/welcome" className="text-2xl font-bold tracking-tight lg:text-[1.7rem]" aria-label="Kepz หน้าแรก">
        kepz<span className={tone === "yellow" ? "text-white" : "text-brand-strong"}>.</span>
      </Link>
      <Link
        href="/welcome"
        className={clsx(
          "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition",
          tone === "yellow" ? "bg-ink/[0.07] text-ink/75 hover:bg-ink hover:text-brand" : "bg-canvas text-ink-2 ring-1 ring-line hover:bg-ink hover:text-brand hover:ring-ink",
        )}
      >
        <ArrowLeft className="size-4" /> หน้าแรก
      </Link>
    </header>
  );
}

/** มือถือ: จอจริง 3 จอเรียงแบบพัด ส่วนล่างจมอยู่ใต้แผ่นขาว */
function PhoneFan() {
  return (
    <div aria-hidden className="intro relative mx-auto mt-6 h-[12.5rem] max-w-[23rem] sm:h-[14rem]">
      <MiniPhone shot="map" className="top-9 left-[4%] w-[7.4rem] -rotate-[9deg] sm:w-[8.4rem]" delay="-1.5s" />
      <MiniPhone shot="night" className="top-9 right-[4%] w-[7.4rem] rotate-[9deg] sm:w-[8.4rem]" delay="-3s" />
      <MiniPhone shot="bills" className="top-0 left-1/2 z-10 w-[8.6rem] -translate-x-1/2 sm:w-[9.6rem]" delay="0s" />
    </div>
  );
}

function MiniPhone({ shot, className, delay }: { shot: string; className: string; delay: string }) {
  return (
    <div className={clsx("absolute", className)}>
      <div
        className="float-soft rounded-[1.55rem] bg-[#1b1a17] p-[5px] shadow-[0_24px_40px_-18px_rgb(0_0_0/0.55)]"
        style={{ ["--float-delay" as string]: delay }}
      >
        <div className="relative aspect-[390/844] overflow-hidden rounded-[1.25rem] bg-canvas">
          <Image src={`/screens/${shot}-m.webp`} alt="" fill sizes="(max-width: 1023px) 160px, 1px" className="object-cover object-top" />
        </div>
      </div>
    </div>
  );
}
