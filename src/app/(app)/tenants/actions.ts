"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownerOnlyError } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import { reqStr, str } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { docLabel } from "@/lib/rental-docs";
import { CARD, cardReady, cardSqlText, cardValues, readCard, readKind, removeCard, signCard, uploadCard } from "@/lib/tenant-id-card";
import { formatPhone, passportError, thaiIdError } from "@/lib/thai-validate";
import type { ActionState, Tenant } from "@/lib/types";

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

/** needId = เพิ่มผู้เช่าใหม่ต้องมีเลขบัตร · แก้ไขรายเดิมที่ยังไม่มีเลข บันทึกอย่างอื่นได้ (หน้าผู้เช่าเตือนให้เติม) */
function validate(t: ReturnType<typeof readTenant>, { needId, passport }: { needId: boolean; passport: boolean }): string | null {
  if (!t.full_name) return t.tenant_type === "company" ? "กรุณากรอกชื่อบริษัท" : "กรุณากรอกชื่อ-นามสกุล";
  if ("branch_id" in t && !t.branch_id) return "กรุณาเลือกสาขา";
  if (!t.phone) return "กรุณากรอกเบอร์โทร";
  if (!/^[0-9+\-\s()]{6,20}$/.test(t.phone)) return "รูปแบบเบอร์โทรไม่ถูกต้อง";
  if (t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email)) return "รูปแบบอีเมลไม่ถูกต้อง";
  const company = t.tenant_type === "company";
  if (!t.id_number) {
    if (needId) return `กรุณากรอก${company ? "เลขผู้เสียภาษี" : passport ? "เลขพาสปอร์ต" : "เลขบัตรประชาชน"}`;
  } else {
    const idErr = passport && !company ? passportError(t.id_number) : thaiIdError(t.id_number, company ? "เลขผู้เสียภาษี" : "เลขบัตรประชาชน");
    if (idErr) return idErr;
  }
  return null;
}

/** เก็บเลข 13 หลักแบบไม่มีขีด และเบอร์โทรแบบอ่านง่าย (081-234-5678) */
function tidy(t: ReturnType<typeof readTenant>) {
  if (t.id_number) t.id_number = t.id_number.replace(/[\s-]/g, "").toUpperCase();
  t.phone = formatPhone(t.phone);
  if (t.emergency_contact_phone) t.emergency_contact_phone = formatPhone(t.emergency_contact_phone);
}

export async function createTenant(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = readTenant(fd);
  const err = validate(t, { needId: true, passport: fd.get("id_doc") === "passport" });
  if (err) return { error: err };
  const card = readCard(fd, "id");
  if (card.error) return { error: card.error };
  // บุคคลต้องแนบรูปบัตร · นิติบุคคลไม่บังคับ (ไม่มีบัตร) · ยังไม่รัน 0039 = เก็บรูปไม่ได้ จึงยังไม่บังคับ
  if (!card.file && t.tenant_type === "individual" && (await cardReady("id"))) return { error: "กรุณาแนบรูปบัตรประชาชนหรือพาสปอร์ต" };
  tidy(t);

  const supabase = await createClient();
  let cardPath: string | null = null;
  if (card.file) {
    const up = await uploadCard(supabase, card.file);
    if ("error" in up) return { error: up.error };
    cardPath = up.path;
  }
  const row = cardPath ? { ...t, id_card_path: cardPath } : t;
  let { data, error } = await supabase.from("tenants").insert(row).select("id").single();
  if (missingBranchColumn(error)) ({ data, error } = await supabase.from("tenants").insert(withoutBranch(row)).select("id").single());
  if (error || !data) {
    await removeCard(supabase, cardPath);
    return { error: thaiError(error, "บันทึกผู้เช่าไม่สำเร็จ") };
  }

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
  const err = validate(t, { needId: false, passport: fd.get("id_doc") === "passport" });
  if (err) return { error: err };
  tidy(t);

  const supabase = await createClient();
  let { error } = await supabase.from("tenants").update(t).eq("id", id);
  if (missingBranchColumn(error)) ({ error } = await supabase.from("tenants").update(withoutBranch(t)).eq("id", id));
  if (error) return { error: thaiError(error, "บันทึกข้อมูลผู้เช่าไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

/** แถวผู้เช่า (select * : ยังไม่รัน SQL ของบัตรนั้น = ไม่มีคอลัมน์ ก็อ่านได้) */
async function loadTenant(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data } = await supabase.from("tenants").select("*").eq("id", id).maybeSingle();
  return data as Tenant | null;
}

/** แนบหรือเปลี่ยนรูปบัตรประชาชน/ใบขับขี่ของผู้เช่าที่มีอยู่แล้ว (เจ้าของเท่านั้น · รูปเก่าถูกลบ) */
export async function saveTenantIdCard(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const kind = readKind(fd.get("kind"));
  const card = readCard(fd, kind);
  if (card.error) return { error: card.error };
  if (!card.file) return { error: "กรุณาเลือกรูปบัตร" };
  if (!(await cardReady(kind))) return { error: cardSqlText(kind) };
  const supabase = await createClient();
  const before = await loadTenant(supabase, id);
  if (!before) return { error: "ไม่พบผู้เช่ารายนี้ อาจถูกลบไปแล้ว" };
  const up = await uploadCard(supabase, card.file);
  if ("error" in up) return { error: up.error };
  const row = cardValues(fd, kind, up.path);
  if ("error" in row) {
    await removeCard(supabase, up.path);
    return { error: row.error };
  }
  const { error } = await supabase.from("tenants").update(row.values).eq("id", id);
  if (error) {
    await removeCard(supabase, up.path);
    return { error: thaiError(error, "บันทึกรูปบัตรไม่สำเร็จ") };
  }
  await removeCard(supabase, before[CARD[kind].column]);
  revalidatePath("/", "layout");
  return { ok: true, message: `บันทึกรูป${kind === "license" ? docLabel(kind) : "บัตร"}แล้ว` };
}

/** ลบรูปบัตร (เจ้าของเท่านั้น) */
export async function deleteTenantIdCard(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const kind = readKind(fd.get("kind"));
  const supabase = await createClient();
  const path = (await loadTenant(supabase, id))?.[CARD[kind].column];
  if (!path) return { error: "ไม่มีรูปบัตรให้ลบ" };
  const { error } = await supabase
    .from("tenants")
    .update(kind === "license" ? { license_path: null, license_expires_on: null } : { id_card_path: null })
    .eq("id", id);
  if (error) return { error: thaiError(error, "ลบรูปบัตรไม่สำเร็จ") };
  await removeCard(supabase, path);
  revalidatePath("/", "layout");
  return { ok: true, message: `ลบรูป${kind === "license" ? docLabel(kind) : "บัตร"}แล้ว` };
}

/** ขอลิงก์ดูรูปบัตรตอนกดดู (เจ้าของเท่านั้น · หมดอายุ 2 นาที) */
export async function tenantIdCardUrl(id: string, which: string = "id"): Promise<{ url: string } | { error: string }> {
  const denied = await ownerOnlyError();
  if (denied) return { error: "ดูรูปบัตรได้เฉพาะเจ้าของกิจการ" };
  const kind = readKind(which);
  const supabase = await createClient();
  const path = (await loadTenant(supabase, id))?.[CARD[kind].column];
  const url = path ? await signCard(supabase, path, kind) : null;
  return url ? { url } : { error: "เปิดรูปบัตรไม่ได้ ลองรีเฟรชหน้าแล้วกดใหม่" };
}

/** ผู้เช่าที่ใช้เลขบัตรนี้อยู่แล้ว = คนเดิม (เตือนตอนกรอก กันเพิ่มซ้ำ) */
export async function tenantsWithIdNumber(value: string, exceptId?: string): Promise<{ id: string; full_name: string }[]> {
  const v = value.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{5,20}$/.test(v)) return [];
  const supabase = await createClient();
  let q = supabase.from("tenants").select("id, full_name").eq("id_number", v).limit(3);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return (data ?? []) as { id: string; full_name: string }[];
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
