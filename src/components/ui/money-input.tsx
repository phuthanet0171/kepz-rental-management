"use client";

import { useState } from "react";

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * ช่องกรอกจำนวนเงินที่แสดงแบบ 3,900.00 เหมือนทั้งแอป (ช่อง number ใส่ลูกน้ำไม่ได้)
 * ส่งค่าจริงไม่มีลูกน้ำผ่าน input ซ่อนชื่อ name · ตรวจขั้นต่ำ/สูงสุดด้วยข้อความภาษาไทย (ActionForm แสดงให้)
 */
export function MoneyInput({
  name,
  defaultValue,
  min = 0.01,
  max,
  required,
  className = "input tabular",
  "aria-describedby": describedBy,
}: {
  name: string;
  defaultValue?: number;
  min?: number;
  max?: number;
  required?: boolean;
  className?: string;
  "aria-describedby"?: string;
}) {
  const [text, setText] = useState(defaultValue != null ? fmt(defaultValue) : "");
  const raw = text.replace(/,/g, "");
  const n = Number(raw);

  const check = (el: HTMLInputElement, value: string) => {
    const v = Number(value.replace(/,/g, ""));
    if (value === "") return el.setCustomValidity("");
    if (!Number.isFinite(v)) return el.setCustomValidity("ใส่เป็นตัวเลข");
    if (v < min) return el.setCustomValidity(`ต้องมากกว่า ${fmt(min - 0.01)} บาท`);
    if (max != null && v > max) return el.setCustomValidity(`ไม่เกิน ${fmt(max)} บาท`);
    el.setCustomValidity("");
  };

  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        value={text}
        aria-describedby={describedBy}
        onChange={(e) => {
          // รับเฉพาะตัวเลข ลูกน้ำ และจุดทศนิยม 2 ตำแหน่ง
          const v = e.target.value.replace(/[^\d.,]/g, "");
          if (!/^[\d,]*(\.\d{0,2})?$/.test(v)) return;
          setText(v);
          check(e.target, v);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          if (raw !== "" && Number.isFinite(n)) setText(fmt(n));
          check(e.target, text);
        }}
        className={className}
      />
      <input type="hidden" name={name} value={raw} />
    </>
  );
}
