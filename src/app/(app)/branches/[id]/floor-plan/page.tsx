import { requireOwner } from "@/lib/auth";
import { words } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import clsx from "clsx";
import { ChevronLeft, Map as MapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { type Category, categoryInfo, isCategory, sortCategories } from "@/lib/categories";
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
  const w = words((await getNavContext()).mode);

  // หมวด: จัดผังแยกกัน (ผังหอพัก ผังลานจอด) · ผังที่เลือกบอกหมวดเอง
  const cats = sortCategories(types.map((t) => t.category));
  const picked = allPlans.find((p) => p.id === sp.plan);
  const cat: Category | null = isCategory(picked?.category)
    ? picked.category
    : isCategory(sp.cat) && cats.includes(sp.cat)
      ? sp.cat
      : (cats[0] ?? null);
  const plans = allPlans.filter((p) => !cat || !p.category || p.category === cat);
  const plan = plans.find((p) => p.id === sp.plan) ?? plans[0];
  const catCodes = cat ? types.filter((t) => t.category === cat).map((t) => t.code) : null;
  const unitWord = cat ? categoryInfo(cat).unit : "ห้อง";
  const catQ = cat ? `&cat=${cat}` : "";
  const backHref = `/units?branch=${id}${catQ}`;
  const catTabs = cats.length > 1 && (
    <nav aria-label="หมวด" className="no-scrollbar -mx-4 mb-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="inline-flex gap-1 rounded-2xl bg-line/50 p-1">
        {cats.map((c) => (
          <Link
            key={c}
            href={`/branches/${id}/floor-plan?cat=${c}`}
            aria-current={c === cat ? "page" : undefined}
            className={clsx(
              "flex min-h-10 items-center rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition",
              c === cat ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:bg-surface",
            )}
          >
            ผัง{categoryInfo(c).label}
          </Link>
        ))}
      </div>
    </nav>
  );

  const header = (
    <PageHeader
      back={{ href: backHref, label: `${w.units} · ${branch.name}` }}
      title={cat && cats.length > 1 ? `จัดผัง${categoryInfo(cat).label}` : "จัดผังสถานที่"}
      subtitle={`วาด${unitWord}และสัญลักษณ์ให้เหมือนสถานที่จริง ${unitWord}ที่วาดใหม่พร้อมใช้งานทันทีหลังบันทึก`}
    />
  );

  if (!plan) {
    return (
      <>
        {header}
        {catTabs}
        <Card>
          <EmptyState
            icon={<MapIcon className="size-6" />}
            title={cat && cats.length > 1 ? `ยังไม่มีผัง${categoryInfo(cat).label}ของสาขานี้` : "ยังไม่มีผังของสาขานี้"}
            description={`สร้างผังสำหรับแต่ละชั้นหรือโซน แล้ววาด${unitWord}และสัญลักษณ์ลงไปตามตำแหน่งจริง`}
            action={<FirstPlanForm branchId={id} category={cat} />}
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
      {catTabs}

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
                "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap",
                p.id === plan.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2",
              )}
            >
              {p.name}
            </Link>
          ))}
        </div>
        <PlanMenuButton branchId={id} planId={plan.id} planName={plan.name} nextIndex={plans.length + 1} category={cat} />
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
        <AddPlanButton branchId={id} nextIndex={plans.length + 1} category={cat} />
        <span className="ml-auto">
          <DeletePlanButton planId={plan.id} branchId={id} name={plan.name} category={cat} />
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
      />
    </>
  );
}
