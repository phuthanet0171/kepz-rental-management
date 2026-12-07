import type { Draft } from "@/lib/onboarding";

/**
 * สีของรายการเช่าแต่ละแบบ (ชุดเดียวกับผังในแอป: เหลือง ฟ้า เขียว …)
 * ใช้ทั้งช่องตัวอย่างในการ์ดแต่ละแบบและผังตัวอย่างด้านข้าง ผู้ใช้จะโยงได้ว่าแบบไหนคือช่องไหน
 */
const TONES = [
  "border-[#d9ae00] bg-brand",
  "border-[#3b82f6] bg-[#bfdbfe]",
  "border-[#22c55e] bg-[#bbf7d0]",
  "border-[#ec4899] bg-[#fbcfe8]",
  "border-[#f97316] bg-[#fed7aa]",
  "border-[#8b5cf6] bg-[#ddd6fe]",
];

export function toneOf(d: Pick<Draft, "groups">, id: string) {
  const i = d.groups.findIndex((g) => g.id === id);
  return TONES[Math.max(0, i) % TONES.length];
}
