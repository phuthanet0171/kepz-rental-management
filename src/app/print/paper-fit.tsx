"use client";

import { useEffect } from "react";
import { fitPaper } from "./fit-classes";

/**
 * มือถือ: ย่อกระดาษให้พอดีความกว้างจอ อ่านได้ทั้งแผ่นโดยไม่ต้องเลื่อนซ้ายขวา (ซูมด้วยนิ้วได้ตามปกติ)
 * ครั้งแรกย่อด้วยสคริปต์ในหน้า (FIT_SCRIPT) ส่วนนี้ย่อใหม่เมื่อจอหมุน/เปลี่ยนขนาด หรือกระดาษสูงขึ้นหลังรูป/ฟอนต์โหลด
 * ตอนพิมพ์ / บันทึก PDF / บันทึกรูป ใช้ขนาดจริงเสมอ (print:[transform:none] และปุ่มรูปภาพล้างค่าก่อนถ่าย)
 */
export function PaperFit() {
  useEffect(() => {
    const paper = document.getElementById("doc-paper");
    const wrap = paper?.parentElement?.parentElement;
    if (!paper || !wrap) return;
    fitPaper();
    const ro = new ResizeObserver(() => fitPaper());
    ro.observe(wrap);
    ro.observe(paper);
    document.fonts?.ready.then(() => fitPaper());
    return () => ro.disconnect();
  }, []);
  return null;
}
