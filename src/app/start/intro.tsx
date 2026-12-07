"use client";

import clsx from "clsx";
import { ArrowRight, Check, CloudCheck, Timer } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { PHASES } from "./phases";

/**
 * หน้าต้อนรับ (ครั้งแรกที่เข้าตั้งค่า): บอกก่อนว่ามี 4 ขั้น ใช้เวลาเท่าไร และเสร็จแล้วจะได้อะไร
 * แบบเดียวกับหน้าภาพรวมก่อนลงประกาศของ Airbnb ผู้ใช้ใหม่จะไม่รู้สึกว่าโดนให้กรอกฟอร์มยาวไม่รู้จบ
 */
export function Intro({ name, cancel, onStart }: { name: string; cancel: ReactNode; onStart: () => void }) {
  const hello = name ? `สวัสดีคุณ${name}` : "";
  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <span className="text-2xl font-bold tracking-tight">
            kepz<span className="text-brand-strong">.</span>
          </span>
          {cancel}
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 pt-5 pb-36 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14 lg:pt-12">
        <div className="step-in min-w-0">
          {/* มือถือ: แผงเหลืองทักทาย + จอแอปจริงโผล่จากด้านล่าง */}
          <section className="relative overflow-hidden rounded-[1.75rem] bg-brand lg:hidden">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgb(255_255_255/0.55),transparent_45%)]" />
            <div className="relative px-6 pt-6">
              <Greeting hello={hello} />
            </div>
            <div aria-hidden className="relative mx-auto mt-5 h-44 w-[12.5rem]">
              <PhoneShot shot="bills" className="absolute inset-x-0 top-0" sizes="200px" />
            </div>
          </section>

          <div className="hidden lg:block">
            <Greeting hello={hello} big />
          </div>

          <h2 className="mt-8 text-sm font-semibold text-muted lg:mt-10">ตั้งค่า 4 ขั้น แล้วเริ่มใช้งานได้เลย</h2>
          <ol className="mt-2 divide-y divide-line border-y border-line">
            <li className="flex items-center gap-4 py-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ok text-white">
                <Check className="size-4" strokeWidth={3} />
              </span>
              <p className="min-w-0 flex-1 font-semibold text-muted">
                บัญชี Kepz <span className="font-normal">พร้อมใช้แล้ว</span>
              </p>
            </li>
            {PHASES.map(({ label, desc, icon: Icon }, i) => (
              <li key={label} className="flex items-center gap-4 py-4">
                <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-brand">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] leading-snug font-semibold">{label}</p>
                  <p className="mt-0.5 text-sm leading-snug text-muted">{desc}</p>
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft">
                  <Icon className="size-5" />
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* คอม: เสร็จแล้วได้อะไร (ภาพจากแอปจริง) */}
        <aside aria-hidden className="relative hidden h-[36rem] overflow-hidden rounded-[2rem] bg-brand lg:block">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_0%,rgb(255_255_255/0.55),transparent_42%)]" />
          <div className="pointer-events-none absolute -right-40 -bottom-64 size-[38rem] rounded-full bg-brand-strong/70" />
          <p className="absolute top-8 left-8 inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-brand">
            <span className="size-1.5 rounded-full bg-current" />
            เสร็จแล้วได้แบบนี้
            <span className="font-normal text-white/60">· ภาพจากแอปจริง</span>
          </p>
          <PhoneShot shot="map" className="absolute top-24 left-[9%] w-[13.5rem] -rotate-[6deg]" sizes="220px" float="-2s" />
          <PhoneShot shot="bills" className="absolute top-16 right-[9%] z-10 w-[15rem] rotate-[4deg]" sizes="240px" float="0s" />
        </aside>
      </main>

      {/* ปุ่มเริ่ม: ติดล่างจอแบบเดียวกับทุกขั้น */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 shadow-[0_-12px_30px_-24px_rgb(0_0_0/0.35)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <p className="hidden flex-1 text-sm text-muted md:block">ทุกอย่างแก้ทีหลังได้ในหน้าตั้งค่า</p>
          <button type="button" onClick={onStart} autoFocus className="btn btn-primary h-12 flex-1 px-7 text-base md:flex-none">
            เริ่มตั้งค่า <ArrowRight className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Greeting({ hello, big }: { hello: string; big?: boolean }) {
  return (
    <>
      <p className={clsx("hand", big ? "text-2xl text-ink/60" : "text-lg text-ink/70")}>ยินดีต้อนรับสู่ Kepz</p>
      <h1 className={clsx("mt-1 font-bold tracking-tight text-balance", big ? "text-[2.9rem] leading-[1.15]" : "text-[1.85rem] leading-[1.2]")}>
        {hello ? (
          <>
            {hello}
            <br />
            มาตั้งค่ากิจการกัน
          </>
        ) : (
          <>
            มาตั้งค่ากิจการ
            <br />
            ของคุณกัน
          </>
        )}
      </h1>
      <p className={clsx("mt-3 leading-relaxed", big ? "max-w-lg text-lg text-muted" : "text-[15px] text-ink/75")}>
        ตอบไม่กี่ข้อ Kepz จะเตรียมผังรายการเช่า รอบบิล และสัญญาให้พร้อมใช้
      </p>
      <p className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
        <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5", big ? "bg-canvas ring-1 ring-line" : "bg-white/70")}>
          <Timer className="size-4" /> ใช้เวลาราว 5 นาที
        </span>
        <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5", big ? "bg-canvas ring-1 ring-line" : "bg-white/70")}>
          <CloudCheck className="size-4" /> บันทึกร่างให้เอง
        </span>
      </p>
    </>
  );
}

function PhoneShot({ shot, className, sizes, float }: { shot: string; className: string; sizes: string; float?: string }) {
  return (
    <div className={className}>
      <div
        className={clsx("rounded-[2rem] bg-[#1b1a17] p-1.5 shadow-[0_30px_60px_-26px_rgb(0_0_0/0.6)]", float && "float-soft")}
        style={float ? { ["--float-delay" as string]: float } : undefined}
      >
        <div className="relative aspect-[390/844] overflow-hidden rounded-[1.6rem] bg-canvas">
          <Image src={`/screens/${shot}-m.webp`} alt="" fill sizes={sizes} className="object-cover object-top" />
        </div>
      </div>
    </div>
  );
}
