import { billDueUnitIds } from "@/lib/floor-plans";
import { words } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import clsx from "clsx";
import { Building2, LayoutGrid, Map as MapIcon, Pencil, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FloorPlanViewer } from "@/components/floor-plan/viewer";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { groupByType, UnitGrid, UnitLegend, unitTileState } from "@/components/unit-grid";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { type Category, categoryInfo, isCategory, sortCategories } from "@/lib/categories";
import { fetchAll, getBranches, getTypeCategories } from "@/lib/data";
import { getBranchPlanData } from "@/lib/floor-plans";
import { isOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FloorPlan, UnitView } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: words((await getNavContext()).mode).units };
}

const STATUS_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "available", label: "ว่าง" },
  { key: "occupied", label: "มีผู้เช่า" },
  { key: "expiring", label: "ใกล้หมดสัญญา" },
  { key: "maintenance", label: "ปิดปรับปรุง" },
];
/** ร้านเช่าของรายวัน/ชั่วโมง: ไม่มีสัญญา จึงไม่มี "ใกล้หมดสัญญา" */
const ITEM_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "available", label: "ว่าง" },
  { key: "occupied", label: "อยู่กับลูกค้า" },
  { key: "maintenance", label: "ปิดปรับปรุง" },
];

export default async function UnitsPage({ searchParams }: PageProps<"/units">) {
  const sp = await searchParams;
  const { mode } = await getNavContext();
  const w = words(mode);
  // ร้านที่ให้เช่าสิ่งของ: เรียก "ชิ้น/ลูกค้า" แทน "ห้อง/ผู้เช่า"
  const item = mode !== "month";
  const branches = await getBranches();
  if (branches.length === 0) {
    return (
      <>
        <PageHeader title={w.units} />
        <Card>
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="ยังไม่มีสาขา"
            description="เพิ่มสาขาและระบุจำนวนห้องก่อน แล้วผังห้องจะแสดงที่นี่"
            action={
              (await isOwner()) && (
                <Link href="/branches/new" className="btn btn-primary">
                  <Plus className="size-4" /> เพิ่มสาขา
                </Link>
              )
            }
          />
        </Card>
      </>
    );
  }

  const branchId = typeof sp.branch === "string" && branches.some((b) => b.id === sp.branch) ? sp.branch : branches[0].id;
  const status = typeof sp.status === "string" ? sp.status : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const supabase = await createClient();
  const types = await getTypeCategories();
  const typeOf = new Map(types.map((t) => [t.code, t]));
  const hasShort = types.some((t) => t.rate_period !== "month") || mode !== "month";
  const [rawUnits, overdueRows, { data: planRows }, owner, outRows] = await Promise.all([
    fetchAll<UnitView>((from, to) =>
      supabase.from("v_units").select("*").eq("branch_id", branchId).neq("status", "inactive").order("id").range(from, to),
    ),
    fetchAll<{ unit_id: string; is_overdue: boolean }>((from, to) =>
      supabase
        .from("v_invoices")
        .select("unit_id, is_overdue")
        .eq("branch_id", branchId)
        .in("status", ["unpaid", "partial"])
        .order("id")
        .range(from, to),
    ),
    supabase.from("floor_plans").select("*").eq("branch_id", branchId),
    isOwner(),
    !hasShort
      ? Promise.resolve([])
      : fetchAll<{ unit_id: string; tenant_name: string; is_overdue: boolean }>((from, to) =>
          supabase
            .from("v_bookings")
            .select("unit_id, tenant_name, is_overdue")
            .eq("branch_id", branchId)
            .eq("status", "out")
            .order("id")
            .range(from, to),
        ).catch(() => []),
  ]);

  // หมวด (หอพัก / ที่จอดรถ / ชุด ...): แต่ละหมวดดูแยกกัน ไม่ปนในรายการหรือผังเดียวกัน
  const catOf = (code: string): Category | null => typeOf.get(code)?.category ?? null;
  const cats = sortCategories(rawUnits.map((u) => catOf(u.unit_type_code)).filter((c): c is Category => !!c));
  const cat: Category | null = isCategory(sp.cat) && cats.includes(sp.cat) ? sp.cat : (cats[0] ?? null);
  const catTypes = types.filter((t) => t.category === cat);
  // หมวดนี้เช่ารายวัน/ชั่วโมงทั้งหมด = สถานะมาจากการจอง ไม่มีสัญญาและบิล
  const shortCat = catTypes.length ? catTypes.every((t) => t.rate_period !== "month") : mode === "short";
  const info = cat ? categoryInfo(cat) : null;
  const unitWord = info?.unit ?? (item ? "ชิ้น" : "ห้อง");

  // ของเช่ารายวัน/ชั่วโมง: สถานะมาจากการจอง (ของอยู่กับลูกค้าไหม) ไม่ใช่สัญญารายเดือน
  const outByUnit = new Map(outRows.map((b) => [b.unit_id, b]));
  const lateItems = new Set(outRows.filter((b) => b.is_overdue).map((b) => b.unit_id));
  const isShortType = (code: string) => {
    const t = typeOf.get(code);
    return t ? t.rate_period !== "month" : mode === "short";
  };
  const all = rawUnits
    .filter((u) => !cat || catOf(u.unit_type_code) === cat)
    .map((u): UnitView => {
      if (!isShortType(u.unit_type_code)) return u;
      const out = outByUnit.get(u.id);
      return {
        ...u,
        status: u.status === "maintenance" ? "maintenance" : out ? "occupied" : "available",
        tenant_name: out?.tenant_name ?? null,
        is_expiring: false,
      };
    });
  const catCount = new Map(cats.map((c) => [c, rawUnits.filter((u) => catOf(u.unit_type_code) === c).length]));
  const plans = ((planRows ?? []) as FloorPlan[]).filter((p) => !cat || !p.category || p.category === cat);

  // เปิดมาเห็นผังก่อน (ถ้าหมวดนี้จัดผังไว้แล้ว) ยกเว้นมาจากการค้นหา/กรองสถานะ ซึ่งใช้กับแบบรายการ
  // ของเช่ารายวัน (ชุด กล้อง รถ) มักไม่มีผังจริง และช่องบนผังเล็กเกินกดบนมือถือ: เปิดเป็นรายการก่อน
  const view =
    sp.view === "plan" || sp.view === "list" ? sp.view : sp.status || sp.q || !plans.length || shortCat ? "list" : "plan";
  const overdue = new Set([...overdueRows.filter((r) => r.is_overdue).map((r) => r.unit_id), ...lateItems]);
  // ฿ วันวางบิล: ถึงรอบออกบิลแล้ว หรือออกบิลแล้วรอจ่าย
  const pending = new Set([...overdueRows.map((r) => r.unit_id), ...(await billDueUnitIds(branchId, all))]);

  const counts: Record<string, number> = { all: all.length, available: 0, occupied: 0, expiring: 0, maintenance: 0 };
  for (const u of all) {
    const s = unitTileState(u);
    if (s === "expiring") {
      counts.expiring++;
      counts.occupied++;
    } else counts[s] = (counts[s] ?? 0) + 1;
  }

  const ql = q.toLowerCase();
  const units = all.filter((u) => {
    const s = unitTileState(u);
    if (status === "occupied" && u.status !== "occupied") return false;
    if (status === "expiring" && s !== "expiring") return false;
    if ((status === "available" || status === "maintenance") && u.status !== status) return false;
    if (ql && !u.code.toLowerCase().includes(ql) && !(u.tenant_name ?? "").toLowerCase().includes(ql)) return false;
    return true;
  });

  const catParam = cat ? { cat } : ({} as Record<string, string>);
  const link = (patch: Record<string, string>) => {
    const params = new URLSearchParams({ branch: branchId, ...catParam, view: "list", status, ...(q ? { q } : {}), ...patch });
    if (params.get("status") === "all") params.delete("status");
    return `/units?${params}`;
  };
  const here = (patch: Record<string, string>) => `/units?${new URLSearchParams({ branch: branchId, ...catParam, ...patch })}`;
  const editHref = `/branches/${branchId}/floor-plan${cat ? `?cat=${cat}` : ""}`;
  const people = shortCat ? "ลูกค้า" : "ผู้เช่า";

  return (
    <>
      <PageHeader
        title={w.units}
        actions={
          owner && (
            <Link href={editHref} className="btn btn-brand max-lg:hidden">
              <Pencil className="size-4" /> เพิ่ม{unitWord} / จัดผัง
            </Link>
          )
        }
      />

      {/* หมวด: แต่ละหมวดดูแยกกัน (รายการ ผัง สถานะ) */}
      {cats.length > 1 && (
        <nav aria-label="หมวด" className="no-scrollbar -mx-4 mb-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="inline-flex min-w-full gap-1 rounded-2xl bg-line/50 p-1 sm:min-w-0">
            {cats.map((c) => (
              <Link
                key={c}
                href={`/units?${new URLSearchParams({ branch: branchId, cat: c })}`}
                aria-current={c === cat ? "page" : undefined}
                className={clsx(
                  "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition sm:flex-none",
                  c === cat ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:bg-surface",
                )}
              >
                {categoryInfo(c).label}
                <span className={clsx("tabular rounded-full px-1.5 text-xs", c === cat ? "bg-white/15" : "bg-surface")}>
                  {catCount.get(c) ?? 0}
                </span>
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* สาขา + แบบการดู (ผัง/รายการ) + ปุ่มจัดผังบนมือถือ รวมเป็นแถวเดียว */}
      <div className="mb-3 flex items-center gap-2">
        {branches.length > 1 ? (
          <div className="no-scrollbar -ml-4 min-w-0 flex-1 overflow-x-auto pl-4 sm:ml-0 sm:pl-0">
            <div className="flex gap-2">
              {branches.map((b) => (
                <Link
                  key={b.id}
                  href={`/units?${new URLSearchParams({ branch: b.id, ...catParam })}`}
                  className={clsx(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition",
                    b.id === branchId ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                  )}
                >
                  {b.name}
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <span className="flex-1" />
        )}
        <div className="inline-flex shrink-0 rounded-xl bg-line/50 p-1">
          {(
            [
              ["plan", "ผังสถานที่", MapIcon],
              ["list", "รายการ", LayoutGrid],
            ] as const
          ).map(([v, label, Icon]) => (
            <Link
              key={v}
              href={here({ view: v })}
              aria-label={label}
              title={label}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition sm:px-3.5",
                view === v ? "bg-ink text-white shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              <Icon className="size-4" /> <span className="max-sm:hidden">{label}</span>
            </Link>
          ))}
        </div>
        {owner && (
          <Link
            href={editHref}
            className="btn btn-brand size-10 min-h-0 shrink-0 p-0 lg:hidden"
            aria-label={`เพิ่ม${unitWord} / จัดผัง`}
            title={`เพิ่ม${unitWord} / จัดผัง`}
          >
            <Pencil className="size-4" />
          </Link>
        )}
      </div>

      {view === "plan" ? (
        <PlanView branchId={branchId} planId={typeof sp.plan === "string" ? sp.plan : null} cat={cat} unitWord={unitWord} />
      ) : (
        <>
          <form className="relative mb-3" action="/units">
            <input type="hidden" name="branch" value={branchId} />
            <input type="hidden" name="view" value="list" />
            {cat && <input type="hidden" name="cat" value={cat} />}
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
            <input
              name="q"
              defaultValue={q}
              placeholder={`ค้นหารหัส${unitWord} หรือชื่อ${people}`}
              className="input pl-10"
              type="search"
              enterKeyHint="search"
            />
          </form>

          <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="flex gap-1.5">
              {(shortCat ? ITEM_FILTERS : STATUS_FILTERS).map((f) => (
                <Link
                  key={f.key}
                  href={link({ status: f.key })}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition",
                    status === f.key ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
                  )}
                >
                  {f.label}
                  <span className="tabular text-xs opacity-70">{counts[f.key] ?? 0}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="mb-3">
            {shortCat ? <UnitLegend items /> : <UnitLegend withOverdue />}
          </div>

          {units.length === 0 ? (
            <Card>
              <EmptyState title="ไม่พบตามเงื่อนไข" description="ลองเปลี่ยนตัวกรองหรือคำค้นหา" />
            </Card>
          ) : (
            <div className="space-y-4">
              {groupByType(units).map((g) => (
                <Card key={g.code}>
                  <CardHeader title={g.name} description={`${g.units.length} ${unitWord}`} />
                  <div className="p-3 sm:p-4">
                    <UnitGrid units={g.units} overdue={overdue} pending={pending} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

async function PlanView({
  branchId,
  planId,
  cat,
  unitWord,
}: {
  branchId: string;
  planId: string | null;
  cat: Category | null;
  unitWord: string;
}) {
  const [data, owner, types] = await Promise.all([getBranchPlanData(branchId), isOwner(), getTypeCategories()]);
  const { placements, objects } = data;
  const catCodes = new Set(types.filter((t) => t.category === cat).map((t) => t.code));
  const plans = data.plans.filter((p) => !cat || !p.category || p.category === cat);
  const units = cat ? data.units.filter((u) => catCodes.has(u.unit_type_code)) : data.units;
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const q = (patch: Record<string, string>) =>
    new URLSearchParams({ branch: branchId, ...(cat ? { cat } : {}), ...patch }).toString();

  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={<MapIcon className="size-6" />}
          title={cat ? `ยังไม่ได้จัดผัง${categoryInfo(cat).label}` : "ยังไม่ได้จัดผังสถานที่ของสาขานี้"}
          description={`สร้างผังแต่ละชั้นหรือโซน แล้วลาก${unitWord}ไปวางตามตำแหน่งจริง ผังจะแสดงสถานะแบบเรียลไทม์`}
          action={
            owner && (
              <Link href={`/branches/${branchId}/floor-plan${cat ? `?cat=${cat}` : ""}`} className="btn btn-primary">
                <Pencil className="size-4" /> เริ่มจัดผัง
              </Link>
            )
          }
        />
      </Card>
    );
  }

  const unitMap = new Map(data.units.map((u) => [u.id, u]));
  const placedIds = new Set(placements.map((p) => p.unit_id));
  const unplacedCount = units.filter((u) => u.status !== "inactive" && !placedIds.has(u.id)).length;

  return (
    <>
      <div className="no-scrollbar mb-3 flex items-center gap-2 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4">
        {plans.map((p) => (
          <Link
            key={p.id}
            href={`/units?${q({ view: "plan", plan: p.id })}`}
            className={clsx(
              "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition",
              p.id === plan.id ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
            )}
          >
            {p.name}
          </Link>
        ))}
        <span className="ml-auto shrink-0">
          <RealtimeRefresh />
        </span>
      </div>
      <Card className="p-2 sm:p-3">
        <FloorPlanViewer
          plan={plan}
          placements={placements.filter((p) => p.floor_plan_id === plan.id)}
          objects={objects.filter((o) => o.floor_plan_id === plan.id)}
          units={unitMap}
        />
      </Card>
      {owner && unplacedCount > 0 && (
        <p className="mt-2 text-xs text-muted">
          ยังมี {unplacedCount} {unitWord}ที่ยังไม่ได้วางบนผังใด ๆ{" "}
          <Link href={`/branches/${branchId}/floor-plan?plan=${plan.id}${cat ? `&cat=${cat}` : ""}`} className="underline">
            จัดผัง
          </Link>
        </p>
      )}
    </>
  );
}
