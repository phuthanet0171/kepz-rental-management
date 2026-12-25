import "server-only";
import { notFound } from "next/navigation";
import { flowOf } from "@/lib/categories";
import { getDailyToday } from "@/lib/daily-fees";
import { fetchAll, getTypeCategories, getUnitTypes, type TypeCategory } from "@/lib/data";
import { duePlans } from "@/lib/expenses";
import { getExpenseFormData, getExpensePlans, getMonthSummary, getPaidForPeriod } from "@/lib/expenses-server";
import { todayTH } from "@/lib/format";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { Branch, UnitView } from "@/lib/types";
import { loadToday } from "../../booking-overview";
import type { ExpenseFormCtx } from "../../expenses/expense-forms";
import type { Names } from "../../expenses/parts";

/** ข้อมูลของสาขาเดียวที่ใช้ทั้งหน้าแรกของสาขาและหน้าจัดการสาขา · โหลดพร้อมกันรอบเดียว */
export async function loadBranch(id: string) {
  const supabase = await createClient();
  const today = todayTH();
  const month = today.slice(0, 7);
  const [nav, { data: branch }, units, unitTypes, summary, plans, paid, form, typeCats] = await Promise.all([
    getNavContext(),
    supabase.from("branches").select("*").eq("id", id).maybeSingle(),
    fetchAll<UnitView>((from, to) => supabase.from("v_units").select("*").eq("branch_id", id).order("id").range(from, to)),
    getUnitTypes(id),
    getMonthSummary(month, id),
    getExpensePlans(id),
    getPaidForPeriod(month),
    getExpenseFormData(),
    getTypeCategories(),
  ]);
  if (!branch) notFound();
  const expensesReady = !summary.missing && !plans.missing;
  const ctx: ExpenseFormCtx = {
    branches: form.branches.filter((x) => x.is_active || x.id === id).map((x) => ({ id: x.id, name: x.name })),
    units: form.units.filter((u) => u.status !== "inactive"),
    categories: form.categories,
    today,
    unitWord: wordsOf(nav).unitsShort,
  };
  const names: Names = {
    branch: new Map(form.branches.map((x) => [x.id, x.name])),
    unit: new Map(form.units.map((u) => [u.id, u.code])),
  };
  return {
    nav,
    today,
    month,
    branch: branch as Branch & { photo_path?: string | null },
    units: units.filter((u) => u.status !== "inactive"),
    unitTypes,
    typeCats,
    summary,
    expensesReady,
    due: expensesReady ? duePlans(plans.rows, paid, month) : [],
    ctx,
    names,
  };
}

/** วิธีเช่าของแต่ละประเภท (ไม่รู้จักรหัส = รายเดือน แบบเดิม) */
export function flowByCode(types: TypeCategory[]) {
  const map = new Map(types.map((t) => [t.code, flowOf({ category: t.category, rate_period: t.rate_period })]));
  return (code: string) => map.get(code) ?? "month";
}

/** ของรายวันที่มีคนเช่าอยู่วันนี้ (ส่งของไปแล้ว หรือเก็บค่าที่ของวันนี้แล้ว) · v_units ไม่รู้เรื่องนี้ */
export async function busyToday(branchId: string, units: UnitView[], flow: ReturnType<typeof flowByCode>) {
  const [day, fees] = await Promise.all([
    units.some((u) => flow(u.unit_type_code) === "booking") ? loadToday(branchId).catch(() => null) : null,
    units.some((u) => flow(u.unit_type_code) === "daily") ? getDailyToday(branchId) : null,
  ]);
  return new Set([...(day?.out ?? []), ...(fees?.rows ?? [])].map((r) => r.unit_id));
}
