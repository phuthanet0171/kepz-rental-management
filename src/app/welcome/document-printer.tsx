"use client";

import clsx from "clsx";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ArtIcon, type ArtName } from "@/components/art-icon";
import { Phrases } from "./phrases";

/** เอกสาร 4 ใบ เรียงตามลำดับที่ใช้จริง · เรื่องเดียวกันทั้งชุด (คุณเมย์ ห้อง 204) ตัวเลขในแต่ละใบจึงต่อกัน */
const DOCS: { icon: ArtName; name: string; about: string; paper: ReactNode }[] = [
  { icon: "quote", name: "ใบเสนอราคา", about: "ใส่ค่าเช่ากับเงินประกัน ยอดรวมคิดให้เอง", paper: <Quotation /> },
  { icon: "contract", name: "สัญญาเช่า", about: "ชื่อ ห้อง ราคา และวันที่ ลงในสัญญาให้ครบ", paper: <Contract /> },
  { icon: "bill", name: "ใบวางบิล", about: "มี QR ตามยอด ผู้เช่าสแกนจ่ายได้เลย", paper: <Bill /> },
  { icon: "slip", name: "ใบเสร็จ", about: "กดรับเงิน แล้วเปิดใบเสร็จส่งต่อได้ทันที", paper: <Receipt /> },
];

/** แต่ละใบค้างให้อ่านนานเท่านี้ (รวมเวลาพิมพ์) ก่อนพิมพ์ใบถัดไป */
const EACH_MS = 5200;

/**
 * เอกสารที่ Kepz ออกให้ (เจ้าของเลือกแบบ "เครื่องพิมพ์" พื้นดำ 25 ธ.ค. 2569)
 * - พิมพ์ออกมาทีละใบเองเฉพาะตอนที่เลื่อนมาเห็น · แตะเลือกใบไหน = พิมพ์ใบนั้นแล้วหยุดวน
 * - ปิดภาพเคลื่อนไหวในเครื่อง = ไม่วนเอง แตะแล้วเปลี่ยนใบทันที
 * การขยับอยู่ใน src/app/document-printer.css
 */
export function DocumentPrinter() {
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [auto, setAuto] = useState(true);
  // round เปลี่ยนทุกครั้งที่พิมพ์ ใช้เป็น key ให้ภาพเคลื่อนไหวเริ่มใหม่
  const [{ now, before, round }, setPrint] = useState<{ now: number; before: number | null; round: number }>({ now: 0, before: null, round: 0 });
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (e.isIntersecting) setStarted(true);
      },
      { threshold: 0.35 },
    );
    io.observe(stage.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setPrint((p) => ({ now: (p.now + 1) % DOCS.length, before: p.now, round: p.round + 1 })), EACH_MS);
    return () => clearTimeout(t);
  }, [visible, auto, round]);

  function pick(i: number) {
    setAuto(false);
    if (i !== now) setPrint({ now: i, before: now, round: round + 1 });
  }

  return (
    <section
      id="documents"
      aria-labelledby="documents-title"
      className="relative z-20 -mt-8 scroll-mt-10 overflow-hidden rounded-t-[2rem] bg-carbon text-white sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-28 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-center md:gap-x-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-20">
        <div>
          <h2 id="documents-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight md:text-4xl lg:text-[2.75rem]">
            <Phrases text="ไม่ต้องพิมพ์เอกสารเอง" />
          </h2>
          <p className="mt-2 text-base text-white/70 sm:text-lg">
            <Phrases text="กรอกไม่กี่ช่อง ได้เอกสารพร้อมส่ง" />
          </p>

          {/* มือถือ: ไอคอน 4 ช่องเหนือเครื่องพิมพ์ แตะแล้วเห็นกระดาษเปลี่ยนในจอเดียวกัน · จอกว้าง: รายการพร้อมคำอธิบายข้างเครื่องพิมพ์ */}
          <div role="group" aria-label="เลือกดูเอกสาร" className="mt-6 grid grid-cols-4 gap-x-1 md:mt-8 md:-ml-3 md:grid-cols-1 md:gap-1.5">
            {DOCS.map((d, i) => {
              const on = i === now;
              return (
                <button
                  key={d.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(i)}
                  className={clsx(
                    "group flex min-w-0 flex-col items-center gap-2 rounded-2xl py-1 transition-colors focus-visible:outline-brand md:flex-row md:gap-4 md:p-3 md:text-left",
                    on ? "md:bg-white/12" : "md:hover:bg-white/6",
                  )}
                >
                  <span
                    className={clsx(
                      "grid size-14 shrink-0 place-items-center rounded-[1.1rem] transition duration-300 ease-[cubic-bezier(0.3,1.7,0.5,1)]",
                      on ? "-translate-y-1 scale-[1.06] bg-brand md:translate-y-0" : "bg-white",
                    )}
                  >
                    <ArtIcon name={d.icon} className="size-9" />
                  </span>
                  <span className="min-w-0">
                    <b className={clsx("block text-[11px] leading-tight min-[360px]:text-xs md:text-lg md:leading-snug md:text-white", on ? "text-white" : "font-semibold text-white/70")}>
                      {d.name}
                    </b>
                    <span className="hidden text-[15px] leading-snug text-white/65 md:block">
                      <Phrases text={d.about} />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 min-h-10 text-center text-sm leading-snug text-white/80 min-[360px]:min-h-5 md:hidden">
            <Phrases text={DOCS[now].about} />
          </p>
        </div>

        {/* กว้าง 320 คงที่ จัดกลางจอเอง: จอ 320 ชิดขอบพอดี กระดาษจึงไม่ล้นช่องของเครื่องพิมพ์ */}
        <div ref={stage} aria-hidden className={clsx("doc-stage relative left-1/2 mt-4 h-[472px] w-80 -translate-x-1/2 md:left-0 md:mt-0 md:translate-x-0 lg:h-[590px] lg:w-[400px]", started && "is-on")}>
          <Printer key={`printer${round}`} />
          <div className="absolute inset-x-0 top-[99px] bottom-0 overflow-hidden lg:top-[123px]">
            {before !== null && (
              <Paper key={`out${round}`} className="doc-drop">
                {DOCS[before].paper}
              </Paper>
            )}
            <Paper key={`in${round}`} className={round ? "doc-print doc-print-next" : "doc-print"}>
              {DOCS[now].paper}
            </Paper>
          </div>
        </div>
      </div>
    </section>
  );
}

function Printer() {
  return (
    <svg viewBox="0 0 320 132" className="doc-printer absolute inset-x-0 top-0 w-full">
      <g stroke="var(--color-carbon)" strokeWidth="5" strokeLinejoin="round">
        <path d="M84 40V8h152v32" fill="#fff" />
        <path d="M104 20h70M104 30h46" stroke="#cfd4da" strokeLinecap="round" />
        <rect x="3" y="36" width="314" height="92" rx="26" fill="var(--color-brand)" />
        <rect x="22" y="91" width="276" height="14" rx="7" fill="#111" />
      </g>
      <g className="doc-eyes">
        <ellipse cx="134" cy="64" rx="6" ry="8" fill="#111" />
        <ellipse cx="186" cy="64" rx="6" ry="8" fill="#111" />
        <circle cx="136.5" cy="61" r="2.2" fill="#fff" />
        <circle cx="188.5" cy="61" r="2.2" fill="#fff" />
      </g>
      <path d="M152 70q8 8 16 0" fill="none" stroke="#111" strokeWidth="4" strokeLinecap="round" />
      <circle cx="114" cy="74" r="7" fill="#ff9d8a" />
      <circle cx="206" cy="74" r="7" fill="#ff9d8a" />
      <circle className="doc-light" cx="284" cy="62" r="7" fill="#43b581" stroke="#111" strokeWidth="4" />
    </svg>
  );
}

/** ตำแหน่งกับขนาดอยู่ชั้นนอก การขยับอยู่ชั้นใน (เลื่อนเป็น % ของความสูงกระดาษ) */
function Paper({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className="absolute top-0 left-1/2 -ml-[134px] w-[268px] origin-top lg:scale-125">
      <div className={clsx("h-[372px] rounded-b-md bg-white px-4 pt-4 text-xs text-ink leading-[1.4]", className)}>{children}</div>
    </div>
  );
}

/* ===== เอกสารย่อ: หัวกระดาษ สี และลำดับข้อมูลตามเอกสารจริง (app/print) ตัดให้เหลือที่อ่านได้บนมือถือ ===== */

const RULE = {
  contract: "from-ink from-25% to-brand to-25%",
  bill: "from-brand from-25% to-ink to-25%",
  receipt: "from-[#666] from-25% to-ink to-25%",
};
const BADGE = { contract: "bg-ink text-brand", bill: "bg-brand", receipt: "bg-[#666] text-white" };

function Head({ tone, badge, title, no }: { tone: keyof typeof RULE; badge: string; title: string; no: string }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2 whitespace-nowrap">
        <b className="pt-0.5 text-[13px]">บ้านสวนหอพัก</b>
        <div className="flex flex-col items-end">
          <span className={clsx("rounded px-1.5 py-0.5 text-[11px] leading-tight font-semibold", BADGE[tone])}>{badge}</span>
          <b className="mt-0.5 text-base leading-snug">{title}</b>
          <span className="tabular text-[11px] leading-tight text-muted">{no}</span>
        </div>
      </div>
      <div className={clsx("my-2 h-[3px] rounded-full bg-linear-to-r", RULE[tone])} />
    </>
  );
}

function Line({ label, value, item }: { label: string; value: string; item?: boolean }) {
  return (
    <p className={clsx("flex justify-between gap-2", item ? "border-b border-line px-2 py-1" : "py-[3px]")}>
      <span className="text-muted">{label}</span>
      <b className="tabular">{value}</b>
    </p>
  );
}

function TableHead() {
  return (
    <p className="mt-1.5 mb-0.5 flex justify-between rounded bg-ink px-2 py-1 font-semibold text-white">
      <span>รายการ</span>
      <span>บาท</span>
    </p>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <p className="mt-2.5 flex items-center justify-between rounded-md bg-ink px-2.5 py-1.5 text-white">
      {label}
      <b className="tabular text-lg leading-snug text-brand">{value}</b>
    </p>
  );
}

function Quotation() {
  return (
    <>
      <Head tone="contract" badge="QUOTATION" title="ใบเสนอราคา" no="QT2569-0031" />
      <Line label="เสนอราคาให้" value="คุณเมย์" />
      <Line label="ห้อง" value="204" />
      <TableHead />
      <Line item label="ค่าเช่าเดือนแรก" value="3,500" />
      <Line item label="เงินประกัน" value="7,000" />
      <Total label="ชำระวันทำสัญญา" value="10,500" />
      <p className="mt-2 text-[11px] text-muted">ราคานี้ยืนถึงสิ้นเดือน</p>
      <div className="mt-10 grid grid-cols-2 gap-4 text-center text-[11px] text-muted">
        <span className="border-t border-ink pt-1">ผู้รับใบเสนอราคา</span>
        <span className="border-t border-ink pt-1">ผู้เสนอราคา</span>
      </div>
    </>
  );
}

function Contract() {
  return (
    <>
      <Head tone="contract" badge="RENTAL AGREEMENT" title="สัญญาเช่าห้อง" no="CT2569-0018" />
      <div className="rounded-md border border-line px-2 py-0.5">
        <Line label="ผู้เช่า" value="คุณเมย์" />
        <Line label="ห้อง" value="204" />
        <Line label="ค่าเช่า" value="3,500 บาท/เดือน" />
        <Line label="ระยะเวลา" value="1 ปี" />
      </div>
      {["ข้อ 1 สิ่งที่เช่า", "ข้อ 2 ระยะเวลาเช่า"].map((t, i) => (
        <div key={t}>
          <p className="mt-2.5 mb-1.5 border-l-[3px] border-brand bg-canvas px-2 py-0.5 font-bold">{t}</p>
          <span className="block h-[5px] rounded-full bg-line" />
          {i === 0 && <span className="mt-1.5 block h-[5px] w-3/5 rounded-full bg-line" />}
        </div>
      ))}
      <div className="mt-3 grid grid-cols-2 gap-4 text-center text-[11px] text-muted">
        <Signed role="ผู้เช่า" d="M6 18c6-14 12-14 10-2-1 8 6 4 9-4 2-5 5-3 4 2-1 6 5 4 8-1 3-6 6-3 5 1-1 5 6 4 10-2 5-7 8-2 5 3-2 4 8 3 22-7" />
        <Signed role="ผู้ให้เช่า" d="M8 20C14 2 22 4 18 14c-3 8 8 2 12-4 3-4 6 0 3 5-2 4 6 3 10-2 4-6 8-4 6 1-2 6 12 2 30-6" />
      </div>
    </>
  );
}

function Signed({ role, d }: { role: string; d: string }) {
  return (
    <span>
      <svg viewBox="0 0 90 26" className="mb-0.5 block w-full border-b border-ink">
        <path d={d} fill="none" stroke="var(--color-info)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {role}
    </span>
  );
}

function Bill() {
  return (
    <>
      <Head tone="bill" badge="BILLING NOTE" title="ใบวางบิล" no="INV2569-0092" />
      <div className="mb-1 grid grid-cols-[1.25fr_1fr] overflow-hidden rounded-md">
        <p className="bg-brand px-2 py-1.5">
          <span className="block text-[11px] font-semibold">ยอดที่ต้องชำระ</span>
          <b className="tabular text-base leading-snug whitespace-nowrap">4,140 บาท</b>
        </p>
        <p className="bg-ink px-2 py-1.5 text-white">
          <span className="block text-[11px] font-semibold text-brand">ชำระภายใน</span>
          <b className="text-sm leading-relaxed whitespace-nowrap">วันที่ 5</b>
        </p>
      </div>
      <Line label="คุณเมย์" value="ห้อง 204" />
      <TableHead />
      <Line item label="ค่าเช่าห้อง" value="3,500" />
      <Line item label="ค่าน้ำไฟ" value="640" />
      <div className="mt-2.5 flex items-center justify-between rounded border-l-4 border-brand bg-canvas p-2">
        <p>
          <span className="block text-[11px] text-muted">สแกนจ่ายพร้อมเพย์</span>
          <b className="tabular text-sm">4,140 บาท</b>
        </p>
        <svg viewBox="0 0 25 25" className="w-[66px] bg-white p-1">
          <path d={FAKE_QR} fillRule="evenodd" shapeRendering="crispEdges" />
        </svg>
      </div>
    </>
  );
}

function Receipt() {
  return (
    <>
      <Head tone="receipt" badge="RECEIPT" title="ใบเสร็จรับเงิน" no="RC2569-0076" />
      <Line label="ได้รับเงินจาก" value="คุณเมย์" />
      <Line label="ห้อง" value="204" />
      <TableHead />
      <Line item label="ค่าเช่าห้อง" value="3,500" />
      <Line item label="ค่าน้ำไฟ" value="640" />
      <Total label="รับชำระ" value="4,140" />
      <p className="mx-auto mt-6 w-fit -rotate-6 rounded-lg border-4 border-double border-ok px-3.5 py-0.5 text-center text-base leading-tight font-bold text-ok">
        ชำระครบแล้ว
        <span className="block text-[11px] tracking-[0.2em]">PAID</span>
      </p>
    </>
  );
}

/** ลายคล้าย QR ไว้ให้เห็นภาพเท่านั้น สแกนไม่ได้ (สุ่มจากเลขตั้งต้นเดิม ลายจึงเหมือนกันทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์) */
const FAKE_QR = (() => {
  const corners = [
    [0, 0],
    [18, 0],
    [0, 18],
  ];
  let seed = 7;
  let d = "";
  for (let y = 0; y < 25; y++) {
    for (let x = 0; x < 25; x++) {
      if (corners.some(([a, b]) => x >= a - 1 && x <= a + 7 && y >= b - 1 && y <= b + 7)) continue;
      seed = (seed * 16807) % 2147483647;
      if (seed / 2147483647 > 0.52) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  for (const [a, b] of corners) d += `M${a} ${b}h7v7h-7zM${a + 1} ${b + 1}v5h5v-5zM${a + 2} ${b + 2}h3v3h-3z`;
  return d;
})();
