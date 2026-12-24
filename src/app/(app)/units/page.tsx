import { isoToLocal } from "@/lib/bookings";
import { addDays, todayTH } from "@/lib/format";
import { getDailyFees } from "@/lib/daily-fees";
import { getBranchScope, pageBranch } from "@/lib/branch-scope";
import { billDueUnitIds } from "@/lib/floor-plans";
import { words, type NavContext } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import clsx from "clsx";
import { Building2, ChevronRight, LayoutGrid, Map as MapIcon, Package, Pencil, Plus, Search, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CATEGORY_ICON } from "@/components/category-icon";
import { FloorPlanViewer } from "@/components/floor-plan/viewer";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { groupByType, UnitGrid, UnitLegend, unitTileState } from "@/components/unit-grid";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { type Category, categoryInfo, flowOf, hasFloorPlan, isCategory, KIND_LABEL, kindOf, RENT_KINDS, type RentKind, sortCategories } from "@/lib/categories";
import { fetchAll, getBranches, getTypeCategories, type TypeCategory } from "@/lib/data";
import { getBranchPlanData, getPlansForBranches } from "@/lib/floor-plans";
import { isOwner } from "@/lib/auth";
import { MISC_HINT } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import type { Branch, FloorPlan, UnitView } from "@/lib/types";
import { type ItemInfo, ItemCards } from "./item-cards";
import { getCoverPhotos, getUnitPhotos } from "@/lib/unit-photos";
import { MINI_FILL, type MiniState, type MiniTile, MiniPlan, PhotoCollage, StateGrid } from "./category-thumbs";
import { PetsIcon, PetsScene } from "@/components/pets";

type PickerUnit = Pick<UnitView, "id" | "branch_id" | "unit_type_code" | "status" | "is_expiring">;
/** หมวดหลักของหน้านี้: สถานที่ (อยู่บนผัง) / สิ่งของ (การ์ดมีรูป) / อื่นๆ (การ์ดมีรูปเหมือนสิ่งของ) */
type Group = RentKind;
const GROUPS = RENT_KINDS;
const isGroup = (v: unknown): v is Group => GROUPS.some((g) => g === v);

export async function generateMetadata(): Promise<Metadata> {
  const nav = await getNavContext();
  return { title: words(nav.mode, nav.kinds).units };
}

/** สถานที่รายวัน (แผงตลาด): สถานะ = เก็บค่าเช่าวันนี้แล้วหรือยัง */
const DAILY_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "available", label: "ว่างวันนี้" },
  { key: "occupied", label: "เก็บแล้ววันนี้" },
  { key: "maintenance", label: "ปิดปรับปรุง" },
];

const STATUS_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "available", label: "ว่าง" },
  { key: "occupied", label: "มีผู้เช่า" },
  { key: "expiring", label: "ใกล้หมดสัญญา" },
  { key: "maintenance", label: "ปิดปรับปรุง" },
];
/** ร้านเช่าของรายวัน: ไม่มีสัญญา จึงไม่มี "ใกล้หมดสัญญา" */
const ITEM_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "available", label: "ว่าง" },
  { key: "occupied", label: "กำลังเช่า" },
  { key: "maintenance", label: "ปิดปรับปรุง" },
];

export default async function UnitsPage({ searchParams }: PageProps<"/units">) {
  const sp = await searchParams;
  const supabase = await createClient();
  // โหลดทุกอย่างที่ไม่ต้องรอกันพร้อมกันในรอบเดียว (เดิมรอทีละอย่าง 5–6 รอบ ฐานข้อมูลไกล = ช้ามาก)
  // รายการเช่าทุกสาขา (เฉพาะคอลัมน์ที่ใช้นับ): มีหมวดไหนบ้าง และหมวดไหนอยู่สาขาไหน
  const [nav, branches, types, everyUnit, picked, fixedScope, owner] = await Promise.all([
    getNavContext() as Promise<NavContext>,
    getBranches(),
    getTypeCategories(),
    fetchAll<PickerUnit>((from, to) =>
      supabase
        .from("v_units")
        .select("id, branch_id, unit_type_code, status, is_expiring")
        .neq("status", "inactive")
        .order("id")
        .range(from, to),
    ),
    pageBranch(sp.branch),
    getBranchScope(),
    isOwner(),
  ]);
  const { mode } = nav;
  const w = words(mode, nav.kinds);
  // ร้านที่ให้เช่าสิ่งของ: เรียก "ชิ้น/ผู้เช่า" แทน "ห้อง/ผู้เช่า"
  const item = mode !== "month";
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
              owner && (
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

  const typeOf = new Map(types.map((t) => [t.code, t]));
  // หมวด (หอพัก / ที่จอดรถ / รถ / สิ่งของ ...): แต่ละหมวดดูแยกกัน ไม่ปนในรายการหรือผังเดียวกัน
  const catOf = (code: string): Category | null => typeOf.get(code)?.category ?? null;
  const cats = sortCategories(everyUnit.map((u) => catOf(u.unit_type_code)).filter((c): c is Category => !!c));
  // สาขาที่เลือกด้านบน (หรือที่ลิงก์ระบุ) · fixed = เลือกไว้ด้านบนแล้ว ไม่ต้องมีปุ่มสาขาในหน้านี้
  const scope = picked && branches.some((b) => b.id === picked) ? picked : null;
  const fixed = Boolean(fixedScope.id) && scope === fixedScope.id;

  if (everyUnit.length === 0) {
    return (
      <>
        <PageHeader title={w.units} />
        <Card>
          <EmptyState
            icon={<LayoutGrid className="size-6" />}
            title="ยังไม่มีรายการเช่า"
            description="เพิ่มห้อง ช่องจอด รถ หรือสิ่งของที่ให้เช่า แล้วจะแยกเป็นหมวดให้เลือกที่นี่"
            action={
              owner && (
                <Link href="/units/add" className="btn btn-primary">
                  <Plus className="size-4" /> เพิ่มสิ่งที่ให้เช่า
                </Link>
              )
            }
          />
        </Card>
      </>
    );
  }

  // เจ้าของเลือก 20 ธ.ค. 2569: หน้านี้แบ่งเป็น สถานที่ (อยู่บนผัง) / สิ่งของ (การ์ดมีรูป) · 24 ธ.ค. เพิ่ม อื่นๆ (หมาแมว)
  // หมวดย่อย (ห้องเก็บของ ที่จอดรถ แผงตลาด ชุด อุปกรณ์ ...) เป็นตัวกรองข้างใน · ?cat=place|thing|misc · ?sub=<หมวดย่อย>
  // ลิงก์เก่า ?cat=storage = สถานที่ กรองห้องเก็บของ
  const groupOf = (c: Category | null): Group | null => (c ? kindOf(c) : null);
  const groups = GROUPS.filter((g) => cats.some((c) => groupOf(c) === g));
  const askedGroup: Group | null = isGroup(sp.cat) ? sp.cat : isCategory(sp.cat) ? groupOf(sp.cat) : null;

  // ยังไม่ได้เลือกหมวด: เปิดหน้าเลือกหมวดก่อน (หมวดเดียว = เข้าหมวดนั้นเลย)
  if (!(askedGroup && groups.includes(askedGroup)) && groups.length > 0) {
    const scoped = scope ? everyUnit.filter((u) => u.branch_id === scope) : everyUnit;
    const scopedGroups = GROUPS.filter((g) => scoped.some((u) => groupOf(catOf(u.unit_type_code)) === g));
    if (scopedGroups.length <= 1) {
      const keep = Object.fromEntries(
        Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "cat"),
      );
      redirect(`/units?${new URLSearchParams({ ...keep, cat: scopedGroups[0] ?? groups[0] })}`);
    }
    const scopedCats = sortCategories(scoped.map((u) => catOf(u.unit_type_code)).filter((c): c is Category => !!c));
    return (
      <CategoryPicker
        title={w.units}
        units={scoped}
        cats={scopedCats}
        catOf={catOf}
        types={types}
        branches={branches}
        scope={scope}
        pickBranch={!fixed}
        owner={owner}
      />
    );
  }

  const group: Group | null = askedGroup && groups.includes(askedGroup) ? askedGroup : null;
  const inGroup = (code: string) => !group || groupOf(catOf(code)) === group;
  // สาขาที่มีรายการเช่าหมวดนี้ (สิ่งของอาจมีแค่บางสาขา)
  const catBranches = group ? branches.filter((b) => everyUnit.some((u) => u.branch_id === b.id && inGroup(u.unit_type_code))) : branches;
  // เลือกสาขาไว้ด้านบน = ดูสาขานั้นเสมอ (หมวดนี้ไม่มีในสาขานั้นก็แสดงว่างๆ ไม่กระโดดไปสาขาอื่น)
  const branchList = fixed ? branches.filter((b) => b.id === scope) : catBranches.length ? catBranches : branches;
  const branchId = scope && branchList.some((b) => b.id === scope) ? scope : branchList[0].id;
  const status = typeof sp.status === "string" ? sp.status : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  // booking = สิ่งของที่จอง-ส่ง-คืน · daily = สถานที่รายวัน (เก็บค่าเช่ารายวัน)
  const flowOfCode = (code: string) => {
    const t = typeOf.get(code);
    return t ? flowOf(t) : mode === "short" ? "booking" : "month";
  };
  const hasShort = types.some((t) => flowOf(t) === "booking") || mode !== "month";
  const hasDaily = types.some((t) => flowOf(t) === "daily");
  const todayStr = todayTH();
  const [rawUnits, overdueRows, { data: planRows }, outRows, feeRes] = await Promise.all([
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
    !hasShort
      ? Promise.resolve([])
      : fetchAll<{ unit_id: string; tenant_name: string; is_overdue: boolean; status: string; start_at: string; end_at: string }>((from, to) =>
          supabase
            .from("v_bookings")
            .select("unit_id, tenant_name, is_overdue, status, start_at, end_at")
            .eq("branch_id", branchId)
            .in("status", ["out", "reserved"])
            .order("id")
            .range(from, to),
        ).catch(() => []),
    hasDaily ? getDailyFees({ from: todayStr, to: addDays(todayStr, 1), branch: branchId }) : Promise.resolve({ rows: [] }),
  ]);
  // แผงที่เก็บค่าเช่าวันนี้แล้ว → ชื่อคนเช่า
  const paidToday = new Map(feeRes.rows.map((f) => [f.unit_id, f.payer_name]));

  // หมวดย่อยในหมวดนี้ของสาขานี้ (ชิปกรอง) · cat = หมวดย่อยที่กรองอยู่ (มีหมวดย่อยเดียว = หมวดนั้น)
  const subCats = sortCategories(
    rawUnits.map((u) => catOf(u.unit_type_code)).filter((c): c is Category => !!c && groupOf(c) === group),
  );
  const askedSub = isCategory(sp.sub) ? sp.sub : isCategory(sp.cat) ? sp.cat : null;
  const cat: Category | null = askedSub && subCats.includes(askedSub) ? askedSub : subCats.length === 1 ? subCats[0] : null;
  const catTypes = types.filter((t) => (cat ? t.category === cat : groupOf(t.category) === group));
  // หมวดนี้เป็นสิ่งของที่จองทั้งหมด = สถานะมาจากการจอง ไม่มีสัญญาและบิล
  const shortCat = catTypes.length ? catTypes.every((t) => flowOf(t) === "booking") : mode === "short";
  // หมวดนี้เป็นสถานที่รายวันทั้งหมด (แผงตลาด) = สถานะมาจากค่าเช่าที่เก็บวันนี้
  const dailyCat = catTypes.length > 0 && catTypes.every((t) => flowOf(t) === "daily");
  const info = cat ? categoryInfo(cat) : null;
  const unitWord = info?.unit ?? (group === "thing" ? "ชิ้น" : group ? "รายการ" : item ? "ชิ้น" : "ห้อง");
  const groupLabel = KIND_LABEL[group ?? "place"];

  // รายการเช่ารายวัน: สถานะมาจากการจอง (ของอยู่กับผู้เช่าไหม) ไม่ใช่สัญญารายเดือน
  const outByUnit = new Map(outRows.filter((b) => b.status === "out").map((b) => [b.unit_id, b]));
  const lateItems = new Set(outRows.filter((b) => b.status === "out" && b.is_overdue).map((b) => b.unit_id));
  // จองไว้และถึงวันรับแล้ว (ยังไม่ได้ส่งของ): ไม่ใช่ "ว่าง" ตรงๆ · สีฟ้าเหมือนปฏิทินจอง
  const reservedNow = new Map(
    outRows
      .filter((b) => b.status === "reserved" && isoToLocal(b.start_at).slice(0, 10) <= todayStr && !outByUnit.has(b.unit_id))
      .map((b) => [b.unit_id, b.tenant_name]),
  );
  const isShortType = (code: string) => flowOfCode(code) === "booking";
  const isDailyType = (code: string) => flowOfCode(code) === "daily";
  const all = rawUnits
    .filter((u) => (cat ? catOf(u.unit_type_code) === cat : inGroup(u.unit_type_code)))
    .map((u): UnitView => {
      if (isDailyType(u.unit_type_code)) {
        const payer = paidToday.get(u.id);
        return {
          ...u,
          status: u.status === "maintenance" ? "maintenance" : payer ? "occupied" : "available",
          tenant_name: payer ?? null,
          is_expiring: false,
          contract_end_date: null,
        };
      }
      if (!isShortType(u.unit_type_code)) return u;
      const out = outByUnit.get(u.id);
      return {
        ...u,
        status: u.status === "maintenance" ? "maintenance" : out ? "occupied" : "available",
        tenant_name: out?.tenant_name ?? null,
        is_expiring: false,
        contract_end_date: null,
      };
    });
  // ผังเป็นของสาขา (ไม่แยกหมวด) · เปิดเป็นผังก่อนเมื่อมีชิ้นในหมวดนี้วางบนผังแล้ว
  const plans = (planRows ?? []) as FloorPlan[];
  const noPlan = group !== null && group !== "place";
  // รอบที่สอง: ทุกอย่างที่ต้องใช้รายการของสาขานี้ โหลดพร้อมกัน
  const [catPlaced, photos, dueIds] = await Promise.all([
    plans.length > 0 && group === "place" && all.length > 0
      ? fetchAll<{ unit_id: string }>((a, b) =>
          supabase.from("unit_placements").select("unit_id").in("floor_plan_id", plans.map((p) => p.id)).order("unit_id").range(a, b),
        )
          .then((rows) => {
            const ids = new Set(rows.map((r) => r.unit_id));
            return all.some((u) => ids.has(u.id));
          })
          .catch(() => false)
      : Promise.resolve(false),
    // สิ่งของ: การ์ดมีรูป (ยังไม่รัน 0036 = ไม่มีรูป แสดงไอคอนแทน)
    noPlan ? getUnitPhotos({ branchId }) : Promise.resolve(new Map()),
    billDueUnitIds(branchId, all),
  ]);

  // เปิดมาเห็นผังก่อน (ถ้าหมวดนี้จัดผังไว้แล้ว) ยกเว้นมาจากการค้นหา/กรองสถานะ ซึ่งใช้กับแบบรายการ
  // รายการเช่ารายวัน (ชุด กล้อง รถ) มักไม่มีผังจริง และช่องบนผังเล็กเกินกดบนมือถือ: เปิดเป็นรายการก่อน
  // ของให้เช่า (ชุด อุปกรณ์ รถ) ไม่มีผัง: แสดงเป็นรายการเสมอ และเพิ่มของด้วยฟอร์มแทนการจัดผัง
  const view = noPlan
    ? "list"
    : sp.view === "plan" || sp.view === "list"
      ? sp.view
      : sp.status || sp.q || !catPlaced || shortCat
        ? "list"
        : "plan";
  // ของเช่ารายวัน: "!" = คืนช้าเท่านั้น ไม่เอาบิลค้าง/วันวางบิลของสัญญารายเดือนมาปน
  const shortIds = new Set(all.filter((u) => isShortType(u.unit_type_code)).map((u) => u.id));
  // ไม่มีบิล: สิ่งของที่จอง และสถานที่รายวัน
  const noBill = new Set(all.filter((u) => isShortType(u.unit_type_code) || isDailyType(u.unit_type_code)).map((u) => u.id));
  const monthly = (id: string) => !noBill.has(id);
  const overdue = new Set([...overdueRows.filter((r) => r.is_overdue && monthly(r.unit_id)).map((r) => r.unit_id), ...lateItems]);
  // ฿ วันวางบิล: ถึงรอบออกบิลแล้ว หรือออกบิลแล้วรอจ่าย
  const pending = new Set(
    [...overdueRows.map((r) => r.unit_id), ...dueIds].filter(monthly),
  );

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

  // สิ่งของ (การ์ดมีรูป): สถานะตอนนี้ ใครเช่าอยู่ คืนวันไหน จองครั้งถัดไป และปุ่มบนการ์ด
  // จองถัดไป = จองไว้ที่วันรับยังไม่ถึง (ถึงวันรับแล้วนับเป็น "จองไว้ รอส่ง")
  const nextByUnit = new Map<string, string>();
  for (const b of outRows) {
    if (b.status !== "reserved" || isoToLocal(b.start_at).slice(0, 10) <= todayStr) continue;
    const prev = nextByUnit.get(b.unit_id);
    if (!prev || Date.parse(b.start_at) < Date.parse(prev)) nextByUnit.set(b.unit_id, b.start_at);
  }
  const itemInfo = new Map<string, ItemInfo>(
    noPlan
      ? all.map((u): [string, ItemInfo] => {
          if (u.status === "maintenance") return [u.id, { state: "maintenance" }];
          if (isShortType(u.unit_type_code)) {
            const out = outByUnit.get(u.id);
            if (out) return [u.id, { state: lateItems.has(u.id) ? "late" : "out", who: out.tenant_name, dueAt: out.end_at }];
            const who = reservedNow.get(u.id);
            if (who) return [u.id, { state: "reserved", who }];
            return [u.id, { state: "available", nextAt: nextByUnit.get(u.id), cta: { href: `/bookings/new?unit=${u.id}`, label: "จอง" } }];
          }
          // ของที่เช่ารายเดือน (ทำสัญญา)
          if (u.status === "occupied") return [u.id, { state: "out", who: u.tenant_name }];
          return [u.id, { state: "available", cta: { href: `/contracts/new?unit=${u.id}`, label: "ทำสัญญา" } }];
        })
      : [],
  );

  const catParam: Record<string, string> = { ...(group ? { cat: group } : {}), ...(cat && subCats.length > 1 ? { sub: cat } : {}) };
  const link = (patch: Record<string, string>) => {
    const params = new URLSearchParams({ branch: branchId, ...catParam, view: "list", status, ...(q ? { q } : {}), ...patch });
    if (params.get("status") === "all") params.delete("status");
    return `/units?${params}`;
  };
  const here = (patch: Record<string, string>) => `/units?${new URLSearchParams({ branch: branchId, ...catParam, ...patch })}`;
  const editHref = `/branches/${branchId}/floor-plan${cat ? `?cat=${cat}` : ""}`;
  // เพิ่มห้อง/ของ: เลือกหมวดและตั้งค่าเอง (หมวดที่กรองอยู่เปิดให้เลย)
  const addHref = `/units/add?${new URLSearchParams({ branch: branchId, ...(cat ? { cat } : {}) })}`;
  const people = "ผู้เช่า";

  return (
    <>
      <PageHeader
        back={groups.length > 1 ? { href: "/units", label: w.units } : undefined}
        title={group ? groupLabel : w.units}
        actions={
          owner && (
            <>
              {dailyCat && (
                <Link href="/daily" className="btn btn-primary max-lg:hidden">
                  <Store className="size-4" /> เก็บค่าเช่าวันนี้
                </Link>
              )}
              {/* สถานที่บนมือถือ: ปุ่มเพิ่ม/จัดผังอยู่แถวเดียวกับสาขา (ด้านล่าง) */}
              {!noPlan && (
                <Link href={editHref} className="btn btn-outline max-lg:hidden">
                  <Pencil className="size-4" /> จัดผัง
                </Link>
              )}
              <Link href={addHref} className={clsx("btn btn-brand", !noPlan && "max-lg:hidden")}>
                <Plus className="size-4" /> เพิ่ม{group !== "misc" && unitWord === "รายการ" ? "ห้อง / ช่อง" : unitWord}
              </Link>
            </>
          )
        }
      />

      {/* สาขา + แบบการดู (ผัง/รายการ) + ปุ่มจัดผังบนมือถือ รวมเป็นแถวเดียว · สิ่งของ = แสดงเมื่อมีหลายสาขา */}
      {(!noPlan || (branchList.length > 1 && !fixed)) && (
      <div className="mb-3 flex items-center gap-2">
        {branchList.length > 1 && !fixed ? (
          <div className="no-scrollbar -ml-4 min-w-0 flex-1 overflow-x-auto pl-4 sm:ml-0 sm:pl-0">
            <div className="flex gap-2">
              {branchList.map((b) => (
                <Link
                  key={b.id}
                  href={`/units?${new URLSearchParams({ branch: b.id, ...catParam })}`}
                  className={clsx(
                    "inline-flex items-center min-h-10 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition",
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
        {!noPlan && (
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
        )}
        {owner && !noPlan && (
          <>
            <Link href={editHref} className="btn btn-outline size-10 min-h-0 shrink-0 p-0 lg:hidden" aria-label="จัดผัง" title="จัดผัง">
              <Pencil className="size-4" />
            </Link>
            <Link href={addHref} className="btn btn-brand size-10 min-h-0 shrink-0 p-0 lg:hidden" aria-label={`เพิ่ม${unitWord}`} title={`เพิ่ม${unitWord}`}>
              <Plus className="size-5" />
            </Link>
          </>
        )}
      </div>
      )}

      {/* สถานที่รายวัน: ทางลัดไปเก็บค่าเช่า (สถานะในหน้านี้ = เก็บแล้ววันนี้หรือยัง) */}
      {dailyCat && (
        <Link
          href="/daily"
          className="card mb-3 flex items-center gap-3 p-3.5 transition hover:shadow-md active:scale-[0.99] lg:hidden"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand">
            <Store className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">เก็บค่าเช่าวันนี้</span>
            <span className="block text-xs text-muted">
              เก็บแล้ว {counts.occupied} จาก {all.length} {unitWord}
            </span>
          </span>
          <ChevronRight className="size-5 text-muted" />
        </Link>
      )}

      {view === "plan" ? (
        <PlanView
          branchId={branchId}
          planId={typeof sp.plan === "string" ? sp.plan : null}
          cat={subCats.length > 1 ? cat : null}
          unitWord={unitWord}
        />
      ) : (
        <>
          {/* หมวดย่อย (ห้องเก็บของ / ที่จอดรถ · ชุด / อุปกรณ์): กรองดูทีละแบบ · ขึ้นบรรทัดใหม่ได้ ไม่มีชิปซ่อนนอกจอ */}
          {subCats.length > 1 && (
            <div className="mb-3">
              <div className="flex flex-wrap gap-1.5" role="navigation" aria-label="ประเภทย่อย">
                {[null, ...subCats].map((c) => {
                  const Icon = c ? CATEGORY_ICON[c] : null;
                  const n = c ? rawUnits.filter((u) => catOf(u.unit_type_code) === c).length : rawUnits.filter((u) => inGroup(u.unit_type_code)).length;
                  const on = cat === c;
                  const params = new URLSearchParams({ branch: branchId, cat: group ?? "place", view: "list", ...(c ? { sub: c } : {}) });
                  return (
                    <Link
                      key={c ?? "all"}
                      href={`/units?${params}`}
                      aria-current={on ? "page" : undefined}
                      className={clsx(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold whitespace-nowrap transition",
                        on ? "border-ink bg-ink text-white shadow-sm" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                      )}
                    >
                      {Icon && <Icon className="size-4 max-sm:hidden" />}
                      {c ? categoryInfo(c).label : "ทั้งหมด"}
                      <span className={clsx("tabular text-xs", on ? "text-white/70" : "text-muted")}>{n}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
          <form className="relative mb-3" action="/units">
            <input type="hidden" name="branch" value={branchId} />
            <input type="hidden" name="view" value="list" />
            {Object.entries(catParam).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
            <input
              name="q"
              defaultValue={q}
              placeholder={`ค้นหารหัส${unitWord} หรือชื่อ${people}`}
              className="input pl-10"
              type="search"
                aria-label="ค้นหา"
              enterKeyHint="search"
            />
          </form>

          <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="flex gap-1.5">
              {(dailyCat ? DAILY_FILTERS : shortCat ? ITEM_FILTERS : STATUS_FILTERS).map((f) => (
                <Link
                  key={f.key}
                  href={link({ status: f.key })}
                  className={clsx(
                    "inline-flex items-center gap-1.5 min-h-10 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition",
                    status === f.key ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
                  )}
                >
                  {f.label}
                  <span className="tabular text-xs opacity-70">{counts[f.key] ?? 0}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* สิ่งของ: สถานะเขียนบนการ์ดแล้ว ไม่ต้องมีคำอธิบายสี */}
          {!noPlan && (
            <div className="mb-3">
              {dailyCat ? <UnitLegend fees /> : shortCat ? <UnitLegend items /> : <UnitLegend withOverdue />}
            </div>
          )}

          {units.length === 0 ? (
            <Card>
              <EmptyState title="ไม่พบตามเงื่อนไข" description="ลองเปลี่ยนตัวกรองหรือคำค้นหา" />
            </Card>
          ) : noPlan ? (
            <div className="space-y-6">
              {groupByType(units).map((g, _, arr) => (
                <section key={g.code}>
                  {arr.length > 1 && (
                    <h2 className="mb-2.5 flex items-baseline gap-2 font-bold">
                      {g.name} <span className="text-sm font-normal text-muted">{g.units.length} {unitWord}</span>
                    </h2>
                  )}
                  <ItemCards units={g.units} info={itemInfo} photos={photos} categoryOf={catOf} periodOf={(c) => typeOf.get(c)?.rate_period} />
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {groupByType(units).map((g) => (
                <Card key={g.code}>
                  <CardHeader title={g.name} description={`${g.units.length} ${unitWord}`} />
                  <div className="p-3 sm:p-4">
                    <UnitGrid units={g.units} overdue={overdue} pending={pending} daily={shortIds} reserved={reservedNow} />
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
  // ประเภทโหลดไว้แล้วตอนเปิดหน้า (cache) · ค่าเช่ารายวันวันนี้โหลดพร้อมผัง ไม่ต้องรอผังก่อน
  const types = await getTypeCategories();
  const catCodes = new Set(types.filter((t) => t.category === cat).map((t) => t.code));
  const catByCode = new Map(types.map((t) => [t.code, t.category]));
  // สถานที่รายวัน (แผงตลาด): สถานะบนผัง = เก็บค่าเช่าวันนี้แล้วหรือยัง (ไม่ใช่สัญญา) · แตะแล้วไปเก็บเงินได้เลย
  const dailyCodes = new Set(types.filter((t) => flowOf(t) === "daily").map((t) => t.code));
  const today = todayTH();
  const [data, owner, fees] = await Promise.all([
    getBranchPlanData(branchId),
    isOwner(),
    dailyCodes.size ? getDailyFees({ from: today, to: addDays(today, 1), branch: branchId }) : Promise.resolve(null),
  ]);
  const { placements, objects } = data;
  const paidToday =
    fees && data.units.some((u) => dailyCodes.has(u.unit_type_code))
      ? new Map(fees.rows.map((f) => [f.unit_id, f.payer_name]))
      : new Map<string, string>();
  data.units = data.units.map((u) => {
    const category = catByCode.get(u.unit_type_code) ?? null;
    if (!dailyCodes.has(u.unit_type_code)) return { ...u, flow: "month" as const, category };
    const payer = paidToday.get(u.id);
    return {
      ...u,
      category,
      flow: "daily" as const,
      status: u.status === "maintenance" || u.status === "inactive" ? u.status : payer ? "occupied" : "available",
      tenant_name: payer ?? null,
      tenant_phone: null,
      is_expiring: false,
      has_overdue: false,
      has_unpaid: false,
      contract_rent: null,
      contract_end_date: null,
    };
  });
  // ผังเป็นของสาขา (ทุกชั้น/โซน ทุกหมวด) · เปิดผังที่มีชิ้นในหมวดนี้มากที่สุดก่อน
  const plans = data.plans;
  // cat = หมวดย่อยที่กรอง · ไม่กรอง = ทุกชิ้นที่เป็นสถานที่ (สิ่งของไม่อยู่บนผัง)
  const placeCodes = new Set(types.filter((t) => hasFloorPlan(t.category)).map((t) => t.code));
  const units = data.units.filter((u) => (cat ? catCodes.has(u.unit_type_code) : placeCodes.has(u.unit_type_code)));
  const catIds = new Set(units.map((u) => u.id));
  const catOnPlan = (id: string) => placements.filter((p) => p.floor_plan_id === id && catIds.has(p.unit_id)).length;
  const plan =
    plans.find((p) => p.id === planId) ??
    [...plans].sort((a, b) => catOnPlan(b.id) - catOnPlan(a.id))[0];
  const q = (patch: Record<string, string>) =>
    new URLSearchParams({ branch: branchId, ...(cat ? { cat } : {}), ...patch }).toString();

  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={<MapIcon className="size-6" />}
          title="ยังไม่ได้จัดผังสถานที่ของสาขานี้"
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
              "inline-flex items-center min-h-10 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition",
              p.id === plan.id ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
            )}
          >
            {p.name}
            {plans.length > 1 && <span className="tabular ml-1 text-xs opacity-60">{catOnPlan(p.id)}</span>}
          </Link>
        ))}
        <span className="ml-auto shrink-0">
          <RealtimeRefresh />
        </span>
      </div>
      <FloorPlanViewer
        key={plan.id}
        focusCat={cat}
        plan={plan}
        placements={placements.filter((p) => p.floor_plan_id === plan.id)}
        objects={objects.filter((o) => o.floor_plan_id === plan.id)}
        units={unitMap}
        unitWord={unitWord}
        branchId={branchId}
      />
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

/**
 * หน้าเลือกหมวดก่อนดูรายการเช่า: แสดงเฉพาะหมวดที่มีรายการเช่าจริง (หอพัก ที่จอดรถ รถ สิ่งของ ...)
 * การ์ดละหมวด บอกจำนวน ว่าง/มีผู้เช่า และสาขาที่มี · กดแล้วเข้าไปดูเฉพาะหมวดนั้น
 */
async function CategoryPicker({
  title,
  units,
  cats,
  catOf,
  types,
  branches,
  scope,
  pickBranch,
  owner,
}: {
  title: string;
  units: PickerUnit[];
  cats: Category[];
  catOf: (code: string) => Category | null;
  types: TypeCategory[];
  branches: Branch[];
  scope: string | null;
  /** แสดงปุ่มเลือกสาขา (ยังไม่ได้เลือกสาขาด้านบน) */
  pickBranch: boolean;
  owner: boolean;
}) {
  const shortCodes = new Set(types.filter((t) => flowOf(t) === "booking").map((t) => t.code));
  const dailyCodes = new Set(types.filter((t) => flowOf(t) === "daily").map((t) => t.code));
  // 3 หมวด: สถานที่ (ห้อง ช่องจอด แผง ... อยู่บนผัง) / สิ่งของ (ชุด อุปกรณ์ รถ ... การ์ดมีรูป) / อื่นๆ (รูปหมาแมว)
  const placeCats = cats.filter((c) => kindOf(c) === "place");
  const thingCats = cats.filter((c) => kindOf(c) === "thing");
  const groupOfUnit = (u: PickerUnit) => kindOf(catOf(u.unit_type_code));
  const isPlace = (u: PickerUnit) => groupOfUnit(u) === "place";
  const today = todayTH();
  // โหลดพร้อมกันรอบเดียว: การจองที่อยู่กับผู้เช่า · ค่าเช่ารายวันวันนี้ · ผังย่อ · รูปปก
  const [outRows, fees, planData, covers] = await Promise.all([
    // สิ่งของที่จอง: ไม่ว่าง = อยู่กับผู้เช่าตอนนี้ (มาจากการจอง)
    units.some((u) => shortCodes.has(u.unit_type_code))
      ? fetchAll<{ unit_id: string; is_overdue: boolean }>(async (from, to) =>
          (await createClient()).from("v_bookings").select("unit_id, is_overdue").eq("status", "out").order("id").range(from, to),
        ).catch(() => [])
      : Promise.resolve([]),
    // สถานที่รายวัน: ไม่ว่าง = เก็บค่าเช่าวันนี้แล้ว
    units.some((u) => dailyCodes.has(u.unit_type_code)) ? getDailyFees({ from: today, to: addDays(today, 1) }) : Promise.resolve(null),
    // ภาพย่อ: สถานที่ = ผังของสาขาที่มีชิ้นมากที่สุด · สิ่งของ = รูปจริง 1–3 รูป
    placeCats.length ? getPlansForBranches([...new Set(units.filter(isPlace).map((u) => u.branch_id))]) : Promise.resolve(null),
    thingCats.length
      ? getCoverPhotos(types.filter((t) => thingCats.includes(t.category)).map((t) => t.code), scope)
      : Promise.resolve([] as string[]),
  ]);
  const out = new Map(outRows.map((b) => [b.unit_id, b.is_overdue]));
  const paid = new Set((fees?.rows ?? []).map((f) => f.unit_id));
  const branchName = new Map(branches.map((b) => [b.id, b.name]));

  // สถานะย่อของแต่ละชิ้น (ใช้ทั้งตัวเลขและสีบนภาพย่อ)
  const stateOf = (u: PickerUnit): MiniState => {
    if (u.status === "maintenance") return "fix";
    if (dailyCodes.has(u.unit_type_code)) return paid.has(u.id) ? "busy" : "free";
    if (shortCodes.has(u.unit_type_code)) return out.has(u.id) ? (out.get(u.id) ? "late" : "busy") : "free";
    if (u.status === "occupied") return u.is_expiring ? "warn" : "busy";
    return "free";
  };
  const stateById = new Map(units.map((u) => [u.id, stateOf(u)]));

  const miniPlanFor = (ids: Set<string>) => {
    if (!planData) return null;
    // เลือกผังที่มีชิ้นในหมวดนี้มากที่สุด · ชิ้นอื่นบนผังเดียวกันแสดงจางๆ
    let best: { plan: FloorPlan; tiles: MiniTile[] } | null = null;
    for (const plan of planData.plans) {
      const tiles = planData.placements
        .filter((p) => p.floor_plan_id === plan.id && ids.has(p.unit_id))
        .map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, shape: p.shape, state: stateById.get(p.unit_id) }));
      if (tiles.length && (!best || tiles.length > best.tiles.length)) best = { plan, tiles };
    }
    if (!best) return null;
    const objects = planData.objects.filter((o) => o.floor_plan_id === best.plan.id);
    const others = planData.placements
      .filter((p) => p.floor_plan_id === best.plan.id && !ids.has(p.unit_id))
      .map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, shape: p.shape }));
    return { tiles: best.tiles, objects, others };
  };

  const cards = GROUPS.map((g) => ({ g, subs: cats.filter((c) => kindOf(c) === g) }))
    .filter(({ subs }) => subs.length > 0)
    .map(({ g, subs }) => {
    const list = units.filter((u) => groupOfUnit(u) === g);
    const short = list.length > 0 && list.every((u) => shortCodes.has(u.unit_type_code));
    const daily = list.length > 0 && list.every((u) => dailyCodes.has(u.unit_type_code));
    const states = list.map((u) => stateById.get(u.id) ?? "free");
    const n = (s: MiniState) => states.filter((x) => x === s).length;
    const fix = n("fix");
    const warn = n("warn") + n("late");
    const busy = n("busy") + warn;
    const inBranches = [...new Set(list.map((u) => u.branch_id))];
    const place = g === "place";
    return {
      c: g,
      info: {
        label: KIND_LABEL[g],
        unit: subs.length === 1 ? categoryInfo(subs[0]).unit : g === "thing" ? "ชิ้น" : "รายการ",
        // อื่นๆ มีหมวดย่อยเดียวชื่อเดียวกัน: บอกชื่อแบบที่มีแทน
        subs:
          g === "misc"
            ? types.filter((t) => list.some((u) => u.unit_type_code === t.code)).map((t) => t.name).join(" · ")
            : subs.map((s) => categoryInfo(s).label).join(" · "),
      },
      total: list.length,
      busy,
      free: list.length - busy - fix,
      fix,
      warn,
      short,
      daily,
      inBranches,
      place,
      states,
      mini: place ? miniPlanFor(new Set(list.map((u) => u.id))) : null,
      photos: place ? [] : covers,
    };
  });

  // ยังไม่มีอะไรในหมวดอื่นๆ: เจ้าของเห็นการ์ดชวนเพิ่ม (แตะแล้วไปฟอร์มเพิ่มของหมวดนี้เลย)
  const inviteMisc = owner && !cards.some((x) => x.c === "misc");
  const three = cards.length + (inviteMisc ? 1 : 0) === 3;
  // จำนวนการ์ดเป็นเลขคี่: ใบสุดท้ายกว้างเต็มแถวบนมือถือ ไม่เหลือที่ว่างข้างๆ
  const lastWide = three && "max-sm:col-span-2";
  const scopeName = scope ? branchName.get(scope) : null;
  return (
    <>
      <PageHeader
        title={title}
        subtitle={scopeName ? `${scopeName} · เลือกหมวดที่ต้องการดู` : "เลือกหมวดที่ต้องการดู"}
        actions={
          owner && (
            <Link href={scope ? `/units/add?branch=${scope}` : "/units/add"} className="btn btn-brand">
              <Plus className="size-4" /> เพิ่มสิ่งที่ให้เช่า
            </Link>
          )
        }
      />

      {branches.length > 1 && pickBranch && (
        <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex gap-2">
            {[{ id: "", name: "ทุกสาขา" }, ...branches].map((b) => (
              <Link
                key={b.id || "all"}
                href={b.id ? `/units?branch=${b.id}` : "/units"}
                className={clsx(
                  "inline-flex items-center min-h-10 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition",
                  (scope ?? "") === b.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                )}
              >
                {b.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      <ul className={clsx("grid grid-cols-2 gap-3 sm:gap-4", three ? "max-w-6xl sm:grid-cols-3" : "max-w-4xl")}>
        {cards.map(({ c, info, total, busy, free, fix, warn, short, daily, inBranches, place, states, mini, photos }, i) => {
          const busyLabel = daily ? "เก็บแล้ววันนี้" : short ? "กำลังเช่า" : "มีผู้เช่า";
          const Icon = c === "place" ? MapIcon : c === "misc" ? PetsIcon : Package;
          const wide = i === 2 && lastWide;
          const pct = total ? Math.round((busy / total) * 100) : 0;
          const params = new URLSearchParams({ ...(scope ? { branch: scope } : {}), cat: c });
          return (
            <li key={c} className={clsx(wide)}>
              <Link
                href={`/units?${params}`}
                className="card group flex h-full flex-col overflow-hidden transition hover:shadow-md active:scale-[0.99]"
              >
                {/* ภาพย่อ: ผังจริง / ช่องสถานะ (ยังไม่จัดผัง) / รูปของจริง / หมาแมว */}
                <div className={clsx("relative overflow-hidden border-b border-line", wide ? "aspect-[16/6] sm:aspect-[16/10]" : "aspect-[16/10]", place && "bg-canvas p-2.5 sm:p-3")}>
                  {place ? (
                    mini ? (
                      <MiniPlan tiles={mini.tiles} objects={mini.objects} others={mini.others} />
                    ) : (
                      <StateGrid states={states} />
                    )
                  ) : c === "misc" ? (
                    <PetsScene />
                  ) : (
                    <PhotoCollage urls={photos} icon={Package} alt={info.label} />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                  <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold sm:text-base">
                    <Icon className={clsx("shrink-0 text-ink-2", c === "misc" ? "size-5" : "size-4")} />
                    <span className="truncate">{info.label}</span>
                  </p>
                  {/* หมวดย่อยในหมวดนี้ เช่น ห้องเก็บของ · ที่จอดรถ */}
                  <p className="truncate text-xs text-muted">{info.subs}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    <span className="tabular text-xl font-bold text-ink sm:text-2xl">{total}</span> {info.unit}
                    {!scope && branches.length > 1 && (
                      <span className="max-sm:block sm:before:content-['_·_']">
                        {inBranches.length === 1 ? branchName.get(inBranches[0]) : `${inBranches.length} สาขา`}
                      </span>
                    )}
                  </p>
                  </div>
                  <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted transition max-[359px]:hidden group-hover:translate-x-0.5 group-hover:text-ink" />
                </div>
                <div className="mt-auto space-y-1.5">
                  {/* แถบสัดส่วนสถานะ สีเดียวกับภาพย่อ */}
                  <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-line/70" role="img" aria-label={`${busyLabel} ${pct}%`}>
                    {(["free", "busy", "warn", "late", "fix"] as MiniState[]).map((s) => {
                      const k = states.filter((x) => x === s).length;
                      return k ? <span key={s} style={{ flex: k, background: MINI_FILL[s], opacity: s === "busy" ? 0.78 : 1 }} /> : null;
                    })}
                  </div>
                  {/* จุดสีตรงกับภาพย่อด้านบน */}
                  <p className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Dot s="free" /> ว่าง <b className="tabular text-ink">{free}</b>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Dot s="busy" /> {busyLabel} <b className="tabular text-ink">{busy}</b>
                    </span>
                    {fix > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Dot s="fix" /> ปิดปรับปรุง <b className="tabular text-ink">{fix}</b>
                      </span>
                    )}
                  </p>
                  {warn > 0 && (
                    <p className={clsx("inline-flex items-center gap-1 text-xs font-medium", short ? "text-bad" : "text-warn")}>
                      <Dot s={short ? "late" : "warn"} />
                      {short ? `คืนช้า ${warn} ${info.unit}` : `ใกล้หมดสัญญา ${warn} ${info.unit}`}
                    </p>
                  )}
                </div>
                </div>
              </Link>
            </li>
          );
        })}
        {inviteMisc && (
          <li className={clsx(lastWide)}>
            <Link
              href={`/units/add?${new URLSearchParams({ ...(scope ? { branch: scope } : {}), cat: "misc" })}`}
              className="card group flex h-full flex-col overflow-hidden transition hover:shadow-md active:scale-[0.99]"
            >
              <div className={clsx("overflow-hidden border-b border-line", three ? "aspect-[16/6] sm:aspect-[16/10]" : "aspect-[16/10]")}>
                <PetsScene />
              </div>
              <div className="flex flex-1 items-start justify-between gap-2 p-3.5 sm:p-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[15px] font-bold sm:text-base">
                    <PetsIcon className="size-5 shrink-0" />
                    {KIND_LABEL.misc}
                  </p>
                  <p className="mt-1 text-sm text-muted">{MISC_HINT}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-sm font-semibold">
                  <Plus className="size-4" /> เพิ่ม
                </span>
              </div>
            </Link>
          </li>
        )}
      </ul>
    </>
  );
}

/** จุดสีสถานะ (สีเดียวกับภาพย่อ) */
function Dot({ s }: { s: MiniState }) {
  return <span className="inline-block size-2 shrink-0 rounded-[3px]" style={{ background: MINI_FILL[s], opacity: s === "busy" ? 0.78 : 1 }} />;
}
