import "server-only";
import { cache } from "react";
import { getCurrentUser } from "./auth";
import { getBranchScope } from "./branch-scope";
import { toRatePeriod } from "./bookings";
import type { NavContext, RentalMode } from "./nav";
import { createClient } from "./supabase/server";

/**
 * สิ่งที่กิจการปล่อยเช่า (จากวิธีคิดราคาของแต่ละประเภท) + บทบาท + จำนวนสาขา สำหรับสร้างเมนู
 * อ่านไม่ได้ (เช่น ยังไม่ได้รัน 0020) = ถือเป็นรายเดือนแบบเดิม
 */
export const getNavContext = cache(async (): Promise<NavContext> => {
  const [user, supabase, scope] = await Promise.all([getCurrentUser(), createClient(), getBranchScope()]);
  const [types, branches] = await Promise.all([
    supabase.from("unit_types").select("rate_period"),
    supabase.from("branches").select("is_active"),
  ]);

  let mode: RentalMode = "month";
  if (!types.error && types.data?.length) {
    const periods = new Set((types.data as { rate_period: string | null }[]).map((t) => toRatePeriod(t.rate_period)));
    const hasMonth = periods.has("month");
    const hasShort = periods.has("day");
    mode = hasMonth && hasShort ? "both" : hasShort ? "short" : "month";
  }

  const rows = (branches.data ?? []) as { is_active: boolean }[];
  return {
    role: user?.role ?? "staff",
    mode,
    branchCount: branches.error ? 1 : rows.filter((b) => b.is_active).length,
    // อ่านสาขาไม่ได้ = ไม่รู้ ถือว่าตั้งค่าแล้ว (ไม่พาไปหน้าตั้งค่าผิดๆ)
    setupDone: branches.error ? true : rows.length > 0,
    multi: scope.multi,
    branchName: scope.branch?.name ?? null,
  };
});
