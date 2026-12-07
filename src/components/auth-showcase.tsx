"use client";

import clsx from "clsx";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Phrases } from "@/app/welcome/phrases";
import { TOPICS } from "@/app/welcome/topics";

/**
 * ภาพจากหน้าจอจริงของ Kepz (ถ่ายจากโหมดทดลอง ข้อมูลตัวอย่าง) อยู่ที่ public/screens
 * ชื่อแท็บและไอคอนใช้ชุดเดียวกับหน้าแรก (TOPICS) ผู้ใช้จะเห็นเป็นเรื่องเดียวกัน
 * ถ่ายใหม่เมื่อหน้าตาแอปเปลี่ยน: เปิด NEXT_PUBLIC_KEPZ_DEMO=1 แล้วถ่ายจอคอม 1280×800 และมือถือ 390×844 (2x)
 */
const SCREEN: Record<string, { page: string; text: string }> = {
  // เว้นวรรคระหว่างวลี: ตัดบรรทัดได้เฉพาะตรงช่องว่าง (ไม่ขาดกลางวลี)
  map: { page: "รายการเช่า", text: "ผังรายการเช่าบอกทันที ว่าห้องไหนว่าง ห้องไหนถึงวันวางบิล หรือค้างจ่ายเกินกำหนด" },
  bills: { page: "เงิน · ใบวางบิล", text: "ห้องที่ถึงรอบรวมไว้ให้แล้ว เลือกทั้งหมด แล้วออกบิลได้ในครั้งเดียว" },
  paid: { page: "เงิน · ใบเสร็จ", text: "รับเงินแล้วได้ใบเสร็จทันที ยอดโอน เงินสด และบัตร แยกให้เองทุกเดือน" },
  night: { page: "รายงาน", text: "รายรับทั้งปีสรุปเป็นกราฟ เห็นยอดค้างชำระ และโหลดเป็น PDF\u00a0หรือ\u00a0CSV\u00a0ได้" },
};

/** แผงขวาของหน้าเข้าสู่ระบบ (คอม): แท็บ 4 งาน + จอคอมและจอมือถือจริง เปลี่ยนเองทุก 6 วินาที */
export function AuthShowcase() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const topic = TOPICS[active];

  return (
    <div className="group relative flex h-full flex-col justify-center overflow-hidden rounded-[2rem] bg-brand py-10">
      {/* พื้นหลัง: แสงขาวมุมบน + วงเหลืองเข้มด้านล่าง (ไม่มีลายจุด) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_0%,rgb(255_255_255/0.55),transparent_42%)]" />
      <div aria-hidden className="pointer-events-none absolute -right-48 -bottom-72 size-[46rem] rounded-full bg-brand-strong/70" />

      <div className="relative z-10 px-10 xl:px-14">
        <h2 className="text-[2.1rem] leading-[1.2] font-bold tracking-tight xl:text-[2.6rem]">
          งานเช่าทั้งเดือน
          <br />
          จบในแอปเดียว
        </h2>

        <div className="mt-6 flex flex-wrap gap-1.5 xl:gap-2">
          {TOPICS.map((t, i) => {
            const on = i === active;
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setActive(i);
                  setAuto(false);
                }}
                className={clsx(
                  "relative inline-flex h-11 items-center gap-1.5 overflow-hidden rounded-full px-3 text-sm font-semibold transition xl:gap-2 xl:px-4 xl:text-[15px]",
                  on ? "bg-ink text-white shadow-[0_10px_24px_-12px_rgb(0_0_0/0.6)]" : "bg-white/55 text-ink hover:bg-white",
                )}
              >
                <Icon className={clsx("size-4 xl:size-[18px]", on && "text-brand")} />
                {t.label}
                {on && auto && (
                  <span aria-hidden className="absolute inset-x-3 bottom-1 h-[3px] overflow-hidden rounded-full bg-white/15">
                    <span
                      key={active}
                      className="stage-progress absolute inset-0 origin-left rounded-full bg-brand group-hover:[animation-play-state:paused]"
                      onAnimationEnd={() => setActive((a) => (a + 1) % TOPICS.length)}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p key={topic.key} aria-live="polite" className="intro mt-5 max-w-[30rem] text-[17px] leading-relaxed text-ink/75">
          <Phrases text={SCREEN[topic.key].text} />
        </p>
      </div>

      {/* จอคอม (เห็นเต็มจอ รวมเมนูด้านซ้าย) + จอมือถือข้างกัน ไม่ทับกัน · ขนาดตามความกว้างของแผง */}
      <div aria-hidden className="relative z-10 mt-10 px-10 xl:mt-12 xl:px-14">
        <div className="flex w-full items-end gap-4 xl:gap-6">
          <div className="min-w-0 flex-1 overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-30px_rgb(0_0_0/0.55)] ring-1 ring-ink/10">
            <div className="flex h-8 items-center gap-3 border-b border-line bg-[#f3f2ee] px-3">
              <span className="flex gap-1.5">
                <i className="size-2.5 rounded-full bg-[#ff5f57]" />
                <i className="size-2.5 rounded-full bg-[#febc2e]" />
                <i className="size-2.5 rounded-full bg-[#28c840]" />
              </span>
              <span className="flex h-5 min-w-0 items-center gap-1.5 truncate rounded-md bg-white px-2.5 text-[11px] font-medium text-ink-2 ring-1 ring-line">
                <b className="font-bold">
                  kepz<span className="text-brand-strong">.</span>
                </b>
                {SCREEN[topic.key].page}
              </span>
            </div>
            <Shots kind="pc" active={active} className="aspect-[1920/1200]" sizes="(min-width: 1024px) 640px, 1px" />
          </div>

          <div className="w-[24%] shrink-0 rounded-[1.5rem] bg-[#1b1a17] p-[5px] shadow-[0_30px_50px_-24px_rgb(0_0_0/0.6)] xl:rounded-[1.8rem] xl:p-1.5">
            <Shots kind="m" active={active} className="aspect-[390/844] rounded-[1.2rem] xl:rounded-[1.45rem]" sizes="(min-width: 1024px) 190px, 1px" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** ภาพทั้ง 4 งานซ้อนกัน แสดงทีละภาพแบบค่อยๆ เปลี่ยน */
function Shots({ kind, active, className, sizes }: { kind: "pc" | "m"; active: number; className: string; sizes: string }) {
  return (
    <div className={clsx("relative overflow-hidden bg-canvas", className)}>
      {TOPICS.map((t, i) => (
        <Image
          key={t.key}
          src={`/screens/${t.key}-${kind}.webp`}
          alt=""
          fill
          sizes={sizes}
          className={clsx(
            "object-cover object-top transition-[opacity,scale] duration-700 ease-out",
            i === active ? "scale-100 opacity-100" : "scale-[1.015] opacity-0",
          )}
        />
      ))}
    </div>
  );
}
