import clsx from "clsx";
import { Check, ImageUp, Store } from "lucide-react";
import type { ReactNode } from "react";
import { gridBackground, TILE_CLASS, type TileState } from "@/components/floor-plan/shared";
import { OverdueBadge, PendingBadge } from "@/components/floor-plan/viewer";
import { PAY_LINK_OPEN } from "@/lib/features";
import { Phrases } from "./phrases";

/**
 * "ทำอะไรได้บ้าง": งาน 4 อย่างของเดือน เรียงตามที่เกิดจริง (หาห้องว่าง → ออกบิล → รับเงิน → สรุป)
 * แค่เลื่อนลงก็เห็นครบ ไม่มีแท็บหรือจอค้าง (เจ้าของเลือกแบบ ข 21 ธ.ค. 2569)
 * - มือถือ: หัวข้อ + 1 บรรทัด แล้วภาพหน้าจอใต้ข้อความ
 * - คอม: ข้อความกับภาพสลับซ้าย-ขวา
 * ภาพเป็นชิ้นส่วนหน้าจอจริงของ Kepz (ข้อมูลสมมติ) แต่ละงานหน้าตาต่างกัน: ผังบนกระดาษตาราง · รายการบิล · หน้าจ่ายของผู้เช่า · การ์ดสรุปดำ
 */
const ROWS: { title: string; body: string; visual: ReactNode }[] = [
  {
    title: "ห้องไหนว่าง ดูจากผังได้ทันที",
    body: "สีบอกสถานะทุกห้อง",
    visual: <MapVisual />,
  },
  {
    title: "ออกบิลครบทุกห้อง ในครั้งเดียว",
    body: "ส่งให้ผู้เช่าทาง LINE",
    visual: <BillsVisual />,
  },
  // ลิงก์บิลปิดอยู่ (PAY_LINK_OPEN) = ไม่พูดถึงการแนบสลิป · บิลที่ส่งเป็นรูปยังมี QR พร้อมเพย์
  PAY_LINK_OPEN
    ? { title: "ผู้เช่าสแกนจ่าย แนบสลิปเอง", body: "กดยืนยัน ได้ใบเสร็จทันที", visual: <PayVisual slip /> }
    : { title: "ผู้เช่าสแกน QR บนบิล จ่ายได้เลย", body: "กดรับเงิน ได้ใบเสร็จทันที", visual: <PayVisual slip={false} /> },
  {
    title: "สิ้นเดือน รู้ยอดในหน้าเดียว",
    body: "รายรับ ยอดค้าง ทุกสาขา",
    visual: <TotalsVisual />,
  },
];

export function Features() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="relative z-10 -mt-8 rounded-t-[2rem] bg-white shadow-[0_-24px_48px_-28px_rgb(0_0_0/0.35)] sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-28">
        <div className="max-w-xl">
          <h2 id="how-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
            <Phrases text="งานทั้งเดือน จบในแอปเดียว" />
          </h2>
        </div>

        <ul className="mt-10 space-y-12 sm:mt-16 sm:space-y-16 lg:space-y-24">
          {ROWS.map((r, i) => (
            <li key={r.title} className="grid items-center gap-6 lg:grid-cols-2 lg:gap-16">
              <div className={clsx("max-w-md", i % 2 === 1 && "lg:order-2 lg:justify-self-end")}>
                <h3 className="text-[1.375rem] leading-snug font-bold sm:text-[1.75rem]">
                  <Phrases text={r.title} />
                </h3>
                <p className="mt-1.5 text-base text-ink/60 sm:text-lg">{r.body}</p>
              </div>
              <div aria-hidden className={clsx("w-full max-w-md", i % 2 === 1 ? "lg:order-1" : "lg:justify-self-end")}>
                {r.visual}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ===== ภาพของแต่ละงาน (ข้อมูลสมมติ · ใช้สีและป้ายเดียวกับหน้าจริง) ===== */

/** ผังห้องเก็บของ 8 ห้องบนพื้นกระดาษตาราง เหมือนหน้าผังจริง (มีครบทุกสถานะ) */
function MapVisual() {
  const units: { code: string; state: TileState; who?: string; pending?: boolean }[] = [
    { code: "A1", state: "occupied", who: "สมชาย" },
    { code: "A2", state: "available" },
    { code: "A3", state: "occupied", who: "ป้าแดง", pending: true },
    { code: "A4", state: "expiring", who: "คุณนิด" },
    { code: "A5", state: "overdue", who: "ลุงชัย" },
    { code: "A6", state: "occupied", who: "มานี" },
    { code: "A7", state: "available" },
    { code: "A8", state: "maintenance" },
  ];
  const legend: { label: string; state: TileState }[] = [
    { label: "ว่าง", state: "available" },
    { label: "มีผู้เช่า", state: "occupied" },
    { label: "ใกล้หมดสัญญา", state: "expiring" },
    { label: "ค้างจ่าย", state: "overdue" },
  ];
  return (
    <div className="rounded-3xl border border-line bg-white p-4 sm:p-5" style={gridBackground(16)}>
      <div className="flex items-baseline justify-between">
        <p className="font-bold">ผังห้องเก็บของ</p>
        <p className="text-sm font-semibold text-ok">ว่าง 2 ห้อง</p>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {units.map((u) => (
          <span
            key={u.code}
            className={clsx("relative flex h-14 flex-col justify-between rounded-lg border-2 px-2 py-1.5", TILE_CLASS[u.state])}
          >
            <b className="text-sm leading-none">{u.code}</b>
            <span className="truncate text-[11px] leading-none">
              {u.state === "available" ? "ว่าง" : u.state === "maintenance" ? "ปิดซ่อม" : u.who}
            </span>
            {u.state === "overdue" && <OverdueBadge size={16} className="absolute -top-1.5 -right-1.5" />}
            {u.pending && <PendingBadge size={16} className="absolute -top-1.5 -right-1.5" />}
          </span>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/65">
        {legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5">
            <i className={clsx("size-3 rounded-sm border-2", TILE_CLASS[l.state])} />
            {l.label}
          </span>
        ))}
      </p>
    </div>
  );
}

/** รายการ "ถึงเวลาออกบิล" เลือกครบทุกห้อง + แถบล่างกดออกบิลทีเดียว */
function BillsVisual() {
  const rows = [
    ["A1", "สมชาย ใจดี", "1,600", "ค่าน้ำไฟ 245"],
    ["A3", "ป้าแดง", "1,600", "ค่าน้ำไฟ 180"],
    ["A5", "ลุงชัย", "1,600", "ค่าปรับจ่ายช้า 100"],
  ];
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_24px_48px_-32px_rgb(0_0_0/0.4)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="font-bold">ถึงเวลาออกบิล</p>
        <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-brand">6 ห้อง</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map(([code, name, amount, extra]) => (
          <li key={code} className="flex items-center gap-3 px-4 py-2.5">
            <span className="grid size-5 shrink-0 place-items-center rounded-md bg-ink text-white">
              <Check className="size-3.5" strokeWidth={3.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">
                <b>{code}</b> <span className="text-ink/60">{name}</span>
              </span>
              {extra && <span className="block text-xs text-muted">{extra}</span>}
            </span>
            <span className="tabular text-sm font-semibold">{amount}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-white">
        <span className="text-sm">
          เลือก 6 ห้อง <b className="tabular text-brand">฿10,275</b>
        </span>
        <span className="rounded-lg bg-brand px-3 py-1.5 text-sm font-bold text-ink">ออกบิล</span>
      </div>
    </div>
  );
}

/** หน้าบิลของผู้เช่า: ยอด · QR พร้อมเพย์ · (slip) ปุ่มแนบสลิป + สลิปที่ส่งถึงเจ้าของ · ไม่มี slip = รับเงินแล้วได้ใบเสร็จ */
function PayVisual({ slip }: { slip: boolean }) {
  return (
    <div>
      <div className="overflow-hidden rounded-3xl border-[5px] border-ink bg-canvas shadow-[0_30px_60px_-34px_rgb(0_0_0/0.55)]">
        <div className="flex items-center gap-2 bg-ink px-3.5 py-2.5 text-sm font-semibold text-white">
          <span className="grid size-6 place-items-center rounded-md bg-brand text-ink">
            <Store className="size-3.5" />
          </span>
          หอพักบ้านสวน
          <span className="ml-auto text-xs font-normal text-white/55">บิลค่าเช่า ห้อง A1</span>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 p-3.5">
          <FakeQr className="size-24 rounded-lg" />
          <div>
            <p className="text-xs text-muted">ยอดที่ต้องชำระ</p>
            <p className="tabular text-2xl font-bold">฿1,845</p>
            <p className="text-[11px] text-muted">สแกนจ่ายด้วยแอปธนาคาร</p>
            {slip && (
              <p className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-sm font-bold">
                <ImageUp className="size-4" /> แนบสลิป
              </p>
            )}
          </div>
        </div>
      </div>
      {/* สิ่งที่เจ้าของเห็นหลังผู้เช่าส่งสลิป */}
      <div className="relative -mt-2 ml-auto flex w-[min(100%,19rem)] items-center gap-2.5 rounded-2xl border border-line bg-white px-3 py-2.5 shadow-[0_18px_36px_-20px_rgb(0_0_0/0.45)]">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ok text-white">
          <Check className="size-4" strokeWidth={3} />
        </span>
        <span className="min-w-0 flex-1 text-sm leading-tight">
          <b className="block">{slip ? "ได้สลิปจากห้อง A1" : "รับเงินห้อง A1 แล้ว"}</b>
          <span className="text-xs text-muted">{slip ? "ยืนยันแล้ว ออกใบเสร็จให้อัตโนมัติ" : "ออกใบเสร็จให้อัตโนมัติ"}</span>
        </span>
      </div>
    </div>
  );
}

/** QR ตกแต่ง (ไม่ใช่รหัสจริง): ตำแหน่งมุม 3 จุด + ลายคงที่ (ไม่สุ่ม เซิร์ฟเวอร์กับเบราว์เซอร์ได้ภาพเดียวกัน) */
function FakeQr({ className }: { className?: string }) {
  const n = 21;
  const finder = (x: number, y: number) =>
    [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  const cells: [number, number][] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (!finder(x, y) && (x * 7 + y * 13 + x * y) % 5 < 2) cells.push([x, y]);
  const eye = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="#1b1a17" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#1b1a17" />
    </g>
  );
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className={className} shapeRendering="crispEdges">
      <rect x={-1} y={-1} width={n + 2} height={n + 2} fill="#fff" />
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} fill="#1b1a17" />
      ))}
      {eye(0, 0)}
      {eye(n - 7, 0)}
      {eye(0, n - 7)}
    </svg>
  );
}

/** การ์ดสรุปเดือน (เหมือนหน้าภาพรวมจริง): ยอดรวม · ค่าเช่า/เงินประกัน · กราฟ 6 เดือน · ห้องที่มีคนเช่า */
function TotalsVisual() {
  const bars = [52, 61, 58, 70, 66, 84];
  return (
    <div className="rounded-3xl bg-ink p-5 text-white shadow-[0_30px_60px_-34px_rgb(0_0_0/0.6)]">
      <p className="text-sm text-white/60">รายรับเดือนธันวาคม</p>
      <p className="tabular text-4xl font-bold tracking-tight">฿48,600</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-brand p-3 text-ink">
          <p className="text-xs font-medium text-ink/70">ค่าเช่า</p>
          <p className="tabular text-lg font-bold">฿41,400</p>
        </div>
        <div className="rounded-xl bg-white/10 p-3">
          <p className="text-xs font-medium text-white/60">เงินประกัน</p>
          <p className="tabular text-lg font-bold">฿7,200</p>
        </div>
      </div>
      <div className="mt-4 flex h-12 items-end gap-2 sm:h-16">
        {bars.map((h, i) => (
          <span key={i} className={clsx("flex-1 rounded-t", i === bars.length - 1 ? "bg-brand" : "bg-white/20")} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/15 pt-3 text-sm">
        <p>
          <span className="block text-xs text-white/55">มีคนเช่า</span>
          <b className="tabular">27 / 35 ห้อง</b>
        </p>
        <p>
          <span className="block text-xs text-white/55">ยังค้างจ่าย</span>
          <b className="tabular text-[#ff8a80]">2 ราย</b>
        </p>
      </div>
    </div>
  );
}
