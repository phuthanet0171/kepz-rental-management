"use client";

import clsx from "clsx";
import { ArrowDown, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/motion/reveal";
import { Phone, type Screen } from "./app-screens";
import { Eyebrow } from "./eyebrow";
import { Phrases } from "./phrases";
import { TOPICS } from "./topics";

/** แต่ละขั้นในหนึ่งเดือน: สิ่งที่ Kepz ทำให้ + เวลาบนจอ (ให้รู้สึกว่าเป็นวันจริง) */
const STAGES: Record<Screen, { title: string; body: string; time: string }> = {
  map: {
    title: "เห็นทุกห้องในผังเดียว",
    body: "สีบอกทันทีว่าห้องไหนว่าง มีผู้เช่า ใกล้หมดสัญญา หรือค้างจ่าย แตะห้องว่างแล้วทำสัญญาต่อได้เลย",
    time: "10:15",
  },
  bills: {
    title: "ถึงรอบ บิลออกครบทุกห้อง",
    body: "Kepz คิดยอดค่าเช่าและค่าใช้จ่ายให้ทุกห้องที่ถึงรอบ เลือกทั้งหมดแล้วกดออกบิลครั้งเดียว",
    time: "08:00",
  },
  paid: {
    title: "กดรับเงิน ได้ใบเสร็จทันที",
    body: "แยกค่าเช่ากับเงินประกันให้เอง ยอดค้างหายไป และได้ใบเสร็จ PDF ส่งให้ผู้เช่า",
    time: "13:20",
  },
  night: {
    title: "สิ้นเดือน เห็นรายได้ในหน้าเดียว",
    body: "รายรับ ค่าเช่า เงินประกัน และอัตราการเช่าแต่ละสาขา สรุปไว้ให้แล้ว ไม่ต้องกดเครื่องคิดเลข",
    time: "21:30",
  },
};

/**
 * Kepz คืออะไร: แอปเดียวที่ดูแลการเช่าครบทั้งเดือน (ดูห้องว่าง → ออกบิล → รับเงิน → สรุปรายได้ แล้ววนใหม่)
 * จอมือถือจำลองเปลี่ยนตามขั้นที่เลือก เลื่อนมาถึงแล้วเล่นต่อกันเองทีละขั้น (แถบใต้ชื่อขั้นบอกเวลาที่เหลือ)
 * แตะ/ปัดเลือกเองเมื่อไร หยุดเล่นเอง · ผู้ใช้ตั้งลดการเคลื่อนไหว = ไม่เล่นเอง
 */
export function CycleStory() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [inView, setInView] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(false);
        setInView(e.isIntersecting);
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const n = TOPICS.length;
  const pick = (i: number) => {
    setAuto(false);
    setActive(((i % n) + n) % n);
  };
  const next = () => setActive((a) => (a + 1) % n);
  const stage = STAGES[TOPICS[active].key];

  /** แถบเวลาใต้ขั้นที่กำลังแสดง: เล่นเอง = ค่อยๆ เต็มแล้วไปขั้นถัดไป · เลือกเอง = เต็มค้างไว้ */
  const progress = (i: number) =>
    i === active &&
    (auto ? (
      <span
        key={active}
        className="stage-progress absolute inset-0 origin-left rounded-full bg-brand"
        style={{ animationPlayState: inView ? "running" : "paused" }}
        onAnimationEnd={next}
      />
    ) : (
      <span className="absolute inset-0 rounded-full bg-brand" />
    ));

  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="relative z-10 -mt-8 scroll-mt-8 rounded-t-[2rem] bg-ink text-white shadow-[0_-24px_48px_-28px_rgb(0_0_0/0.5)] sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-5xl px-5 pt-16 pb-24 sm:pt-24 sm:pb-32">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow tone="dark">Kepz คืออะไร</Eyebrow>
          <h2 id="how-title" className="mt-5 text-[clamp(1.75rem,7vw,3rem)] leading-[1.25] font-bold tracking-tight">
            แอปจัดการการเช่า
            <span className="block text-brand">ที่ดูแลให้ครบทุกขั้น</span>
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/65 sm:text-lg">
            <Phrases text="ตั้งแต่มีที่ว่าง ออกบิล รับเงิน จนสรุปรายได้สิ้นเดือน ทุกขั้นอยู่ในแอปเดียว เปิดดูได้จากมือถือ" />
          </p>
        </Reveal>

        <Reveal delay={150} className="mt-10 sm:mt-14 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-16">
          {/* มือถือ: แถบเลือกขั้นด้านบน */}
          <div role="tablist" aria-label="ขั้นตอนในหนึ่งเดือน" className="mb-4 grid grid-cols-4 gap-1.5 lg:hidden">
            {TOPICS.map((t, i) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => pick(i)}
                  className={clsx(
                    "flex flex-col items-center gap-1.5 rounded-xl px-1 pt-2 pb-2.5 text-[12.5px] font-semibold transition",
                    i === active ? "bg-white/10 text-white" : "text-white/55",
                  )}
                >
                  <Icon className={clsx("size-5", i === active && "text-brand")} />
                  <span className="whitespace-nowrap">{t.label}</span>
                  <span aria-hidden className="relative h-1 w-10 overflow-hidden rounded-full bg-white/15">
                    {progress(i)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* คอม: รายการขั้นฝั่งซ้าย ขั้นที่เลือกขยายคำอธิบาย */}
          <ol role="tablist" aria-label="ขั้นตอนในหนึ่งเดือน" className="space-y-2 max-lg:hidden">
            {TOPICS.map((t, i) => {
              const Icon = t.icon;
              const on = i === active;
              const s = STAGES[t.key];
              return (
                <li key={t.key}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => pick(i)}
                    className={clsx(
                      "w-full rounded-2xl p-5 text-left transition",
                      on ? "bg-white/[0.07] ring-1 ring-white/12" : "hover:bg-white/[0.04]",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={clsx(
                          "grid size-10 shrink-0 place-items-center rounded-xl transition",
                          on ? "bg-brand text-ink" : "bg-white/8 text-white/60",
                        )}
                      >
                        <Icon className="size-5" />
                      </span>
                      <span className="min-w-0">
                        <span className={clsx("block text-sm font-semibold", on ? "text-brand" : "text-white/45")}>
                          {i + 1}. {t.label}
                        </span>
                        <span className={clsx("block text-xl font-bold", !on && "text-white/70")}>{s.title}</span>
                      </span>
                    </span>
                    <span
                      className={clsx(
                        "grid transition-[grid-template-rows,opacity] duration-500",
                        on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                      )}
                    >
                      <span className="overflow-hidden">
                        <span className="block pt-3 pl-[3.25rem] text-base leading-relaxed text-white/70">
                          <Phrases text={s.body} />
                        </span>
                        <span aria-hidden className="relative mt-4 ml-[3.25rem] block h-1 overflow-hidden rounded-full bg-white/12">
                          {progress(i)}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* จอมือถือจำลอง (ปัดซ้ายขวาเพื่อเปลี่ยนขั้นได้) */}
          <div
            ref={boxRef}
            className="relative"
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 40) pick(active + (dx < 0 ? 1 : -1));
            }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-1/2 size-[min(22rem,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/25 blur-[90px]"
            />
            <div className="h-[452px] sm:h-[620px]">
              <div className="mx-auto grid w-[300px] origin-top max-sm:scale-[0.74] [&>*]:[grid-area:1/1]">
                {TOPICS.map((t, i) => (
                  <div
                    key={t.key}
                    aria-hidden={i !== active}
                    className={clsx(
                      "rounded-[2.6rem] ring-1 ring-white/15 transition duration-500",
                      i === active ? "opacity-100" : "pointer-events-none scale-[0.97] opacity-0",
                    )}
                  >
                    <Phone screen={t.key} time={STAGES[t.key].time} on={inView && i === active} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* มือถือ: คำอธิบายขั้นที่เลือกอยู่ใต้จอ */}
          <div key={active} className="mt-4 animate-[fade-in_0.4s_ease-out] text-center lg:hidden" aria-live="polite">
            <p className="text-sm font-semibold text-brand">
              {active + 1}. {TOPICS[active].label}
            </p>
            <h3 className="mt-1 text-xl font-bold">{stage.title}</h3>
            <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-white/70">
              <Phrases text={stage.body} />
            </p>
          </div>
        </Reveal>

        {/* ปิดท้าย: วนทุกเดือน แล้วชวนไปดูส่วนถัดไป */}
        <Reveal className="mt-14 flex flex-col items-center gap-8 text-center sm:mt-20">
          <p className="inline-flex max-w-md items-center gap-2.5 rounded-2xl bg-white/[0.06] px-4 py-2.5 text-left text-[15px] text-white/75 ring-1 ring-white/10">
            <RotateCcw className="size-4 shrink-0 text-brand" />
            <span>
              <Phrases text="เดือนต่อไปวนแบบเดิม Kepz จำรอบบิลของทุกสัญญาไว้ให้" />
            </span>
          </p>
          <a href="#story" className="group flex flex-col items-center gap-3 text-lg font-semibold">
            แล้วต่างจากจดสมุดแบบเดิมแค่ไหน?
            {/* มือถือ: เหลือแค่หัวข้อ ไม่มีปุ่มวงกลม (หน้าสั้นลง ไม่สะดุด) */}
            <span className="grid size-11 place-items-center rounded-full bg-brand text-ink transition group-hover:translate-y-1 max-md:hidden">
              <ArrowDown className="size-5" strokeWidth={2.5} />
            </span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}
