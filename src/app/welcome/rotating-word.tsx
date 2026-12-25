"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openingActive } from "./opening-script";

const WORDS = ["อะไร", "รถ", "เสื้อผ้า", "หอพัก", "ที่จอดรถ", "บ้าน", "ห้องเก็บของ", "คอนโด", "แผงตลาด", "เครื่องประดับ"];
const HOLD_FIRST = 2800;
const HOLD = 2100;

/* ป้ายสั่นบอกก่อน แล้วพลิกหงายไปจนเห็นแต่สัน (สลับคำตรงนี้) แล้วพลิกคำใหม่ลงมาแกว่งนิดๆ */
const TURN_AWAY: Keyframe[] = [
  ...[0, -2.5, 2.5, -2, 1.5, 0].map((deg, k) => ({ transform: `rotateX(0deg) rotate(${deg}deg)`, offset: k * 0.13, easing: "ease-in-out" })),
  { transform: "rotateX(-90deg) rotate(0deg)", offset: 1 },
];
TURN_AWAY[5].easing = "cubic-bezier(.5,0,1,.6)";
const TURN_BACK: Keyframe[] = [
  { transform: "rotateX(90deg)" },
  { transform: "rotateX(-16deg)", offset: 0.5 },
  { transform: "rotateX(8deg)", offset: 0.76 },
  { transform: "rotateX(0deg)" },
];

/**
 * การ์ดคำที่สลับในหัวข้อหน้าแรก (เจ้าของเลือกแบบ "ป้ายพลิก" 25 ธ.ค. 2569)
 * - อยู่บรรทัดของตัวเอง กว้างตามคำ สูงคงที่ ส่วนอื่นของหน้าจึงไม่ขยับตาม
 * - ปิดภาพเคลื่อนไหวในเครื่อง = แสดง "อะไร" คำเดียว · โปรแกรมอ่านหน้าจอได้ยินประโยคเต็มครั้งเดียว (ดู sr-only ใน page)
 */
export function RotatingWord() {
  const [i, setI] = useState(0);
  const card = useRef<HTMLSpanElement>(null);
  const away = useRef<Animation | null>(null);
  const hold = i === 0 ? HOLD_FIRST : HOLD;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    let gone = false;
    const flip = () => {
      const a = card.current?.animate(TURN_AWAY, { duration: 590, fill: "forwards" });
      if (!a) return;
      away.current = a;
      a.finished.then(
        () => !gone && setI((n) => (n + 1) % WORDS.length),
        () => {},
      );
    };
    // เริ่มนับเวลาหลังฉากเปิดจบ คนจะได้เห็นคำแรกก่อนเปลี่ยน
    const wait = () => {
      t = openingActive() ? window.setTimeout(wait, 250) : window.setTimeout(flip, hold);
    };
    wait();
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [i, hold]);

  // คำใหม่อยู่ในการ์ดแล้ว: พลิกลงมา (ทำก่อนวาดหน้า จึงไม่เห็นการ์ดกะพริบ)
  useLayoutEffect(() => {
    const a = away.current;
    if (!a) return;
    away.current = null;
    card.current?.animate(TURN_BACK, { duration: 620, easing: "cubic-bezier(.2,.7,.4,1)" });
    a.cancel();
  }, [i]);

  return (
    <span aria-hidden className="mt-[0.3em] mb-[0.5em] block select-none perspective-[700px]">
      <span
        ref={card}
        className="inline-block rounded-[0.34em] border-4 border-ink bg-white px-[0.42em] align-top text-[1.95em] leading-[1.62] shadow-[6px_6px_0_0_var(--color-ink)]"
      >
        {WORDS[i]}
      </span>
    </span>
  );
}
