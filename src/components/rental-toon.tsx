import type { Category } from "@/lib/categories";
import { CatFace, DogFace } from "./pets";

/**
 * ของเช่าทุกหมวด วาดเป็นของจริงเต็มสี (เจ้าของเลือกแบบ A 25 ธ.ค. 2569) · ช่อง 64×64 · สีและเส้นชุดเดียวกับ art-icon.tsx
 * ใช้เป็นสัญลักษณ์หมวด (category-icon.tsx) ภาพการ์ดกลุ่ม (kind-scene.tsx) และถนนหน้าตั้งค่าเสร็จ (rental-street.tsx)
 */
const INK = "#111111";
const RED = "#f2555a";
const YELLOW = "#ffd21f";
const BLUE = "#4aa3f0";
const SKY = "#bfe6ff";
const GREEN = "#43b581";
const ORANGE = "#ff9f43";
const WOOD = "#e8b27a";
const DARK = "#4a3a30";

/** รูปมีขอบ · ไม่ใส่ fill = เส้นอย่างเดียว */
function P({ d, fill = "none", w = 2.8, color = INK }: { d: string; fill?: string; w?: number; color?: string }) {
  return <path d={d} fill={fill} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}
function Box({ at: [x, y, width, height], r = 2, fill, w = 2.8 }: { at: [number, number, number, number]; r?: number; fill: string; w?: number }) {
  return <rect x={x} y={y} width={width} height={height} rx={r} fill={fill} stroke={INK} strokeWidth={w} strokeLinejoin="round" />;
}
function Dot({ at: [cx, cy, r], fill, w = 2.8 }: { at: [number, number, number]; fill: string; w?: number }) {
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={INK} strokeWidth={w} />;
}
function Wheel({ x }: { x: number }) {
  return (
    <>
      <Dot at={[x, 49, 7.5]} fill="#333" w={2.6} />
      <circle cx={x} cy="49" r="2.8" fill="#fff" />
    </>
  );
}
function Spark({ x, y, r }: { x: number; y: number; r: number }) {
  const a = r * 0.2;
  const b = r * 0.8;
  return <P d={`M${x} ${y - r}q${a} ${b} ${r} ${r}-${b} ${a}-${r} ${r}-${a}-${b}-${r}-${r} ${b}-${a} ${r}-${r}z`} fill={YELLOW} w={1.6} />;
}

/** สีสำรอง: ให้เช่าหมวดเดียว ของบนรถและบนเวทีจะได้ไม่เหมือนกันหมด */
const ALT = ["#7cc8f5", "#b6ecc0"];

/** ของเช่า 1 ชิ้น (ใส่ใน <svg> ช่อง 64×64) · alt = สีสำรองลำดับที่เท่าไร */
export function RentalToon({ category, alt = 0 }: { category: Category; alt?: number }) {
  const c = (main: string) => (alt > 0 ? ALT[(alt - 1) % ALT.length] : main);
  switch (category) {
    case "dorm":
      return (
        <>
          <Box at={[8, 13, 48, 46]} fill="#fff1d6" />
          <Box at={[4, 6, 56, 9]} r={3} fill={c(RED)} />
          {[12, 27.5, 43].map((x, i) => (
            <Box key={x} at={[x, 20, 9, 10]} r={1} fill={i === 1 ? YELLOW : SKY} w={2.4} />
          ))}
          <P d="M8 36h48" />
          {[BLUE, YELLOW, GREEN].map((color, i) => (
            <Box key={color} at={[12 + i * 15.5, 42, 9, 17]} r={1} fill={color} w={2.4} />
          ))}
        </>
      );
    case "office":
      return (
        <>
          <Box at={[38, 24, 20, 35]} fill={c(BLUE)} />
          <P d="M44 32h.1M51 32h.1M44 40h.1M51 40h.1M44 48h.1M51 48h.1" w={4} color="#fff" />
          <Box at={[7, 4, 33, 55]} r={3} fill={SKY} />
          <P d="M7 15h33M7 26h33M7 37h33M18 4v42M29 4v42" w={2.2} />
          <P d="M10.5 12l4-4.5M10.5 23l4-4.5M21.5 23l4-4.5" w={2.2} color="#fff" />
          <Box at={[17, 46, 13, 13]} r={1} fill={YELLOW} w={2.6} />
        </>
      );
    case "storage":
      return (
        <>
          <Box at={[4, 6, 56, 53]} r={3} fill={c(ORANGE)} />
          <P d="M14 13h20" w={3.4} color="#fff" />
          <Box at={[11, 20, 42, 39]} r={1} fill={DARK} />
          <Box at={[35, 45, 14, 14]} r={1} fill="#f6cf9c" w={2.4} />
          <Box at={[15, 38, 20, 21]} r={1} fill={WOOD} w={2.6} />
          <P d="M25 38v7" w={2.4} />
          <Box at={[11, 20, 42, 12]} r={1} fill="#e6eaee" w={2.6} />
          <P d="M11 24h42M11 28h42" w={1.8} />
        </>
      );
    case "parking":
      return (
        <>
          <P d="M13 26v33" w={3.4} />
          <Box at={[3, 4, 22, 23]} r={5} fill={alt > 0 ? GREEN : BLUE} />
          <P d="M11 21V10h4.5a3.7 3.7 0 0 1 0 7.4H11" w={3} color="#fff" />
          <Box at={[25, 51, 7, 8]} fill="#333" />
          <Box at={[50, 51, 7, 8]} fill="#333" />
          <P d="M27 38l4-12q1-2 3-2h14q2 0 3 2l4 12z" fill={SKY} />
          <Box at={[21, 37, 40, 17]} r={6} fill={c(YELLOW)} />
          <Dot at={[28, 45, 3]} fill="#fff" w={2} />
          <Dot at={[54, 45, 3]} fill="#fff" w={2} />
          <P d="M36 46h10" w={2.6} />
        </>
      );
    case "market": {
      const canopy = "M10 6h44l6 14a5.8 5.8 0 0 1-11.2 0 5.8 5.8 0 0 1-11.2 0 5.8 5.8 0 0 1-11.2 0 5.8 5.8 0 0 1-11.2 0 5.8 5.8 0 0 1-11.2 0z";
      return (
        <>
          <P d="M10 24v34M54 24v34" w={3} />
          <Dot at={[18, 35, 5]} fill={RED} w={2.4} />
          <Dot at={[28, 35, 5]} fill={ORANGE} w={2.4} />
          <Dot at={[38, 35, 5]} fill={GREEN} w={2.4} />
          <Dot at={[47, 35.5, 4.5]} fill={YELLOW} w={2.4} />
          <Box at={[5, 38, 54, 21]} r={3} fill={WOOD} />
          <P d="M5 47h54" w={2.2} />
          <Box at={[24, 44, 16, 10]} r={1} fill="#fff" w={2.2} />
          <P d="M29 49h6" w={2.4} />
          <path d={canopy} fill="#fff" />
          <path
            d="M10 6h8.8l-3.4 14a5.6 5.6 0 0 1-11.2 0zM27.6 6h8.8l1.2 14a5.6 5.6 0 0 1-11.2 0zM45.2 6H54l6 14a5.6 5.6 0 0 1-11.2 0z"
            fill={c(RED)}
          />
          <P d={canopy} />
        </>
      );
    }
    case "vehicle":
      return (
        <>
          <P d="M4 48V38q0-6 6-7l9-2 8-11q2-3 6-3h11q4 0 6 4l5 10q6 1 6 8v11z" fill={c(RED)} />
          <P d="M23 29l6.5-9q1-1.5 3-1.5H36V29z" fill={SKY} w={2.4} />
          <P d="M40 18.5h4q2 0 3 2l4 8.5H40z" fill={SKY} w={2.4} />
          <P d="M38 33v12M42 35h4" w={2.2} />
          <Box at={[4, 37, 6, 5]} fill={YELLOW} w={2.2} />
          <Wheel x={17} />
          <Wheel x={47} />
        </>
      );
    case "clothing":
      return (
        <>
          <P d="M32 12V9.5q4-1 4-4t-4-3-4 2.5" w={2.6} />
          <P d="M32 12L17 21M32 12l15 9" />
          <P d="M22 17l4 8q6 4 12 0l4-8 4 3-4 14 13 23q-23 6-46 0l13-23-4-14z" fill={c("#f78fc4")} />
          <P d="M24 44l-4 13M32 45v14M40 44l4 13" w={2} color={alt > 0 ? INK : "#c2387f"} />
          <P d="M23 33q9 4 18 0l1 4q-10 4-20 0z" fill={YELLOW} w={2.2} />
        </>
      );
    case "jewelry":
      return (
        <>
          <circle cx="32" cy="45" r="13" fill="none" stroke={INK} strokeWidth="9.6" />
          <circle cx="32" cy="45" r="13" fill="none" stroke={YELLOW} strokeWidth="4.4" />
          <P d="M20 5h24l9 11-21 20-21-20z" fill={alt > 0 ? ["#f9a8d4", "#b6ecc0"][(alt - 1) % 2] : "#9fe4f7"} />
          <P d="M11 16h42M26 5l-4 11 10 20 10-20-4-11" w={2.2} />
          <Spark x={54} y={36} r={7} />
          <Spark x={9} y={33} r={5} />
        </>
      );
    case "equipment":
      return (
        <>
          <P d="M9 28v31M55 28v31" w={3} />
          <path d="M32 5L60 28H4z" fill="#fff" />
          <path d="M32 5l-9 23H4zM32 5l9 23h19z" fill={c(ORANGE)} />
          <P d="M32 5L60 28H4zM32 5l-9 23M32 5l9 23" />
          <P d="M22 38l3-4h9l3 4z" fill="#777" w={2.4} />
          <Box at={[14, 38, 36, 21]} r={4} fill="#5c6470" />
          <Dot at={[32, 48.5, 7.5]} fill={SKY} w={2.6} />
          <Dot at={[32, 48.5, 3]} fill={BLUE} w={2} />
          <circle cx="44" cy="43" r="2" fill={RED} />
        </>
      );
    case "misc":
      return (
        <>
          <g transform="translate(24 1) scale(.4)">
            <DogFace line={4.4} />
          </g>
          <g transform="translate(0 20) scale(.43)">
            <CatFace line={4.1} />
          </g>
        </>
      );
    default:
      // พื้นที่อื่นๆ: หมุดปักบนที่ดิน
      return (
        <>
          <P d="M3 48l13-13h32l13 13-10 11H13z" fill={c(GREEN)} />
          <P d="M22 35L13 59M42 35l9 24" w={2} color="#fff" />
          <P d="M3 48l13-13h32l13 13-10 11H13z" />
          <P d="M32 50C22 38 17 31 17 22a15 15 0 0 1 30 0c0 9-5 16-15 28z" fill={RED} />
          <Dot at={[32, 21.5, 5.5]} fill="#fff" w={2.6} />
        </>
      );
  }
}
