"use server";

import { ownerOnlyError } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { thaiError } from "@/lib/errors";
import { bool, isMoney, num, reqStr, str } from "@/lib/form";
import { nextItemCodes } from "@/lib/categories";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

export async function updateUnit(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const code = reqStr(fd, "code").toUpperCase();
  const unitTypeCode = reqStr(fd, "unit_type_code");
  const price = num(fd, "monthly_price");

  if (!code) return { error: "กรุณากรอกรหัสห้อง" };
  if (code.length > 20) return { error: "รหัสห้องยาวได้ไม่เกิน 20 ตัวอักษร" };
  if (price !== null && !isMoney(price)) return { error: "ราคาไม่ถูกต้อง" };

  const supabase = await createClient();
  const isMaintenance = bool(fd, "is_maintenance");
  const isActive = bool(fd, "is_active");

  if (!isActive || isMaintenance) {
    const { count } = await supabase
      .from("contracts")
      .select("id", { count: "exact", head: true })
      .eq("unit_id", id)
      .eq("status", "active");
    if (count) return { error: "ห้องนี้มีผู้เช่าอยู่ ต้องสิ้นสุดสัญญาก่อนจึงจะปิดปรับปรุงหรือปิดใช้งานได้" };
  }

  const { error } = await supabase
    .from("units")
    .update({
      code,
      unit_type_code: unitTypeCode,
      monthly_price: price,
      is_maintenance: isMaintenance,
      is_active: isActive,
      note: str(fd, "note"),
    })
    .eq("id", id);
  if (error) return { error: thaiError(error, "บันทึกข้อมูลห้องไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteUnit(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const supabase = await createClient();

  const { data: unit } = await supabase.from("units").select("branch_id").eq("id", id).single();
  if (!unit) return { error: "ไม่พบรายการนี้" };

  const { error } = await supabase.from("units").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") return { error: "ลบไม่ได้ เพราะมีประวัติสัญญาหรือการจองแล้ว ให้ปิดใช้งานแทน" };
    return { error: thaiError(error, "ลบไม่สำเร็จ") };
  }

  revalidatePath("/", "layout");
  redirect(`/branches/${unit.branch_id}`);
}

/**
 * เพิ่มของให้เช่า (ชุด อุปกรณ์ รถ) แบบรายการ ไม่ต้องจัดผัง
 * ตั้งชื่อเองทีละบรรทัด หรือให้ระบบตั้งรหัสต่อจากของเดิม เช่น E-11, E-12
 */
export async function addItems(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const branchId = reqStr(fd, "branch_id");
  const typeCode = reqStr(fd, "unit_type_code");
  const price = num(fd, "price");
  if (!branchId || !typeCode) return { error: "กรุณาเลือกประเภท" };
  if (price !== null && !isMoney(price)) return { error: "ราคาไม่ถูกต้อง" };
  const names = String(fd.get("names") ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const count = names.length ? names.length : (num(fd, "count") ?? 0);
  if (!Number.isInteger(count) || count < 1 || count > 100) return { error: "จำนวนต้องเป็น 1–100 ชิ้น" };
  if (names.some((n) => n.length > 20)) return { error: "ชื่อแต่ละชิ้นยาวได้ไม่เกิน 20 ตัวอักษร" };

  const supabase = await createClient();
  const [{ data: type }, { data: existing }] = await Promise.all([
    supabase.from("unit_types").select("*").eq("code", typeCode).maybeSingle(),
    supabase.from("units").select("code").eq("branch_id", branchId),
  ]);
  if (!type) return { error: "ไม่พบประเภทนี้" };
  const taken = new Set(((existing ?? []) as { code: string }[]).map((u) => u.code.toUpperCase()));

  let codes = names.map((n) => n.toUpperCase());
  if (!names.length) {
    codes = nextItemCodes(String((type as { code_prefix?: string | null }).code_prefix || typeCode), taken, count);
  }
  const dup = codes.find((c, i) => taken.has(c) || codes.indexOf(c) !== i);
  if (dup) return { error: `มีชื่อ ${dup} อยู่แล้วในสาขานี้ กรุณาเปลี่ยนชื่อ` };

  const { error } = await supabase.from("units").insert(
    codes.map((code) => ({ branch_id: branchId, unit_type_code: typeCode, code, monthly_price: price, note: str(fd, "note") })),
  );
  if (error) return { error: thaiError(error, "เพิ่มรายการไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true, message: `เพิ่มแล้ว ${codes.length} ชิ้น: ${codes.slice(0, 6).join(", ")}${codes.length > 6 ? " …" : ""}` };
}
