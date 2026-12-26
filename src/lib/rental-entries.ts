/**
 * "สิ่งที่จะให้เช่า" ที่เจ้าของเพิ่มเอง (หน้าเพิ่มของให้เช่า และขั้นที่ 2 ของการเพิ่มสาขา)
 * 1 รายการ = 1 แบบ: แบบที่มีอยู่แล้ว (typeCode) หรือแบบใหม่ที่ตั้งชื่อ ราคา วิธีคิดเงินเอง
 * ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ (ตรวจกติกาชุดเดียวกัน)
 */
import { toRatePeriod } from "./bookings";
import { type Category, categoryInfo, categoryOf, isCategory, kindOf, nextItemCodes } from "./categories";
import { presetGroups } from "./onboarding";
import type { UnitType } from "./types";

export type RentalPeriod = "month" | "day";

export type RentalEntry = {
  key: string;
  category: Category;
  /** แบบที่มีอยู่แล้ว · null = สร้างแบบใหม่ */
  typeCode: string | null;
  name: string;
  /** อักษรหน้ารหัส เช่น A → A-01 */
  prefix: string;
  count: number | null;
  price: number | null;
  period: RentalPeriod;
  size: string;
  deposit: number | null;
  lateFee: number | null;
  /** ตั้งชื่อเองทีละบรรทัด (null = ให้ระบบเรียงรหัสให้) */
  names: string | null;
};

/** แบบที่กิจการมีอยู่แล้ว (ราคาเป็นของสาขาที่กำลังเพิ่ม) */
export type KnownType = {
  code: string;
  prefix: string;
  name: string;
  category: Category;
  period: RentalPeriod;
  price: number;
  size: string | null;
  /** มัดจำและค่าปรับคืนช้าของแบบ (เฉพาะของที่จองรายวัน) */
  deposit?: number;
  lateFee?: number;
};

export const MAX_PER_ENTRY = 500;
export const MAX_ENTRIES = 20;

/** สิ่งของ/อื่นๆ รายวัน = จอง ส่ง คืน จึงมีมัดจำและค่าปรับคืนช้า */
export const hasBookingTerms = (e: Pick<RentalEntry, "category" | "period">) => e.period === "day" && kindOf(e.category) !== "place";

export function newEntry(category: Category, usedPrefixes: Iterable<string>, key: string): RentalEntry {
  const g = presetGroups([category], new Set(usedPrefixes))[0];
  return {
    key,
    category,
    typeCode: null,
    name: "",
    prefix: g.prefix,
    count: null,
    price: null,
    period: g.period === "day" ? "day" : "month",
    size: "",
    deposit: null,
    lateFee: null,
    names: null,
  };
}

export function entryFromType(t: KnownType, key: string, count: number | null = 1): RentalEntry {
  return {
    key,
    category: t.category,
    typeCode: t.code,
    name: t.name,
    prefix: t.prefix,
    count,
    price: t.price,
    period: t.period,
    size: t.size ?? "",
    deposit: t.deposit ?? null,
    lateFee: t.lateFee ?? null,
    names: null,
  };
}

export const nameLines = (v: string) =>
  v
    .split(/\r?\n/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

export const entryCount = (e: RentalEntry) => (e.names !== null ? nameLines(e.names).length : (e.count ?? 0));

/** รหัสที่จะได้ (ต่อจากของเดิมในสาขา) */
export function entryCodes(e: RentalEntry, taken: Iterable<string>): string[] {
  if (e.names !== null) return nameLines(e.names);
  const n = e.count ?? 0;
  return Number.isInteger(n) && n > 0 && n <= MAX_PER_ENTRY ? nextItemCodes(e.prefix, taken, n) : [];
}

/** สิ่งที่ยังไม่ครบหรือไม่ถูกของรายการนี้ (null = พร้อมบันทึก) */
export function entryError(e: RentalEntry): string | null {
  const what = e.name.trim() || categoryInfo(e.category).label;
  if (!e.name.trim()) return `กรุณาตั้งชื่อของหมวด${categoryInfo(e.category).label}`;
  if (e.name.trim().length > 60) return `ชื่อ "${what.slice(0, 20)}…" ยาวเกิน 60 ตัวอักษร`;
  if (!/^[A-Z0-9]{1,6}$/.test(e.prefix)) return `อักษรหน้ารหัสของ "${what}" ใช้ A–Z และตัวเลข ไม่เกิน 6 ตัว`;
  const names = e.names !== null ? nameLines(e.names) : null;
  if (names?.some((n) => n.length > 20)) return `ชื่อแต่ละชิ้นของ "${what}" ยาวได้ไม่เกิน 20 ตัวอักษร`;
  const n = entryCount(e);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PER_ENTRY) return `จำนวนของ "${what}" ต้องเป็น 1–${MAX_PER_ENTRY}`;
  if (e.price === null || !Number.isFinite(e.price) || e.price < 0) return `กรุณาใส่ราคาของ "${what}"`;
  if (!e.typeCode && !(e.price > 0)) return `กรุณาใส่ราคาของ "${what}"`;
  for (const v of [e.deposit, e.lateFee]) if (v !== null && (!Number.isFinite(v) || v < 0)) return `มัดจำหรือค่าปรับของ "${what}" ไม่ถูกต้อง`;
  if (e.size.length > 60) return `ขนาดของ "${what}" ยาวเกิน 60 ตัวอักษร`;
  return null;
}

const money = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

/** อ่านรายการที่ส่งมาจากฟอร์ม (ไม่เชื่อค่าจากหน้าเว็บ: ตรวจชนิดและกติกาทุกช่อง) */
export function parseEntries(raw: string): RentalEntry[] | { error: string } {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return { error: "อ่านรายการไม่ได้ กรุณาลองใหม่" };
  }
  if (!Array.isArray(list) || list.length === 0) return { error: "กรุณาเลือกสิ่งที่จะให้เช่าอย่างน้อย 1 อย่าง" };
  if (list.length > MAX_ENTRIES) return { error: `เพิ่มได้ครั้งละไม่เกิน ${MAX_ENTRIES} แบบ` };
  const out: RentalEntry[] = [];
  for (const x of list as Record<string, unknown>[]) {
    if (!x || typeof x !== "object" || !isCategory(x.category)) return { error: "อ่านรายการไม่ได้ กรุณาลองใหม่" };
    const e: RentalEntry = {
      key: String(out.length),
      category: x.category,
      typeCode: typeof x.typeCode === "string" && x.typeCode ? x.typeCode : null,
      name: String(x.name ?? "").trim(),
      prefix: String(x.prefix ?? "").trim().toUpperCase(),
      count: typeof x.count === "number" ? x.count : null,
      price: money(x.price),
      period: x.period === "day" ? "day" : "month",
      size: String(x.size ?? "").trim(),
      deposit: money(x.deposit),
      lateFee: money(x.lateFee),
      names: typeof x.names === "string" ? x.names : null,
    };
    const err = entryError(e);
    if (err) return { error: err };
    out.push(e);
  }
  const types = out.filter((e) => e.typeCode).map((e) => e.typeCode);
  if (new Set(types).size !== types.length) return { error: "เลือกแบบเดียวกันซ้ำ รวมจำนวนไว้ในรายการเดียว" };
  const fresh = out.filter((e) => !e.typeCode);
  if (new Set(fresh.map((e) => e.prefix)).size !== fresh.length) return { error: "อักษรหน้ารหัสซ้ำกัน กรุณาตั้งให้ต่างกัน" };
  if (new Set(fresh.map((e) => e.name)).size !== fresh.length) return { error: "ชื่อซ้ำกัน กรุณาตั้งให้ต่างกัน" };
  return out;
}

/** ประเภทจากฐานข้อมูล → แบบที่มีอยู่แล้วในหน้าเลือก (เรียงตามเดิม) */
export function toKnownTypes(types: UnitType[]): KnownType[] {
  return types.map((t) => ({
    code: t.code,
    prefix: (t.code_prefix || t.code).toUpperCase(),
    name: t.name,
    category: categoryOf(t),
    period: toRatePeriod(t.rate_period) === "day" ? "day" : "month",
    price: Number(t.default_monthly_price),
    size: t.size_label,
    deposit: Number(t.default_deposit) || 0,
    lateFee: Number(t.late_fee) || 0,
  }));
}
