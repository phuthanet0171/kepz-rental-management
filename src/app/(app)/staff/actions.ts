"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { ownerOnlyError } from "@/lib/auth";
import { getBranches } from "@/lib/data";
import { thaiError } from "@/lib/errors";
import { addDays, addMonths, thMonth, todayTH } from "@/lib/format";
import { fullName, payroll, withBranch, type Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const MISSING_DB = "ฐานข้อมูลยังไม่รองรับการเก็บข้อมูลพนักงาน กรุณารันไฟล์ 0024_staff_members.sql ใน Supabase > SQL Editor ก่อน";
const MAX_BYTES = 3_000_000;

function staffError(err: { code?: string; message?: string } | null, fallback: string) {
  if (err && (err.code === "42P01" || err.code === "PGRST205" || /staff_members/.test(err.message ?? ""))) return MISSING_DB;
  return thaiError(err, fallback);
}

function valid(e: Employee): string | null {
  if (!e || typeof e !== "object" || typeof e.id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(e.id)) return "ข้อมูลพนักงานไม่ถูกต้อง";
  if (!String(e.firstName ?? "").trim()) return "กรุณาใส่ชื่อพนักงาน";
  if (new TextEncoder().encode(JSON.stringify(e)).length > MAX_BYTES) return "ข้อมูลพนักงานคนนี้ใหญ่เกินไป (รูปใหญ่เกิน) ลองใช้รูปที่เล็กลง";
  return null;
}

/**
 * รหัสรายจ่ายค่าจ้างของพนักงาน 1 คน 1 เดือน: คำนวณซ้ำได้เสมอ (กดจ่ายซ้ำไม่เกิดรายการซ้ำ · ยกเลิกแล้วลบรายการเดิมได้ตรงตัว)
 * รวมรหัสกิจการไว้ด้วย รหัสของแต่ละกิจการจึงไม่ชนกัน
 */
function payrollExpenseId(orgId: string, staffId: string, month: string) {
  const h = createHash("sha256").update(`kepz-payroll:${orgId}:${staffId}:${month}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** วันที่ลงรายจ่ายค่าจ้าง: เดือนที่ผ่านมาแล้ว = วันสุดท้ายของเดือนนั้น · เดือนนี้ = วันนี้ */
function payrollDate(month: string) {
  const today = todayTH();
  const lastDay = addDays(addMonths(`${month}-01`, 1), -1);
  return lastDay < today ? lastDay : today;
}

/**
 * ค่าจ้างที่กด "จ่ายแล้ว" = รายจ่ายหมวด "ค่าจ้าง" ของสาขาที่พนักงานประจำ (ยกเลิกการจ่าย = ลบรายการนั้น)
 * คืนข้อความแจ้งเมื่อลงรายจ่ายไม่ได้ (ข้อมูลพนักงานบันทึกแล้วตามปกติ)
 */
async function syncPayrollExpenses(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  e: Employee,
  before: string[],
): Promise<string | null> {
  const added = e.paidMonths.filter((m) => !before.includes(m));
  const removed = before.filter((m) => !e.paidMonths.includes(m));
  if (!added.length && !removed.length) return null;

  if (removed.length) {
    const { error } = await supabase.from("expenses").delete().in("id", removed.map((m) => payrollExpenseId(orgId, e.id, m)));
    if (error) return `แต่ลบรายจ่ายค่าจ้างเดิมไม่สำเร็จ: ${thaiError(error, "ลองอีกครั้ง")}`;
  }
  if (!added.length) return null;
  if (!e.branchId) return "ยังไม่ได้ลงเป็นรายจ่าย เพราะยังไม่ระบุสาขาของพนักงาน (ระบุได้ที่ข้อมูลส่วนตัว)";
  const name = fullName(e) || "พนักงาน";
  const rows = added
    .map((m) => ({ m, p: payroll(e, m) }))
    .filter(({ p }) => p.cost > 0)
    .map(({ m, p }) => ({
      id: payrollExpenseId(orgId, e.id, m),
      branch_id: e.branchId,
      unit_id: null,
      category: "ค่าจ้าง",
      amount: p.cost,
      paid_on: payrollDate(m),
      method: "other",
      note: `เงินเดือน ${name} รอบ ${thMonth(m)}${p.otPay > 0 ? " รวม OT" : ""}`.slice(0, 300),
    }));
  if (!rows.length) return null;
  const { error } = await supabase.from("expenses").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return "ยังไม่ได้ลงเป็นรายจ่าย กรุณารันไฟล์ 0027_expenses.sql ใน Supabase ก่อน";
    return `แต่ลงรายจ่ายค่าจ้างไม่สำเร็จ: ${thaiError(error, "ลองอีกครั้ง")}`;
  }
  return null;
}

/** เพิ่มหรือแก้พนักงาน 1 คน (เฉพาะเจ้าของ · กิจการของผู้ใช้ที่เข้าสู่ระบบเท่านั้น) */
export async function saveStaffMember(input: Employee): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const bad = valid(input);
  if (bad) return { error: bad };
  // สาขาเดียว = ผูกให้เลย ค่าจ้างที่กดจ่ายจะได้ลงรายจ่าย (โหลดสาขาไม่ได้ = บันทึกตามที่ส่งมา)
  const e = withBranch(input, await getBranches().catch(() => []));
  if (!Array.isArray(e.paidMonths) || e.paidMonths.some((m) => typeof m !== "string" || !/^\d{4}-\d{2}$/.test(m))) {
    return { error: "ข้อมูลเดือนที่จ่ายเงินเดือนไม่ถูกต้อง" };
  }
  const supabase = await createClient();
  // เดือนที่เคยกดจ่ายไว้ก่อนแก้ (ใช้หาว่าเพิ่ง "จ่ายแล้ว" หรือ "ยกเลิก" เดือนไหน)
  const { data: prev } = await supabase.from("staff_members").select("data").eq("id", e.id).maybeSingle();
  const before = ((prev?.data as Employee | undefined)?.paidMonths ?? []).filter((m) => typeof m === "string");
  const { data: saved, error } = await supabase
    .from("staff_members")
    .upsert({ id: e.id, data: e }, { onConflict: "org_id,id" })
    .select("org_id")
    .single();
  if (error) return { error: staffError(error, "บันทึกข้อมูลพนักงานไม่สำเร็จ") };
  const note = await syncPayrollExpenses(supabase, saved.org_id as string, e, before);
  revalidatePath("/staff");
  revalidatePath("/expenses");
  if (e.branchId) revalidatePath(`/branches/${e.branchId}`);
  return note ? { ok: true, message: `บันทึกข้อมูลพนักงานแล้ว ${note}` } : { ok: true };
}

export async function deleteStaffMember(id: string): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").delete().eq("id", id);
  if (error) return { error: staffError(error, "ลบพนักงานไม่สำเร็จ") };
  revalidatePath("/staff");
  return { ok: true };
}

/** นำเข้าพนักงานที่เคยเก็บไว้ในเบราว์เซอร์ (ก่อนย้ายเข้าฐานข้อมูล) เข้าบัญชีนี้ */
export async function importStaff(list: Employee[]): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  if (!Array.isArray(list) || list.length === 0) return { error: "ไม่มีข้อมูลให้นำเข้า" };
  if (list.length > 500) return { error: "นำเข้าได้ครั้งละไม่เกิน 500 คน" };
  for (const e of list) {
    const bad = valid(e);
    if (bad) return { error: `${e?.firstName || "พนักงาน"}: ${bad}` };
  }
  const branches = await getBranches().catch(() => []);
  const supabase = await createClient();
  const { error } = await supabase
    .from("staff_members")
    .upsert(list.map((e) => ({ id: e.id, data: withBranch(e, branches) })), { onConflict: "org_id,id", ignoreDuplicates: true });
  if (error) return { error: staffError(error, "นำเข้าข้อมูลพนักงานไม่สำเร็จ") };
  revalidatePath("/staff");
  return { ok: true, message: `นำเข้าพนักงาน ${list.length} คนแล้ว` };
}
