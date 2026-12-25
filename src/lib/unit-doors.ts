import type { UnitStatus } from "./types";

/** ประตู (ที่ให้เช่า 1 แห่ง) บนหน้าแรกของสาขา */
export type Door = { id: string; code: string; sort: number; status: UnitStatus };

/**
 * สถานะจริงของวันนี้: รายเดือน = ตามสัญญา (มากับ v_units) · รายวัน = ตามการจองหรือค่าเช่าที่เก็บวันนี้ (v_units ไม่รู้)
 * busy = รหัสของที่มีคนเช่าอยู่วันนี้
 */
export function statusToday(status: UnitStatus, monthly: boolean, busy: boolean): UnitStatus {
  if (monthly || status === "maintenance" || status === "inactive") return status;
  return busy ? "occupied" : "available";
}

/** ชื่อยาว (เช่น ทะเบียนรถ) กินหลายช่อง (ช่องละ 44px ห่าง 6px · สูงสุด 4) ประตูบานอื่นยังเล็กเท่าเดิม · ไม่นับสระบน-ล่างและวรรณยุกต์ */
export function doorSpan(code: string): number {
  const letters = code.replace(/\p{M}/gu, "").length;
  return Math.min(4, Math.max(1, Math.ceil((letters * 8 + 18) / 50)));
}

const RANK: Record<UnitStatus, number> = { available: 0, maintenance: 1, occupied: 2, inactive: 3 };

/** เรียงตามประเภทแล้วตามเลขห้อง · เยอะเกินจอ: เอาที่ว่างขึ้นก่อน แล้วบอกว่าเหลืออีกกี่แห่ง (ช่องสุดท้าย) */
export function pickDoors<T extends Door>(list: T[], max = 42): { shown: T[]; more: number } {
  const byCode = (a: T, b: T) => a.sort - b.sort || a.code.localeCompare(b.code, "th", { numeric: true });
  const all = [...list].sort(byCode);
  if (all.length <= max) return { shown: all, more: 0 };
  const shown = all.sort((a, b) => RANK[a.status] - RANK[b.status] || byCode(a, b)).slice(0, max - 1);
  return { shown, more: list.length - shown.length };
}

/** จำนวนของแต่ละประเภทในสาขา: มีคนเช่า / ว่าง / ปิดปรับปรุง · ประเภทที่สาขานี้ไม่มีเลย = ไม่คืนมา */
export function typeSlots(units: { type: string; status: UnitStatus }[]) {
  const map = new Map<string, { total: number; taken: number; free: number; shut: number }>();
  for (const u of units) {
    if (u.status === "inactive") continue;
    const s = map.get(u.type) ?? { total: 0, taken: 0, free: 0, shut: 0 };
    s.total++;
    if (u.status === "occupied") s.taken++;
    else if (u.status === "available") s.free++;
    else s.shut++;
    map.set(u.type, s);
  }
  return map;
}
