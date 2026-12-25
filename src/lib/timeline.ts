import { addDays, daysBetween, shortMonth } from "./format";

/** แถบเวลา: ตำแหน่งเป็น % ของช่วงที่แสดง (from = ขอบซ้าย, days = จำนวนวันทั้งแถบ) */
export type Tick = { at: number; label: string };

const pct = (n: number) => Math.round(n * 1000) / 10;

/** ขีดวันที่ 1 ของแต่ละเดือน หลังวันเริ่ม */
export function monthTicks(from: string, days: number): Tick[] {
  const out: Tick[] = [];
  let [y, m] = from.split("-").map(Number);
  if (!from.endsWith("-01")) [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  for (;;) {
    const first = `${y}-${String(m).padStart(2, "0")}-01`;
    const d = daysBetween(from, first);
    if (d >= days) return out;
    out.push({ at: pct(d / days), label: shortMonth(first.slice(0, 7)).split(" ")[0] });
    [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  }
}

/** ขีดวันที่ ห่างเท่ากัน ไม่เกิน max ขีด */
export function dayTicks(from: string, days: number, max = 7): Tick[] {
  const step = Math.ceil(days / max);
  return Array.from({ length: Math.ceil(days / step) }, (_, i) => ({ at: pct((i * step) / days), label: String(Number(addDays(from, i * step).slice(8))) }));
}

/**
 * แถบตั้งแต่ต้นวัน start ถึงสิ้นวัน end · ส่วนที่เลยขอบถูกตัด (before/after บอกว่าเลยขอบไหน)
 * สั้นมากหรืออยู่นอกช่วง = กว้างอย่างน้อย min% ติดขอบ จะได้ยังมองเห็น
 */
export function span(from: string, days: number, start: string, end: string, min = 4) {
  const a = daysBetween(from, start);
  const b = daysBetween(from, end) + 1;
  const clip = (n: number) => Math.max(0, Math.min(days, n));
  const width = Math.max(min, pct((clip(b) - clip(a)) / days));
  return { left: Math.min(pct(clip(a) / days), 100 - width), width, before: a < 0, after: b > days };
}

/** เส้นแบ่งบนราง วาดเป็นพื้นหลังชุดเดียวใช้ร่วมทุกแถว */
export const tickGrid = (ticks: Tick[]) => ticks.filter((t) => t.at > 0).map((t) => `linear-gradient(#ddd7c6 0 0) ${t.at}% 0 / 1px 100% no-repeat`).join(", ");
