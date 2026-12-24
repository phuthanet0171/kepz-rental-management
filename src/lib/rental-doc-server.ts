import "server-only";
import { categoryOf } from "./categories";
import { docFor, docsOf, type DocKind, type TenantDocs } from "./rental-docs";
import type { createClient } from "./supabase/server";
import type { Tenant } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

/** บัตรที่ต้องใช้กับของชิ้นนี้ (ดูจากหมวดของประเภท) · null = ไม่ต้องใช้ */
export async function docOfUnit(supabase: Db, unitId: string): Promise<DocKind | null> {
  const { data: u } = await supabase.from("units").select("unit_type_code").eq("id", unitId).maybeSingle();
  if (!u) return null;
  // select * : หมวด (0025) อาจยังไม่มีคอลัมน์
  const { data: t } = await supabase.from("unit_types").select("*").eq("code", u.unit_type_code).maybeSingle();
  return t ? docFor(categoryOf(t), t.name) : null;
}

export type TenantWithDocs = { id: string; full_name: string; phone: string; docs: TenantDocs };

/** ผู้เช่าสำหรับช่องเลือกในฟอร์ม: ส่งไปแค่ว่ามีบัตรอะไรแล้ว ไม่ส่งเลขบัตรหรือที่อยู่ไฟล์ */
export const toPicker = (t: Tenant): TenantWithDocs => ({ id: t.id, full_name: t.full_name, phone: t.phone, docs: docsOf(t) });
