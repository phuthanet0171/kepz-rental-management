import "server-only";
import { cache } from "react";
import { flowOf } from "./categories";
import { fetchAll } from "./data";
import { addDays, todayTH } from "./format";
import { createClient } from "./supabase/server";

/**
 * ค่าเช่ารายวันของสถานที่ (แผงตลาด ที่จอดรถรายวัน ...) จากตาราง daily_fees (0032)
 * เลือกแผง → ชื่อคนเช่า → รับเงิน → ได้ใบเสร็จทันที · ไม่มีส่งของ/รับคืน/ค่าปรับ
 */
export type DailyFee = {
  id: string;
  receipt_no: string;
  unit_id: string;
  branch_id: string | null;
  fee_date: string;
  payer_name: string;
  payer_phone: string | null;
  amount: number;
  method: "transfer" | "cash" | "credit_card";
  note: string | null;
  is_void: boolean;
  void_reason: string | null;
  created_at: string;
};

/** แผง/ที่ ที่เก็บค่าเช่ารายวันได้ */
export type DailyUnit = {
  id: string;
  code: string;
  branch_id: string;
  unit_type_code: string;
  unit_type_name: string;
  type_sort: number;
  effective_price: number;
  status: string;
};

/** ยังไม่ได้รัน 0032 = ไม่มีตาราง */
export function dailyMissing(err: { code?: string; message?: string } | null | undefined) {
  return Boolean(err && (err.code === "42P01" || err.code === "PGRST205" || /daily_fees/.test(err.message ?? "")));
}

export const DAILY_MISSING_TEXT =
  "ฐานข้อมูลยังไม่รองรับการเก็บค่าเช่ารายวัน กรุณารันไฟล์ 0032_places_things.sql ใน Supabase > SQL Editor แล้วรีเฟรชหน้านี้";

/** ค่าเช่ารายวันในช่วงวันที่ [from, to) ของสาขาเดียวหรือทุกสาขา (ไม่รวมที่ยกเลิก เว้นแต่ขอ) */
export async function getDailyFees(opts: { from: string; to: string; branch?: string | null; unitId?: string | null; withVoid?: boolean }) {
  const supabase = await createClient();
  let error: { code?: string; message?: string } | null = null;
  const rows = await fetchAll<DailyFee>((a, b) => {
    let q = supabase.from("daily_fees").select("*").gte("fee_date", opts.from).lt("fee_date", opts.to);
    if (opts.branch) q = q.eq("branch_id", opts.branch);
    if (opts.unitId) q = q.eq("unit_id", opts.unitId);
    if (!opts.withVoid) q = q.eq("is_void", false);
    return q
      .order("created_at", { ascending: false })
      .range(a, b)
      .then((r) => {
        if (r.error) error = r.error;
        return r;
      });
  }).catch((e: unknown) => {
    error = { message: e instanceof Error ? e.message : String(e) };
    return [] as DailyFee[];
  });
  return { rows: rows.map((r) => ({ ...r, amount: Number(r.amount) })), missing: dailyMissing(error), error: error as { message?: string } | null };
}

/** ค่าเช่ารายวันที่เก็บแล้ววันนี้ของสาขา · cache = เรียกหลายที่ในหน้าเดียวโหลดครั้งเดียว */
export const getDailyToday = cache((branch: string | null) => {
  const today = todayTH();
  return getDailyFees({ from: today, to: addDays(today, 1), branch });
});

/** ประเภทที่เป็นสถานที่รายวัน (รหัสประเภท) */
export async function getDailyTypeCodes(): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("unit_types").select("code, name, kind, category, rate_period");
  if (error) return new Set();
  return new Set(
    (data as { code: string; name: string; kind: string; category: string | null; rate_period: string | null }[])
      .filter((t) => flowOf(t) === "daily")
      .map((t) => t.code),
  );
}

/** แผง/ที่ ที่เก็บค่าเช่ารายวันได้ (เปิดใช้งาน) ของสาขาเดียวหรือทุกสาขา เรียงตามประเภทและรหัส */
export async function getDailyUnits(branch?: string | null): Promise<DailyUnit[]> {
  const codes = await getDailyTypeCodes();
  if (!codes.size) return [];
  const supabase = await createClient();
  const rows = await fetchAll<DailyUnit>((a, b) => {
    let q = supabase
      .from("v_units")
      .select("id, code, branch_id, unit_type_code, unit_type_name, type_sort, effective_price, status")
      .in("unit_type_code", [...codes]);
    if (branch) q = q.eq("branch_id", branch);
    return q.order("type_sort").order("code").range(a, b);
  });
  return rows
    .filter((u) => u.status !== "inactive")
    .map((u) => ({ ...u, effective_price: Number(u.effective_price) }))
    .sort((x, y) => x.type_sort - y.type_sort || x.code.localeCompare(y.code, "th", { numeric: true }));
}
