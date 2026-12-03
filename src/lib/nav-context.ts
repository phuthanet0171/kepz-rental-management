import "server-only";
import { cache } from "react";
import { getCurrentUser } from "./auth";
import type { NavContext, RentalMode } from "./nav";
import { createClient } from "./supabase/server";

/**
 * สิ่งที่กิจการปล่อยเช่า (จากวิธีคิดราคาของแต่ละประเภท) + บทบาท + จำนวนสาขา สำหรับสร้างเมนู
 * อ่านไม่ได้ (เช่น ยังไม่ได้รัน 0020) = ถือเป็นรายเดือนแบบเดิม
 */
export const getNavContext = cache(async (): Promise<NavContext> => {
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  const [types, branches] = await Promise.all([
    supabase.from("unit_types").select("rate_period"),
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);

  let mode: RentalMode = "month";
  if (!types.error && types.data?.length) {
    const periods = new Set((types.data as { rate_period: string | null }[]).map((t) => t.rate_period ?? "month"));
    const hasMonth = periods.has("month");
    const hasShort = periods.has("day") || periods.has("hour");
    mode = hasMonth && hasShort ? "both" : hasShort ? "short" : "month";
  }

  return { role: user?.role ?? "staff", mode, branchCount: branches.count ?? 1 };
});
