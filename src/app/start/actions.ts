"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import type { Draft } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const PERIOD_NOTE = { month: "", day: " (ราคาต่อวัน)", hour: " (ราคาต่อชั่วโมง)" } as const;

/**
 * บันทึกการตั้งค่ากิจการครั้งแรก: ชื่อกิจการ ข้อมูลติดต่อ บัญชีรับเงิน ประเภทของให้เช่า และสาขาแรกพร้อมช่องเช่า
 * ทำได้ครั้งเดียวต่อกิจการ (ถ้ามีสาขาแล้ว ให้ไปแก้ในหน้าสาขา/ตั้งค่าแทน)
 */
export async function finishOnboarding(draft: Draft): Promise<ActionState> {
  const me = await getCurrentUser();
  if (!me) return { error: "กรุณาสมัครหรือเข้าสู่ระบบก่อน แล้วค่อยตั้งค่ากิจการ" };
  if (me.role !== "owner") return { error: "ตั้งค่ากิจการได้เฉพาะเจ้าของกิจการ" };

  const bizName = draft.business.name.trim();
  const branchName = draft.branch.name.trim();
  if (!bizName) return { error: "กรุณาใส่ชื่อกิจการ" };
  if (!branchName) return { error: "กรุณาใส่ชื่อสาขา" };
  if (!draft.groups.length) return { error: "กรุณาเพิ่มของให้เช่าอย่างน้อย 1 แบบ" };
  for (const g of draft.groups) {
    if (!/^[A-Z0-9]{1,6}$/.test(g.prefix)) return { error: `อักษรหน้ารหัสของ "${g.name}" ใช้ได้เฉพาะ A–Z และตัวเลข` };
    if (!(g.count >= 1 && g.count <= 500)) return { error: `จำนวนของ "${g.name}" ต้องอยู่ระหว่าง 1–500` };
    if (!(g.price > 0)) return { error: `กรุณาใส่ราคาของ "${g.name}"` };
  }

  const supabase = await createClient();
  const { count } = await supabase.from("branches").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return { error: "กิจการนี้ตั้งค่าไปแล้ว ไปหน้าภาพรวมได้เลย" };

  const { data: meRow } = await supabase.from("app_users").select("org_id").eq("user_id", me.id).maybeSingle();
  const orgId = (meRow as { org_id: string } | null)?.org_id;
  if (!orgId) return { error: "ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่" };

  // ชื่อกิจการ + ข้อมูลบนเอกสาร
  const b = draft.billing;
  const bankLines = [b.bank && b.bankAccount ? `${b.bank} ${b.bankAccount}` : b.bankAccount, b.promptpay && `พร้อมเพย์ ${b.promptpay}`]
    .filter(Boolean)
    .join("\n");
  await supabase.from("orgs").update({ name: bizName }).eq("id", orgId);
  const { error: setErr } = await supabase
    .from("settings")
    .update({
      business_name: bizName,
      business_phone: draft.business.phone.trim() || null,
      tax_id: b.taxId.trim() || null,
      lessor_name: bizName,
      bank_account: bankLines || null,
      ...(typeof b.billDay === "number" ? { rent_due_day: Math.min(31, Math.max(1, b.billDay)) } : {}),
    })
    .eq("org_id", orgId);
  if (setErr) return { error: thaiError(setErr, "บันทึกข้อมูลกิจการไม่สำเร็จ") };

  // ของให้เช่า = ประเภทห้องของกิจการนี้ (แทนค่าตั้งต้นที่ระบบใส่ไว้ตอนสมัคร)
  const { error: delErr } = await supabase.from("unit_types").delete().eq("org_id", orgId);
  if (delErr) return { error: thaiError(delErr, "บันทึกของให้เช่าไม่สำเร็จ") };
  const parkingOnly = draft.business.types.length === 1 && draft.business.types[0] === "parking";
  const { error: typeErr } = await supabase.from("unit_types").insert(
    draft.groups.map((g, i) => ({
      org_id: orgId,
      code: g.prefix,
      name: `${g.name.trim()}${PERIOD_NOTE[g.period]}`,
      kind: parkingOnly || /จอด/.test(g.name) ? "parking" : "storage",
      size_label: g.size.trim() || null,
      code_prefix: g.prefix,
      default_monthly_price: g.price,
      sort_order: i + 1,
    })),
  );
  if (typeErr) return { error: thaiError(typeErr, "บันทึกของให้เช่าไม่สำเร็จ") };

  // สาขาแรก พร้อมช่องเช่าตามจำนวนที่กรอก
  const { error: brErr } = await supabase.rpc("create_branch", {
    p_name: branchName,
    p_address: draft.branch.address.trim(),
    p_phone: draft.business.phone.trim(),
    p_note: "",
    p_counts: Object.fromEntries(draft.groups.map((g) => [g.prefix, g.count])),
  });
  if (brErr) return { error: thaiError(brErr, "สร้างสาขาไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}
