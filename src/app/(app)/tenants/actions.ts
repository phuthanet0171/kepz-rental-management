"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { thaiError } from "@/lib/errors";
import { reqStr, str } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { formatPhone, thaiIdError } from "@/lib/thai-validate";
import type { ActionState } from "@/lib/types";

function readTenant(fd: FormData) {
  return {
    tenant_type: str(fd, "tenant_type") === "company" ? "company" : "individual",
    full_name: reqStr(fd, "full_name"),
    phone: reqStr(fd, "phone"),
    email: str(fd, "email"),
    line_id: str(fd, "line_id"),
    id_number: str(fd, "id_number"),
    address: str(fd, "address"),
    emergency_contact_name: str(fd, "emergency_contact_name"),
    emergency_contact_phone: str(fd, "emergency_contact_phone"),
    note: str(fd, "note"),
    // มีเฉพาะเมื่อฟอร์มส่งช่องสาขามา (ตาราง tenants ต้องมีคอลัมน์ branch_id จาก 0017)
    ...(fd.has("branch_id") ? { branch_id: str(fd, "branch_id") } : {}),
  };
}

/** ยังไม่ได้รัน 0017 = ยังไม่มีคอลัมน์ branch_id: บันทึกข้อมูลอื่นต่อได้ตามปกติ */
function missingBranchColumn(error: { code?: string; message?: string } | null) {
  return !!error && (error.code === "PGRST204" || error.code === "42703") && !!error.message?.includes("branch_id");
}
function withoutBranch<T extends { branch_id?: string | null }>(t: T) {
  const rest = { ...t };
  delete rest.branch_id;
  return rest;
}

function validate(t: ReturnType<typeof readTenant>): string | null {
  if (!t.full_name) return t.tenant_type === "company" ? "กรุณากรอกชื่อบริษัท" : "กรุณากรอกชื่อ-นามสกุล";
  if ("branch_id" in t && !t.branch_id) return "กรุณาเลือกสาขา";
  if (!t.phone) return "กรุณากรอกเบอร์โทร";
  if (!/^[0-9+\-\s()]{6,20}$/.test(t.phone)) return "รูปแบบเบอร์โทรไม่ถูกต้อง";
  if (t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email)) return "รูปแบบอีเมลไม่ถูกต้อง";
  if (t.id_number) {
    const idErr = thaiIdError(t.id_number);
    if (idErr) return idErr;
  }
  return null;
}

/** เก็บเลข 13 หลักแบบไม่มีขีด และเบอร์โทรแบบอ่านง่าย (081-234-5678) */
function tidy(t: ReturnType<typeof readTenant>) {
  if (t.id_number) t.id_number = t.id_number.replace(/[\s-]/g, "");
  t.phone = formatPhone(t.phone);
  if (t.emergency_contact_phone) t.emergency_contact_phone = formatPhone(t.emergency_contact_phone);
}

export async function createTenant(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = readTenant(fd);
  const err = validate(t);
  if (err) return { error: err };
  tidy(t);

  const supabase = await createClient();
  let { data, error } = await supabase.from("tenants").insert(t).select("id").single();
  if (missingBranchColumn(error)) ({ data, error } = await supabase.from("tenants").insert(withoutBranch(t)).select("id").single());
  if (error || !data) return { error: thaiError(error, "บันทึกผู้เช่าไม่สำเร็จ") };

  revalidatePath("/", "layout");
  const returnTo = str(fd, "return_to");
  if (returnTo?.startsWith("/contracts/new")) {
    redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}tenant=${data.id}`);
  }
  redirect(`/tenants/${data.id}`);
}

export async function updateTenant(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const t = readTenant(fd);
  const err = validate(t);
  if (err) return { error: err };
  tidy(t);

  const supabase = await createClient();
  let { error } = await supabase.from("tenants").update(t).eq("id", id);
  if (missingBranchColumn(error)) ({ error } = await supabase.from("tenants").update(withoutBranch(t)).eq("id", id));
  if (error) return { error: thaiError(error, "บันทึกข้อมูลผู้เช่าไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * ผู้เช่าที่ใช้เบอร์นี้อยู่แล้ว (ไว้เตือนตอนกรอกฟอร์ม ไม่บล็อกการบันทึก เพราะคนละคนอาจใช้เบอร์เดียวกันได้ เช่น ผู้ติดต่อของบริษัท)
 * เทียบทั้งแบบมีขีด (081-234-5678) และตัวเลขล้วน เพราะผู้เช่าที่สร้างจากหน้าการจองอาจเก็บแบบไม่มีขีด
 */
export async function tenantsWithPhone(phone: string, exceptId?: string): Promise<{ id: string; full_name: string }[]> {
  const raw = phone.trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 9) return [];
  const supabase = await createClient();
  let q = supabase
    .from("tenants")
    .select("id, full_name")
    .in("phone", [...new Set([raw, digits, formatPhone(raw)])])
    .limit(3);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return (data ?? []) as { id: string; full_name: string }[];
}

/** ชื่อไม่นับคำนำหน้า และช่องว่างซ้ำ: "คุณ สมชาย  ใจดี" = "นายสมชาย ใจดี" */
function coreName(name: string) {
  return name
    .trim()
    .replace(/^(คุณ|นางสาว|นาง|นาย|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * ผู้เช่าที่ชื่อเดียวกัน (ไม่นับคำนำหน้า) ใช้เตือนตอนเพิ่มผู้เช่าใหม่ กันเพิ่มคนเดิมซ้ำ (บันทึกต่อได้ถ้าเป็นคนละคน)
 */
export async function tenantsWithName(name: string, exceptId?: string): Promise<{ id: string; full_name: string; phone: string }[]> {
  const core = coreName(name);
  if (core.length < 2) return [];
  const supabase = await createClient();
  let q = supabase
    .from("tenants")
    .select("id, full_name, phone")
    .ilike("full_name", `%${core.replace(/[%_\\]/g, "")}%`)
    .limit(10);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return ((data ?? []) as { id: string; full_name: string; phone: string }[])
    .filter((t) => coreName(t.full_name) === core)
    .slice(0, 3);
}
