/**
 * หมวดของให้เช่า: กิจการเดียวอาจมีหลายหมวด (เช่น หอพัก + ที่จอดรถ + ชุดให้เช่า)
 * หน้า "ของให้เช่า" ผังสถานที่ และแม่แบบสัญญา แยกตามหมวด ไม่ปนกัน
 * ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
 */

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

const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const ORDER = new Map(CATEGORIES.map((c, i) => [c.key, i]));

export function isCategory(v: unknown): v is Category {
  return typeof v === "string" && BY_KEY.has(v as Category);
}

export function categoryInfo(c: Category): CategoryInfo {
  return BY_KEY.get(c) ?? CATEGORIES[CATEGORIES.length - 1];
}

/**
 * หมวดของประเภทของให้เช่า: ใช้ค่าที่บันทึกไว้ (0025) ถ้ายังไม่มีให้เดาจากวิธีคิดราคา ชนิด และชื่อ
 * (กติกาเดียวกับที่ 0025 ใช้แปลงข้อมูลเดิม)
 */
export function categoryOf(t: { category?: string | null; kind?: string | null; rate_period?: string | null; name?: string | null }): Category {
  if (isCategory(t.category)) return t.category;
  const name = t.name ?? "";
  const short = t.rate_period === "day" || t.rate_period === "hour";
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
