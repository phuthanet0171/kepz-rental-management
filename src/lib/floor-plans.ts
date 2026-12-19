import "server-only";
import { fetchAll } from "./data";
import { createClient } from "./supabase/server";
import type { FloorPlan, Placement, PlanObject, PlanUnit, UnitView } from "./types";

/**
 * ห้องที่ถึงวันวางบิลแล้ว (ระบบเตรียมรอบบิลใหม่ให้ออก) ของสาขา
 * ป้าย ฿ บนผังแสดงตั้งแต่ถึงวันวางบิล จนกว่าบิลนั้นจะชำระ (ดูรวมกับบิลค้างที่ยังไม่เลยกำหนด)
 */
export async function billDueUnitIds(branchId: string, units: Pick<UnitView, "id" | "code">[]) {
  const supabase = await createClient();
  const due = await fetchAll<{ unit_code: string }>((a, b) =>
    supabase.from("v_billing_due").select("unit_code").eq("branch_id", branchId).eq("is_due", true).order("contract_id").range(a, b),
  );
  const codes = new Set(due.map((d) => d.unit_code));
  return new Set(units.filter((u) => codes.has(u.code)).map((u) => u.id));
}

/** โหลดผังทั้งหมดของสาขา พร้อมตำแหน่งห้องและสถานะห้องล่าสุด */
export async function getBranchPlanData(branchId: string) {
  const supabase = await createClient();

  const [{ data: planData }, units, overdue] = await Promise.all([
    supabase.from("floor_plans").select("*").eq("branch_id", branchId).order("sort_order").order("created_at"),
    fetchAll<UnitView>((a, b) => supabase.from("v_units").select("*").eq("branch_id", branchId).order("id").range(a, b)),
    // บิลที่ยังไม่ชำระครบ: เลยกำหนด = ค้างชำระ (แดง !) · ยังไม่ถึงกำหนด = วันวางบิล (฿)
    fetchAll<{ unit_id: string; is_overdue: boolean }>((a, b) =>
      supabase
        .from("v_invoices")
        .select("unit_id, is_overdue")
        .eq("branch_id", branchId)
        .in("status", ["unpaid", "partial"])
        .order("id")
        .range(a, b),
    ),
  ]);
  const plans = (planData ?? []) as FloorPlan[];

  const planIds = plans.map((p) => p.id);
  const [placements, objects] = plans.length
    ? await Promise.all([
        fetchAll<Placement>((a, b) =>
          supabase.from("unit_placements").select("*").in("floor_plan_id", planIds).order("unit_id").range(a, b),
        ),
        // ยังไม่ได้รัน 0010 = ยังไม่มีตารางสัญลักษณ์ ให้แสดงผังได้ตามปกติ
        supabase
          .from("plan_objects")
          .select("*")
          .in("floor_plan_id", planIds)
          .then(({ data, error }) => (error ? [] : ((data ?? []) as PlanObject[]))),
      ])
    : [[] as Placement[], [] as PlanObject[]];

  const overdueUnits = new Set(overdue.filter((o) => o.is_overdue).map((o) => o.unit_id));
  // ฿ = ถึงวันวางบิลแล้ว (ยังไม่ออกบิล) หรือออกบิลแล้วแต่ยังไม่จ่าย (ยังไม่เลยกำหนด)
  const unpaidUnits = new Set([...overdue.map((o) => o.unit_id), ...(await billDueUnitIds(branchId, units))]);
  const planUnits: PlanUnit[] = units.map((u) => ({
    id: u.id,
    code: u.code,
    unit_type_code: u.unit_type_code,
    unit_type_name: u.unit_type_name,
    type_sort: u.type_sort,
    status: u.status,
    is_expiring: u.is_expiring,
    tenant_name: u.tenant_name,
    has_overdue: overdueUnits.has(u.id),
    has_unpaid: unpaidUnits.has(u.id),
    contract_rent: u.contract_rent,
    contract_end_date: u.contract_end_date,
    tenant_phone: u.tenant_phone,
  }));

  return { plans, placements, objects, units: planUnits };
}

/**
 * ผังของหลายสาขา (ใช้วาดผังย่อบนหน้าเลือกหมวด) · อ่านอย่างเดียว ไม่ดึงสถานะบิล
 * ตาราง plan_objects ยังไม่มี (ไม่ได้รัน 0010) = ไม่มีสัญลักษณ์
 */
export async function getPlansForBranches(branchIds: string[]) {
  if (!branchIds.length) return { plans: [] as FloorPlan[], placements: [] as Placement[], objects: [] as PlanObject[] };
  const supabase = await createClient();
  const { data } = await supabase.from("floor_plans").select("*").in("branch_id", branchIds).order("sort_order").order("created_at");
  const plans = (data ?? []) as FloorPlan[];
  const planIds = plans.map((p) => p.id);
  if (!planIds.length) return { plans, placements: [] as Placement[], objects: [] as PlanObject[] };
  const [placements, objects] = await Promise.all([
    fetchAll<Placement>((a, b) => supabase.from("unit_placements").select("*").in("floor_plan_id", planIds).order("unit_id").range(a, b)).catch(
      () => [] as Placement[],
    ),
    supabase
      .from("plan_objects")
      .select("*")
      .in("floor_plan_id", planIds)
      .then(({ data, error }) => (error ? [] : ((data ?? []) as PlanObject[]))),
  ]);
  return { plans, placements, objects };
}
