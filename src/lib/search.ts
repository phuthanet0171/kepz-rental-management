"use server";

import { createClient } from "@/lib/supabase/server";

export type SearchHit = { href: string; title: string; detail: string };
export type SearchResult = { tenants: SearchHit[]; units: SearchHit[]; invoices: SearchHit[]; contracts: SearchHit[] };

const EMPTY: SearchResult = { tenants: [], units: [], invoices: [], contracts: [] };
const STATUS: Record<string, string> = { available: "ว่าง", occupied: "มีผู้เช่า", maintenance: "ปิดปรับปรุง", inactive: "ปิดใช้งาน" };

/**
 * ค้นหาทั้งแอปจากช่องค้นหาด้านบน: ผู้เช่า (ชื่อ/เบอร์) · ของให้เช่า (รหัส/ชื่อผู้เช่า) · บิล (เลขบิล) · สัญญา (เลขสัญญา)
 * สิทธิ์การเห็นข้อมูลเป็นไปตาม RLS (พนักงานเห็นเท่าที่เห็นในหน้าอื่น) · ตารางไหนอ่านไม่ได้ = ไม่มีผลลัพธ์หมวดนั้น
 */
export async function searchAll(raw: string): Promise<SearchResult> {
  const q = raw.trim().replace(/[,()*%\\]/g, " ").trim();
  if (q.length < 2) return EMPTY;
  const like = `%${q}%`;
  // พิมพ์เบอร์มีขีด/เว้นวรรค (081-234-5678) ก็หาเจอ: เทียบเฉพาะตัวเลข
  const digits = q.replace(/\D/g, "");
  const phone = digits.length >= 3 ? `,phone.ilike.%${digits}%` : "";
  const supabase = await createClient();

  const [tenants, units, invoices, contracts] = await Promise.all([
    supabase.from("tenants").select("id, full_name, phone").or(`full_name.ilike.${like},phone.ilike.${like}${phone}`).order("full_name").limit(5),
    supabase
      .from("v_units")
      .select("id, code, branch_name, status, tenant_name")
      .or(`code.ilike.${like},tenant_name.ilike.${like}`)
      .order("code")
      .limit(5),
    supabase
      .from("v_invoices")
      .select("id, invoice_no, tenant_name, unit_code, outstanding, status")
      .ilike("invoice_no", like)
      .order("invoice_no", { ascending: false })
      .limit(5),
    supabase.from("v_contracts").select("id, contract_no, tenant_name, unit_code").ilike("contract_no", like).order("contract_no").limit(5),
  ]);

  type T = { id: string; full_name: string; phone: string | null };
  type U = { id: string; code: string; branch_name: string; status: string; tenant_name: string | null };
  type I = { id: string; invoice_no: string; tenant_name: string; unit_code: string; outstanding: number; status: string };
  type C = { id: string; contract_no: string; tenant_name: string; unit_code: string };
  // ของรายวันที่ส่งให้ผู้เช่าไปแล้ว: ต้องไม่ขึ้นว่า "ว่าง"
  const freeIds = ((units.data ?? []) as U[]).filter((u) => u.status === "available").map((u) => u.id);
  const { data: outRows } = freeIds.length
    ? await supabase.from("v_bookings").select("unit_id, tenant_name").eq("status", "out").in("unit_id", freeIds)
    : { data: null };
  const outNow = new Map(((outRows ?? []) as { unit_id: string; tenant_name: string }[]).map((b) => [b.unit_id, `กำลังเช่า · ${b.tenant_name}`]));
  const rows = <R,>(r: { data: unknown }) => ((r.data ?? []) as R[]);

  return {
    tenants: rows<T>(tenants).map((t) => ({ href: `/tenants/${t.id}`, title: t.full_name, detail: t.phone ?? "" })),
    units: rows<U>(units).map((u) => ({
      href: `/units/${u.id}`,
      title: u.code,
      detail: [u.tenant_name ?? outNow.get(u.id) ?? STATUS[u.status] ?? "", u.branch_name].filter(Boolean).join(" · "),
    })),
    invoices: rows<I>(invoices).map((i) => ({
      href: `/invoices/${i.id}`,
      title: i.invoice_no,
      detail: [i.unit_code, i.tenant_name, Number(i.outstanding) > 0 && i.status !== "void" ? "ยังไม่จ่าย" : null].filter(Boolean).join(" · "),
    })),
    contracts: rows<C>(contracts).map((c) => ({ href: `/contracts/${c.id}`, title: c.contract_no, detail: `${c.unit_code} · ${c.tenant_name}` })),
  };
}
