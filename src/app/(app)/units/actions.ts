"use server";

import { ownerOnlyError } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { thaiError } from "@/lib/errors";
import { bool, isMoney, num, reqStr, str } from "@/lib/form";
import { categoryInfo } from "@/lib/categories";
import { fetchAll, getUnitTypes } from "@/lib/data";
import { entryCodes, hasBookingTerms, parseEntries, type RentalEntry } from "@/lib/rental-entries";
import { ensureTypes } from "@/lib/rentals-server";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { MAX_UNIT_PHOTOS, UNIT_PHOTO_BUCKET, UNIT_PHOTO_SQL_TEXT } from "@/lib/unit-photos";
import { ITEM_TERMS_SQL_TEXT, missingTerms } from "@/lib/item-terms";
import { DEMO_SAVE_ERROR } from "@/lib/demo/mode";

export async function updateUnit(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const code = reqStr(fd, "code").toUpperCase();
  const unitTypeCode = reqStr(fd, "unit_type_code");
  const price = num(fd, "monthly_price");

  if (!code) return { error: "กรุณากรอกรหัสห้อง" };
  if (code.length > 20) return { error: "รหัสห้องยาวได้ไม่เกิน 20 ตัวอักษร" };
  if (price !== null && !isMoney(price)) return { error: "ราคาไม่ถูกต้อง" };

  // มัดจำ/ค่าปรับเฉพาะชิ้น: มีเฉพาะของที่จองรายวัน (0045) · ว่าง = ใช้ของแบบ
  const terms = fd.has("deposit") ? { deposit: num(fd, "deposit"), late_fee: num(fd, "late_fee") } : {};
  for (const v of Object.values(terms)) if (v !== null && !isMoney(v)) return { error: "มัดจำหรือค่าปรับไม่ถูกต้อง" };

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
      ...terms,
    })
    .eq("id", id);
  if (missingTerms(error)) return { error: ITEM_TERMS_SQL_TEXT };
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
  const photos = await photosOf(id);

  const { error } = await supabase.from("units").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") return { error: "ลบไม่ได้ เพราะมีประวัติสัญญาหรือการจองแล้ว ให้ปิดใช้งานแทน" };
    return { error: thaiError(error, "ลบไม่สำเร็จ") };
  }
  // ลบชิ้นแล้ว ลบไฟล์รูปของชิ้นนั้นด้วย (ไม่สำเร็จก็ไม่เป็นไร)
  if (photos?.length) await supabase.storage.from(UNIT_PHOTO_BUCKET).remove(photos);

  revalidatePath("/", "layout");
  redirect(`/branches/${unit.branch_id}`);
}

/**
 * เพิ่มสิ่งที่ให้เช่าในสาขาที่มีอยู่แล้ว (หน้า /units/add): แบบเดิมหรือสร้างแบบใหม่ ได้หลายแบบในครั้งเดียว
 * แบบเดิมที่แก้ราคา = ราคาเฉพาะชิ้นที่เพิ่มครั้งนี้ · แบบใหม่ = เป็นราคาของแบบนั้น
 */
export async function addRentals(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const branchId = reqStr(fd, "branch_id");
  if (!branchId) return { error: "กรุณาเลือกสาขา" };
  const entries = parseEntries(String(fd.get("items") ?? ""));
  if ("error" in entries) return entries;

  const supabase = await createClient();
  const [types, existing] = await Promise.all([
    getUnitTypes(branchId),
    fetchAll<{ code: string }>((from, to) => supabase.from("units").select("code").eq("branch_id", branchId).order("code").range(from, to)),
  ]);
  const priceOf = new Map(types.map((t) => [t.code, Number(t.default_monthly_price)]));
  const taken = new Set(existing.map((u) => u.code.toUpperCase()));
  // ชื่อที่ตั้งเองจองก่อน รหัสอัตโนมัติจะได้ไม่ไปชนกัน
  const codes = new Map<RentalEntry, string[]>();
  for (const e of [...entries].sort((a, b) => Number(a.names === null) - Number(b.names === null))) {
    const list = entryCodes(e, taken);
    for (const c of list) {
      if (taken.has(c)) return { error: `มีชื่อ ${c} อยู่แล้วในสาขานี้ กรุณาเปลี่ยนชื่อ` };
      taken.add(c);
    }
    codes.set(e, list);
  }

  const made = await ensureTypes(supabase, entries);
  if ("error" in made) return { error: made.error };
  // มัดจำ/ค่าปรับที่ต่างจากของแบบ = เก็บที่ชิ้น (0045) · ไม่มีชิ้นไหนต่างเลย ไม่ส่งช่องนี้ จะได้เพิ่มได้แม้ยังไม่รันไฟล์
  const typeOf = new Map(types.map((t) => [t.code, t]));
  const own = entries.map((e) => {
    const t = e.typeCode ? typeOf.get(e.typeCode) : undefined;
    const diff = (v: number | null, base: number | undefined) => (t && hasBookingTerms(e) && v !== null && v !== (Number(base) || 0) ? v : null);
    return { deposit: diff(e.deposit, t?.default_deposit), late_fee: diff(e.lateFee, t?.late_fee) };
  });
  const anyOwn = own.some((o) => o.deposit !== null || o.late_fee !== null);
  const rows = entries.flatMap((e, i) =>
    codes.get(e)!.map((code) => ({
      branch_id: branchId,
      unit_type_code: made.codes[i],
      code,
      monthly_price: e.typeCode && e.price !== priceOf.get(e.typeCode) ? e.price : null,
      ...(anyOwn ? own[i] : {}),
    })),
  );
  const { error } = await supabase.from("units").insert(rows);
  if (error) {
    await made.undo();
    if (anyOwn && missingTerms(error)) return { error: ITEM_TERMS_SQL_TEXT };
    return { error: thaiError(error, "เพิ่มรายการไม่สำเร็จ") };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: entries.map((e) => `${e.name} ${codes.get(e)!.length} ${categoryInfo(e.category).unit}`).join(" · ") };
}

/** รูปของชิ้นนี้ตอนนี้ · null = ยังไม่ได้รัน 0036 (ไม่มีคอลัมน์ photos) */
async function photosOf(id: string): Promise<string[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("units").select("photos").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return ((data as { photos?: string[] | null }).photos ?? []) as string[];
}

const noPhotoColumn = (code?: string) => code === "PGRST204" || code === "42703";

/**
 * เพิ่มรูปของให้เช่า (หลายรูปพร้อมกันได้ รวมไม่เกิน 8 รูป) · เจ้าของเท่านั้น
 * ฝั่งหน้าเว็บย่อรูปเป็น jpg ก่อนส่ง · รูปแรกของชิ้น = รูปหลักบนการ์ด
 */
export async function uploadUnitPhotos(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "กรุณาเลือกรูป" };
  if (files.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type))) return { error: "ใช้ได้เฉพาะรูป .jpg .png หรือ .webp" };
  if (files.some((f) => f.size > 3 * 1024 * 1024)) return { error: "รูปใหญ่เกิน 3 MB" };

  const current = await photosOf(id);
  if (current === null) return { error: UNIT_PHOTO_SQL_TEXT };
  const room = MAX_UNIT_PHOTOS - current.length;
  if (room <= 0) return { error: `ใส่รูปได้ไม่เกิน ${MAX_UNIT_PHOTOS} รูป ลบรูปเก่าก่อน` };

  const supabase = await createClient();
  const added: string[] = [];
  for (const [i, file] of files.slice(0, room).entries()) {
    const path = `${id}/${Date.now()}-${i}.jpg`;
    const { error } = await supabase.storage.from(UNIT_PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      if (added.length) await supabase.storage.from(UNIT_PHOTO_BUCKET).remove(added);
      if (/bucket not found/i.test(error.message)) return { error: UNIT_PHOTO_SQL_TEXT };
      // โหมดทดลอง: บอกตรงๆ ว่าบันทึกไม่ได้ (ไม่ชวนให้ลองซ้ำ)
      if (error.message === DEMO_SAVE_ERROR) return { error: DEMO_SAVE_ERROR };
      return { error: "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" };
    }
    added.push(path);
  }
  const { error } = await supabase.from("units").update({ photos: [...current, ...added] }).eq("id", id);
  if (error) {
    await supabase.storage.from(UNIT_PHOTO_BUCKET).remove(added);
    if (noPhotoColumn(error.code)) return { error: UNIT_PHOTO_SQL_TEXT };
    return { error: thaiError(error, "บันทึกรูปไม่สำเร็จ") };
  }
  revalidatePath("/units", "layout");
  const skipped = files.length - added.length;
  return { ok: true, message: skipped > 0 ? `เพิ่ม ${added.length} รูปแล้ว (ครบ ${MAX_UNIT_PHOTOS} รูป ไม่ได้เพิ่มอีก ${skipped} รูป)` : `เพิ่ม ${added.length} รูปแล้ว` };
}

/** ลบรูป หรือตั้งเป็นรูปหลัก (ย้ายไปไว้รูปแรก) · เจ้าของเท่านั้น */
export async function editUnitPhoto(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const path = reqStr(fd, "path");
  const op = reqStr(fd, "op");
  const current = await photosOf(id);
  if (current === null) return { error: UNIT_PHOTO_SQL_TEXT };
  if (!current.includes(path)) return { error: "ไม่พบรูปนี้ ลองรีเฟรชหน้า" };
  const next = op === "cover" ? [path, ...current.filter((p) => p !== path)] : current.filter((p) => p !== path);
  const supabase = await createClient();
  const { error } = await supabase.from("units").update({ photos: next }).eq("id", id);
  if (error) return { error: thaiError(error, "บันทึกไม่สำเร็จ") };
  if (op !== "cover") await supabase.storage.from(UNIT_PHOTO_BUCKET).remove([path]);
  revalidatePath("/units", "layout");
  return { ok: true, message: op === "cover" ? "ตั้งเป็นรูปหลักแล้ว" : "ลบรูปแล้ว" };
}
