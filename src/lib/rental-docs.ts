import { type Category, kindOf } from "./categories";
import { isPassportNo } from "./thai-validate";
import type { Tenant } from "./types";

/**
 * บัตรที่ต้องมีเมื่อเช่าสิ่งของ และแนบท้ายสัญญา
 * - รถ = ใบขับขี่ (จักรยานปั่นไม่ต้องใช้ใบขับขี่ = บัตรประชาชน)
 * - สิ่งของอื่น และหมวดอื่นๆ = บัตรประชาชน / พาสปอร์ต
 * - สถานที่ (ห้อง ที่จอด แผง) = ไม่แนบในสัญญา (ขอบัตรตอนเพิ่มผู้เช่าอยู่แล้ว)
 */
export type DocKind = "id" | "license";

/** ข้อมูลบัตรของผู้เช่าที่ส่งไปหน้าเว็บ: รู้แค่ว่ามีหรือไม่ ไม่ส่งที่อยู่ไฟล์ */
export type TenantDocs = { company: boolean; passport: boolean; id: boolean; license: boolean; expires: string | null };

export function docFor(category: Category | null | undefined, typeName = ""): DocKind | null {
  if (kindOf(category) === "place") return null;
  const pedal = /จักรยาน/.test(typeName) && !/จักรยานยนต์/.test(typeName);
  return category === "vehicle" && !pedal ? "license" : "id";
}

export function docsOf(t: Pick<Tenant, "tenant_type" | "id_number" | "id_card_path" | "license_path" | "license_expires_on">): TenantDocs {
  const company = t.tenant_type === "company";
  return {
    company,
    passport: !company && isPassportNo(t.id_number),
    id: Boolean(t.id_card_path),
    license: Boolean(t.license_path),
    expires: t.license_expires_on ?? null,
  };
}

/**
 * บัตรที่ต้องใช้มีครบไหม ณ วันรับของ
 * ใบขับขี่หมดอายุก่อนวันรับ = ต้องแนบใบใหม่ · นิติบุคคลไม่มีบัตรประชาชน จึงไม่บังคับ (แต่เช่ารถต้องมีใบขับขี่ของคนขับ)
 */
export function docStatus(kind: DocKind, d: TenantDocs, on: string): "ok" | "missing" | "expired" | "optional" {
  if (kind === "id") return d.id ? "ok" : d.company ? "optional" : "missing";
  if (!d.license) return "missing";
  return d.expires && on && d.expires < on.slice(0, 10) ? "expired" : "ok";
}

export function docLabel(kind: DocKind, who?: { company?: boolean; passport?: boolean } | null): string {
  if (kind === "license") return "ใบขับขี่";
  return who?.company ? "หนังสือรับรอง" : who?.passport ? "พาสปอร์ต" : "บัตรประชาชน";
}
