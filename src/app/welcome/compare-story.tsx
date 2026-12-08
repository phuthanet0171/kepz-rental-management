"use client";

import clsx from "clsx";
import { ArrowDown, ArrowRight, Check, Download, NotebookPen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import type { Screen } from "./app-screens";
import { Eyebrow } from "./eyebrow";
import { Phrases } from "./phrases";
import { TOPICS } from "./topics";

type Side = { steps: string[]; time: string; minutes: number };

/**
 * งานเดียวกัน ทำแบบเดิม (จดสมุด) กับทำบน Kepz: กี่ขั้นตอน ใช้เวลาเท่าไร
 * ตัวเลขเป็นค่าประมาณของหอพักตัวอย่าง 12 ห้อง (บอกไว้ใต้ส่วนนี้)
 */
const COMPARE: Record<Screen, { old: Side; kepz: Side }> = {
  map: {
    old: { steps: ["เปิดสมุดไล่ดูทีละห้อง", "ถามพนักงาน หรือเดินไปดูเอง", "จำไม่ได้ว่าใครใกล้หมดสัญญา"], time: "≈ 20 นาที", minutes: 20 },
    kepz: { steps: ["เปิดผัง สีบอกสถานะทุกห้องทันที", "ห้องใกล้หมดสัญญาขึ้นสีเหลืองเตือน"], time: "ไม่ถึง 1 นาที", minutes: 0.6 },
  },
  bills: {
    old: {
      steps: ["ไล่ดูสมุดว่าห้องไหนถึงรอบ", "คิดค่าน้ำ ค่าไฟ รวมยอดเอง", "เขียนบิลทีละใบ", "ทักไลน์ส่งบิลทีละคน"],
      time: "≈ 2 ชั่วโมง",
      minutes: 120,
    },
    kepz: { steps: ["กดออกบิล Kepz คิดยอดให้ครบทุกห้อง", "ส่งบิลให้ผู้เช่าเป็นลิงก์หรือ PDF"], time: "≈ 5 นาที", minutes: 5 },
  },
  paid: {
    old: {
      steps: ["หาสลิปในแชท", "แยกว่าเป็นค่าเช่าหรือเงินประกัน", "เขียนใบเสร็จด้วยมือ", "จดลงสมุดว่าจ่ายแล้ว"],
      time: "≈ 15 นาที ต่อราย",
      minutes: 15,
    },
    kepz: { steps: ["กดรับเงินที่บิล ใส่ยอดที่โอนมา", "ได้ใบเสร็จทันที ยอดค้างหายเอง"], time: "≈ 30 วินาที ต่อราย", minutes: 0.5 },
  },
  night: {
    old: { steps: ["รวมยอดจากสมุดทีละหน้า", "แยกเงินประกันออกจากรายได้", "ไล่หาว่าใครยังค้างจ่าย"], time: "≈ 1 ชั่วโมง", minutes: 60 },
    kepz: { steps: ["เปิดหน้าภาพรวม ยอดสรุปไว้ให้แล้ว"], time: "เปิดดูได้ทันที", minutes: 0 },
  },
};

/**
 * ต่างจากแบบเดิมยังไง: เลือกงาน (ลำดับเดียวกับส่วน "Kepz คืออะไร") แล้วเห็น 3 อย่าง
 * 1) แถบเวลา แบบเดิมยาวเต็ม vs Kepz สั้นนิดเดียว  2) การ์ดแบบเดิม: สมุดจด + ขั้นตอน  3) การ์ด Kepz: หน้าจอ + ขั้นตอน
 * ภาพทุกชิ้นออกแบบให้พอดีกรอบ ไม่ถูกตัด
 */
export function CompareStory() {
  const [active, setActive] = useState(0);
  const topic = TOPICS[active];
  const c = COMPARE[topic.key];

  return (
    <section
      id="story"
      aria-labelledby="story-title"
      className="relative z-20 -mt-8 scroll-mt-8 rounded-t-[2rem] bg-white shadow-[0_-24px_48px_-28px_rgb(0_0_0/0.45)] sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-5xl px-5 pt-16 pb-24 sm:pt-24 sm:pb-32">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>ต่างจากแบบเดิมยังไง</Eyebrow>
          <h2 id="story-title" className="mt-5 text-[clamp(1.75rem,7vw,3rem)] leading-[1.25] font-bold tracking-tight">
            งานที่เคยใช้เป็นชั่วโมง
            <span className="block">
              <span className="marker">เหลือไม่กี่นาที</span>
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-ink/60 sm:text-lg">
            <Phrases text="เทียบงานประจำเดือนของหอพัก 12 ห้อง ระหว่างจดสมุดเองกับใช้ Kepz" />
          </p>
        </Reveal>

        <Reveal delay={120} className="mt-8 sm:mt-10">
          <div role="tablist" aria-label="เลือกงานที่จะเทียบ" className="mx-auto grid max-w-xl grid-cols-4 gap-1 rounded-2xl bg-canvas p-1 ring-1 ring-line">
            {TOPICS.map((t, i) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-controls="compare-panel"
                  onClick={() => setActive(i)}
                  className={clsx(
                    "flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[12.5px] font-semibold whitespace-nowrap transition sm:flex-row sm:gap-2 sm:py-2.5 sm:text-[15px]",
                    i === active ? "bg-ink text-brand shadow-sm" : "text-ink/60 hover:text-ink",
                  )}
                >
                  <Icon className="size-[18px]" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </Reveal>

        <Reveal delay={200} className="mt-6">
          {/* key: เปลี่ยนงานแล้วแถบเวลาวิ่งใหม่ */}
          <div key={topic.key} id="compare-panel" role="tabpanel" aria-label={topic.label}>
            <TimeBars old={c.old} kepz={c.kepz} />

            {/* มือถือ: ไม่แสดงการ์ดสมุด/หน้าจอ แถบเวลาด้านบนบอกครบแล้ว (หน้าสั้นลง) */}
            <div className="relative mt-5 grid gap-4 max-md:hidden lg:grid-cols-2 lg:gap-6">
              <SideCard
                kind="old"
                side={c.old}
                visual={
                  <div className="grid size-full place-items-center bg-[#e6dfcf]">
                    <Notebook screen={topic.key} />
                  </div>
                }
              />
              {/* ตัวเชื่อม: จากแบบเดิม → Kepz */}
              <span
                aria-hidden
                className="relative z-10 mx-auto -my-7 grid size-11 place-items-center rounded-full bg-brand text-ink ring-[5px] ring-white lg:absolute lg:top-[10.25rem] lg:left-1/2 lg:my-0 lg:-translate-x-1/2"
              >
                <ArrowDown className="size-5 lg:hidden" strokeWidth={2.5} />
                <ArrowRight className="size-5 max-lg:hidden" strokeWidth={2.5} />
              </span>
              <SideCard
                kind="kepz"
                side={c.kepz}
                visual={<div className="grid size-full place-items-center bg-canvas px-3">{KEPZ_VIEW[topic.key]}</div>}
              />
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-ink/45">เวลาเป็นค่าประมาณ จากตัวอย่างหอพัก 12 ห้อง</p>
        </Reveal>

        <Reveal className="mt-14 flex flex-col items-center sm:mt-20">
          <a href="#start" className="group flex flex-col items-center gap-3 text-center text-lg font-semibold">
            อยากลองแล้ว? เริ่มได้ใน 3 ขั้นตอน
            <span className="grid size-11 place-items-center rounded-full bg-ink text-brand transition group-hover:translate-y-1 max-md:hidden">
              <ArrowDown className="size-5" strokeWidth={2.5} />
            </span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}

/** แถบเวลา: ความยาวตามเวลาจริง (Kepz อย่างน้อยพอให้เห็นเป็นจุด) */
function TimeBars({ old, kepz }: { old: Side; kepz: Side }) {
  const kepzPct = Math.max(3, (kepz.minutes / old.minutes) * 100);
  return (
    <dl className="space-y-4 rounded-3xl bg-canvas p-5 ring-1 ring-line sm:p-6">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-sm font-semibold text-ink/55">
            แบบเดิม<span className="md:hidden"> · {old.steps.length} ขั้นตอน</span>
          </dt>
          <dd className="text-base font-semibold text-ink/55 sm:text-lg">{old.time}</dd>
        </div>
        <div aria-hidden className="mt-2 h-4 overflow-hidden rounded-full bg-white ring-1 ring-line">
          <span className="bar-grow block h-full w-full rounded-full bg-[repeating-linear-gradient(-45deg,#c9bfa9_0_8px,#d8cfbb_8px_16px)]" />
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-sm font-bold">
            ใช้ Kepz<span className="md:hidden"> · {kepz.steps.length} ขั้นตอน</span>
          </dt>
          <dd className="text-xl font-bold sm:text-2xl">{kepz.time}</dd>
        </div>
        <div aria-hidden className="mt-2 h-4 overflow-hidden rounded-full bg-white ring-1 ring-line">
          <span className="bar-grow block h-full rounded-full bg-brand ring-1 ring-ink/20" style={{ width: `${kepzPct}%` }} />
        </div>
        {/* มือถือ: ไม่มีการ์ดด้านล่าง บอกสั้นๆ ว่าบน Kepz ทำยังไง */}
        <ul className="mt-3 space-y-1.5 md:hidden">
          {kepz.steps.map((s) => (
            <li key={s} className="flex items-start gap-2 text-[15px] leading-snug font-medium">
              <Check className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={3} />
              {s}
            </li>
          ))}
        </ul>
      </div>
    </dl>
  );
}

function SideCard({ kind, side, visual }: { kind: "old" | "kepz"; side: Side; visual: ReactNode }) {
  const old = kind === "old";
  return (
    <article
      className={clsx(
        "overflow-hidden rounded-3xl",
        old ? "bg-[#f4efe4]" : "border-2 border-ink bg-white shadow-[6px_6px_0_0_#111]",
      )}
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        {old ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-ink/65">
            <NotebookPen className="size-4" /> แบบเดิม · จดสมุด
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-ink px-3 py-1 text-sm font-bold text-white">
            kepz<span className="text-brand">.</span>
          </span>
        )}
        <span className={clsx("text-sm", old ? "text-ink/50" : "font-semibold")}>{side.steps.length} ขั้นตอน</span>
      </header>
      <div aria-hidden className="mx-5 mt-4 h-[236px] overflow-hidden rounded-2xl">
        {visual}
      </div>
      <ol className="space-y-2.5 px-5 pt-5 pb-6">
        {side.steps.map((s, i) => (
          <li key={s} className={clsx("flex items-start gap-3 text-[15px] leading-snug sm:text-base", old ? "text-ink/65" : "font-medium")}>
            <span
              className={clsx(
                "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                old ? "bg-ink/10 text-ink/55" : "bg-brand text-ink",
              )}
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
    </article>
  );
}

/* ===== แบบเดิม: หน้าสมุดลายมือ (ขนาดพอดีกรอบ) ===== */

function Notebook({ screen }: { screen: Screen }) {
  const page = NOTES[screen];
  return (
    <div className="relative">
      <div className="hand relative h-[200px] w-[228px] -rotate-2 overflow-hidden rounded-sm bg-[#fffdf6] pt-3 pr-3 pl-10 text-[15px] leading-[24px] whitespace-nowrap text-[#2d4bc9] shadow-[0_14px_30px_-16px_rgb(0_0_0/0.45)] [background-image:repeating-linear-gradient(transparent_0_23px,#c9d6ef_23px_24px)] [background-position:0_10px]">
        <span className="absolute inset-y-0 left-7 w-px bg-[#f2a7a7]" />
        <p className="text-[17px] underline decoration-2 underline-offset-4">{page.title}</p>
        <div>{page.lines}</div>
      </div>
      <p className="hand absolute -right-7 -bottom-3 w-[7.5rem] rotate-[5deg] bg-[#fff27a] px-2.5 py-2 text-[13px] leading-snug text-ink shadow-md">
        {page.sticky}
      </p>
    </div>
  );
}

const Strike = ({ children }: { children: ReactNode }) => (
  <span className="relative">
    {children}
    <span className="absolute top-1/2 -right-1 -left-1 h-0.5 -rotate-3 bg-[#d6283b]" />
  </span>
);
const Red = ({ children }: { children: ReactNode }) => <span className="text-[#d6283b]">{children}</span>;

const NOTES: Record<Screen, { title: string; lines: ReactNode; sticky: string }> = {
  map: {
    title: "ห้องว่าง?",
    lines: (
      <>
        <div className="mt-1.5 grid w-[124px] grid-cols-4 gap-1">
          {"xx?ox?xxoxxx".split("").map((ch, i) => (
            <span key={i} className="grid aspect-square place-items-center rounded-[3px] border-2 border-[#2d4bc9] text-[12px] leading-none">
              {ch === "x" ? "✕" : ch === "o" ? "" : <Red>?</Red>}
            </span>
          ))}
        </div>
        <p className="mt-1">
          A4 ว่างไหมนะ <Red>??</Red>
        </p>
      </>
    ),
    sticky: "ต้องเดินไปดูเองอีกแล้ว",
  },
  bills: {
    title: "ค่าเช่า ธ.ค.",
    lines: (
      <>
        <p>S-02 สมชาย 1,600 ✓</p>
        <p>
          S-05 ป้าแดง 1,600 <Red>ทักยัง?</Red>
        </p>
        <p>
          M-01 ทวี <Strike>1,500</Strike> 1,700
        </p>
        <p>P-03 นิด 990</p>
        <p className="text-[#2d4bc9]/60">…อีก 8 ห้อง</p>
      </>
    ),
    sticky: "ทวงไลน์ทีละคน ครบ 12 คนยัง!?",
  },
  paid: {
    title: "สมชายโอนมา",
    lines: (
      <>
        <p>13:20 รับ 4,800</p>
        <p>
          ค่าเช่า 1,600 <Red>?</Red>
        </p>
        <p>
          ประกัน 3,200 <Red>?</Red>
        </p>
        <p>
          <Red>เล่มใบเสร็จหมด!</Red>
        </p>
      </>
    ),
    sticky: "สลิปอยู่แชทไหนนะ…",
  },
  night: {
    title: "สรุปเดือนนี้",
    lines: (
      <>
        <p>1,600+1,600+1,700</p>
        <p>+990+250+3,000 …</p>
        <p>
          = <Strike>46,200</Strike> 48,600 <Red>?</Red>
        </p>
        <p>
          <Red>รวมประกันด้วยไหม??</Red>
        </p>
      </>
    ),
    sticky: "กดเครื่องคิดเลขไปชั่วโมงนึง",
  },
};

/* ===== ใช้ Kepz: หน้าจอย่อ เห็นเฉพาะส่วนที่ตอบโจทย์งานนั้น ===== */

function MiniCard({ title, badge, children, className }: { title: string; badge?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={clsx("w-[262px] max-w-full rounded-2xl bg-white p-3 text-ink shadow-[0_12px_28px_-18px_rgb(0_0_0/0.45)] ring-1 ring-line", className)}>
      <div className="flex items-center justify-between gap-2 text-[12.5px]">
        <b className="truncate">{title}</b>
        {badge}
      </div>
      {children}
    </div>
  );
}

const TILE: Record<string, string> = {
  a: "border-ok bg-ok-soft text-ok",
  k: "border-ink bg-ink text-white",
  y: "border-brand-strong bg-brand",
  r: "border-bad bg-bad text-white",
};
const ROOMS: [string, string][] = [
  ["A1", "k"], ["A2", "k"], ["A3", "y"], ["A4", "a"],
  ["A5", "k"], ["A6", "r"], ["A7", "k"], ["A8", "k"],
  ["A9", "a"], ["A10", "k"], ["A11", "y"], ["A12", "a"],
];

const KEPZ_VIEW: Record<Screen, ReactNode> = {
  map: (
    <MiniCard
      title="ผังห้อง · ตึก A"
      badge={<span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10.5px] font-semibold text-ok">ว่าง 3 ห้อง</span>}
    >
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {ROOMS.map(([code, s]) => (
          <span key={code} className={clsx("relative flex h-9 flex-col justify-center rounded-lg border-2 px-1.5", TILE[s])}>
            {s === "r" && (
              <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded bg-bad text-[9px] font-black text-white ring-2 ring-white">
                !
              </span>
            )}
            <b className="text-[11px] leading-none">{code}</b>
            {s === "a" && <span className="mt-0.5 text-[8.5px] leading-none">ว่าง</span>}
          </span>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[10px] text-muted">
        <Legend cls="border-ok bg-ok-soft">ว่าง</Legend>
        <Legend cls="border-ink bg-ink">มีผู้เช่า</Legend>
        <Legend cls="border-brand-strong bg-brand">ใกล้หมดสัญญา</Legend>
        <Legend cls="border-bad bg-bad">ค้างจ่าย</Legend>
      </div>
    </MiniCard>
  ),
  bills: (
    <MiniCard
      title="ใบวางบิล ธ.ค. 69"
      badge={<span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10.5px] font-semibold text-ok">ออกแล้ว 12/12</span>}
    >
      <ul className="mt-2 divide-y divide-line text-[12px]">
        {[
          ["S-02", "สมชาย", "1,600"],
          ["S-05", "ป้าแดง", "1,600"],
          ["M-01", "ทวี", "1,700"],
        ].map(([code, name, amt]) => (
          <li key={code} className="flex items-center gap-2 py-1.5">
            <OkDot />
            <b>{code}</b>
            <span className="min-w-0 flex-1 truncate text-muted">{name}</span>
            <span className="tabular font-semibold">฿{amt}</span>
          </li>
        ))}
      </ul>
      <p className="py-1 text-[11px] text-muted">+ อีก 9 ห้อง ยอดรวม ฿18,450</p>
      <p className="mt-1 rounded-lg bg-ink py-2 text-center text-[12px] font-semibold text-white">ส่งให้ผู้เช่าทั้งหมด</p>
    </MiniCard>
  ),
  paid: (
    <MiniCard title="รับเงิน · S-02 สมชาย">
      <ul className="mt-2 space-y-1 text-[12px]">
        <li className="flex justify-between">
          <span>ค่าเช่า ธ.ค.</span>
          <span className="tabular">1,600.00</span>
        </li>
        <li className="flex justify-between">
          <span>
            เงินประกัน <span className="text-[10px] text-muted">(แยกไว้คืน)</span>
          </span>
          <span className="tabular">3,200.00</span>
        </li>
        <li className="flex justify-between border-t border-line pt-1 font-bold">
          <span>รับแล้ว</span>
          <span className="tabular">4,800.00</span>
        </li>
      </ul>
      <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-ok-soft/70 px-2.5 py-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ok text-white">
          <Check className="size-4" strokeWidth={3} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[12px]">ใบเสร็จ RC2569-0031</b>
          <span className="block text-[10px] text-muted">ยอดค้าง 0 บาท</span>
        </span>
        <span className="flex items-center gap-1 rounded-md bg-white px-1.5 py-1 text-[10px] font-semibold ring-1 ring-line">
          <Download className="size-3" /> PDF
        </span>
      </div>
    </MiniCard>
  ),
  night: (
    <div className="w-[262px] max-w-full rounded-2xl bg-ink p-3.5 text-white shadow-[0_12px_28px_-18px_rgb(0_0_0/0.6)]">
      <div className="text-[10.5px] text-white/60">รายรับเดือน ธันวาคม 2569</div>
      <div className="tabular text-[26px] leading-tight font-bold">฿48,600</div>
      <div className="mt-2.5 flex h-14 items-end gap-1.5">
        {[52, 61, 58, 70, 66, 83].map((h, i, all) => (
          <span key={i} className={clsx("flex-1 rounded-t", i === all.length - 1 ? "bg-brand" : "bg-white/25")} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-2.5 flex gap-1.5 text-[10.5px] font-semibold">
        <span className="rounded-full bg-brand px-2 py-0.5 text-ink">ค่าเช่า ฿41,400</span>
        <span className="rounded-full bg-white/12 px-2 py-0.5">ประกัน ฿7,200</span>
      </div>
      <div className="mt-1.5 text-[10.5px] text-[#ff9b9b]">ค้างชำระ 1 ราย · กดดูได้เลย</div>
    </div>
  ),
};

function Legend({ cls, children }: { cls: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1">
      <i className={clsx("size-2.5 rounded-sm border-2", cls)} />
      {children}
    </span>
  );
}

function OkDot() {
  return (
    <span className="grid size-4 shrink-0 place-items-center rounded-full bg-ok text-white">
      <Check className="size-2.5" strokeWidth={3.5} />
    </span>
  );
}
