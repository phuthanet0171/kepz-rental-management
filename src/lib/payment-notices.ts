import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { InvoiceView } from "./types";

/** ผู้เช่าแจ้งโอนจากลิงก์บิล (0037) · รอตรวจ = ยังไม่นับเป็นเงินรับ */
export type PaymentNotice = {
  id: string;
  invoice_id: string;
  amount: number;
  paid_on: string;
  slip_path: string;
  note: string | null;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
};

export type PendingNotice = PaymentNotice & {
  inv: Pick<InvoiceView, "invoice_no" | "unit_code" | "tenant_name" | "branch_id" | "branch_name" | "outstanding">;
};

/** แจ้งโอนที่รอตรวจทั้งกิจการ (เฉพาะสาขาที่เลือกไว้ ถ้าระบุ) · ยังไม่ได้รัน 0037 = ไม่มี */
export const getPendingNotices = cache(async (branch: string | null = null): Promise<PendingNotice[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_notices")
    .select("id, invoice_id, amount, paid_on, slip_path, note, status, created_at")
    .eq("status", "pending")
    .order("created_at")
    .limit(200);
  if (error || !data?.length) return [];
  const rows = data as PaymentNotice[];
  const { data: invs } = await supabase
    .from("v_invoices")
    .select("id, invoice_no, unit_code, tenant_name, branch_id, branch_name, outstanding")
    .in("id", [...new Set(rows.map((n) => n.invoice_id))]);
  const byId = new Map(((invs ?? []) as (PendingNotice["inv"] & { id: string })[]).map((i) => [i.id, i]));
  return rows
    .map((n) => ({ ...n, inv: byId.get(n.invoice_id)! }))
    .filter((n) => n.inv && (!branch || n.inv.branch_id === branch));
});

/** แจ้งโอนที่รอตรวจของบิลใบเดียว พร้อมลิงก์ดูรูปสลิป (1 ชม.) */
export async function getInvoiceNotices(invoiceId: string): Promise<(PaymentNotice & { url: string | null })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_notices")
    .select("id, invoice_id, amount, paid_on, slip_path, note, status, created_at")
    .eq("invoice_id", invoiceId)
    .eq("status", "pending")
    .order("created_at");
  if (error || !data?.length) return [];
  const rows = data as PaymentNotice[];
  const { data: signed } = await supabase.storage.from("slips").createSignedUrls(
    rows.map((n) => n.slip_path),
    60 * 60,
  );
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((n) => ({ ...n, url: urls.get(n.slip_path) ?? null }));
}
