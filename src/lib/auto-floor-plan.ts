import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { type Category, categoryInfo, sortCategories } from "./categories";
import type { PlanColor } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** หมวดที่มีผังสถานที่ (ของเช่ารายวัน เช่น ชุด กล้อง รถ ไม่ต้องมีผัง) */
const PLAN_CATEGORIES = new Set<Category>(["dorm", "storage", "parking", "market", "other"]);
const TYPE_COLORS: PlanColor[] = ["yellow", "blue", "green", "orange", "purple", "teal", "pink", "red"];
const PLAN_COLS = 48;
const MIN_ROWS = 32;
const MAX_ROWS = 300;

/**
 * ผังเริ่มต้นของสาขาใหม่: หมวดละ 1 ผัง เรียงห้องเป็นแถวตามประเภท (ประเภทละสี เว้นแถวระหว่างประเภท)
 * เปิดหน้าผังแล้วเห็นห้องทันที ย้าย/ยืด/เปลี่ยนชื่อต่อได้ในหน้าจัดผัง · ทำไม่สำเร็จก็ข้ามไป (ไม่บังคับ)
 */
export async function createStarterFloorPlans(
  supabase: Supabase,
  branchId: string,
  types: { code: string; category: Category; monthly: boolean }[],
): Promise<number> {
  const { data: unitRows, error } = await supabase.from("units").select("id, code, unit_type_code").eq("branch_id", branchId);
  if (error || !unitRows?.length) return 0;
  const units = unitRows as { id: string; code: string; unit_type_code: string }[];
  let made = 0;

  const cats = sortCategories(types.filter((t) => t.monthly && PLAN_CATEGORIES.has(t.category)).map((t) => t.category));
  for (const cat of cats) {
    const catTypes = types.filter((t) => t.monthly && t.category === cat);
    const box = cat === "parking" ? { w: 3, h: 5 } : { w: 3, h: 3 };
    const placements: { unit_id: string; x: number; y: number; w: number; h: number; shape: "rect"; color: PlanColor }[] = [];
    let y = 0;
    catTypes.forEach((t, ti) => {
      const list = units
        .filter((u) => u.unit_type_code === t.code)
        .sort((a, b) => a.code.localeCompare(b.code, "th", { numeric: true }));
      if (!list.length) return;
      if (placements.length) y += 1; // เว้นแถวระหว่างประเภท
      let x = 0;
      for (const u of list) {
        if (x + box.w > PLAN_COLS) {
          x = 0;
          y += box.h;
        }
        placements.push({
          unit_id: u.id,
          x,
          y,
          ...box,
          shape: "rect",
          color: cat === "parking" && catTypes.length === 1 ? "gray" : TYPE_COLORS[ti % TYPE_COLORS.length],
        });
        x += box.w;
      }
      y += box.h;
    });
    if (!placements.length) continue;
    const rows = Math.max(MIN_ROWS, y + 2);
    if (rows > MAX_ROWS) continue; // ห้องเยอะเกินผังเดียว ให้จัดเองในหน้าผัง

    const name = `ผัง${categoryInfo(cat).label.split(" ")[0]}`;
    const row = { branch_id: branchId, name, cols: PLAN_COLS, rows, sort_order: made };
    let { data: plan, error: planErr } = await supabase
      .from("floor_plans")
      .insert({ ...row, category: cat })
      .select("id")
      .single();
    // ยังไม่ได้รัน 0025 (ไม่มีหมวด): สร้างผังเดียวแบบเดิม
    if (planErr && (planErr.code === "PGRST204" || planErr.code === "42703")) {
      if (made > 0) break;
      ({ data: plan, error: planErr } = await supabase.from("floor_plans").insert(row).select("id").single());
    }
    if (planErr || !plan) continue;
    const planId = (plan as { id: string }).id;

    let { error: saveErr } = await supabase.rpc("save_floor_plan_v2", {
      p_plan_id: planId,
      p_name: name,
      p_cols: PLAN_COLS,
      p_rows: rows,
      p_placements: placements,
      p_objects: [],
      p_new_units: [],
      p_renames: [],
    });
    // ยังไม่ได้รัน 0010: บันทึกตำแหน่งแบบเดิม (ไม่มีสี/รูปทรง)
    if (saveErr && (saveErr.code === "PGRST202" || saveErr.code === "42883")) {
      ({ error: saveErr } = await supabase.rpc("save_floor_plan", {
        p_plan_id: planId,
        p_name: name,
        p_cols: PLAN_COLS,
        p_rows: rows,
        p_placements: placements.map(({ unit_id, x, y: py, w, h }) => ({ unit_id, x, y: py, w, h })),
      }));
    }
    if (saveErr) {
      console.error("starter floor plan", saveErr.message);
      await supabase.from("floor_plans").delete().eq("id", planId);
      continue;
    }
    made++;
  }
  return made;
}
