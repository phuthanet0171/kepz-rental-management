"use client";

import clsx from "clsx";
import { Check, Pointer } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { ArtIcon, type ArtName } from "@/components/art-icon";
import { CATEGORY_ICON, KIND_TINT } from "@/components/category-icon";
import { type Category, kindOf } from "@/lib/categories";
import { Phrases } from "./phrases";

/**
 * "ให้เช่าอะไร ก็ดูแลได้ครบ": เลือกสิ่งที่ให้เช่า แล้วดูงาน 3 ขั้น ทีละขั้นในการ์ดใบเดียว (เจ้าของเลือกแบบ 1 วันที่ 25 ธ.ค. 2569 เพราะแบบเดิมแน่นไปบนมือถือ)
 * มี 3 แบบตามวิธีเช่าจริงในแอป
 * - month: สถานที่รายเดือน = ดูว่าง → ออกบิล → รับเงิน
 * - daily: แผงตลาด = ดูว่าง → เดินเก็บ → ยอดวันนี้
 * - booking: สิ่งของและอื่นๆ = ดูว่าง → ส่งของ → รับคืน
 * เลื่อนมาเห็นแล้วเล่นเอง: ครบ 3 ขั้นไปหมวดถัดไป วนไปเรื่อยๆ จนกว่าผู้ใช้จะกดหรือปัด (ดู Play) · ข้อมูลทั้งหมดสมมติ
 */
type Month = { flow: "month"; unit: string; codes: string[]; bill: number };
type Daily = { flow: "daily"; codes: string[]; rent: number; stalls: number };
type Booking = { flow: "booking"; items: [string, string]; doc: string; deposit: number; fine: number };
type Sample = { key: Category; label: string } & (Month | Daily | Booking);

const ID_CARD = "บัตรประชาชน";
/** 11 หมวด ครบทุกหมวดในแอป */
const SAMPLES: Sample[] = [
  { key: "dorm", label: "หอพัก", flow: "month", unit: "ห้อง", codes: ["101", "102", "103", "104"], bill: 4140 },
  { key: "office", label: "ออฟฟิศ", flow: "month", unit: "ห้อง", codes: ["F1", "F2", "F3", "F4"], bill: 9250 },
  { key: "storage", label: "ห้องเก็บของ", flow: "month", unit: "ห้อง", codes: ["S01", "S02", "S03", "S04"], bill: 1720 },
  { key: "parking", label: "ที่จอดรถ", flow: "month", unit: "ช่อง", codes: ["P01", "P02", "P03", "P04"], bill: 1040 },
  { key: "market", label: "แผงตลาด", flow: "daily", codes: ["A1", "A2", "A3", "A4"], rent: 250, stalls: 6 },
  { key: "other", label: "พื้นที่อื่นๆ", flow: "month", unit: "พื้นที่", codes: ["Z1", "Z2", "Z3", "Z4"], bill: 3200 },
  { key: "vehicle", label: "รถเช่า", flow: "booking", items: ["Yaris", "City"], doc: "ใบขับขี่", deposit: 5000, fine: 500 },
  { key: "clothing", label: "ชุด", flow: "booking", items: ["ราตรีแดง", "สูทดำ"], doc: ID_CARD, deposit: 2000, fine: 200 },
  { key: "jewelry", label: "เครื่องประดับ", flow: "booking", items: ["แหวน", "สร้อย"], doc: ID_CARD, deposit: 10000, fine: 500 },
  { key: "equipment", label: "อุปกรณ์", flow: "booking", items: ["เต็นท์", "กล้อง A7"], doc: ID_CARD, deposit: 3000, fine: 300 },
  { key: "misc", label: "อื่นๆ", flow: "booking", items: ["ตู้ถ่ายรูป", "มาสคอต"], doc: ID_CARD, deposit: 3000, fine: 300 },
];

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

/**
 * การเล่นเอง: tour = ไล่ทุกหมวดวนไป (ผู้ใช้ยังไม่ได้กด) · stay = ผู้ใช้เลือกหมวดแล้ว เล่น 3 ขั้นของหมวดนั้นรอบเดียว · off = หยุด (ผู้ใช้กดปุ่มขั้น หรือครบรอบ)
 */
type Play = "tour" | "stay" | "off";

/** งาน 1 ขั้น: ปุ่ม (icon + name) · ภาพ (view) · ประโยคใต้ภาพ (say) */
type Step = { icon: ArtName; name: string; view: ReactNode; say: string };

function stepsOf(s: Sample): [Step, Step, Step] {
  if (s.flow === "month")
    return [
      { icon: "units", name: "ดูว่าง", view: <Tiles codes={s.codes} states={["taken", "free", "taken", "late"]} taken="มีผู้เช่า" />, say: `${s.unit} ${s.codes[1]} ว่างอยู่` },
      { icon: "bill", name: "ออกบิล", view: <Amount label={`บิล${s.unit} ${s.codes[0]}`} value={baht(s.bill)} />, say: `ออกให้ทุก${s.unit} ในครั้งเดียว` },
      { icon: "pay", name: "รับเงิน", view: <Amount label="รับผ่าน QR พร้อมเพย์" value={baht(s.bill)} paid />, say: "รับแล้ว ได้ใบเสร็จทันที" },
    ];
  if (s.flow === "daily")
    return [
      { icon: "stall", name: "ดูว่าง", view: <Tiles codes={s.codes} states={["taken", "taken", "free", "taken"]} taken="มีคนขาย" />, say: `แผง ${s.codes[2]} ว่างอยู่` },
      { icon: "cash", name: "เดินเก็บ", view: <Amount label={`แผง ${s.codes[0]}`} value={baht(s.rent)} paid />, say: "แตะทีละแผง เก็บครบไม่ตก" },
      { icon: "money", name: "ยอดวันนี้", view: <Amount label={`เก็บได้ ${s.stalls} แผง`} value={baht(s.stalls * s.rent)} paid />, say: "จบวัน รู้ยอดเลย" },
    ];
  return [
    { icon: "book", name: "ดูว่าง", view: <Calendar items={s.items} />, say: `${s.items[1]} ว่างถึงวันเสาร์` },
    { icon: "out", name: "ส่งของ", view: <Checklist lines={[`ถ่ายรูป${s.doc}`, `รับประกัน ${baht(s.deposit)}`]} />, say: "เช็กครบก่อนส่งทุกครั้ง" },
    { icon: "back", name: "รับคืน", view: <Amount label="คืนประกันให้ลูกค้า" value={baht(s.deposit - s.fine)} />, say: `คืนช้า 1 วัน หักให้เอง ${baht(s.fine)}` },
  ];
}

export function RentalPicker() {
  const [picked, setPicked] = useState<Category>("dorm");
  const [step, setStep] = useState(0);
  // guide = ยังไม่เคยกดปุ่มขั้น จึงมีมือชี้ปุ่มถัดไป
  const [guide, setGuide] = useState(true);
  const [play, setPlay] = useState<Play>("tour");
  const [visible, setVisible] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const touch = useRef<[number, number]>([0, 0]);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.6 });
    io.observe(card.current!);
    return () => io.disconnect();
  }, []);

  const s = SAMPLES.find((x) => x.key === picked)!;
  const steps = stepsOf(s);
  const Icon = CATEGORY_ICON[s.key];

  function show(index: number) {
    setPicked(SAMPLES[index].key);
    setStep(0);
    // มือถือ: เลื่อนเฉพาะแถวหมวด (ไม่ขยับทั้งหน้า) ให้หมวดที่เลือกอยู่กลางจอ จะได้เห็นว่ามีหมวดถัดไปอีก
    const button = row.current?.children[index] as HTMLElement;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.current?.scrollTo({ left: button.offsetLeft + button.offsetWidth / 2 - row.current.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
  }

  function open(i: number) {
    setStep(i);
    setGuide(false);
    setPlay("off");
  }

  /** ผู้ใช้ปัดแถวหมวดเอง = ไม่พาไปหมวดอื่นเองแล้ว */
  function stay() {
    setPlay((p) => (p === "tour" ? "stay" : p));
  }

  /** ครบเวลาของขั้นนี้ (แถบในปุ่มวิ่งเต็ม) → ขั้นถัดไป · ครบ 3 ขั้น → หมวดถัดไป หรือกลับขั้นแรกแล้วหยุดถ้าผู้ใช้เลือกหมวดเอง */
  function next() {
    if (step < steps.length - 1) return setStep(step + 1);
    if (play === "tour") return show((SAMPLES.indexOf(s) + 1) % SAMPLES.length);
    setStep(0);
    setPlay("off");
  }

  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="relative z-10 -mt-8 scroll-mt-10 rounded-t-[2rem] bg-white shadow-[0_-24px_48px_-28px_rgb(0_0_0/0.35)] sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-28">
        <h2 id="how-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
          <Phrases text="ให้เช่าอะไร ก็ดูแลได้ครบ" />
        </h2>
        <p className="mt-2 text-base text-ink/65 sm:text-lg">เลือกสิ่งที่คุณให้เช่า</p>

        {/* มือถือ: แถวเดียวปัดข้างได้ · จอกว้าง: ครบ 11 หมวดในแถวเดียว */}
        <div
          ref={row}
          role="group"
          aria-label="เลือกสิ่งที่ให้เช่า"
          onFocus={stay}
          onTouchStart={(e) => {
            touch.current = [e.touches[0].clientX, e.touches[0].clientY];
          }}
          onTouchMove={(e) => {
            // ปัดแถวไปข้างๆ เท่านั้น · แตะโดนแถวตอนเลื่อนหน้าลง ไม่นับ
            const [x, y] = touch.current;
            if (Math.abs(e.touches[0].clientX - x) > Math.max(8, Math.abs(e.touches[0].clientY - y))) stay();
          }}
          className="no-scrollbar relative -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 pt-2 pb-1 md:mx-0 md:mt-7 md:grid md:grid-cols-11 md:gap-0.5 md:overflow-visible md:px-0"
        >
          {SAMPLES.map(({ key, label }, i) => {
            const Toon = CATEGORY_ICON[key];
            const on = key === picked;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  show(i);
                  setPlay("stay");
                }}
                className={clsx(
                  "flex w-[4.75rem] shrink-0 flex-col items-center gap-2 rounded-2xl py-1 text-[13px] leading-tight font-semibold whitespace-nowrap md:w-auto md:min-w-0 md:text-[11px] lg:text-sm",
                  on ? "text-ink" : "text-ink/65 hover:text-ink",
                )}
              >
                <span
                  className={clsx(
                    "grid size-15 place-items-center rounded-[1.2rem] transition duration-300 ease-[cubic-bezier(0.3,1.7,0.5,1)] md:size-14 lg:size-[4.25rem]",
                    KIND_TINT[kindOf(key)],
                    on && "-translate-y-0.5 ring-[3px] ring-ink",
                  )}
                >
                  <Toon className="size-10 lg:size-12" />
                </span>
                {label}
              </button>
            );
          })}
        </div>

        <div
          ref={card}
          className={clsx(
            "mt-4 rounded-[1.75rem] p-4 transition-colors duration-300 md:mt-7 md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6 md:p-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-9 lg:p-8",
            KIND_TINT[kindOf(s.key)],
          )}
        >
          <div className="md:flex md:flex-col md:justify-center">
            <div className="flex items-center gap-4 px-1">
              <span key={s.key} className="toon-enter hidden shrink-0 md:block md:size-16 lg:size-20">
                <Icon className="size-full" />
              </span>
              <div className="flex flex-1 items-baseline justify-between gap-3 md:block">
                <h3 className="text-xl leading-snug font-bold md:text-2xl lg:text-3xl">{s.label}</h3>
                <p className="text-sm font-medium text-ink/70 md:text-base">กดปุ่มดูทีละขั้น</p>
              </div>
            </div>

            {/* ปุ่มนูนมีขอบและเงาหนา = กดได้ · ขั้นที่เปิดอยู่ = ปุ่มยุบลงสีเหลือง (เจ้าของบอกว่าแบบตัวหนังสือล้วนดูไม่ออกว่ากดได้) */}
            <div role="group" aria-label={`ขั้นตอนของ${s.label}`} className="mt-3 grid grid-cols-3 gap-2 md:mt-5 md:grid-cols-1 md:gap-3">
              {steps.map((x, i) => {
                const on = i === step;
                return (
                  <button
                    key={x.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => open(i)}
                    className={clsx(
                      "relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border-2 border-ink px-1 pt-2 pb-2.5 text-[15px] leading-tight font-bold whitespace-nowrap transition duration-150 md:flex-row md:gap-3.5 md:px-4 md:py-2.5 md:text-lg",
                      on ? "translate-y-1 bg-brand" : "bg-white shadow-[0_4px_0_var(--color-ink)] active:translate-y-1 active:shadow-none md:hover:bg-brand-soft",
                    )}
                  >
                    <ArtIcon name={x.icon} className="size-8 shrink-0 md:size-9" />
                    {x.name}
                    {on && play !== "off" && (
                      <span aria-hidden className="pick-timer absolute inset-x-3 bottom-1 h-[3px] overflow-hidden rounded-full bg-ink/15">
                        <i
                          key={`${s.key}-${i}`}
                          onAnimationEnd={next}
                          className="block h-full rounded-full bg-ink"
                          style={{ animationPlayState: visible ? "running" : "paused" }}
                        />
                      </span>
                    )}
                    {guide && i === (step + 1) % steps.length && (
                      <Pointer aria-hidden className="pick-hand pointer-events-none absolute -right-1 -bottom-4 z-10 size-8 fill-white md:right-3 md:-bottom-2.5" strokeWidth={1.8} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div aria-live={play === "off" ? "polite" : "off"} className="relative mt-5 md:mt-0">
            {/* มือถือ: หัวลูกศรชี้กลับไปที่ปุ่มที่เปิดอยู่ */}
            <span
              aria-hidden
              className="absolute -top-1.5 size-4 -translate-x-1/2 rotate-45 rounded-[3px] bg-white transition-[left] duration-300 md:hidden"
              style={{ left: `${((step * 2 + 1) / 6) * 100}%` }}
            />
            <div className="relative grid h-36 place-items-center overflow-hidden rounded-[1.25rem] bg-white px-3 md:h-60 md:px-8">
              <div key={`${s.key}-${step}`} className="pick-view tick-in is-seen w-full">
                {steps[step].view}
              </div>
            </div>
            <p className="pt-3 text-center text-base font-semibold md:pt-4 md:text-xl">
              <Phrases text={steps[step].say} />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

type TileLook = "free" | "taken" | "late";
const TILE: Record<TileLook, string> = { free: "bg-ok text-white", taken: "bg-line text-ink/80", late: "bg-bad text-white" };

/** ผังย่อ 4 ช่อง เขียนสถานะไว้ในช่อง จึงไม่ต้องมีคำอธิบายสี */
function Tiles({ codes, states, taken }: { codes: string[]; states: TileLook[]; taken: string }) {
  const word: Record<TileLook, string> = { free: "ว่าง", taken, late: "ค้างจ่าย" };
  return (
    <div className="grid grid-cols-4 gap-2 md:gap-3">
      {codes.map((code, i) => (
        <span key={code} className={clsx("grid h-19 content-center justify-items-center rounded-xl text-xs font-medium whitespace-nowrap md:h-24 md:text-sm", TILE[states[i]])}>
          <b className="tabular text-lg leading-tight md:text-2xl">{code}</b>
          {word[states[i]]}
        </span>
      ))}
    </div>
  );
}

function Amount({ label, value, paid }: { label: string; value: string; paid?: boolean }) {
  return (
    <div className="grid justify-items-center">
      <span className="text-[15px] text-ink/65 md:text-lg">{label}</span>
      <span className="relative">
        <b className={clsx("tabular text-[2.6rem] leading-tight tracking-tight md:text-6xl", paid && "text-ok")}>{value}</b>
        <Tick i={0} className="absolute top-1/2 left-full ml-2 -mt-3.5 size-7 md:ml-3 md:size-9 md:-mt-4.5" />
      </span>
    </div>
  );
}

function Checklist({ lines }: { lines: string[] }) {
  return (
    <div className="mx-auto grid w-fit gap-3 md:gap-5">
      {lines.map((line, i) => (
        <p key={line} className="flex items-center gap-2.5 text-[17px] font-semibold md:text-2xl">
          <Tick i={i} className="size-6 md:size-8" />
          {line}
        </p>
      ))}
    </div>
  );
}

/** ปฏิทินจอง 5 วัน (ศ–อ) · ชิ้นที่ 2 ว่าง ศ–ส ตรงกับประโยคใต้ภาพ */
function Calendar({ items }: { items: [string, string] }) {
  const line = "grid grid-cols-[4.75rem_repeat(5,minmax(0,1fr))] items-center md:grid-cols-[7rem_repeat(5,minmax(0,1fr))]";
  const bar = "row-start-1 grid h-7 place-items-center rounded-lg text-xs font-semibold text-white md:h-10 md:text-base";
  return (
    <div className="grid gap-2 md:gap-3">
      <p className={clsx(line, "text-center text-[13px] text-ink/65 md:text-base")}>
        <span />
        {["ศ", "ส", "อา", "จ", "อ"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </p>
      <p className={line}>
        <b className="truncate text-sm md:text-lg">{items[0]}</b>
        <span className={clsx(bar, "col-span-3 col-start-2 bg-ink")}>มีคนเช่า</span>
      </p>
      <p className={line}>
        <b className="truncate text-sm md:text-lg">{items[1]}</b>
        <span className={clsx(bar, "col-span-3 col-start-4 bg-info")}>จองแล้ว</span>
      </p>
    </div>
  );
}

/** ติ๊กถูกเด้งขึ้นทีละอัน (.tick-in ใน globals.css) */
function Tick({ i, className }: { i: number; className?: string }) {
  return (
    <span className={clsx("tick grid shrink-0 place-items-center rounded-full bg-ok text-white", className)} style={{ "--i": i } as CSSProperties}>
      <Check className="size-3/5" strokeWidth={4} />
    </span>
  );
}
