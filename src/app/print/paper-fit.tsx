"use client";

import { useEffect } from "react";

/** ความกว้างกระดาษ A4 (210 มม.) เป็นพิกเซลจอ */
const PAPER_PX = (210 * 96) / 25.4;

/**
 * มือถือ: ย่อกระดาษ A4 ให้พอดีความกว้างจอ อ่านได้ทั้งแผ่นโดยไม่ต้องเลื่อนซ้ายขวา (ซูมด้วยนิ้วได้ตามปกติ)
 * ตอนพิมพ์ / บันทึก PDF / บันทึกรูป ใช้ขนาดจริงเสมอ (print:[zoom:1] และปุ่มรูปภาพล้างค่าก่อนถ่าย)
 */
export function PaperFit() {
  useEffect(() => {
    const paper = document.getElementById("doc-paper");
    const wrap = paper?.parentElement;
    if (!paper || !wrap) return;
    const fit = () => {
      const cs = getComputedStyle(wrap);
      const avail = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const z = Math.min(1, Math.max(0.3, avail / PAPER_PX));
      paper.style.setProperty("--fit", z >= 0.995 ? "1" : z.toFixed(3));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  return null;
}
