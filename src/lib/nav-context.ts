import "server-only";
import { cache } from "react";
import { getCurrentUser } from "./auth";
import { getBranchScope } from "./branch-scope";
import { categoryOf, flowOf, kindOf, type RentFlow } from "./categories";
import type { NavContext, RentalMode } from "./nav";
import { createClient } from "./supabase/server";

/**
 * สิ่งที่กิจการปล่อยเช่า (จากหมวดและวิธีคิดราคาของแต่ละประเภท) + บทบาท + จำนวนสาขา สำหรับสร้างเมนู
 * - flows: มีสัญญารายเดือน / เก็บค่าเช่ารายวัน (สถานที่) / จองสิ่งของ ไหม
 * - mode: month = ไม่มีการจองสิ่งของ · short = จองสิ่งของอย่างเดียว · both = มีทั้งสองแบบ
 * อ่านไม่ได้ (เช่น ยังไม่ได้รัน 0020) = ถือเป็นรายเดือนแบบเดิม
 */
export const getNavContext = cache(async (): Promise<NavContext> => {
  // ทุกอย่างพร้อมกันในรอบเดียว (ไม่รอผู้ใช้ก่อนค่อยอ่านประเภท/สาขา) · ทุกหน้าเรียกตัวนี้ = ลดเวลาทุกหน้า
  const supabase = await createClient();
  const [user, scope, types, branches] = await Promise.all([
    getCurrentUser(),
    getBranchScope(),
    supabase.from("unit_types").select("*"),
    supabase.from("branches").select("is_active"),
  ]);

  let mode: RentalMode = "month";
  const flows: Record<RentFlow, boolean> = { month: true, daily: false, booking: false };
  const kinds = { place: true, thing: false };
  if (!types.error && types.data?.length) {
    const list = types.data as { category?: string | null; kind?: string | null; rate_period?: string | null; name?: string | null }[];
    const fl = new Set(list.map(flowOf));
    flows.month = fl.has("month");
    flows.daily = fl.has("daily");
    flows.booking = fl.has("booking");
    const ks = new Set(list.map((t) => kindOf(categoryOf(t))));
    kinds.place = ks.has("place");
    // หมวดอื่นๆ ใช้งานเหมือนสิ่งของ (จอง/ทำสัญญา ไม่มีผัง) เมนูจึงนับรวมกัน
    kinds.thing = ks.has("thing") || ks.has("misc");
    // short = มีการจองสิ่งของ · สถานที่รายวัน (แผงตลาด) ไม่ใช่การจอง
    mode = flows.booking ? (flows.month || flows.daily ? "both" : "short") : "month";
  }

  const rows = (branches.data ?? []) as { is_active: boolean }[];
  return {
    role: user?.role ?? "staff",
    mode,
    flows,
    kinds,
    branchCount: branches.error ? 1 : rows.filter((b) => b.is_active).length,
    // อ่านสาขาไม่ได้ = ไม่รู้ ถือว่าตั้งค่าแล้ว (ไม่พาไปหน้าตั้งค่าผิดๆ)
    setupDone: branches.error ? true : rows.length > 0,
    multi: scope.multi,
    branchName: scope.branch?.name ?? null,
  };
});
