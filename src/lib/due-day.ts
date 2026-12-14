import "server-only";
import type { DueRule } from "./due-date";
import type { createClient } from "./supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** กติกาวันครบกำหนดจากค่าสาขา/ค่ากลาง (ใช้ทั้งออกบิลและพิมพ์สัญญา) */
export function dueRuleOf(
  settings: { rent_due_day?: number | null; payment_due_days?: number | null },
  branchDay: number | null | undefined,
): DueRule {
  if (branchDay) return { kind: "day", day: branchDay };
  if (typeof settings.payment_due_days === "number") return { kind: "days", days: settings.payment_due_days };
  if (settings.rent_due_day) return { kind: "day", day: settings.rent_due_day };
  return null;
}

/**
 * วันครบกำหนดของแต่ละสัญญา
 * 1) สาขาตั้ง "ชำระภายในวันที่ …" ไว้ → ใช้ของสาขา
 * 2) ตั้งค่า "จ่ายภายใน … วัน" (0028) → นับจากวันเริ่มรอบบิล
 * 3) ไม่งั้นใช้ "ชำระภายในวันที่ …" ของตั้งค่า
 */
export async function dueRulesFor(supabase: Supa, contractIds: string[]): Promise<Map<string, DueRule>> {
  const out = new Map<string, DueRule>();
  if (!contractIds.length) return out;
  const [{ data: rows }, { data: s }] = await Promise.all([
    supabase.from("v_contracts").select("id, branch_id").in("id", contractIds),
    // select * : คอลัมน์ payment_due_days มีเฉพาะเมื่อรัน 0028 แล้ว
    supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  const branchIds = [...new Set((rows ?? []).map((r) => r.branch_id as string))];
  const { data: branches } = branchIds.length
    ? await supabase.from("branches").select("id, rent_due_day").in("id", branchIds)
    : { data: [] as { id: string; rent_due_day: number | null }[] };
  const byBranch = new Map((branches ?? []).map((b) => [b.id as string, b.rent_due_day as number | null]));
  const settings = (s ?? {}) as { rent_due_day?: number | null; payment_due_days?: number | null };
  for (const r of rows ?? []) out.set(r.id as string, dueRuleOf(settings, byBranch.get(r.branch_id as string)));
  return out;
}

/** วันตัดรอบของสัญญา (0028 · ยังไม่รัน = ไม่มี ใช้วันเริ่มสัญญา) */
export async function cycleDaysOf(supabase: Supa, contractIds: string[]): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  if (!contractIds.length) return out;
  const { data } = await supabase.from("contracts").select("*").in("id", contractIds);
  for (const c of (data ?? []) as { id: string; cycle_day?: number | null }[]) out.set(c.id, c.cycle_day ?? null);
  return out;
}
