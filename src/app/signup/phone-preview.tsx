"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { RentalToon } from "@/components/rental-toon";
import type { Category } from "@/lib/categories";

/** ตัวเลขสมมติในภาพ (ไม่ใช่ข้อมูลจริง) */
const BASE = 98_400;
const PAYS: { category: Category; name: string; amount: number }[] = [
  { category: "dorm", name: "ห้อง 204", amount: 4_500 },
  { category: "equipment", name: "กล้อง A7", amount: 900 },
  { category: "vehicle", name: "รถเช่า 02", amount: 1_500 },
  { category: "market", name: "แผง B3", amount: 2_400 },
];
const ROUND = 6;
const MONTHS = [52, 48, 64, 88, 66];
const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * จอมือถือหน้าสมัคร: หน้าภาพรวมของ Kepz แบบย่อ เงินเข้าทีละรายการ ยอดและกราฟขยับตาม · พิมพ์ชื่อแล้วขึ้นเป็นธุรกิจของคนนั้น
 * ขนาดทั้งหมดเป็น em (ย่อขยายทั้งเครื่องด้วย font-size ตัวเดียว) · เล่นเฉพาะตอนเห็นบนจอ · ปิดภาพเคลื่อนไหว = นิ่งที่รายการแรก
 */
export function PhonePreview({ name }: { name: string }) {
  const root = useRef<HTMLDivElement>(null);
  const totalRef = useRef<HTMLElement>(null);
  const shown = useRef(BASE + PAYS[0].amount);
  const [paid, setPaid] = useState(1);
  const [toast, setToast] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let run = 0;
    const play = async (me: number) => {
      while (me === run) {
        await wait(2400);
        if (me !== run) return;
        setToast(false);
        await wait(800);
        if (me !== run) return;
        setPaid((p) => (p % ROUND) + 1);
        setToast(true);
      }
    };
    const io = new IntersectionObserver(([e]) => {
      run++;
      if (e.isIntersecting) play(run);
    });
    io.observe(root.current!);
    return () => {
      run = -1;
      io.disconnect();
    };
  }, []);

  const total = BASE + Array.from({ length: paid }, (_, i) => PAYS[i % PAYS.length].amount).reduce((a, b) => a + b, 0);
  // ยอดค่อยๆ วิ่งขึ้น (ขึ้นรอบใหม่ = เปลี่ยนทันที)
  useEffect(() => {
    const from = shown.current;
    const start = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const t = total < from ? 1 : Math.min((now - start) / 600, 1);
      shown.current = from + (total - from) * t;
      if (totalRef.current) totalRef.current.textContent = baht(shown.current);
      if (t < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [total]);

  const pay = PAYS[(paid - 1) % PAYS.length];
  const who = name.trim();
  const letter = (who.match(/[ก-ฮA-Za-z0-9]/)?.[0] ?? "ค").toUpperCase();

  return (
    <div
      ref={root}
      aria-hidden
      className="relative mx-auto mt-4 h-[16.4em] w-[18.75em] max-lg:[@media(max-height:500px)]:h-[9em] text-[min(16px,4.4vw)] leading-normal lg:mt-9 lg:h-auto lg:min-h-0 lg:flex-1 lg:text-[20px] 2xl:text-[24px]"
    >
      <div className="absolute inset-x-0 top-0 h-[40em] overflow-hidden rounded-[2.4em] border-[0.5em] border-ink bg-canvas">
        <div className="flex items-center justify-between bg-ink px-[0.9em] pt-[0.4em] pb-[0.7em] text-white">
          <b className="text-[1.25em]">
            kepz<span className="text-brand">.</span>
          </b>
          <span key={letter} className="phone-avatar grid size-[2em] place-items-center rounded-full bg-brand font-bold text-ink">
            {letter}
          </span>
        </div>
        <p className="truncate px-[0.9em] pt-[0.7em] pb-[0.5em] font-bold">
          ภาพรวมธุรกิจ{who && `ของ${who}`}
        </p>
        <div className="mx-[0.75em] rounded-[1em] bg-brand px-[0.9em] py-[0.55em]">
          <span className="block text-[0.8em]">รายได้รวมเดือนนี้</span>
          <b ref={totalRef} className="tabular block text-[1.7em] leading-tight">
            {baht(BASE + PAYS[0].amount)}
          </b>
        </div>
        <div className="m-[0.6em_0.75em] flex h-[7.5em] items-end gap-[0.5em] rounded-[1em] bg-ink px-[0.9em] pt-[0.9em]">
          {MONTHS.map((h, i) => (
            <span key={i} className="flex-1 rounded-t-[0.35em] bg-[#b3951f]" style={{ height: `${h}%` }} />
          ))}
          <span className="phone-bar flex-1 rounded-t-[0.35em] bg-brand" style={{ height: `${40 + paid * 9}%` }} />
        </div>
        {/* เห็นเฉพาะจอคอม (มือถืออยู่ใต้แผ่นขาว) */}
        <div className="mx-[0.75em] hidden divide-y divide-line rounded-[1em] bg-white px-[0.8em] lg:block">
          {PAYS.map((p) => (
            <div key={p.name} className="flex items-center gap-[0.6em] py-[0.5em]">
              <Toon category={p.category} className="size-[2.1em] rounded-[0.65em]" />
              <span className="flex-1 text-[0.9em] font-semibold">{p.name}</span>
              <span className="tabular text-[0.9em]">{baht(p.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        className={clsx(
          "phone-toast absolute -inset-x-[1em] top-[3.1em] flex items-center gap-[0.6em] rounded-[1.1em] bg-white p-[0.35em] pr-[0.85em] shadow-[0_0.6em_1.5em_-0.5em_rgb(40_20_90/0.45)]",
          !toast && "is-off",
        )}
      >
        <Toon category={pay.category} className="size-[2.4em] rounded-[0.75em]" />
        <span className="flex-1 leading-tight">
          <b className="block text-[0.95em]">{pay.name}</b>
          <span className="text-[0.8em] text-muted">รับเงินแล้ว</span>
        </span>
        <b className="tabular text-[1.05em] text-ok">+{baht(pay.amount)}</b>
      </div>
    </div>
  );
}

function Toon({ category, className }: { category: Category; className: string }) {
  return (
    <span className={clsx("grid shrink-0 place-items-center bg-[#e6f5e9]", className)}>
      <svg viewBox="-2 -2 68 68" className="size-[74%]">
        <RentalToon category={category} />
      </svg>
    </span>
  );
}
