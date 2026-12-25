"use client";

import clsx from "clsx";
import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Category } from "@/lib/categories";
import { Phrases } from "./phrases";
import type { ArtKey } from "./rental-art";

/**
 * "ให้เช่าอะไร ก็ดูแลได้ครบ": เลือกสิ่งที่ให้เช่า แล้วดูงาน 3 ขั้น ทีละขั้นในการ์ดใบเดียว
 * หน้าตา "ตัวหนังสือนำ" (เจ้าของเลือก 25 ธ.ค. 2569 เพราะไอคอนเยอะไป): ไม่มีไอคอน มีแค่ตัวหนังสือ รูปจริงใบเล็ก และสีดำ-เหลือง
 * มี 3 แบบตามวิธีเช่าจริงในแอป
 * - month: สถานที่รายเดือน = ดูว่าง → ออกบิล → รับเงิน
 * - daily: แผงตลาด = ดูว่าง → เดินเก็บ → ยอดวันนี้
 * - booking: สิ่งของและอื่นๆ = ดูว่าง → ส่งของ → รับคืน
 * เลื่อนมาเห็นแล้วเล่นเอง: ครบ 3 ขั้นไปหมวดถัดไป วนไปเรื่อยๆ จนกว่าผู้ใช้จะกดหรือปัด (ดู Play) · ข้อมูลทั้งหมดสมมติ
 */
type Month = { flow: "month"; unit: string; codes: string[]; bill: number };
type Daily = { flow: "daily"; codes: string[]; rent: number; stalls: number };
type Booking = { flow: "booking"; items: [string, string]; doc: string; deposit: number; fine: number };
/** photo = รูปจริงใน public/rentals (ไม่มีรูป = แสดงแค่ชื่อ) */
type Sample = { key: Category; label: string; photo?: ArtKey } & (Month | Daily | Booking);

const ID_CARD = "บัตรประชาชน";
/** 11 หมวด ครบทุกหมวดในแอป */
const SAMPLES: Sample[] = [
  { key: "dorm", label: "หอพัก", photo: "dorm", flow: "month", unit: "ห้อง", codes: ["101", "102", "103", "104"], bill: 4140 },
  { key: "office", label: "ออฟฟิศ", photo: "meeting", flow: "month", unit: "ห้อง", codes: ["F1", "F2", "F3", "F4"], bill: 9250 },
  { key: "storage", label: "ห้องเก็บของ", photo: "storage", flow: "month", unit: "ห้อง", codes: ["S01", "S02", "S03", "S04"], bill: 1720 },
  { key: "parking", label: "ที่จอดรถ", photo: "parking", flow: "month", unit: "ช่อง", codes: ["P01", "P02", "P03", "P04"], bill: 1040 },
  { key: "market", label: "แผงตลาด", photo: "stall", flow: "daily", codes: ["A1", "A2", "A3", "A4"], rent: 250, stalls: 6 },
  { key: "other", label: "พื้นที่อื่นๆ", photo: "warehouse", flow: "month", unit: "พื้นที่", codes: ["Z1", "Z2", "Z3", "Z4"], bill: 3200 },
  { key: "vehicle", label: "รถเช่า", photo: "car", flow: "booking", items: ["Yaris", "City"], doc: "ใบขับขี่", deposit: 5000, fine: 500 },
  { key: "clothing", label: "ชุด", photo: "dress", flow: "booking", items: ["ราตรีแดง", "สูทดำ"], doc: ID_CARD, deposit: 2000, fine: 200 },
  { key: "jewelry", label: "เครื่องประดับ", flow: "booking", items: ["แหวน", "สร้อย"], doc: ID_CARD, deposit: 10000, fine: 500 },
  { key: "equipment", label: "อุปกรณ์", photo: "camera", flow: "booking", items: ["เต็นท์", "กล้อง A7"], doc: ID_CARD, deposit: 3000, fine: 300 },
  { key: "misc", label: "อื่นๆ", photo: "table", flow: "booking", items: ["ตู้ถ่ายรูป", "มาสคอต"], doc: ID_CARD, deposit: 3000, fine: 300 },
];

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

/**
 * การเล่นเอง: tour = ไล่ทุกหมวดวนไป (ผู้ใช้ยังไม่ได้กด) · stay = ผู้ใช้เลือกหมวดแล้ว เล่น 3 ขั้นของหมวดนั้นรอบเดียว · off = หยุด (ผู้ใช้กดปุ่มขั้น หรือครบรอบ)
 */
type Play = "tour" | "stay" | "off";

/** งาน 1 ขั้น: ปุ่ม (name) · ภาพ (view) · ประโยคใต้ภาพ (say) */
type Step = { name: string; view: ReactNode; say: string };

function stepsOf(s: Sample): [Step, Step, Step] {
  if (s.flow === "month")
    return [
      { name: "ดูว่าง", view: <Tiles codes={s.codes} states={["taken", "free", "taken", "late"]} taken="มีผู้เช่า" />, say: `${s.unit} ${s.codes[1]} ว่างอยู่` },
      { name: "ออกบิล", view: <Amount label={`บิล${s.unit} ${s.codes[0]}`} value={baht(s.bill)} />, say: `ออกให้ทุก${s.unit} ในครั้งเดียว` },
      { name: "รับเงิน", view: <Amount label="รับผ่าน QR พร้อมเพย์" value={baht(s.bill)} done="จ่ายแล้ว" />, say: "รับแล้ว ได้ใบเสร็จทันที" },
    ];
  if (s.flow === "daily")
    return [
      { name: "ดูว่าง", view: <Tiles codes={s.codes} states={["taken", "taken", "free", "taken"]} taken="มีคนขาย" />, say: `แผง ${s.codes[2]} ว่างอยู่` },
      { name: "เดินเก็บ", view: <Amount label={`แผง ${s.codes[0]}`} value={baht(s.rent)} done="เก็บแล้ว" />, say: "แตะทีละแผง เก็บครบไม่ตก" },
      { name: "ยอดวันนี้", view: <Amount label={`เก็บได้ ${s.stalls} แผง`} value={baht(s.stalls * s.rent)} />, say: "จบวัน รู้ยอดเลย" },
    ];
  return [
    { name: "ดูว่าง", view: <Calendar items={s.items} />, say: `${s.items[1]} ว่างถึงวันเสาร์` },
    { name: "ส่งของ", view: <Checklist lines={[`ถ่ายรูป${s.doc}แล้ว`, `รับประกัน ${baht(s.deposit)} แล้ว`]} />, say: "เช็กครบก่อนส่งทุกครั้ง" },
    { name: "รับคืน", view: <Amount label="คืนประกันให้ลูกค้า" value={baht(s.deposit - s.fine)} />, say: `คืนช้า 1 วัน หักให้เอง ${baht(s.fine)}` },
  ];
}

export function RentalPicker() {
  const [picked, setPicked] = useState<Category>("dorm");
  const [step, setStep] = useState(0);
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
      <div className="mx-auto max-w-5xl px-5 pt-16 pb-28 sm:pt-24 sm:pb-36">
        <h2 id="how-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
          <Phrases text="ให้เช่าอะไร ก็ดูแลได้ครบ" />
        </h2>
        <p className="mt-2 text-base text-ink/65 sm:text-lg">เลือกสิ่งที่คุณให้เช่า</p>

        {/* มือถือ: แถวเดียวปัดข้างได้ · จอกว้าง: เห็นครบ 11 หมวด */}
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
          className="no-scrollbar relative -mx-5 mt-6 flex gap-5.5 overflow-x-auto px-5 pb-1 md:mx-0 md:mt-8 md:flex-wrap md:gap-x-6 md:gap-y-1 md:overflow-visible md:px-0"
        >
          {SAMPLES.map(({ key, label }, i) => {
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
                  "relative min-h-11 shrink-0 pt-1 pb-2.5 text-[19px] leading-snug font-semibold whitespace-nowrap transition-colors",
                  "after:absolute after:inset-x-0 after:bottom-0.5 after:h-[5px] after:origin-left after:rounded-full after:bg-brand after:transition-transform after:duration-300",
                  on ? "text-ink" : "text-ink/60 after:scale-x-0 hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div
          ref={card}
          className="mt-4 rounded-[1.625rem] bg-canvas p-5 md:mt-6 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:items-center md:gap-x-8 md:p-7 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-x-12 lg:p-9"
        >
          <div>
            <div key={s.key} className="pick-view flex min-h-15 items-center gap-3.5 md:min-h-18">
              {s.photo && (
                <Image
                  src={`/rentals/${s.photo}.webp`}
                  alt=""
                  width={72}
                  height={72}
                  unoptimized
                  className="size-15 shrink-0 rounded-2xl object-cover md:size-18"
                />
              )}
              <div>
                <h3 className="text-[21px] leading-snug font-bold md:text-2xl">{s.label}</h3>
                <p className="text-sm text-ink/65">แตะดูทีละขั้น</p>
              </div>
            </div>

            {/* แถบ 3 ปุ่มในกรอบขาว: ขั้นที่เปิดอยู่ = ดำ มีเส้นเหลืองวิ่งบอกเวลา */}
            <div role="group" aria-label={`ขั้นตอนของ${s.label}`} className="mt-4 grid grid-cols-3 gap-0.5 rounded-2xl bg-white p-1 md:mt-5">
              {steps.map((x, i) => {
                const on = i === step;
                return (
                  <button
                    key={x.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => open(i)}
                    className={clsx(
                      "relative min-h-11.5 min-w-0 rounded-[13px] text-[15px] font-semibold whitespace-nowrap transition-colors",
                      on ? "bg-ink text-white" : "text-ink hover:bg-canvas",
                    )}
                  >
                    {x.name}
                    {on && play !== "off" && (
                      <span aria-hidden className="pick-timer absolute inset-x-3.5 bottom-[5px] h-[3px] overflow-hidden rounded-full">
                        <i
                          key={`${s.key}-${i}`}
                          onAnimationEnd={next}
                          className="block h-full rounded-full bg-brand"
                          style={{ animationPlayState: visible ? "running" : "paused" }}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div aria-live={play === "off" ? "polite" : "off"} className="overflow-hidden">
            <div key={`${s.key}-${step}`} className="pick-view grid h-38 items-center md:h-48">
              {steps[step].view}
            </div>
            <p className="text-center font-semibold md:text-lg">
              <Phrases text={steps[step].say} />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

type TileLook = "free" | "taken" | "late";
const TILE: Record<TileLook, string> = { free: "bg-brand text-ink", taken: "bg-line text-ink/80", late: "bg-ink text-white" };

/** ผังย่อ 4 ช่อง เขียนสถานะไว้ในช่อง จึงไม่ต้องมีคำอธิบายสี */
function Tiles({ codes, states, taken }: { codes: string[]; states: TileLook[]; taken: string }) {
  const word: Record<TileLook, string> = { free: "ว่าง", taken, late: "ค้างจ่าย" };
  return (
    <div className="grid grid-cols-4 gap-2 md:gap-3">
      {codes.map((code, i) => (
        <span key={code} className={clsx("grid h-19.5 content-center justify-items-center rounded-[14px] text-xs whitespace-nowrap md:h-26 md:text-sm", TILE[states[i]])}>
          <b className="tabular text-lg leading-tight md:text-2xl">{code}</b>
          {word[states[i]]}
        </span>
      ))}
    </div>
  );
}

function Amount({ label, value, done }: { label: string; value: string; done?: string }) {
  return (
    <div className="grid justify-items-center">
      <span className="text-[15px] text-ink/65 md:text-lg">{label}</span>
      <b className="tabular text-[2.75rem] leading-tight tracking-tight md:text-6xl">{value}</b>
      {done && <span className="mt-1 rounded-full bg-ok px-3 py-0.5 text-[13px] font-semibold text-white">{done}</span>}
    </div>
  );
}

function Checklist({ lines }: { lines: string[] }) {
  return (
    <div className="mx-auto w-fit divide-y divide-ink/15">
      {lines.map((line) => (
        <p key={line} className="py-2.5 text-[17px] font-semibold md:py-3.5 md:text-2xl">
          {line}
        </p>
      ))}
    </div>
  );
}

/** ปฏิทินจอง 5 วัน (ศ–อ) · ชิ้นที่ 2 ว่าง ศ–ส ตรงกับประโยคใต้ภาพ */
function Calendar({ items }: { items: [string, string] }) {
  const line = "grid grid-cols-[4.5rem_repeat(5,minmax(0,1fr))] items-center md:grid-cols-[6.5rem_repeat(5,minmax(0,1fr))]";
  const bar = "row-start-1 grid h-7.5 place-items-center rounded-[9px] text-xs font-semibold md:h-10 md:text-base";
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
        <span className={clsx(bar, "col-span-3 col-start-2 bg-ink text-white")}>มีคนเช่า</span>
      </p>
      <p className={line}>
        <b className="truncate text-sm md:text-lg">{items[1]}</b>
        <span className={clsx(bar, "col-span-2 col-start-2 bg-brand text-ink")}>ว่าง</span>
        <span className={clsx(bar, "col-span-3 col-start-4 ml-1 bg-ink text-white")}>จองแล้ว</span>
      </p>
    </div>
  );
}
