/**
 * หมวดรายการเช่า: กิจการเดียวอาจมีหลายหมวด (เช่น หอพัก + ที่จอดรถ + ชุดให้เช่า)
 * หน้า "รายการเช่า" ผังสถานที่ และแม่แบบสัญญา แยกตามหมวด ไม่ปนกัน
 * ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
 */
import { toRatePeriod } from "./bookings";

export type Category = "storage" | "dorm" | "parking" | "market" | "vehicle" | "equipment" | "other";

export type CategoryInfo = {
  key: Category;
  /** ชื่อหมวด เช่น "หอพัก" */
  label: string;
  /** ลักษณนาม: 3 ห้อง / 3 ช่อง / 3 ชิ้น */
  unit: string;
  /** ของ 1 ชิ้นในหมวดนี้ เรียกว่าอะไรในสัญญา */
  thing: string;
};

export const CATEGORIES: CategoryInfo[] = [
  { key: "dorm", label: "หอพัก ห้องเช่า", unit: "ห้อง", thing: "ห้องพัก" },
  { key: "storage", label: "ห้องเก็บของ", unit: "ห้อง", thing: "ห้องเก็บของ" },
  { key: "parking", label: "ที่จอดรถ", unit: "ช่อง", thing: "ที่จอดรถ" },
  { key: "market", label: "แผงตลาด", unit: "แผง", thing: "แผงขายของ" },
  { key: "vehicle", label: "รถเช่า", unit: "คัน", thing: "รถ" },
  { key: "equipment", label: "ชุดและอุปกรณ์", unit: "ชิ้น", thing: "สิ่งของ" },
  { key: "other", label: "อื่นๆ", unit: "ชิ้น", thing: "ทรัพย์สิน" },
];

/** หมวดที่มีผังสถานที่ (ห้อง ช่องจอด แผง) · ของให้เช่า (ชุด อุปกรณ์ รถ) ไม่ต้องจัดผัง เพิ่มเป็นรายการ */
export const PLAN_CATEGORIES = new Set<Category>(["dorm", "storage", "parking", "market", "other"]);
export function hasFloorPlan(c: Category | null | undefined): boolean {
  return !c || PLAN_CATEGORIES.has(c);
}

const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const ORDER = new Map(CATEGORIES.map((c, i) => [c.key, i]));

export function isCategory(v: unknown): v is Category {
  return typeof v === "string" && BY_KEY.has(v as Category);
}

export function categoryInfo(c: Category): CategoryInfo {
  return BY_KEY.get(c) ?? CATEGORIES[CATEGORIES.length - 1];
}

/**
 * หมวดของประเภทรายการเช่า: ใช้ค่าที่บันทึกไว้ (0025) ถ้ายังไม่มีให้เดาจากวิธีคิดราคา ชนิด และชื่อ
 * (กติกาเดียวกับที่ 0025 ใช้แปลงข้อมูลเดิม)
 */
export function categoryOf(t: { category?: string | null; kind?: string | null; rate_period?: string | null; name?: string | null }): Category {
  if (isCategory(t.category)) return t.category;
  const name = t.name ?? "";
  const short = toRatePeriod(t.rate_period) === "day";
  if (short && /(รถ|มอเตอร์ไซค์|จักรยาน)/.test(name)) return "vehicle";
  if (/(แผง|บูธ|ล็อก|ล็อค)/.test(name)) return "market";
  if (short) return "equipment";
  if (t.kind === "parking" || /จอด/.test(name)) return "parking";
  if (/(หอ|ห้องพัก|ห้องแอร์|ห้องพัดลม|อพาร์ต|คอนโด|บ้านเช่า|ห้องเช่า|แอร์|พัดลม)/.test(name)) return "dorm";
  return "storage";
}

/** หมวดที่มีอยู่จริง เรียงตามลำดับมาตรฐาน */
export function sortCategories(list: Iterable<Category>): Category[] {
  return [...new Set(list)].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));
}

/**
 * ช่องข้อความที่พิมพ์ลงสัญญาตามหมวดของห้อง (ทะเบียนรถ / ของที่เก็บ / สินค้าที่ขาย)
 * หอพักไม่มีช่องนี้ → null
 */
export function purposeFieldOf(category: string | null | undefined, isParking = false): { label: string; placeholder: string } | null {
  if (category === "dorm") return null;
  if (isParking || category === "parking") return { label: "ทะเบียนรถ", placeholder: "เช่น กข 1234 กรุงเทพมหานคร" };
  if (category === "market") return { label: "ขายสินค้าประเภท", placeholder: "เช่น อาหาร เสื้อผ้า ของใช้" };
  if (category === "storage") return { label: "เพื่อใช้เก็บ", placeholder: "เช่น เฟอร์นิเจอร์ เอกสาร สินค้า" };
  return { label: "ใช้เพื่อ", placeholder: "เช่น ใช้งานส่วนตัว" };
}

/** รหัสของชิ้นถัดไปต่อจากของเดิมในสาขา เช่น ตัวย่อ E มี E-01..E-10 → E-11, E-12 */
export function nextItemCodes(prefix: string, existing: Iterable<string>, count: number): string[] {
  const p = prefix.trim().toUpperCase() || "X";
  const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-?(\\d+)$`);
  let n = 0;
  for (const c of existing) n = Math.max(n, Number(c.toUpperCase().match(re)?.[1] ?? 0));
  return Array.from({ length: count }, () => `${p}-${String(++n).padStart(2, "0")}`);
}
