import { requireOwner } from "@/lib/auth";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import clsx from "clsx";
import { ChevronLeft, Map as MapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { type Category, categoryInfo, hasFloorPlan, isCategory, sortCategories } from "@/lib/categories";
import { getTypeCategories, getUnitTypes } from "@/lib/data";
import { getBranchPlanData } from "@/lib/floor-plans";
import { createClient } from "@/lib/supabase/server";
import { FloorPlanEditor } from "./editor";
import { AddPlanButton, DeletePlanButton, FirstPlanForm, PlanMenuButton } from "./plan-actions";

export const metadata: Metadata = { title: "จัดผังสถานที่" };

export default async function FloorPlanEditPage({ params, searchParams }: PageProps<"/branches/[id]/floor-plan">) {
  await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: branch } = await supabase.from("branches").select("id, name").eq("id", id).maybeSingle();
  if (!branch) notFound();

  const [{ plans: allPlans, placements, objects, units }, unitTypes, types] = await Promise.all([
    getBranchPlanData(id),
    getUnitTypes(id),
    getTypeCategories(),
  ]);
  const w = wordsOf(await getNavContext());

  // เจ้าของเลือก 20 ธ.ค. 2569: ผังเป็นของสาขา (ชุดเดียว ทุกชั้น/โซน) หมวดเป็นแค่ตัวกรอง
  // ผังเดียววางได้ทุกหมวดที่เป็นสถานที่ (ห้องเก็บของ + ที่จอดรถ ในอาคารเดียวกัน) · สิ่งของไม่อยู่บนผัง
  // ?cat= ใช้แค่ลิงก์ย้อนกลับ และเลือกหมวดเริ่มต้นของรายการ "ยังไม่ได้วาง"
  const placeCats = sortCategories(types.map((t) => t.category)).filter((c) => hasFloorPlan(c));
  const backCat: Category | null = isCategory(sp.cat) ? sp.cat : null;
  const plans = allPlans;
  const plan = plans.find((p) => p.id === sp.plan) ?? plans[0];
  const groups = placeCats.map((c) => ({ key: c, label: categoryInfo(c).label, codes: types.filter((t) => t.category === c).map((t) => t.code) }));
  const catCodes = groups.length ? groups.flatMap((g) => g.codes) : null;
  const unitWord = placeCats.length === 1 ? categoryInfo(placeCats[0]).unit : "ห้อง/ช่อง";
  const catQ = backCat ? `&cat=${backCat}` : "";
  const backHref = `/units?branch=${id}${catQ}`;

  const header = (
    <PageHeader
      back={{ href: backHref, label: `${w.units} · ${branch.name}` }}
      title="จัดผังสถานที่"
      subtitle={`วาด${unitWord}และสัญลักษณ์ให้เหมือนสถานที่จริง ${unitWord}ที่วาดใหม่พร้อมใช้งานทันทีหลังบันทึก`}
    />
  );

  if (!plan) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<MapIcon className="size-6" />}
            title="ยังไม่มีผังของสาขานี้"
            description={`สร้างผังสำหรับแต่ละชั้นหรือโซน แล้ววาด${unitWord}และสัญลักษณ์ลงไปตามตำแหน่งจริง ${placeCats.length > 1 ? "ผังเดียววางได้ทุกหมวด" : ""}`}
            action={<FirstPlanForm branchId={id} />}
          />
        </Card>
      </>
    );
  }

  const planName = new Map(allPlans.map((p) => [p.id, p.name]));
  const placedElsewhere: Record<string, string> = {};
  for (const p of placements) if (p.floor_plan_id !== plan.id) placedElsewhere[p.unit_id] = planName.get(p.floor_plan_id) ?? "";

  return (
    <>
      <div className="max-lg:hidden">{header}</div>

      {/* มือถือ: หัวแถวเดียว (ย้อนกลับ · ชั้น/โซน · ⋯) ให้ผังได้พื้นที่มากที่สุด */}
      <div className="-mt-2 mb-2 flex items-center gap-2 lg:hidden">
        <Link
          href={backHref}
          aria-label={`กลับไป${w.units} · ${branch.name}`}
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface active:bg-canvas"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {plans.map((p) => (
            <Link
              key={p.id}
              href={`/branches/${id}/floor-plan?plan=${p.id}${catQ}`}
              className={clsx(
                "shrink-0 inline-flex items-center min-h-10 rounded-full border px-3 text-sm font-medium whitespace-nowrap",
                p.id === plan.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2",
              )}
            >
              {p.name}
            </Link>
          ))}
        </div>
        <PlanMenuButton branchId={id} planId={plan.id} planName={plan.name} nextIndex={plans.length + 1} category={backCat} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 max-lg:hidden">
        {plans.map((p) => (
          <Link
            key={p.id}
            href={`/branches/${id}/floor-plan?plan=${p.id}${catQ}`}
            className={clsx(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              p.id === plan.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
            )}
          >
            {p.name}
            <span className="tabular ml-1.5 text-xs opacity-60">{placements.filter((x) => x.floor_plan_id === p.id).length}</span>
          </Link>
        ))}
        <AddPlanButton branchId={id} nextIndex={plans.length + 1} />
        <span className="ml-auto">
          <DeletePlanButton planId={plan.id} branchId={id} name={plan.name} category={backCat} />
        </span>
      </div>


      <FloorPlanEditor
        key={plan.id}
        plan={plan}
        placements={placements.filter((p) => p.floor_plan_id === plan.id)}
        objects={objects.filter((o) => o.floor_plan_id === plan.id)}
        units={units}
        unitTypes={unitTypes}
        placedElsewhere={placedElsewhere}
        catCodes={catCodes}
        groups={groups.length > 1 ? groups : undefined}
        initialGroup={backCat && groups.some((g) => g.key === backCat) ? backCat : null}
      />
    </>
  );
}
