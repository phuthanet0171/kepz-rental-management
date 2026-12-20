import "server-only";
import { resolveContractTerms } from "@/lib/contract-template";
import { isDemo } from "@/lib/demo/mode";
import { PAY_LINK_OPEN } from "@/lib/features";
import { invoiceIdFromToken } from "@/lib/pay-link";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import type { Branch, InvoiceItem, InvoiceView, Settings } from "@/lib/types";

export type PublicNotice = { id: string; amount: number; paid_on: string; status: "pending" | "accepted" | "rejected"; created_at: string };

export type PublicBill = {
  invoiceId: string;
  orgId: string | null;
  inv: InvoiceView;
  items: InvoiceItem[];
  settings: Settings;
  payTo: string | null;
  notices: PublicNotice[];
};

/**
 * ข้อมูลบิลสำหรับหน้าลิงก์ของผู้เช่า (ไม่ได้เข้าสู่ระบบ)
 * ตรวจลายเซ็นลิงก์ก่อน แล้วอ่านด้วย secret key เฉพาะบิลนั้นใบเดียว · ลิงก์ผิด/ไม่มีบิล = null
 */
export async function loadPublicBill(token: string): Promise<PublicBill | null> {
  // ปิดลิงก์บิลอยู่ (PAY_LINK_OPEN): ลิงก์เก่าเปิดไม่ได้ และส่งสลิปไม่ได้ (actions ใช้ฟังก์ชันนี้ด้วย)
  if (!PAY_LINK_OPEN) return null;
  const invoiceId = invoiceIdFromToken(token);
  if (!invoiceId || !isAdminConfigured) return null;
  const db = createAdminClient();
  const [{ data: invData }, { data: itemData }, { data: orgRow }] = await Promise.all([
    db.from("v_invoices").select("*").eq("id", invoiceId).maybeSingle(),
    db.from("invoice_items").select("*").eq("invoice_id", invoiceId).order("sort_order"),
    db.from("invoices").select("org_id").eq("id", invoiceId).maybeSingle(),
  ]);
  if (!invData) return null;
  const inv = invData as InvoiceView;
  const orgId = ((orgRow as { org_id?: string } | null)?.org_id as string | undefined) ?? null;
  if (!orgId && !isDemo) return null;

  // ตั้งค่ากิจการของบิลนี้ (โหมดทดลองมีกิจการเดียว)
  const settingsQuery = orgId ? db.from("settings").select("*").eq("org_id", orgId) : db.from("settings").select("*");
  const [{ data: settingsRows }, { data: branchData }, { data: noticeRows, error: noticeError }] = await Promise.all([
    settingsQuery.limit(1),
    db.from("branches").select("*").eq("id", inv.branch_id).maybeSingle(),
    db.from("payment_notices").select("id, amount, paid_on, status, created_at").eq("invoice_id", invoiceId).order("created_at", { ascending: false }),
  ]);
  const settings = (settingsRows as Settings[] | null)?.[0];
  if (!settings) return null;
  const terms = resolveContractTerms(settings, branchData as Branch | null);
  return {
    invoiceId,
    orgId,
    inv,
    items: (itemData ?? []) as InvoiceItem[],
    settings,
    payTo: terms.bank_account || settings.payment_instructions || null,
    // ยังไม่ได้รัน 0037 = ไม่มีตาราง: ไม่มีประวัติแจ้งโอน
    notices: noticeError ? [] : ((noticeRows ?? []) as PublicNotice[]),
  };
}
