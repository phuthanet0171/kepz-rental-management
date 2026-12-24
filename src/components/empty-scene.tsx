import type { ReactNode } from "react";
import { CatFace, DogFace } from "./pets";

/**
 * ภาพหมาแมวในหน้าที่ยังไม่มีข้อมูล (ช่อง 200×114) · เส้นดำ สีชุดเดียวกับ art-icon.tsx
 * การขยับอยู่ใน src/app/empty-scene.css (เครื่องที่ปิดการเคลื่อนไหวเห็นภาพนิ่งครบทุกส่วน)
 */
const LINE = { stroke: "#111", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const YELLOW = "#ffd21f";
const RED = "#f2555a";
const BLUE = "#4aa3f0";
const GREEN = "#43b581";
const CREAM = "#fffdf4";
const PAPER = "#d9d5c8";

function At({ x, y, k, className, children }: { x: number; y: number; k: number; className?: string; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <g className={className}>{children}</g>
    </g>
  );
}

function Coins({ x, n }: { x: number; n: number }) {
  return (
    <g fill={YELLOW} {...LINE}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${x - 11} ${103 - i * 6}v-5h22v5a11 5 0 0 1-22 0z`} />
      ))}
      <ellipse cx={x} cy={104 - n * 6} rx="11" ry="5" />
    </g>
  );
}

const SCENES = {
  /** ไม่มีใครค้างจ่าย: แมวนอนเฝ้าเหรียญ */
  paid: (
    <>
      <Coins x={34} n={5} />
      <Coins x={166} n={3} />
      <Coins x={58} n={2} />
      <path d="M58 108q2-32 42-32t42 32z" fill="#ffa53a" {...LINE} />
      <At x={68} y={34} k={0.64} className="es-breathe">
        <CatFace line={3.5} mood="sleep" />
      </At>
      <path d="M138 101q20 4 18-12" fill="none" stroke="#111" strokeWidth="9" strokeLinecap="round" />
      <path d="M138 101q20 4 18-12" fill="none" stroke="#ffa53a" strokeWidth="5" strokeLinecap="round" />
      <g className="es-zz" fontWeight="700" fill="#111">
        <text x="138" y="40" fontSize="15">
          z
        </text>
        <text x="150" y="26" fontSize="20">
          z
        </text>
      </g>
    </>
  ),
  /** ไม่พบที่ค้นหา: หมาส่องแว่นขยาย */
  find: (
    <>
      <path d="M62 108q0-30 36-30t36 30z" fill="#f6c98f" {...LINE} />
      <path d="M78 84q20 10 40 0l-2 10q-18 8-36 0z" fill={RED} {...LINE} />
      <At x={62} y={18} k={0.72}>
        <DogFace line={3.5} />
      </At>
      <g className="es-sway" style={{ transformOrigin: "146px 104px" }}>
        <path d="M146 104l-10-24" stroke="#111" strokeWidth="10" strokeLinecap="round" />
        <path d="M146 104l-10-24" stroke={BLUE} strokeWidth="5" strokeLinecap="round" />
        <circle cx="129" cy="62" r="19" fill="#e4f5ff" stroke="#111" strokeWidth="3.5" />
        <ellipse cx="127" cy="62" rx="10" ry="11.5" fill="#2b1b12" />
        <circle cx="131" cy="57" r="4" fill="#fff" />
      </g>
    </>
  ),
  /** ว่าง ยังไม่มีผู้เช่า: บ้านติดป้ายว่าง แมวโผล่ที่หน้าต่าง */
  vacant: (
    <>
      <rect x="54" y="52" width="92" height="56" fill="#fff" {...LINE} />
      <path d="M44 54l56-38 56 38z" fill={RED} {...LINE} />
      <rect x="64" y="64" width="34" height="28" fill="#9fd8ff" />
      <svg x="64" y="64" width="34" height="28" viewBox="64 64 34 28">
        <At x={66} y={67} k={0.3} className="es-peek">
          <CatFace line={5} />
        </At>
      </svg>
      <rect x="64" y="64" width="34" height="28" fill="none" {...LINE} />
      <path d="M60 92h42" {...LINE} strokeWidth="4" />
      <rect x="110" y="66" width="24" height="42" fill={YELLOW} {...LINE} />
      <circle cx="128" cy="88" r="2" fill="#111" />
      <g className="es-sway" style={{ transformOrigin: "28px 108px" }}>
        <path d="M28 108V74" {...LINE} />
        <rect x="6" y="56" width="44" height="24" rx="4" fill={GREEN} {...LINE} />
        <text x="28" y="73" textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
          ว่าง
        </text>
      </g>
    </>
  ),
  /** ยังไม่มีสัญญา: หมารอเซ็น */
  contract: (
    <>
      <rect x="58" y="10" width="72" height="98" rx="6" fill={CREAM} {...LINE} />
      <path d="M70 28h46M70 40h36M70 52h42M70 64h28" stroke={PAPER} strokeWidth="4" strokeLinecap="round" />
      <path className="es-ink" pathLength={1} d="M72 92q8-20 13-5t11-4 9 4 12-6" fill="none" stroke="#2b50d8" strokeWidth="3" strokeLinecap="round" />
      <path className="es-pen" d="M120 84l26-36 11 8-26 36-13 5z" fill={YELLOW} {...LINE} />
      <At x={14} y={54} k={0.54}>
        <DogFace line={3.8} mood="happy" />
      </At>
    </>
  ),
  /** ยังไม่มีของ: แมวโผล่จากกล่องเปล่า */
  box: (
    <>
      <path d="M58 62l-20-14M142 62l20-14" {...LINE} strokeWidth="5" />
      <svg x="50" y="0" width="100" height="64" viewBox="50 0 100 64">
        <At x={68} y={8} k={0.64} className="es-pop">
          <CatFace line={3.5} />
        </At>
      </svg>
      <rect x="58" y="62" width="84" height="46" rx="2" fill="#e8b27a" {...LINE} />
      <path d="M90 62h20v18l-5-4-5 4-5-4-5 4z" fill={YELLOW} {...LINE} />
      <path d="M68 98h16" stroke="#b97f45" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  /** ยังไม่ถึงรอบ: ปฏิทินมีวันรออยู่ */
  calendar: (
    <>
      <rect x="66" y="20" width="92" height="88" rx="8" fill={CREAM} {...LINE} />
      <path d="M66 42V28a8 8 0 0 1 8-8h76a8 8 0 0 1 8 8v14z" fill={RED} {...LINE} />
      <path d="M88 12v16M136 12v16" {...LINE} strokeWidth="4" />
      <path d="M82 56h.1M100 56h.1M118 56h.1M136 56h.1M100 74h.1M118 74h.1M100 92h.1M118 92h.1M136 92h.1" stroke={PAPER} strokeWidth="9" strokeLinecap="round" />
      <circle className="es-pulse" cx="136" cy="74" r="9" fill={YELLOW} {...LINE} />
      <At x={18} y={56} k={0.56}>
        <CatFace line={3.8} />
      </At>
    </>
  ),
  /** เข้าไม่ได้ / ปิดอยู่: หมาเฝ้าแม่กุญแจ */
  lock: (
    <>
      <path d="M32 108q0-30 36-30t36 30z" fill="#f6c98f" {...LINE} />
      <At x={32} y={18} k={0.72}>
        <DogFace line={3.5} />
      </At>
      <g className="es-sway" style={{ transformOrigin: "140px 108px" }}>
        <path d="M124 68V54a16 16 0 0 1 32 0v14" fill="none" stroke="#111" strokeWidth="10" />
        <path d="M124 68V54a16 16 0 0 1 32 0v14" fill="none" stroke="#fff" strokeWidth="5" />
        <rect x="114" y="66" width="52" height="42" rx="7" fill={YELLOW} {...LINE} />
        <path d="M140 84v9" stroke="#111" strokeWidth="6" strokeLinecap="round" />
      </g>
    </>
  ),
  /** ยังไม่ได้จัดผัง: ห้องกำลังถูกวางลงผัง */
  plan: (
    <>
      <rect x="52" y="14" width="116" height="94" rx="6" fill="#e4f5ff" {...LINE} />
      <path d="M52 62h38M112 62h56M90 14v26M128 62v46" {...LINE} />
      <rect className="es-drop" x="100" y="22" width="58" height="32" rx="3" fill={YELLOW} {...LINE} />
      <At x={16} y={56} k={0.56}>
        <CatFace line={3.8} />
      </At>
    </>
  ),
  /** มิเตอร์: เข็มขยับ */
  meter: (
    <>
      <circle cx="120" cy="60" r="46" fill={CREAM} {...LINE} />
      <path d="M88 70a34 34 0 0 1 64 0" fill="none" stroke={PAPER} strokeWidth="9" />
      <path d="M137 40a34 34 0 0 1 15 30" fill="none" stroke={RED} strokeWidth="9" />
      <g className="es-needle" style={{ transformOrigin: "120px 70px" }}>
        <path d="M120 70l12-26" {...LINE} strokeWidth="4" />
      </g>
      <circle cx="120" cy="70" r="5" fill="#111" />
      <rect x="102" y="82" width="36" height="13" rx="3" fill={YELLOW} {...LINE} />
      <At x={26} y={56} k={0.54}>
        <DogFace line={3.8} mood="happy" />
      </At>
    </>
  ),
};

export type EmptySceneKey = keyof typeof SCENES;

export function EmptyScene({ name }: { name: EmptySceneKey }) {
  return (
    <svg viewBox="0 0 200 114" className="mb-3 h-auto w-44 max-w-full" aria-hidden="true">
      {SCENES[name]}
    </svg>
  );
}
