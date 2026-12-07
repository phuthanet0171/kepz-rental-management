import clsx from "clsx";
import { ArrowLeft, Check, ReceiptText } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { sriracha } from "@/lib/hand-font";

/**
 * โครงหน้าเข้าสู่ระบบ (และหน้าสมัคร ถ้าเปิดภายหลัง)
 * - คอม: ซ้ายพื้นเหลืองลายจุด หัวข้อ + การ์ดตัวอย่างงานใน Kepz ลอยเบาๆ · ขวาฟอร์ม
 * - มือถือ: แถบเหลืองด้านบน (โลโก้ คำทักทาย การ์ดเล็ก 1 ใบ) แล้วแผ่นขาวขอบโค้งเลื่อนทับขึ้นมา
 *   แบบเดียวกับส่วนต่างๆ ในหน้าแรก ฟอร์มอยู่ใกล้นิ้ว
 */
export function AuthShell({ tag, mobile, children }: { tag: ReactNode; mobile?: ReactNode; children: ReactNode }) {
  return (
    <div className={`${sriracha.variable} flex min-h-dvh flex-col bg-brand lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:bg-white`}>
      <aside className="relative overflow-hidden bg-brand">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.16] [background-image:radial-gradient(#111_1.1px,transparent_1.3px)] [background-size:22px_22px]"
        />
        <div className="relative flex h-full flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-12 sm:px-8 lg:px-14 lg:pt-10 lg:pb-10">
          <header className="flex items-center justify-between gap-3">
            <Link href="/welcome" className="text-2xl font-bold tracking-tight lg:text-3xl" aria-label="Kepz หน้าแรก">
              kepz<span className="text-white">.</span>
            </Link>
            <Link
              href="/welcome"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ink/[0.07] px-3.5 text-sm font-semibold text-ink/75 transition hover:bg-ink hover:text-brand"
            >
              <ArrowLeft className="size-4" /> หน้าแรก
            </Link>
          </header>

          {/* มือถือ: คำทักทาย + การ์ดเล็ก */}
          <div className="intro mt-7 flex items-end justify-between gap-4 lg:hidden">
            <div className="min-w-0">{mobile}</div>
            <PaidCard className="w-[9.5rem] shrink-0 rotate-[5deg] max-[359px]:hidden" compact />
          </div>

          {/* คอม: หัวข้อ + การ์ดตัวอย่าง */}
          <div className="hidden flex-1 flex-col justify-center py-10 lg:flex">
            <div className="intro max-w-md">{tag}</div>
            <Collage />
          </div>
          <p className="hidden text-sm text-ink/55 lg:block">ระบบจัดการธุรกิจให้เช่า · ห้อง ที่จอด รถ และสิ่งของ</p>
        </div>
      </aside>

      <main className="relative z-10 -mt-7 flex flex-1 justify-center rounded-t-[2rem] bg-white px-5 pt-9 pb-[max(3rem,env(safe-area-inset-bottom))] shadow-[0_-18px_36px_-22px_rgb(0_0_0/0.4)] sm:px-8 lg:mt-0 lg:items-center lg:rounded-none lg:py-12 lg:shadow-none">
        <div className="intro w-full max-w-[24rem]" style={{ ["--intro-delay" as string]: "120ms" }}>
          {children}
        </div>
      </main>
    </div>
  );
}

/* ===== การ์ดตัวอย่างงานใน Kepz (ภาพประกอบ ไม่ใช่ข้อมูลจริง) ===== */

function Collage() {
  return (
    // กว้างคงที่ 30rem แล้วย่อบนจอคอมเล็ก (การ์ดไม่ทับกัน)
    <div aria-hidden className="relative mt-12 h-[18.5rem] w-[30rem] origin-top-left lg:max-xl:-mb-12 lg:max-xl:scale-[0.8]">
      <div className="float-soft absolute top-2 left-0 w-[15.5rem] -rotate-3" style={{ ["--float-delay" as string]: "0s" }}>
        <BillsCard />
      </div>
      <div className="float-soft absolute top-0 right-0 w-[13.5rem] rotate-[3deg]" style={{ ["--float-delay" as string]: "-1.6s" }}>
        <PlanCard />
      </div>
      <div className="float-soft absolute bottom-0 left-[26%] w-[15rem] -rotate-2" style={{ ["--float-delay" as string]: "-3.2s" }}>
        <PaidCard />
      </div>
    </div>
  );
}

const CARD = "rounded-2xl border-2 border-ink bg-white p-3.5 text-ink shadow-[5px_5px_0_0_#111]";

function BillsCard() {
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-brand">
          <ReceiptText className="size-[18px]" />
        </span>
        <span>
          <b className="block text-[13px] leading-tight">บิลถึงรอบวันนี้</b>
          <span className="text-[11px] text-muted">3 ห้อง · ฿5,890</span>
        </span>
      </div>
      <ul className="mt-2.5 space-y-1 text-[12px]">
        {[
          ["S-02", "สมชาย", "1,600"],
          ["M-01", "ทวี", "2,500"],
          ["P-03", "นิด", "1,790"],
        ].map(([code, name, amt]) => (
          <li key={code} className="flex items-center gap-2">
            <b className="w-9">{code}</b>
            <span className="flex-1 text-muted">{name}</span>
            <span className="tabular font-semibold">฿{amt}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 rounded-lg bg-ink py-1.5 text-center text-[11.5px] font-semibold text-white">ออกบิลทั้งหมด</p>
    </div>
  );
}

const TILES = "kkyakrka".split("");
const TILE: Record<string, string> = {
  a: "border-ok bg-ok-soft",
  k: "border-ink bg-ink",
  y: "border-brand-strong bg-brand",
  r: "border-bad bg-bad",
};

function PlanCard() {
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between text-[12.5px]">
        <b>ผังห้อง · ตึก A</b>
        <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold text-ok">ว่าง 2</span>
      </div>
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {TILES.map((s, i) => (
          <span key={i} className={clsx("h-8 rounded-md border-2", TILE[s])} />
        ))}
      </div>
      <div className="mt-2 flex gap-2.5 text-[10px] text-muted">
        <span className="flex items-center gap-1">
          <i className="size-2 rounded-sm bg-ok" /> ว่าง
        </span>
        <span className="flex items-center gap-1">
          <i className="size-2 rounded-sm bg-ink" /> มีผู้เช่า
        </span>
        <span className="flex items-center gap-1">
          <i className="size-2 rounded-sm bg-bad" /> ค้างจ่าย
        </span>
      </div>
    </div>
  );
}

function PaidCard({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div aria-hidden className={clsx("rounded-2xl bg-ink text-white shadow-[0_18px_36px_-18px_rgb(0_0_0/0.6)]", compact ? "p-3" : "p-3.5", className)}>
      <div className="flex items-center gap-2.5">
        <span className={clsx("grid shrink-0 place-items-center rounded-full bg-ok", compact ? "size-7" : "size-9")}>
          <Check className={compact ? "size-4" : "size-5"} strokeWidth={3} />
        </span>
        <span className="min-w-0">
          <b className={clsx("block leading-tight", compact ? "text-[12px]" : "text-[13px]")}>รับเงินแล้ว</b>
          <span className={clsx("tabular font-bold text-brand", compact ? "text-[15px]" : "text-lg")}>฿4,800</span>
        </span>
      </div>
      <p className={clsx("mt-2 text-white/60", compact ? "text-[10px]" : "text-[11px]")}>
        S-02 สมชาย · ออกใบเสร็จแล้ว
      </p>
    </div>
  );
}
