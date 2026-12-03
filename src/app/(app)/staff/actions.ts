"use server";

import { revalidatePath } from "next/cache";
import { ownerOnlyError } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import type { Employee } from "@/lib/staff";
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

/** เพิ่มหรือแก้พนักงาน 1 คน (เฉพาะเจ้าของ · กิจการของผู้ใช้ที่เข้าสู่ระบบเท่านั้น) */
export async function saveStaffMember(e: Employee): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const bad = valid(e);
  if (bad) return { error: bad };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").upsert({ id: e.id, data: e }, { onConflict: "org_id,id" });
  if (error) return { error: staffError(error, "บันทึกข้อมูลพนักงานไม่สำเร็จ") };
  revalidatePath("/staff");
  return { ok: true };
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
  const supabase = await createClient();
  const { error } = await supabase
    .from("staff_members")
    .upsert(list.map((e) => ({ id: e.id, data: e })), { onConflict: "org_id,id", ignoreDuplicates: true });
  if (error) return { error: staffError(error, "นำเข้าข้อมูลพนักงานไม่สำเร็จ") };
  revalidatePath("/staff");
  return { ok: true, message: `นำเข้าพนักงาน ${list.length} คนแล้ว` };
}
