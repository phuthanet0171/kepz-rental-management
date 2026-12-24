"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { CATEGORY_ICON, KIND_TINT } from "@/components/category-icon";
import { TILE_CLASS, type TileState } from "@/components/floor-plan/shared";
import { type Category, kindOf } from "@/lib/categories";
import { Phrases } from "./phrases";

/**
 * "ให้เช่าอะไร ก็ดูแลได้ครบ": แตะสิ่งที่ให้เช่า ภาพงาน 3 อย่างเปลี่ยนตามหมวด (เจ้าของเลือก 25 ธ.ค. 2569)
 * มี 3 แบบตามวิธีเช่าจริงในแอป
 * - month: สถานที่รายเดือน = ผัง → ออกบิล → รับเงิน
 * - daily: แผงตลาด = ผัง → เดินเก็บรายวัน → ยอดวันนี้
 * - booking: สิ่งของและอื่นๆ = ปฏิทินจอง → ส่งของ (บัตร + ประกัน) → รับคืน (ค่าปรับ)
 * ข้อมูลทั้งหมดสมมติ · ยอดรวมคำนวณจากตัวเลขในตาราง ตัวเลขจึงตรงกันเสมอ
 */
type Month = { flow: "month"; unit: string; codes: string[]; rent: number; extra: [string, number] };
type Daily = { flow: "daily"; codes: string[]; rent: number };
type Booking = { flow: "booking"; items: [string, string, string]; who: string; doc: string; deposit: number; fine: number };
type Sample = { key: Category; label: string } & (Month | Daily | Booking);

const ID_CARD = "บัตรประชาชน";
/** 10 หมวด (แถวละ 5) · ไม่มี "พื้นที่อื่นๆ" เพราะครบแถวพอดี และคล้ายหมวดสถานที่อื่น */
const SAMPLES: Sample[] = [
  { key: "dorm", label: "หอพัก", flow: "month", unit: "ห้อง", codes: ["101", "102", "103", "104", "201", "202", "203", "204"], rent: 3500, extra: ["ค่าน้ำไฟ", 640] },
  { key: "office", label: "ออฟฟิศ", flow: "month", unit: "ห้อง", codes: ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"], rent: 8000, extra: ["ค่าน้ำไฟ", 1250] },
  { key: "storage", label: "ห้องเก็บของ", flow: "month", unit: "ห้อง", codes: ["S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08"], rent: 1600, extra: ["ค่าไฟ", 120] },
  { key: "parking", label: "ที่จอดรถ", flow: "month", unit: "ช่อง", codes: ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08"], rent: 990, extra: ["ค่าบัตรผ่าน", 50] },
  { key: "market", label: "แผงตลาด", flow: "daily", codes: ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"], rent: 250 },
  { key: "vehicle", label: "รถเช่า", flow: "booking", items: ["Yaris", "City", "Click 125"], who: "คุณเมย์", doc: "ใบขับขี่", deposit: 5000, fine: 500 },
  { key: "clothing", label: "ชุด", flow: "booking", items: ["ราตรีแดง M", "สูทดำ L", "ไทยจักรี S"], who: "คุณแพร", doc: ID_CARD, deposit: 2000, fine: 200 },
  { key: "jewelry", label: "เครื่องประดับ", flow: "booking", items: ["แหวน R-02", "สร้อย N-01", "มงกุฎ C-05"], who: "คุณฝน", doc: ID_CARD, deposit: 10000, fine: 500 },
  { key: "equipment", label: "อุปกรณ์", flow: "booking", items: ["เต็นท์ 3×3", "โต๊ะจัดเลี้ยง", "กล้อง A7 IV"], who: "คุณบอล", doc: ID_CARD, deposit: 3000, fine: 300 },
  { key: "misc", label: "อื่นๆ", flow: "booking", items: ["ตู้ถ่ายรูป", "ตู้คีบตุ๊กตา", "มาสคอตหมี"], who: "คุณเจน", doc: ID_CARD, deposit: 3000, fine: 300 },
];

const SUMMARY: Record<Sample["flow"], string> = {
  month: "ดูว่าง ออกบิล รับเงิน ครบทุกเดือน",
  daily: "ค่าที่รายวัน เก็บครบ ไม่ตกแผง",
  booking: "รับจอง ส่งของ รับคืน ไม่มีจองชนกัน",
};

const num = (n: number) => n.toLocaleString("en-US");

export function RentalPicker() {
  const [picked, setPicked] = useState<Category>("dorm");
  const s = SAMPLES.find((x) => x.key === picked)!;
  const Icon = CATEGORY_ICON[s.key];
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
        <p className="mt-2 text-base text-ink/65 sm:text-lg">
          <Phrases text="แตะสิ่งที่คุณให้เช่า แล้วดูว่า Kepz ช่วยอะไร" />
        </p>

        <div role="group" aria-label="เลือกสิ่งที่ให้เช่า" className="mt-6 grid grid-cols-5 gap-x-1 gap-y-3 md:mt-9 md:grid-cols-10">
          {SAMPLES.map(({ key, label }) => {
            const Toon = CATEGORY_ICON[key];
            const on = key === picked;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(key)}
                className={clsx(
                  "flex min-w-0 flex-col items-center gap-2 rounded-2xl py-1 text-[11px] leading-tight font-semibold min-[360px]:text-xs lg:text-sm",
                  on ? "text-ink" : "text-ink/65 hover:text-ink",
                )}
              >
                <span
                  className={clsx(
                    "grid size-[3.25rem] place-items-center rounded-[1.1rem] transition duration-300 ease-[cubic-bezier(0.3,1.7,0.5,1)] md:size-15 lg:size-[4.25rem]",
                    KIND_TINT[kindOf(key)],
                    on && "-translate-y-1 scale-[1.06] ring-[3px] ring-ink",
                  )}
                >
                  <Toon className="size-9 md:size-11 lg:size-12" />
                </span>
                {label}
              </button>
            );
          })}
        </div>

        <div aria-live="polite" className={clsx("mt-5 rounded-[1.75rem] px-3.5 pt-4 pb-3.5 transition-colors duration-300 md:mt-7 md:p-6 lg:p-7", KIND_TINT[kindOf(s.key)])}>
          <div className="flex items-center gap-3 px-1.5 pb-3.5 md:gap-4 md:pb-5">
            <span key={s.key} className="toon-enter size-14 shrink-0 md:size-20">
              <Icon className="size-full" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg leading-snug font-bold md:text-2xl">{s.label}</h3>
              <p className="text-sm text-ink/65 md:text-base">
                <Phrases text={SUMMARY[s.flow]} />
              </p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            {s.flow === "month" && <MonthCards key={s.key} s={s} />}
            {s.flow === "daily" && <DailyCards key={s.key} s={s} />}
            {s.flow === "booking" && <BookingCards key={s.key} s={s} />}
          </div>
        </div>
      </div>
    </section>
  );
}

/** สถานะของ 8 ช่องในผัง · จำนวนห้องและแผงในการ์ดถัดไปนับจากชุดนี้ เลขจึงตรงกับผังเสมอ */
const MONTH_STATES: TileState[] = ["occupied", "available", "occupied", "expiring", "overdue", "occupied", "available", "occupied"];
const DAILY_STATES: TileState[] = ["occupied", "occupied", "available", "occupied", "occupied", "available", "occupied", "occupied"];

function MonthCards({ s }: { s: Month }) {
  const total = s.rent + s.extra[1];
  const rented = s.codes.filter((_, i) => MONTH_STATES[i] !== "available");
  return (
    <>
      <Card title={`${s.unit}ไหนว่าง เห็นจากผัง`}>
        <Plan
          codes={s.codes}
          states={MONTH_STATES}
          legend={[
            ["available", "ว่าง"],
            ["occupied", "มีผู้เช่า"],
            ["expiring", "ใกล้หมดสัญญา"],
            ["overdue", "ค้างจ่าย"],
          ]}
        />
      </Card>
      <Card title={`ออกบิลทุก${s.unit} ในครั้งเดียว`} say={`ออกบิลให้ครบทั้ง ${rented.length} ${s.unit}ที่มีผู้เช่า`}>
        <TickIn>
          <div className="grid grid-cols-3 gap-x-2 gap-y-2.5 pt-1.5 pr-1.5">
            {rented.map((code, i) => (
              <span
                key={code}
                className="relative grid justify-items-center rounded-t-[10px] rounded-b-[3px] border-2 border-ink bg-[#fffdf4] px-0.5 pt-1.5 pb-2 leading-tight [border-bottom-style:dashed]"
              >
                <b className="tabular">{code}</b>
                <span className="tabular text-xs text-ink/65">฿{num(total)}</span>
                <Tick i={i} className="absolute -top-2 -right-2" />
              </span>
            ))}
          </div>
        </TickIn>
      </Card>
      <Card title="รับเงิน ได้ใบเสร็จทันที" done="รับเงินแล้ว ออกใบเสร็จให้">
        <Row label={`ค่าเช่า${s.unit} ${rented[0]}`} value={num(s.rent)} />
        <Row label={s.extra[0]} value={num(s.extra[1])} />
        <Row label="รับผ่าน QR พร้อมเพย์" value={`฿${num(total)}`} sum />
      </Card>
    </>
  );
}

function DailyCards({ s }: { s: Daily }) {
  const taken = DAILY_STATES.filter((x) => x === "occupied").length;
  const paid = [
    ["A1", "ร้านป้าแดง"],
    ["A2", "ร้านน้ำปั่น"],
    ["A4", "ลูกชิ้นลุงชัย"],
  ];
  return (
    <>
      <Card title="แผงไหนว่าง เห็นจากผัง">
        <Plan
          codes={s.codes}
          states={DAILY_STATES}
          legend={[
            ["available", "ว่าง"],
            ["occupied", "มีคนขาย"],
          ]}
        />
      </Card>
      <Card title="เดินเก็บ แตะทีละแผง" say={`เก็บแล้ว ${paid.length} จาก ${taken} แผง`}>
        <TickIn>
          {paid.map(([code, who], i) => (
            <p key={code} className="flex items-center gap-2.5 py-1.5 text-sm font-medium">
              <b className="tabular rounded-md bg-canvas px-2 py-0.5 text-xs">{code}</b>
              {who}
              <b className="tabular ml-auto">฿{num(s.rent)}</b>
              <Tick i={i} />
            </p>
          ))}
        </TickIn>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-ok" style={{ width: `${(paid.length / taken) * 100}%` }} />
        </div>
      </Card>
      <Card title="จบวัน รู้ยอดเลย" done="มีใบเสร็จรายวันให้ทุกแผง">
        <Row label="เก็บแล้ว" value={`${taken} แผง`} />
        <Row label="ว่าง" value={`${DAILY_STATES.length - taken} แผง`} />
        <Row label="ยอดวันนี้" value={`฿${num(taken * s.rent)}`} sum />
      </Card>
    </>
  );
}

/** แถบในปฏิทิน (คอลัมน์วันที่ 1–7) สีเดียวกับตารางจองในแอป */
const BARS: { from: number; to: number; label: string; cls: string }[][] = [
  [{ from: 1, to: 3, label: "กำลังเช่า", cls: "bg-ink" }],
  [{ from: 3, to: 6, label: "จองไว้", cls: "bg-info" }],
  [
    { from: 1, to: 1, label: "ช้า", cls: "bg-bad" },
    { from: 5, to: 7, label: "จองไว้", cls: "bg-info" },
  ],
];

function BookingCards({ s }: { s: Booking }) {
  const line = "grid grid-cols-[5.25rem_repeat(7,minmax(0,1fr))] items-center md:grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] lg:grid-cols-[5.25rem_repeat(7,minmax(0,1fr))]";
  return (
    <>
      <Card title="วันไหนว่าง ดูจากปฏิทิน">
        <div className={clsx(line, "tabular h-6 text-center text-xs text-ink/60")}>
          <span />
          {[26, 27, 28, 29, 30, 31, 1].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        {s.items.map((name, i) => (
          <div key={name} className={clsx(line, "h-9 border-t border-line")}>
            <b className="truncate text-xs">{name}</b>
            {BARS[i].map((b) => (
              <span
                key={b.from}
                className={clsx("mx-px row-start-1 grid h-[1.4rem] place-items-center rounded-md text-[11px] font-semibold whitespace-nowrap text-white", b.cls)}
                style={{ gridColumn: `${b.from + 1} / ${b.to + 2}` }}
              >
                {b.label}
              </span>
            ))}
          </div>
        ))}
      </Card>
      <Card title="ก่อนส่งของ เช็กให้ครบ" say="ครบทุกอย่าง ส่งของเรียบร้อย">
        <TickIn>
          {[
            [`ถ่ายรูป${s.doc}`, ""],
            ["รับเงินประกัน", `฿${num(s.deposit)}`],
            [`ส่ง ${s.items[0]} ให้${s.who}`, ""],
          ].map(([what, amount], i) => (
            <p key={what} className="flex items-center gap-2.5 py-2 text-sm font-medium">
              <Tick i={i} />
              {what}
              {amount && <b className="tabular ml-auto">{amount}</b>}
            </p>
          ))}
        </TickIn>
      </Card>
      <Card title="คืนช้า คิดค่าปรับให้เอง" done="รับของคืนแล้ว">
        <Row label="เงินประกัน" value={`฿${num(s.deposit)}`} />
        <Row label="คืนช้า 1 วัน" value={`− ฿${num(s.fine)}`} />
        <Row label="คืนให้ลูกค้า" value={`฿${num(s.deposit - s.fine)}`} sum />
      </Card>
    </>
  );
}

/** การ์ดงาน 1 อย่าง · say = ประโยคสรุปผล · done = แถบเขียวบอกผล · ไม่มีปุ่มจำลอง เพราะคนนึกว่ากดได้ */
function Card({ title, say, done, children }: { title: string; say?: string; done?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-[1.25rem] bg-white p-4 md:min-h-72 lg:p-5">
      <h4 className="mb-2.5 text-[17px] leading-snug font-bold">
        <Phrases text={title} />
      </h4>
      <div className={clsx((say || done) && "mb-3")}>{children}</div>
      {say && (
        <p className="mt-auto text-sm font-semibold text-ok">
          <Phrases text={say} />
        </p>
      )}
      {done && (
        <p className="mt-auto flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-semibold text-ok">
          <Check className="size-4 shrink-0" strokeWidth={3} /> {done}
        </p>
      )}
    </div>
  );
}

/** ติ๊กถูกข้างในขึ้นทีละอันเมื่อเลื่อนมาเห็น (.tick-in ใน globals.css) · เปลี่ยนหมวดแล้วเล่นใหม่เพราะ key ของการ์ดเปลี่ยน */
function TickIn({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.6 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className={clsx("tick-in", seen && "is-seen")}>
      {children}
    </div>
  );
}

function Tick({ i, className }: { i: number; className?: string }) {
  return (
    <span className={clsx("tick grid size-5 shrink-0 place-items-center rounded-full bg-ok text-white", className)} style={{ "--i": i } as CSSProperties}>
      <Check className="size-3" strokeWidth={4} />
    </span>
  );
}

function Row({ label, value, sum }: { label: string; value: string; sum?: boolean }) {
  return (
    <p className={clsx("flex items-baseline justify-between gap-3 border-b border-line py-[7px] last:border-0", sum ? "text-base" : "text-sm")}>
      <span className={sum ? "font-semibold" : "text-ink/65"}>{label}</span>
      <b className="tabular whitespace-nowrap">{value}</b>
    </p>
  );
}

/** ผัง 8 ช่อง สีเดียวกับผังจริง · มีผู้เช่า = เส้นแดงทแยง รองพื้นหลังรหัสไว้ เส้นจึงไม่ทับตัวเลข */
function Plan({ codes, states, legend }: { codes: string[]; states: TileState[]; legend: [TileState, string][] }) {
  return (
    <>
      <div className="grid grid-cols-4 gap-1.5">
        {codes.map((code, i) => (
          <span key={code} className={clsx("grid h-12 place-items-center rounded-lg border-2 text-sm leading-none font-bold", TILE_CLASS[states[i]])}>
            <span className={clsx("tabular px-0.5 py-0.5", states[i] === "occupied" && "rounded bg-ok-soft")}>{code}</span>
          </span>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/65">
        {legend.map(([state, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <i className={clsx("size-3 rounded-sm border-2", TILE_CLASS[state])} />
            {label}
          </span>
        ))}
      </p>
    </>
  );
}
