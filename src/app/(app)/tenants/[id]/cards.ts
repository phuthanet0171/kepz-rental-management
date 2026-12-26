import { docFor } from "@/lib/rental-docs";
import { idNumberLabel } from "@/lib/thai-validate";
import type { Tenant } from "@/lib/types";

/** has = มีรูป · none = ยังไม่แนบ · off = ยังไม่ได้รัน SQL ของบัตรนี้ */
export type CardState = "has" | "none" | "off";
const stateOf = (path: string | null | undefined): CardState => (path === undefined ? "off" : path ? "has" : "none");

/** บัตรของผู้เช่า: มีอะไรแล้ว ยังขาดอะไร (ผู้เช่าเก่าที่เพิ่มก่อนบังคับ อาจยังไม่มีเลขหรือรูป) */
export function tenantCards(t: Tenant, types: { category: Parameters<typeof docFor>[0]; name: string }[], rentingTypes: string[], today: string) {
  const company = t.tenant_type === "company";
  const id = stateOf(t.id_card_path);
  const license = stateOf(t.license_path);
  // ใบขับขี่: แสดงเมื่อกิจการให้เช่ารถ หรือเคยแนบไว้แล้ว · กำลังเช่ารถอยู่แต่ไม่มีใบ = เตือน
  const cars = new Set(types.filter((x) => docFor(x.category, x.name) === "license").map((x) => x.name));
  const missing = [
    !t.id_number && idNumberLabel(t),
    !company && id === "none" && "รูปบัตร",
    license === "none" && rentingTypes.some((n) => cars.has(n)) && "ใบขับขี่",
  ].filter((x): x is string => Boolean(x));
  return {
    id,
    license,
    showLicense: cars.size > 0 || Boolean(t.license_path),
    licenseExpired: Boolean(t.license_path && t.license_expires_on && t.license_expires_on < today),
    missing,
  };
}
