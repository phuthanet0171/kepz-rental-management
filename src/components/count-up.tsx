"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const never = () => () => {};
const MS = 900;

/**
 * ตัวเลขวิ่งขึ้นตอนเปิดหน้า (text = ข้อความที่แสดงจริง เช่น "฿122,200")
 * เปิดเว็บใหม่ทั้งหน้า = แสดงเลขเต็มเลย ไม่วิ่ง (เลขขึ้นมาก่อนแล้ว วิ่งซ้ำจะเห็นกระพริบ) · เปลี่ยนหน้าในเว็บ = วิ่ง
 */
export function CountUp({ text, value }: { text: string; value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fromServer = useSyncExternalStore(never, () => false, () => true);
  const skip = useRef(fromServer);

  useLayoutEffect(() => {
    const node = ref.current?.firstChild;
    if (skip.current || !node || value < 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const prefix = text.match(/^[^\d]*/)?.[0] ?? "";
    const start = performance.now() + 150;
    let raf = 0;
    const frame = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / MS));
      node.nodeValue = p === 1 ? text : prefix + Math.floor(value * (1 - (1 - p) ** 3)).toLocaleString("en-US");
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    frame(0);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      node.nodeValue = text;
    };
  }, [text, value]);

  return <span ref={ref}>{text}</span>;
}
