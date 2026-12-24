"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownerOnlyError } from "./auth";
import { thaiError } from "./errors";
import { reqStr } from "./form";
import { removeCard } from "./tenant-id-card";
import { createAdminClient, isAdminConfigured } from "./supabase/admin";
import { createClient } from "./supabase/server";
import type { ActionState, Tenant } from "./types";

/** ลบไฟล์สลิปที่ไม่มีข้อมูลอ้างอิงแล้ว (ต้องมี secret key; ถ้าไม่มีไฟล์จะค้างอยู่ใน storage แต่ไม่มีใครเปิดได้) */
async function removeSlips(paths: string[] | null) {
  if (!paths?.length || !isAdminConfigured) return;
  await createAdminClient().storage.from("slips").remove([...new Set(paths)]);
}

/**
 * สลิปที่ผู้เช่าส่งผ่านลิงก์บิล (payment_notices) ของผู้เช่า/สาขานี้ · ต้องเก็บไว้ก่อนลบ
 * เพราะลบแล้วแถวหายตามบิล (cascade) · purge_* คืนเฉพาะสลิปของใบเสร็จ
 * อ่านแจ้งโอนก่อน (มีน้อยกว่าบิล) แล้วเช็กว่าบิลไหนเป็นของผู้เช่า/สาขานี้ · ยังไม่รัน 0037 = ไม่มี
 */
async function noticeSlips(col: "tenant_id" | "branch_id", id: string): Promise<string[]> {
  const supabase = await createClient();
  const rows: { invoice_id: string; slip_path: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("payment_notices")
      .select("invoice_id, slip_path")
      .order("id")
      .range(from, from + 999);
    if (error || !data?.length) break;
    rows.push(...(data as typeof rows));
    if (data.length < 1000) break;
  }
  if (!rows.length) return [];
  const invoiceIds = [...new Set(rows.map((r) => r.invoice_id))];
  const mine = new Set<string>();
  for (let i = 0; i < invoiceIds.length; i += 200) {
    const { data } = await supabase.from("v_invoices").select("id").eq(col, id).in("id", invoiceIds.slice(i, i + 200));
    for (const r of (data ?? []) as { id: string }[]) mine.add(r.id);
  }
  return rows.filter((r) => mine.has(r.invoice_id) && r.slip_path).map((r) => r.slip_path);
}

export async function purgeTenant(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const confirm = reqStr(fd, "confirm_name");

  const supabase = await createClient();
  const [notices, { data: card }] = await Promise.all([
    noticeSlips("tenant_id", id),
    // select * : ยังไม่รัน 0039 (ไม่มีคอลัมน์รูปบัตร) ก็อ่านได้
    supabase.from("tenants").select("*").eq("id", id).maybeSingle(),
  ]);
  const { data, error } = await supabase.rpc("purge_tenant", { p_tenant_id: id, p_confirm_name: confirm });
  if (error) return { error: thaiError(error, "ลบผู้เช่าไม่สำเร็จ") };
  await removeSlips([...((data as string[] | null) ?? []), ...notices]);
  const cards = card as Tenant | null;
  await Promise.all([removeCard(supabase, cards?.id_card_path), removeCard(supabase, cards?.license_path)]);

  revalidatePath("/", "layout");
  redirect("/tenants");
}

export async function purgeBranch(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const confirm = reqStr(fd, "confirm_name");

  const supabase = await createClient();
  const notices = await noticeSlips("branch_id", id);
  const { data, error } = await supabase.rpc("purge_branch", { p_branch_id: id, p_confirm_name: confirm });
  if (error) return { error: thaiError(error, "ลบสาขาไม่สำเร็จ") };
  await removeSlips([...((data as string[] | null) ?? []), ...notices]);

  revalidatePath("/", "layout");
  redirect("/branches");
}
