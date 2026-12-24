"use client";

import { type CSSProperties, useState } from "react";
import type { Category } from "@/lib/categories";
import { nameSize, vanLoad } from "@/lib/rental-street";
import { RentalToon } from "@/components/rental-toon";
import { BigEyes } from "@/components/toons";

/** ร้านบนถนน ครบทุกหมวดที่ Kepz รองรับ (tall = ตึกสูงกว่า สลับกันไปให้ถนนไม่เรียบ) */
const SHOPS: { key: Category; label: string; color: string; tall?: boolean }[] = [
  { key: "dorm", label: "หอพัก", color: "#ffd21f", tall: true },
  { key: "market", label: "แผงตลาด", color: "#b6ecc0" },
  { key: "vehicle", label: "รถเช่า", color: "#c4b5fd", tall: true },
  { key: "office", label: "ออฟฟิศ", color: "#ffb27a" },
  { key: "clothing", label: "เช่าชุด", color: "#a5e3f7" },
  { key: "storage", label: "ห้องเก็บของ", color: "#fdba74", tall: true },
  { key: "jewelry", label: "เครื่องประดับ", color: "#f9a8d4" },
  { key: "parking", label: "ที่จอดรถ", color: "#ffd21f", tall: true },
  { key: "equipment", label: "อุปกรณ์", color: "#b6ecc0" },
  { key: "other", label: "พื้นที่เช่า", color: "#c4b5fd", tall: true },
  { key: "misc", label: "อื่นๆ", color: "#a5e3f7" },
];

function Shop({ shop: { key, label, color, tall } }: { shop: (typeof SHOPS)[number] }) {
  return (
    <svg viewBox="0 0 160 170" className="street-shop">
      <g stroke="#111" strokeWidth="4" strokeLinejoin="round">
        <rect x="10" y={tall ? 14 : 40} width="140" height={tall ? 153 : 127} rx="8" fill={color} />
        <path d="M4 54h152l-8 22H12z" fill="#fff" />
      </g>
      <path d="M28 56h26l-4 18H22zM80 56h26l2 18H80zM132 56h21l-6 18h-13z" fill="#ff8f8f" />
      <rect x="18" y={tall ? 24 : 22} width="124" height="27" rx="8" fill="#111" />
      <text x="80" y={tall ? 43 : 41} textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">
        {label}
      </text>
      <rect x="20" y="88" width="74" height="62" rx="7" fill="#fff" stroke="#111" strokeWidth="4" />
      <g transform="translate(28.5 91) scale(.88)">
        <RentalToon category={key} />
      </g>
      <rect x="106" y="96" width="32" height="71" rx="5" fill="#7a4b2a" stroke="#111" strokeWidth="4" />
      <circle cx="130" cy="134" r="3" fill="#ffd21f" />
    </svg>
  );
}

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 158)`}>
      <circle r="19" fill="#111" />
      <g className="street-wheel">
        <circle r="9" fill="#fff" />
        <path d="M-9 0H9M0-9V9" stroke="#111" strokeWidth="3" />
      </g>
    </g>
  );
}

function Cloud() {
  return (
    <svg viewBox="0 0 80 40" className="w-full overflow-visible">
      <path d="M10 34a14 14 0 0 1 4-27 20 20 0 0 1 36-3 15 15 0 0 1 20 14 9 9 0 0 1-2 16z" fill="#fff" />
    </svg>
  );
}

/**
 * ถนนร้านให้เช่า: รถที่มีชื่อกิจการขนของที่กิจการนี้ให้เช่า วิ่งผ่านร้านเช่าทุกหมวด
 * ภาพประกอบล้วนๆ (โปรแกรมอ่านจอข้าม) · แตะที่รถแล้วกระโดด · ปิดภาพเคลื่อนไหวในเครื่อง = ภาพนิ่ง
 */
export function RentalStreet({ name, categories }: { name: string; categories: Category[] }) {
  const [hop, setHop] = useState(0);
  const load = vanLoad(categories);
  // ร้านหมวดของกิจการนี้ขึ้นก่อน เห็นทันทีที่เปิดหน้า
  const mine = new Set(categories);
  const shops = [...SHOPS.filter((s) => mine.has(s.key)), ...SHOPS.filter((s) => !mine.has(s.key))];
  return (
    <div aria-hidden className="street">
      <div className="street-cloud left-[8%] w-20 sm:left-[18%] sm:w-28">
        <Cloud />
      </div>
      <div className="street-cloud right-[8%] w-16 [animation-delay:-1.2s] sm:right-[20%] sm:w-24">
        <Cloud />
      </div>
      {/* ถนนยาว 3 ชุดต่อกัน เลื่อนไป 1 ชุดแล้ววนใหม่ (จอกว้างก็ไม่เห็นรอยต่อ) */}
      <div className="street-strip">
        {[0, 1, 2].flatMap((n) => shops.map((s) => <Shop key={`${n}${s.key}`} shop={s} />))}
      </div>
      <div className="street-road" />
      <div className="street-van" onClick={() => setHop((h) => h + 1)}>
        <div key={hop} className={hop ? "street-hop" : undefined}>
          <div className="street-bob relative">
            <svg viewBox="0 0 236 182" className="w-full overflow-visible">
              {load.map(({ category, alt }, i) => (
                <g key={i} transform={`translate(${10 + i * 50} 6) scale(.78)`}>
                  <g className="street-load" style={{ "--i": i } as CSSProperties}>
                    <RentalToon category={category} alt={alt} />
                  </g>
                </g>
              ))}
              <g stroke="#111" strokeLinejoin="round">
                <path
                  d="M6 158V68a13 13 0 0 1 13-13h146q30 2 42 30l8 20q15 4 15 20v33z"
                  fill="var(--color-brand)"
                  strokeWidth="5"
                />
                <rect x="16" y="68" width="138" height="54" rx="10" fill="#fff" strokeWidth="4" />
                <path d="M165 66q24 2 34 36h-34z" fill="#dff3ff" strokeWidth="4" />
                <path d="M6 140h224" strokeWidth="4" />
                <path d="M188 122q10 13 21 0z" fill="#b91c1c" strokeWidth="3" />
              </g>
              <BigEyes x1={176} x2={196} y={92} rx={8} ry={10} />
              <circle cx="172" cy="126" r="7" fill="#ff9d8a" />
              <Wheel x={56} />
              <Wheel x={180} />
            </svg>
            {/* ชื่อกิจการเป็นตัวหนังสือปกติ (ไม่ใช่ใน svg) จะได้ตัดบรรทัดเองเมื่อชื่อยาว */}
            <span className="street-name" style={{ "--fs": nameSize(name) } as CSSProperties}>
              <span className="line-clamp-2">{name}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
