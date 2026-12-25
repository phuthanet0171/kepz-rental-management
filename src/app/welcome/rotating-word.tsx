"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openingActive } from "./opening-script";

const WORDS = ["อะไร", "รถ", "เสื้อผ้า", "หอพัก", "ที่จอดรถ", "บ้าน", "ห้องเก็บของ", "คอนโด", "แผงตลาด", "เครื่องประดับ"];
const HOLD_FIRST = 2800;
const HOLD = 2100;
const SPIN = 1450;
/** คำที่วิ่งผ่านก่อนหยุด */
const PASSING = 6;

/** คำยาว: บนจอแคบย่อตัวหนังสือลงให้ทั้งบรรทัดพอดีจอ 320px (เทียบกับขนาดหัวข้อ) · คำอื่นใช้ 1.24 เท่ากันหมด */
const NARROW: Record<string, string> = { แผงตลาด: "1.16em", ห้องเก็บของ: "0.95em", เครื่องประดับ: "0.88em" };

function Word({ children }: { children: string }) {
  return (
    <span className="text-[length:var(--narrow)] leading-none min-[700px]:text-[1.24em]" style={{ ["--narrow" as string]: NARROW[children] ?? "1.24em" }}>
      {children}
    </span>
  );
}

/** คำปัจจุบัน → คำที่วิ่งผ่าน (ไม่ซ้ำคำต้นและคำปลาย) → คำใหม่ */
function reelFrom(i: number) {
  const next = (i + 1) % WORDS.length;
  const passing = Array.from({ length: PASSING }, (_, k) => WORDS[(next + 1 + ((k * 3) % (WORDS.length - 2))) % WORDS.length]);
  return [WORDS[i], ...passing, WORDS[next]];
}

/**
 * การ์ดคำที่สลับท้ายบรรทัดแรกของหัวข้อหน้าแรก (เจ้าของเลือกแบบ "สล็อตหมุน" 25 ธ.ค. 2569)
 * - คำวิ่งขึ้นเร็วๆ หลายคำ ค่อยๆ ช้าลง เลยไปนิดหนึ่งแล้วหยุดที่คำใหม่ · การ์ดยืด/หดตามคำใหม่ไปพร้อมกัน
 * - ปิดภาพเคลื่อนไหวในเครื่อง = แสดง "อะไร" คำเดียว · โปรแกรมอ่านหน้าจอได้ยินประโยคเต็มครั้งเดียว (ดู sr-only ใน page)
 */
export function RotatingWord() {
  const [i, setI] = useState(0);
  const [reel, setReel] = useState<string[] | null>(null);
  const card = useRef<HTMLSpanElement>(null);
  const strip = useRef<HTMLSpanElement>(null);
  const target = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (reel || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    // เริ่มนับเวลาหลังฉากเปิดจบ คนจะได้เห็นคำแรกก่อนเปลี่ยน
    const wait = () => {
      t = openingActive() ? window.setTimeout(wait, 250) : window.setTimeout(() => setReel(reelFrom(i)), i === 0 ? HOLD_FIRST : HOLD);
    };
    wait();
    return () => clearTimeout(t);
  }, [i, reel]);

  useLayoutEffect(() => {
    const box = card.current;
    const el = strip.current;
    const word = target.current;
    if (!reel || !box || !el || !word) return;
    const row = word.offsetHeight;
    const end = -(reel.length - 1) * row;
    const spin = el.animate(
      [
        { transform: "translateY(0)", easing: "cubic-bezier(.4,0,.25,1)" },
        { transform: `translateY(${end - row * 0.16}px)`, offset: 0.84, easing: "ease-in-out" },
        { transform: `translateY(${end}px)` },
      ],
      { duration: SPIN, fill: "forwards" },
    );
    const border = box.offsetWidth - box.clientWidth;
    const grow = box.animate([{ width: `${box.offsetWidth}px` }, { width: `${word.offsetWidth + border}px` }], {
      duration: SPIN * 0.84,
      easing: "cubic-bezier(.3,0,.2,1)",
      fill: "forwards",
    });
    spin.finished.then(
      () => {
        setI((n) => (n + 1) % WORDS.length);
        setReel(null);
      },
      () => {},
    );
    // หยุดแล้ว: คำใหม่แสดงแบบปกติในตำแหน่งและความกว้างเดิมพอดี จึงคืนค่าได้โดยไม่กะพริบ
    return () => {
      spin.cancel();
      grow.cancel();
    };
  }, [reel]);

  return (
    <span
      ref={card}
      aria-hidden
      className="relative ml-[0.24em] inline-block rounded-[0.42em] border-[3px] border-ink bg-white leading-[1.86] shadow-[4px_4px_0_0_var(--color-ink)] select-none"
    >
      {/* ให้การ์ดกว้างตามคำ และวางตรงบรรทัดเดียวกับหัวข้อ (อยู่นอกชั้นที่ตัดขอบ ไม่งั้นการ์ดจะลอยขึ้น) */}
      <span className="invisible block h-[1.86em] px-[0.32em]">
        <Word>{WORDS[i]}</Word>
      </span>
      <span className="absolute inset-0 overflow-hidden rounded-[0.3em]">
        {reel ? (
          <span ref={strip} className="absolute inset-x-0 top-0 flex flex-col items-center">
            {reel.map((w, k) => (
              <span key={k} ref={k === reel.length - 1 ? target : undefined} className="block h-[1.86em] shrink-0 px-[0.32em]">
                <Word>{w}</Word>
              </span>
            ))}
          </span>
        ) : (
          <span className="block h-[1.86em] text-center">
            <Word>{WORDS[i]}</Word>
          </span>
        )}
      </span>
    </span>
  );
}
