"use server";

import { ownerOnlyError } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readContractTerms, readUtilityRates } from "@/lib/contract-terms-form";
import { thaiError } from "@/lib/errors";
import { getBranches } from "@/lib/data";
import { isMoney, num, reqStr, str } from "@/lib/form";
import { entryCodes, parseEntries } from "@/lib/rental-entries";
import { ensureTypes } from "@/lib/rentals-server";
import { onlyBranch, withBranch, type Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

type PriceRow = { unit_type_code: string; monthly_price: number; size_label: string | null };

/** อ่านราคาและขนาดของแต่ละประเภทจากฟอร์มสาขา */
function readBranchPrices(fd: FormData, types: { code: string; name: string }[]): PriceRow[] | { error: string } {
  const rows: PriceRow[] = [];
  for (const t of types) {
    if (!fd.has(`price_${t.code}`)) continue;
    const price = num(fd, `price_${t.code}`);
    if (!isMoney(price)) return { error: `ราคา${t.name}ไม่ถูกต้อง` };
    const size = str(fd, `size_${t.code}`);
    if (size && size.length > 60) return { error: `ขนาด${t.name}ยาวเกิน 60 ตัวอักษร` };
    rows.push({ unit_type_code: t.code, monthly_price: price!, size_label: size });
  }
  return rows;
}

async function saveBranchPrices(supabase: Awaited<ReturnType<typeof createClient>>, branchId: string, rows: PriceRow[]) {
  if (!rows.length) return null;
  const { error } = await supabase.from("branch_unit_types").upsert(
    rows.map((r) => ({ branch_id: branchId, ...r })),
    { onConflict: "branch_id,unit_type_code" },
  );
  if (!error) return null;
  if (error.code === "42P01" || error.code === "PGRST205" || error.message?.includes("schema cache")) {
    return "ยังตั้งราคาแยกสาขาไม่ได้ กรุณารันไฟล์ 0012_branch_prices.sql ใน Supabase ก่อน";
  }
  return thaiError(error, "บันทึกราคาของสาขาไม่สำเร็จ");
}

/**
 * ก่อนมีสาขาที่สอง: พนักงานที่ยังไม่ระบุสาขานับเป็นของสาขาเดียวที่มี จึงบันทึกไว้จริง ไม่งั้นพอมีสองสาขาจะหลุดจากสาขาเดิม
 * ทำไม่สำเร็จ = ไม่ขวางการสร้างสาขา (คนนั้นขึ้นใต้ "ยังไม่ระบุสาขา" ในเมนูพนักงาน)
 */
async function keepStaffInBranch(supabase: Awaited<ReturnType<typeof createClient>>, before: Awaited<ReturnType<typeof getBranches>>) {
  if (!onlyBranch(before)) return;
  const { data } = await supabase.from("staff_members").select("id, branchId:data->>branchId");
  const loose = ((data ?? []) as { id: string; branchId: string | null }[]).filter((r) => withBranch(r, before) !== r);
  for (const { id } of loose) {
    const { data: row } = await supabase.from("staff_members").select("data").eq("id", id).maybeSingle();
    if (row) await supabase.from("staff_members").update({ data: withBranch(row.data as Employee, before) }).eq("id", id);
  }
}

/**
 * สร้างสาขาพร้อมสิ่งที่ให้เช่า (เลือกแบบเดิม หรือสร้างแบบใหม่ได้ในหน้าเดียว)
 * ลำดับ: สร้างแบบใหม่ → สร้างสาขาและห้องตามจำนวน (create_branch) → ราคาของสาขา → ชิ้นที่ตั้งชื่อเอง
 */
export async function createBranch(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const name = reqStr(fd, "name");
  if (!name) return { error: "กรุณากรอกชื่อสาขา" };
  const entries = parseEntries(String(fd.get("items") ?? ""));
  if ("error" in entries) return entries;
  // สาขาใหม่ยังไม่มีรหัสใดๆ: ชื่อที่ตั้งเองต้องไม่ซ้ำกันเอง และไม่ชนรหัสที่ระบบจะเรียงให้
  const seen = new Set<string>();
  for (const c of entries.flatMap((e) => entryCodes(e, []))) {
    if (seen.has(c)) return { error: `ชื่อ ${c} ซ้ำกัน กรุณาเปลี่ยนชื่อ` };
    seen.add(c);
  }

  const supabase = await createClient();
  const before = await getBranches().catch(() => []);
  const made = await ensureTypes(supabase, entries);
  if ("error" in made) return { error: made.error };

  const { data: id, error } = await supabase.rpc("create_branch", {
    p_name: name,
    p_address: str(fd, "address"),
    p_phone: str(fd, "phone"),
    p_note: str(fd, "note"),
    p_counts: Object.fromEntries(entries.map((e, i) => [made.codes[i], e.names === null ? e.count : 0])),
  });
  if (error) {
    await made.undo();
    return { error: thaiError(error, "สร้างสาขาไม่สำเร็จ") };
  }
  const branchId = id as string;
  await keepStaffInBranch(supabase, before);
  const priceError = await saveBranchPrices(
    supabase,
    branchId,
    entries.map((e, i) => ({ unit_type_code: made.codes[i], monthly_price: e.price!, size_label: e.size || null })),
  );
  const named = entries.flatMap((e, i) =>
    e.names === null ? [] : entryCodes(e, []).map((code) => ({ branch_id: branchId, unit_type_code: made.codes[i], code })),
  );
  const { error: namedErr } = named.length ? await supabase.from("units").insert(named) : { error: null };
  revalidatePath("/", "layout");
  // สาขาสร้างแล้ว: พาไปหน้าสาขาเสมอ (อยู่หน้าเดิมแล้วกดซ้ำจะได้สาขาซ้ำ) · ส่วนที่ไม่สำเร็จเพิ่มต่อได้ที่นั่น
  if (priceError || namedErr) redirect(`/branches/${branchId}?warn=${priceError ? "price" : "units"}`);
  redirect(`/branches/${branchId}`);
}

export async function updateBranch(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const name = reqStr(fd, "name");
  if (!name) return { error: "กรุณากรอกชื่อสาขา" };

  const terms = readContractTerms(fd, true);
  if ("error" in terms) return { error: terms.error };
  // ค่าน้ำค่าไฟเฉพาะสาขา (มีช่องเมื่อรัน 0028 แล้ว)
  const rates = readUtilityRates(fd);
  if ("error" in rates) return { error: rates.error };

  const supabase = await createClient();
  const { data: types } = await supabase.from("unit_types").select("code, name");
  const prices = readBranchPrices(fd, types ?? []);
  if ("error" in prices) return { error: prices.error };
  const { error } = await supabase
    .from("branches")
    .update({
      name,
      address: str(fd, "address"),
      phone: str(fd, "phone"),
      note: str(fd, "note"),
      is_active: fd.get("is_active") === "on",
      ...terms.patch,
      ...rates.patch,
    })
    .eq("id", id);
  if (error) return { error: thaiError(error, "บันทึกข้อมูลสาขาไม่สำเร็จ") };
  const priceError = await saveBranchPrices(supabase, id, prices);
  revalidatePath("/", "layout");
  if (priceError) return { error: priceError };
  return { ok: true };
}

/** แก้เฉพาะราคาและขนาดของสาขา (ช่องไหนไม่ได้ส่งมา = ไม่แตะ · ข้อมูลอื่นของสาขาไม่เปลี่ยน) */
export async function updateBranchPrices(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const supabase = await createClient();
  const { data: types } = await supabase.from("unit_types").select("code, name");
  const prices = readBranchPrices(fd, types ?? []);
  if ("error" in prices) return { error: prices.error };
  if (!prices.length) return { error: "ไม่พบราคาที่จะแก้ ลองโหลดหน้านี้ใหม่" };
  const error = await saveBranchPrices(supabase, reqStr(fd, "id"), prices);
  if (error) return { error };
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * รูปสาขา (แสดงบนการ์ดในหน้าภาพรวม) เก็บใน bucket "branch-photos"
 * ต้องรัน 0018_branch_photo.sql ก่อน ยังไม่รัน = แจ้งให้รันไฟล์
 */
export async function uploadBranchPhoto(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาเลือกรูป" };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "ใช้ได้เฉพาะรูป .jpg .png หรือ .webp" };
  if (file.size > 3 * 1024 * 1024) return { error: "รูปใหญ่เกิน 3 MB" };

  const supabase = await createClient();
  const path = `${id}/${Date.now()}.jpg`;
  const { error: upErr } = await supabase.storage.from("branch-photos").upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) {
    if (/bucket not found/i.test(upErr.message)) return { error: "ยังเพิ่มรูปสาขาไม่ได้ กรุณารันไฟล์ 0018_branch_photo.sql ใน Supabase ก่อน" };
    return { error: "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  const { data: old } = await supabase.from("branches").select("photo_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("branches").update({ photo_path: path }).eq("id", id);
  if (error) {
    await supabase.storage.from("branch-photos").remove([path]);
    if (error.code === "PGRST204" || error.code === "42703") return { error: "ยังเพิ่มรูปสาขาไม่ได้ กรุณารันไฟล์ 0018_branch_photo.sql ใน Supabase ก่อน" };
    return { error: thaiError(error, "บันทึกรูปสาขาไม่สำเร็จ") };
  }
  const prev = (old as { photo_path: string | null } | null)?.photo_path;
  if (prev) await supabase.storage.from("branch-photos").remove([prev]);
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกรูปสาขาแล้ว" };
}
