"use server";

import { revalidatePath } from "next/cache";
import { ownerOnlyError } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import { EXPENSE_METHODS, isMonth, type ExpenseMethod } from "@/lib/expenses";
import { EXPENSES_MISSING_MSG, expensesMissing } from "@/lib/expenses-server";
import { bool, isDate, isMoney, num, reqStr, str } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const UUID = /^[0-9a-z-]{36}$/i;

function expenseError(err: { code?: string; message?: string } | null, fallback: string) {
  if (expensesMissing(err)) return EXPENSES_MISSING_MSG;
  if (err?.code === "23505" && err.message?.includes("expenses_plan_period_key")) return "รายจ่ายประจำของเดือนนี้บันทึกว่าจ่ายแล้ว (รีเฟรชหน้าเพื่อดูรายการ)";
  return thaiError(err, fallback);
}

/** ช่องที่ใช้ร่วมกันของรายจ่ายและรายจ่ายประจำ */
function readCommon(fd: FormData) {
  const branch_id = reqStr(fd, "branch_id");
  const unit_id = str(fd, "unit_id");
  const category = reqStr(fd, "category");
  const amount = num(fd, "amount");
  const note = str(fd, "note");
  if (!UUID.test(branch_id)) return { error: "กรุณาเลือกสาขา" } as const;
  if (unit_id && !UUID.test(unit_id)) return { error: "ห้องหรือของที่เลือกไม่ถูกต้อง" } as const;
  if (!category) return { error: "กรุณาเลือกหรือพิมพ์หมวดรายจ่าย" } as const;
  if (category.length > 40) return { error: "ชื่อหมวดยาวเกิน 40 ตัวอักษร" } as const;
  if (!isMoney(amount, { allowZero: false })) return { error: "จำนวนเงินต้องมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)" } as const;
  if (note && note.length > 300) return { error: "หมายเหตุยาวเกิน 300 ตัวอักษร" } as const;
  return { row: { branch_id, unit_id, category, amount, note } } as const;
}

/** เพิ่มหรือแก้รายจ่าย (มี id = แก้) · มาจากรายจ่ายประจำ = ส่ง plan_id + period มาด้วย */
export async function saveExpense(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const common = readCommon(fd);
  if ("error" in common) return { error: common.error };
  const paid_on = str(fd, "paid_on");
  if (!isDate(paid_on)) return { error: "กรุณาเลือกวันที่จ่าย" };
  const method = (str(fd, "method") ?? "cash") as ExpenseMethod;
  if (!EXPENSE_METHODS.includes(method)) return { error: "วิธีจ่ายไม่ถูกต้อง" };

  const id = str(fd, "id");
  const supabase = await createClient();
  const row = { ...common.row, paid_on, method };
  if (id) {
    if (!UUID.test(id)) return { error: "ไม่พบรายการนี้" };
    const { data, error } = await supabase.from("expenses").update(row).eq("id", id).select("id");
    if (error) return { error: expenseError(error, "แก้ไขรายจ่ายไม่สำเร็จ") };
    if (!data?.length) return { error: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว รีเฟรชหน้าแล้วลองใหม่" };
  } else {
    const plan_id = str(fd, "plan_id");
    const period = str(fd, "period");
    if (plan_id && (!UUID.test(plan_id) || !isMonth(period))) return { error: "ข้อมูลรายจ่ายประจำไม่ถูกต้อง" };
    const { error } = await supabase
      .from("expenses")
      .insert({ ...row, ...(plan_id ? { plan_id, period: `${period}-01` } : {}) });
    if (error) return { error: expenseError(error, "บันทึกรายจ่ายไม่สำเร็จ") };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "แก้ไขแล้ว" : "บันทึกรายจ่ายแล้ว" };
}

export async function deleteExpense(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  if (!UUID.test(id)) return { error: "ไม่พบรายการนี้" };
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) return { error: expenseError(error, "ลบรายจ่ายไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** เพิ่มหรือแก้รายจ่ายประจำ (เช่น ค่าเช่าที่ทุกเดือน) */
export async function savePlan(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const common = readCommon(fd);
  if ("error" in common) return { error: common.error };
  const day = num(fd, "day_of_month");
  if (day === null || !Number.isInteger(day) || day < 1 || day > 31) return { error: "วันที่จ่ายต้องเป็น 1–31" };
  const start = str(fd, "start_month");
  const end = str(fd, "end_month");
  if (!isMonth(start)) return { error: "กรุณาเลือกเดือนที่เริ่มจ่าย" };
  if (end && !isMonth(end)) return { error: "เดือนสุดท้ายไม่ถูกต้อง" };
  if (end && end < start) return { error: "เดือนสุดท้ายต้องไม่ก่อนเดือนที่เริ่มจ่าย" };

  const id = str(fd, "id");
  const row = {
    ...common.row,
    day_of_month: day,
    start_month: `${start}-01`,
    end_month: end ? `${end}-01` : null,
    ...(id ? { is_active: bool(fd, "is_active") } : {}),
  };
  const supabase = await createClient();
  if (id) {
    if (!UUID.test(id)) return { error: "ไม่พบรายการนี้" };
    const { data, error } = await supabase.from("expense_plans").update(row).eq("id", id).select("id");
    if (error) return { error: expenseError(error, "แก้ไขรายจ่ายประจำไม่สำเร็จ") };
    if (!data?.length) return { error: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว รีเฟรชหน้าแล้วลองใหม่" };
  } else {
    const { error } = await supabase.from("expense_plans").insert(row);
    if (error) return { error: expenseError(error, "บันทึกรายจ่ายประจำไม่สำเร็จ") };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "แก้ไขแล้ว" : "ตั้งรายจ่ายประจำแล้ว" };
}

/** เปิด/หยุดรายจ่ายประจำจากสวิตช์ในรายการ (มีผลทันที ไม่ต้องเปิดหน้าต่างแก้ไข) */
export async function setPlanActive(id: string, active: boolean): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  if (!UUID.test(id)) return { error: "ไม่พบรายการนี้" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("expense_plans").update({ is_active: active }).eq("id", id).select("id");
  if (error) return { error: expenseError(error, "เปลี่ยนสถานะไม่สำเร็จ") };
  if (!data?.length) return { error: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว รีเฟรชหน้าแล้วลองใหม่" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** ลบรายจ่ายประจำ (รายจ่ายที่จ่ายไปแล้วยังอยู่ครบ) */
export async function deletePlan(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  if (!UUID.test(id)) return { error: "ไม่พบรายการนี้" };
  const supabase = await createClient();
  const { error } = await supabase.from("expense_plans").delete().eq("id", id);
  if (error) return { error: expenseError(error, "ลบรายจ่ายประจำไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true };
}
