import "server-only";
import { cache } from "react";
import { loadError } from "./app-errors";
import { toRatePeriod, type RatePeriod } from "./bookings";
import { businessOf, type DocBusiness } from "@/components/print-kit";
import { type Category, categoryOf, ORDER } from "./categories";
import { createClient } from "./supabase/server";
import type { Branch, DocWatermark, Settings, UnitType } from "./types";

const PAGE = 1000;

/**
 * Supabase จำกัดผลลัพธ์ไม่เกิน 1,000 แถวต่อคำขอ ฟังก์ชันนี้ดึงทีละหน้าจนครบ
 * ตัวอย่าง: fetchAll((from, to) => supabase.from("v_units").select("*").order("code").range(from, to))
 */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await build(from, from + PAGE - 1);
    if (res.error) throw loadError("โหลดข้อมูล", res.error);
    const data = (res.data ?? []) as T[];
    rows.push(...data);
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

export async function getSettings(): Promise<Settings> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").eq("id", 1).single();
  if (error) throw loadError("โหลดการตั้งค่า", error);
  return data as Settings;
}

/** ลายน้ำบนเอกสาร (null = ยังไม่ได้รัน migration 0009 หรืออ่านไม่ได้ เอกสารยังพิมพ์ได้ตามปกติ) */
export const getWatermark = cache(async (): Promise<DocWatermark | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("doc_watermark").select("*").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return data as DocWatermark;
});

/** ข้อมูลกิจการบนหัวเอกสาร พร้อมโลโก้ (ถ้าเปิดไว้ในตั้งค่า → เลขและโลโก้เอกสาร) */
export async function docBusiness(s: Settings): Promise<DocBusiness> {
  const wm = await getWatermark();
  return { ...businessOf(s), logo: wm?.show_header ? wm.image : null };
}

/**
 * ประเภทห้อง ถ้าระบุสาขา ราคา (default_monthly_price) และขนาด (size_label) จะเป็นของสาขานั้น
 * (ถ้ายังไม่ได้รัน 0012 จะใช้ราคาตั้งต้นของระบบ)
 */
export async function getUnitTypes(branchId?: string): Promise<UnitType[]> {
  const supabase = await createClient();
  const [{ data, error }, branchRows] = await Promise.all([
    supabase.from("unit_types").select("*").order("sort_order"),
    branchId
      ? supabase
          .from("branch_unit_types")
          .select("unit_type_code, monthly_price, size_label")
          .eq("branch_id", branchId)
          .then(({ data: rows, error: e }) => (e ? [] : (rows ?? [])))
      : Promise.resolve([] as { unit_type_code: string; monthly_price: number; size_label: string | null }[]),
  ]);
  if (error) throw loadError("โหลดประเภทห้อง", error);
  const byCode = new Map(branchRows.map((r) => [r.unit_type_code, r]));
  return ((data ?? []) as UnitType[]).map((t) => {
    const b = byCode.get(t.code);
    return b ? { ...t, default_monthly_price: Number(b.monthly_price), size_label: b.size_label } : t;
  });
}

/**
 * รหัสประเภทของที่คิดราคารายเดือน (ทำสัญญา/ออกบิล/ใบเสนอราคาได้) · ของรายวันใช้การจองแทน
 * อ่านไม่ได้ (ยังไม่ได้รัน 0020) = null แปลว่าทุกประเภทเป็นรายเดือน
 */
export async function getMonthlyTypeCodes(): Promise<Set<string> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("unit_types").select("code, rate_period");
  if (error || !data) return null;
  return new Set((data as { code: string; rate_period: string | null }[]).filter((t) => toRatePeriod(t.rate_period) === "month").map((t) => t.code));
}

/** รหัสประเภทที่เป็นที่จอดรถ (นับเป็น "ช่องจอด" ไม่ใช่ "ห้อง") */
export async function getParkingTypeCodes(): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("unit_types").select("*");
  if (error || !data) return new Set();
  return new Set(
    (data as { code: string; kind?: string | null; category?: string | null }[])
      .filter((t) => t.kind === "parking" || t.category === "parking")
      .map((t) => t.code),
  );
}

export type TypeCategory = {
  code: string;
  name: string;
  category: Category;
  rate_period: RatePeriod;
  sort_order: number;
};

/**
 * ประเภทรายการเช่าทั้งหมดของกิจการ พร้อมหมวด (ยังไม่ได้รัน 0025 = เดาหมวดจากชื่อ/ชนิด)
 * เรียงตามหมวด แล้วตามลำดับประเภท · อ่านไม่ได้ = รายการว่าง (หน้ายังเปิดได้ แค่ไม่แยกหมวด)
 */
export const getTypeCategories = cache(async (): Promise<TypeCategory[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("unit_types").select("*").order("sort_order");
  if (error || !data) return [];
  return (data as (UnitType & { category?: string | null })[])
    .map((t) => ({
      code: t.code,
      name: t.name,
      category: categoryOf(t),
      rate_period: toRatePeriod(t.rate_period),
      sort_order: t.sort_order,
    }))
    .sort((a, b) => (ORDER.get(a.category) ?? 99) - (ORDER.get(b.category) ?? 99) || a.sort_order - b.sort_order);
});

/**
 * แม่แบบสัญญาที่กิจการนี้บันทึกไว้ ("หมวด:month|short" → เนื้อหา) · null = ยังไม่ได้รัน 0025 หรืออ่านไม่ได้ (ใช้แม่แบบตั้งต้น)
 * RLS ให้เห็นเฉพาะของกิจการตัวเองเท่านั้น
 */
export async function getContractTemplates(): Promise<Map<string, string> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("contract_templates").select("category, period, body");
  if (error || !data) return null;
  return new Map((data as { category: string; period: string; body: string }[]).map((r) => [`${r.category}:${r.period}`, r.body]));
}

export async function getBranches({ activeOnly = false } = {}): Promise<Branch[]> {
  const supabase = await createClient();
  let q = supabase.from("branches").select("*").order("created_at");
  if (activeOnly) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw loadError("โหลดข้อมูลสาขา", error);
  return (data ?? []) as Branch[];
}

/** ชื่อสาขา (สำหรับป้าย "กำลังดูเฉพาะสาขา") · ไม่พบ = null */
export async function getBranchName(id: string | null): Promise<string | null> {
  if (!id) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("name").eq("id", id).maybeSingle();
  return (data as { name: string } | null)?.name ?? null;
}
