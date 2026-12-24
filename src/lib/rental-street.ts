import type { Category } from "./categories";

/** ของบนหลังคารถ 3 ชิ้น: หมวดที่กิจการให้เช่า ไม่ครบ 3 ก็วนซ้ำด้วยสีอื่น (alt) */
export function vanLoad(categories: Category[]): { category: Category; alt: number }[] {
  const list = [...new Set(categories)];
  if (list.length === 0) list.push("other");
  return [0, 1, 2].map((i) => ({ category: list[i % list.length], alt: Math.floor(i / list.length) }));
}

/**
 * ขนาดตัวหนังสือชื่อกิจการบนข้างรถ (หน่วยเดียวกับ viewBox กว้าง 236)
 * นับเฉพาะตัวที่กินความกว้าง สระบน/ล่างและวรรณยุกต์ไม่นับ
 */
export function nameSize(name: string): number {
  const wide = [...name.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "")].length;
  if (wide <= 11) return 18;
  if (wide <= 14) return 15;
  return wide <= 28 ? 14 : 12;
}
