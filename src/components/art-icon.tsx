import type { IconKey } from "@/lib/nav";

/**
 * ไอคอนที่วาดเองของ Kepz (ช่อง 48×48) · ปกติเต็มสี · plain = ขาวดำแต้มเหลือง ใช้เฉพาะแถบเมนูพื้นดำ: แถบล่างบนมือถือและแถบซ้ายบนคอม (เจ้าของเลือก)
 * ใช้กับรูปที่บอกความหมาย: เมนู ปุ่ม + การแจ้งเตือน วิธีจ่ายเงิน · ปุ่มเล็ก (ค้นหา ลบ แก้ไข ลูกศร) ยังใช้ lucide
 * บนพื้นดำต้องมีช่องพื้นอ่อนรองหลัง เพราะเส้นขอบเป็นสีดำ
 */
type Extra =
  | "stall"
  | "bill"
  | "slip"
  | "deposit"
  | "pay"
  | "person"
  | "late"
  | "expiring"
  | "out"
  | "back"
  | "backLate"
  | "transfer"
  | "cash"
  | "card";
export type ArtName = IconKey | Extra;

/** w = พื้นขาว · y = พื้นเหลือง · k = พื้นดำ · l = เส้นอย่างเดียว · color = สีตอนเต็มสี (ไม่ใส่ = สีเดียวกับ plain) */
type Shape = [kind: "w" | "y" | "k" | "l", d: string, color?: string, width?: number];

const RED = "#f2555a";
const BLUE = "#4aa3f0";
const SKY = "#bfe6ff";
const GREEN = "#43b581";
const PURPLE = "#a98af0";
const SKIN = "#ffcf9e";
const BOX = "#e8b27a";

const box = (x: number, y: number, w: number, h: number, r = 0) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

const RECEIPT = "M10 5h26v37l-4.3-3.6-4.3 3.6-4.4-3.6-4.3 3.6-4.4-3.6L10 42z";
const PERSON: Shape[] = [
  ["w", "M5 42q0-16 15-16t15 16z", BLUE],
  ["w", dot(20, 15.5, 9), SKIN],
  ["l", "M17 15v.1M23 15v.1M17.5 19q2.5 2 5 0"],
];
const CALENDAR = "M6 20v-6a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v6z";
const PARCEL: Shape[] = [
  ["w", box(6, 17, 31, 25, 3), BOX],
  ["l", "M21.5 17v9"],
  ["y", dot(35, 15, 9.5)],
];
const GEAR =
  "M37.6 20.7L43 21.1L43 26.9L37.6 27.3L36 31.3L39.5 35.3L35.3 39.5L31.3 36L27.3 37.6L26.9 43L21.1 43L20.7 37.6L16.7 36L12.7 39.5L8.5 35.3L12 31.3L10.4 27.3L5 26.9L5 21.1L10.4 20.7L12 16.7L8.5 12.7L12.7 8.5L16.7 12L20.7 10.4L21.1 5L26.9 5L27.3 10.4L31.3 12L35.3 8.5L39.5 12.7L36 16.7z";

const ART: Record<ArtName, Shape[]> = {
  home: [
    ["w", box(11, 21, 26, 20, 2)],
    ["w", "M5 25L24 7l19 18z", RED],
    ["y", box(20, 29, 8, 12, 1)],
  ],
  today: [
    ["w", box(6, 10, 36, 32, 4)],
    ["y", CALENDAR, GREEN],
    ["l", "M15 5v9M33 5v9M17 30.5l5 5 9.5-9.5"],
  ],
  book: [
    ["w", box(6, 10, 36, 32, 4)],
    ["w", CALENDAR, RED],
    ["l", "M15 5v9M33 5v9"],
    ["y", box(19.5, 26, 9.5, 9.5, 2)],
  ],
  units: [
    ["w", box(6, 7, 22, 34, 2), SKY],
    ["l", "M12 14h3M20 14h3M12 21h3M20 21h3M12 28h3"],
    ["y", box(22, 25, 21, 16, 2), BOX],
    ["l", "M32.5 25v6"],
  ],
  people: [
    ["y", "M24 41q-1-12 9-12.5t11 12.5z"],
    ["w", dot(33.5, 20, 6.2), SKIN],
    ["w", "M4 41q0-14.5 13-14.5t13 14.5z", BLUE],
    ["w", dot(17, 16, 8), SKIN],
    ["l", "M14 15.5v.1M20 15.5v.1M14.5 19q2.5 2 5 0"],
  ],
  contract: [
    ["w", box(7, 5, 27, 37, 3)],
    ["l", "M13 14h15M13 21h13M12 34q3-8 5-2t5-2 4 2"],
    ["y", "M26 35L39 17l6 4.5-13 18-7 2.5z"],
  ],
  money: [
    ["y", dot(19, 12, 7.5)],
    ["w", box(5, 15, 36, 26, 5), GREEN],
    ["l", "M5 22h22"],
    ["y", box(29, 23, 15, 10, 4)],
    ["l", "M35.5 28v.1"],
  ],
  quote: [
    ["w", box(7, 5, 27, 37, 3)],
    ["l", "M13 14h15M13 21h8"],
    ["y", "M21 24h11.5L45 35.5 34.5 45 21 34z", RED],
    ["w", dot(27, 29.5, 1.9)],
  ],
  report: [
    ["w", box(6, 25, 9.5, 16, 2), BLUE],
    ["y", box(19.2, 16, 9.5, 25, 2)],
    ["w", box(32.5, 7, 9.5, 34, 2), GREEN],
  ],
  branch: [
    ["y", "M24 44C13 32 9 26 9 19a15 15 0 0 1 30 0c0 7-4 13-15 25z", RED],
    ["w", dot(24, 19, 5.5)],
  ],
  expense: [
    ["w", RECEIPT],
    ["l", "M16 14h8M16 21h13M16 28h9"],
    ["y", dot(35, 14, 8.5), RED],
    ["l", "M31 14h8"],
  ],
  staff: [
    ["w", box(4, 9, 40, 30, 4), SKY],
    ["y", "M8.5 33q0-7 7-7t7 7z", BLUE],
    ["w", dot(15.5, 20, 4.5), SKIN],
    ["l", "M28.5 19h9M28.5 26h6"],
  ],
  users: [
    ...PERSON,
    ["y", "M36 22l8 3v7q0 7-8 11-8-4-8-11v-7z"],
    ["l", "M32.5 32l2.5 2.8 4.5-5.3"],
  ],
  settings: [
    ["w", GEAR, PURPLE],
    ["y", dot(24, 24, 6.5)],
  ],
  history: [
    ["w", dot(24, 24, 18.5), SKY],
    ["y", "M24 24V5.5A18.5 18.5 0 0 1 42.5 24z"],
    ["l", "M24 13.5V24l-7 6.5"],
  ],
  account: [
    ["y", dot(24, 24, 19)],
    ["w", "M11.5 38q1-10 12.5-10t12.5 10q-5 5-12.5 5t-12.5-5z", BLUE],
    ["w", dot(24, 18.5, 6.8), SKIN],
  ],
  guide: [
    ["y", "M10 5h28a5 5 0 0 1 5 5v21a5 5 0 0 1-5 5H24l-9 8v-8h-5a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z"],
    ["l", "M18.5 16.5q0-5.5 5.5-5.5t5.5 5q0 3.5-5.5 5.5v2M24 29.5v.1", undefined, 3.4],
  ],
  menu: [
    ["w", box(6, 6, 16, 16, 4), RED],
    ["y", box(26, 6, 16, 16, 4)],
    ["w", box(6, 26, 16, 16, 4), BLUE],
    ["w", box(26, 26, 16, 16, 4), GREEN],
  ],
  stall: [
    ["l", "M10 20v21M38 20v21"],
    ["w", box(7, 29, 34, 12, 2), BOX],
    ["w", "M4 20L9 7h30l5 13z"],
    ["y", "M14 7h7l-2 13h-8.5zM27 7h7l3.5 13H29z", RED],
    ["l", "M4 20L9 7h30l5 13z"],
  ],
  bill: [
    ["w", RECEIPT],
    ["l", "M16 14h14M16 21h14M16 28h6"],
    ["y", dot(34, 33, 9.5)],
    ["l", "M34 28.5v9"],
  ],
  slip: [
    ["w", RECEIPT],
    ["l", "M16 14h7M16 21h13M16 28h9"],
    ["y", dot(35, 14, 9), GREEN],
    ["l", "M31 14l3 3.2 5.2-6"],
  ],
  deposit: [
    ["w", "M24 4l16 6v13c0 11-7 17.5-16 21-9-3.5-16-10-16-21V10z", BLUE],
    ["l", "M16.5 24l5.5 5.5 10-11.5", undefined, 3.6],
  ],
  pay: [
    ["y", dot(26, 13, 9.5)],
    ["l", "M26 9v8"],
    ["w", "M3 30h10q4-4 9-3l8 2q4 1 3 4.5l8-3q4-1 4 2.5 0 2-2 3l-13 7q-6 3-13 1l-4-1.5H3z", SKIN],
  ],
  person: [
    ...PERSON,
    ["y", dot(37, 32, 8.5)],
    ["l", "M37 28v8M33 32h8"],
  ],
  late: [
    ["y", "M24 5q2 0 3.2 2L44 37q1.8 4-2.5 4.5h-35Q2.2 41 4 37L20.8 7Q22 5 24 5z", RED],
    ["l", "M24 17v12M24 35v.1", undefined, 4],
  ],
  expiring: [
    ["w", "M12 7h24q0 11-8 17 8 6 8 17H12q0-11 8-17-8-6-8-17z", SKY],
    ["y", "M16.5 14h15q-2 5-7.5 9-5.5-4-7.5-9zM15.5 41q1-8 8.5-11 7.5 3 8.5 11z"],
    ["l", "M9 6.5h30M9 41.5h30", undefined, 4],
  ],
  out: [
    ["w", box(3, 12, 26, 22, 2), GREEN],
    ["y", "M29 19h8l7 8v7H29z"],
    ["w", dot(12.5, 35.5, 4.8)],
    ["w", dot(36, 35.5, 4.8)],
  ],
  back: [...PARCEL, ["l", "M35 10v9M31 15.5l4 4 4-4"]],
  backLate: [...PARCEL, ["l", "M35 9.5v6M35 20v.1", undefined, 3.2]],
  transfer: [
    ["w", box(12, 3, 24, 42, 5), BLUE],
    ["y", box(16, 9, 16, 28, 1.5), "#fff"],
    ["l", "M24 31V16M18.5 21.5L24 16l5.5 5.5"],
  ],
  cash: [
    ["w", box(3, 12, 42, 25, 4), "#8fdcb2"],
    ["y", dot(24, 24.5, 7.5)],
    ["l", "M24 21v7M10 24.5v.1M38 24.5v.1"],
  ],
  card: [
    ["w", box(3, 10, 42, 29, 5), PURPLE],
    ["k", box(3, 16, 42, 7)],
    ["y", box(9, 28, 10, 6, 1.5)],
  ],
};

const FILL = { w: "#fff", y: "#ffd21f", k: "#111", l: "none" };

export function ArtIcon({ name, plain, className = "size-7" }: { name: ArtName; plain?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" stroke="#111" strokeLinecap="round" strokeLinejoin="round">
      {ART[name].map(([kind, d, color, width = 2.7], i) => (
        <path key={i} d={d} fill={(!plain && color) || FILL[kind]} strokeWidth={width} />
      ))}
    </svg>
  );
}
