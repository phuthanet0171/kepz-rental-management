/**
 * หมวดรายการเช่า: กิจการเดียวอาจมีหลายหมวด (เช่น หอพัก + ที่จอดรถ + ชุดให้เช่า)
 * หน้า "รายการเช่า" ผังสถานที่ และแม่แบบสัญญา แยกตามหมวด ไม่ปนกัน
 * ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
 *
 * หมวดแบ่งเป็น 3 กลุ่ม:
 * - สถานที่ (place): หอพัก ออฟฟิศ ห้องเก็บของ ที่จอดรถ แผงตลาด · มีผัง · รายเดือน = ทำสัญญา · รายวัน = เก็บค่าเช่ารายวัน (ไม่มีส่งของ/รับคืน)
 * - สิ่งของ (thing): รถ เสื้อผ้า/ชุด เครื่องประดับ อุปกรณ์ · ไม่มีผัง · รายวัน = จอง → ส่งของ → รับคืน
 * - อื่นๆ (misc): สิ่งที่ไม่เข้า 2 กลุ่มแรก · วิธีเช่าเหมือนสิ่งของทุกอย่าง (ไม่มีผัง จอง/ทำสัญญา ใช้บัตรประชาชน)
 */
import { toRatePeriod } from "./bookings";

export type Category = "storage" | "dorm" | "office" | "parking" | "market" | "vehicle" | "clothing" | "jewelry" | "equipment" | "other" | "misc";

/** กลุ่มของหมวด: สถานที่ / สิ่งของ / อื่นๆ */
export type RentKind = "place" | "thing" | "misc";
export const RENT_KINDS: RentKind[] = ["place", "thing", "misc"];
export const KIND_LABEL: Record<RentKind, string> = { place: "สถานที่", thing: "สิ่งของ", misc: "อื่นๆ" };

/** หัวข้อในตารางเลือกหมวด (หน้าตั้งค่าครั้งแรก และหน้าเพิ่มสิ่งที่ให้เช่า) · สถานที่ 6 หมวด สิ่งของและอื่นๆ 5 หมวด ช่องเท่ากันทุกช่อง (.pick-grid) */
export const PICK_GROUPS: { label: string; kinds: RentKind[] }[] = [
  { label: "สถานที่", kinds: ["place"] },
  { label: "สิ่งของ และอื่นๆ", kinds: ["thing", "misc"] },
];

export type CategoryInfo = {
  key: Category;
  /** ชื่อหมวด เช่น "หอพัก" */
  label: string;
  /** ลักษณนาม: 3 ห้อง / 3 ช่อง / 3 ชิ้น */
  unit: string;
  /** ของ 1 ชิ้นในหมวดนี้ เรียกว่าอะไรในสัญญา */
  thing: string;
  /** สถานที่ สิ่งของ หรืออื่นๆ */
  kind: RentKind;
};

export const CATEGORIES: CategoryInfo[] = [
  { key: "dorm", label: "หอพัก ห้องเช่า", unit: "ห้อง", thing: "ห้องพัก", kind: "place" },
  { key: "office", label: "ออฟฟิศ", unit: "ห้อง", thing: "สำนักงาน", kind: "place" },
  { key: "storage", label: "ห้องเก็บของ", unit: "ห้อง", thing: "ห้องเก็บของ", kind: "place" },
  { key: "parking", label: "ที่จอดรถ", unit: "ช่อง", thing: "ที่จอดรถ", kind: "place" },
  { key: "market", label: "แผงตลาด", unit: "แผง", thing: "แผงขายของ", kind: "place" },
  { key: "other", label: "พื้นที่อื่นๆ", unit: "ที่", thing: "พื้นที่เช่า", kind: "place" },
  { key: "vehicle", label: "รถเช่า", unit: "คัน", thing: "รถ", kind: "thing" },
  { key: "clothing", label: "เสื้อผ้า / ชุด", unit: "ชุด", thing: "ชุด", kind: "thing" },
  { key: "jewelry", label: "เครื่องประดับ", unit: "ชิ้น", thing: "เครื่องประดับ", kind: "thing" },
  { key: "equipment", label: "อุปกรณ์", unit: "ชิ้น", thing: "อุปกรณ์", kind: "thing" },
  { key: "misc", label: "อื่นๆ", unit: "รายการ", thing: "ทรัพย์สิน", kind: "misc" },
];

/** หมวดใหม่ที่ต้องรัน 0032 ก่อน (ฐานข้อมูลเดิมยังไม่รับค่านี้) */
export const NEEDS_0032 = new Set<Category>(["clothing", "jewelry"]);

/** หมวดที่ฐานข้อมูลยังไม่รับ = ต้องรันไฟล์ไหนก่อน (ใช้ในข้อความแจ้งเตือนตอนบันทึก) */
export function categorySql(list: Iterable<Category>): string {
  const all = new Set(list);
  // 0042 รับทุกหมวดรวม misc ด้วย
  if (all.has("office")) return "0042_office.sql";
  return all.has("misc") ? "0041_other_things.sql" : "0032_places_things.sql";
}

/** หมวดสถานที่ = มีผัง (ห้อง ช่องจอด แผง) · สิ่งของ (รถ ชุด เครื่องประดับ อุปกรณ์) ไม่ต้องจัดผัง เพิ่มเป็นรายการ */
export const PLAN_CATEGORIES = new Set<Category>(CATEGORIES.filter((c) => c.kind === "place").map((c) => c.key));
export function hasFloorPlan(c: Category | null | undefined): boolean {
  return !c || PLAN_CATEGORIES.has(c);
}

/** สถานที่ สิ่งของ หรืออื่นๆ (ไม่รู้หมวด = สถานที่ แบบเดิม) */
export function kindOf(c: Category | string | null | undefined): RentKind {
  return isCategory(c) ? categoryInfo(c).kind : "place";
}

/**
 * วิธีเช่าของประเภทนี้:
 * - month = สถานที่/ของรายเดือน → ทำสัญญา ออกบิล
 * - daily = สถานที่รายวัน (แผงตลาด ที่จอดรายวัน) → เก็บค่าเช่ารายวัน ได้ใบเสร็จทันที
 * - booking = สิ่งของรายวัน → จอง ส่งของ รับคืน
 */
export type RentFlow = "month" | "daily" | "booking";
export function flowOf(t: { category?: string | null; kind?: string | null; rate_period?: string | null; name?: string | null }): RentFlow {
  if (toRatePeriod(t.rate_period) !== "day") return "month";
  return kindOf(categoryOf(t)) === "place" ? "daily" : "booking";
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
  if (short && /(เครื่องประดับ|แหวน|สร้อย|ต่างหู|กำไล|เพชร|มงกุฎ)/.test(name)) return "jewelry";
  if (short && /(ชุด|เสื้อ|เดรส|ราตรี|เจ้าสาว|กางเกง|กระโปรง|สูท|คอสเพลย์)/.test(name)) return "clothing";
  if (short) return "equipment";
  if (/(ออฟฟิศ|สำนักงาน)/.test(name)) return "office";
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
  if (category === "office") return { label: "ใช้ประกอบกิจการ", placeholder: "เช่น สำนักงานบัญชี ขายออนไลน์" };
  if (category === "storage") return { label: "เพื่อใช้เก็บ", placeholder: "เช่น เฟอร์นิเจอร์ เอกสาร สินค้า" };
  return { label: "ใช้เพื่อ", placeholder: "เช่น ใช้งานส่วนตัว" };
}

/** รหัสของชิ้นถัดไปต่อจากของเดิมในสาขา เช่น ตัวย่อ E มี E-01..E-10 → E-11, E-12 (ของเดิมเขียนติดกันแบบ E10 → E11) */
export function nextItemCodes(prefix: string, existing: Iterable<string>, count: number): string[] {
  const p = prefix.trim().toUpperCase() || "X";
  const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(-?)(\\d+)$`);
  let n = 0;
  let dash = "-";
  for (const c of existing) {
    const m = c.toUpperCase().match(re);
    if (!m || Number(m[2]) <= n) continue;
    n = Number(m[2]);
    dash = m[1];
  }
  return Array.from({ length: count }, () => `${p}${dash}${String(++n).padStart(2, "0")}`);
}
