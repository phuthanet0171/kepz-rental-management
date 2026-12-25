import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { periodSuffix } from "@/lib/bookings";
import clsx from "clsx";
import { ChevronRight, FileSignature, HandCoins, Map as MapIcon, MapPin, Phone, Plus, ReceiptText, Warehouse, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MoneyFlowCard } from "@/components/money-flow-card";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { fetchAll, getMonthlyTypeCodes, getTypeCategories, getUnitTypes } from "@/lib/data";
import { flowOf, hasFloorPlan } from "@/lib/categories";
import { duePlans } from "@/lib/expenses";
import { getExpenseFormData, getExpensePlans, getMonthSummary, getPaidForPeriod } from "@/lib/expenses-server";
import { baht, shortMonth, thMonthLong, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, InvoiceView, UnitView } from "@/lib/types";
import { PurgeButton, type PurgePreview } from "@/components/purge-button";
import { AddExpenseButton, type ExpenseFormCtx } from "../../expenses/expense-forms";
import { DueList, DueRows, ExpenseList, MoneySummary, type Names } from "../../expenses/parts";
import { EditBranchButton } from "./branch-actions";
import { BranchDoors } from "./branch-doors";
import { BranchPhoto } from "./branch-photo";
import { BranchStaffCard } from "./branch-staff";
import { formatPhone } from "@/lib/thai-validate";
import { TodayWork } from "../../today-work";

/**
 * สาขาเดียว 2 หน้า ใช้ข้อมูลชุดเดียวกัน
 * - home: หน้าแรกเมื่อเลือกสาขานี้ไว้ด้านบน = งานวันนี้ (การ์ดดำ) · ประตูที่ให้เช่า · เงินเดือนนี้พร้อมรายจ่ายถึงกำหนด
 * - ไม่ใช่ home: หน้าจัดการสาขาจากหน้ารายชื่อสาขา = รูป เงิน ทางลัด รายจ่าย ห้องว่าง พนักงาน ราคา ลบสาขา
 * เรียกได้เฉพาะเจ้าของ (ผู้เรียกตรวจสิทธิ์แล้ว)
 */
export async function BranchHome({ id, home = false }: { id: string; home?: boolean }) {
  const supabase = await createClient();
  const today = todayTH();
  const month = today.slice(0, 7);
  // โหลดทุกอย่างพร้อมกันรอบเดียว (เดิม 4 รอบต่อคิว) · เหลือรูปสาขาที่ต้องรู้ชื่อไฟล์ก่อน
  // บิลค้างโหลดเสมอ แล้วใช้เฉพาะกิจการที่มีรายเดือน (จองสิ่งของอย่างเดียวไม่มีบิล = ได้รายการว่างอยู่แล้ว)
  const [nav, { data: branch }, units, { data: preview }, unitTypes, unpaidRows, summary, plans, paid, form, monthlyTypes, typeCats] =
    await Promise.all([
      getNavContext(),
      supabase.from("branches").select("*").eq("id", id).maybeSingle(),
      fetchAll<UnitView>((from, to) => supabase.from("v_units").select("*").eq("branch_id", id).order("id").range(from, to)),
      supabase.rpc("purge_preview", { p_kind: "branch", p_id: id }).single<PurgePreview>(),
      getUnitTypes(id),
      fetchAll<Pick<InvoiceView, "outstanding" | "is_overdue">>((from, to) =>
        supabase.from("v_invoices").select("outstanding, is_overdue").eq("branch_id", id).in("status", ["unpaid", "partial"]).order("id").range(from, to),
      ),
      // เงินและรายจ่ายของเดือนนี้
      getMonthSummary(month, id),
      getExpensePlans(id),
      getPaidForPeriod(month),
      getExpenseFormData(),
      getMonthlyTypeCodes(),
      getTypeCategories(),
    ]);
  const w = wordsOf(nav);
  const monthly = nav.mode !== "short";
  const unpaid = monthly ? unpaidRows : [];
  if (!branch) notFound();
  const b = branch as Branch & { photo_path?: string | null };

  // รูปสาขา (ต้องรัน 0018 ก่อน · ยังไม่รัน = ไม่มีคอลัมน์ photo_path)
  const photo = b.photo_path
    ? await supabase.storage.from("branch-photos").createSignedUrl(b.photo_path, 60 * 60).then(({ data }) => data?.signedUrl ?? null)
    : null;
  const expensesReady = !summary.missing && !plans.missing;

  const active = units.filter((u) => u.status !== "inactive");
  // ตัวเลขสรุปนับเฉพาะของรายเดือน (ตรงกับหน้าภาพรวมและหน้าสาขา) · กิจการที่มีแต่รายวัน = นับทุกชิ้น
  const counted = monthlyTypes?.size ? active.filter((u) => monthlyTypes.has(u.unit_type_code)) : active;
  const dailyCount = active.length - counted.length;
  const count = (st: string) => counted.filter((u) => u.status === st).length;
  const occ = count("occupied");
  const stats = [
    { label: dailyCount ? "รายเดือนทั้งหมด" : `${w.unitsShort}ทั้งหมด`, value: counted.length, cls: "" },
    { label: "มีผู้เช่า", value: occ, cls: "" },
    { label: "ว่าง", value: count("available"), cls: "text-ok" },
    { label: "ปิดปรับปรุง", value: count("maintenance"), cls: "text-muted" },
  ];
  const rate = counted.length ? Math.round((occ / counted.length) * 100) : 0;
  const expiring = active.filter((u) => u.is_expiring).length;
  const unpaidTotal = unpaid.reduce((a, i) => a + Number(i.outstanding), 0);
  const overdue = unpaid.filter((i) => i.is_overdue).length;

  const ctx: ExpenseFormCtx = {
    branches: form.branches.filter((x) => x.is_active || x.id === id).map((x) => ({ id: x.id, name: x.name })),
    units: form.units.filter((u) => u.status !== "inactive"),
    categories: form.categories,
    today,
    unitWord: w.unitsShort,
  };
  const names: Names = {
    branch: new Map(form.branches.map((x) => [x.id, x.name])),
    unit: new Map(form.units.map((u) => [u.id, u.code])),
  };
  const due = expensesReady ? duePlans(plans.rows, paid, month) : [];

  // ร้านที่มีแต่ของให้เช่า (ชุด อุปกรณ์ รถ) ไม่มีผัง: ไม่แสดงทางลัดจัดผัง (เพิ่มของที่หน้ารายการเช่าแทน)
  const hasPlan = typeCats.some((t) => hasFloorPlan(t.category));
  const tiles: { href: string; icon: LucideIcon; label: string; detail: ReactNode; tone?: "bad" | "warn" }[] = [
    {
      href: `/units?branch=${b.id}`,
      icon: Warehouse,
      label: w.units,
      detail: `${active.length} ${w.unitsShort === "ห้อง" ? "ห้อง" : "รายการ"} · ว่าง ${active.filter((u) => u.status === "available").length}`,
    },
    ...(hasPlan
      ? [
          {
            href: `/branches/${b.id}/floor-plan`,
            icon: MapIcon,
            label: "จัดผังสถานที่",
            detail: "วางห้องและช่องบนผัง",
          },
        ]
      : []),
    { href: `/units/add?branch=${b.id}`, icon: Plus, label: "เพิ่มสิ่งที่ให้เช่า", detail: "เลือกหมวด ตั้งราคาเอง" },
    ...(monthly
      ? [
          {
            href: `/contracts?branch=${b.id}${expiring ? "&tab=expiring" : ""}`,
            icon: FileSignature,
            label: "สัญญาเช่า",
            detail: expiring ? `ใกล้หมด ${expiring} สัญญา` : `ใช้งานอยู่ ${occ} สัญญา`,
            tone: expiring ? ("warn" as const) : undefined,
          },
          {
            href: `/invoices?tab=unpaid&branch=${b.id}`,
            icon: ReceiptText,
            label: "บิลค้างชำระ",
            detail: unpaid.length ? `${unpaid.length} ใบ · ${baht(unpaidTotal)}` : "ไม่มียอดค้าง",
            tone: overdue ? ("bad" as const) : undefined,
          },
        ]
      : []),
    {
      href: `/expenses?branch=${b.id}`,
      icon: HandCoins,
      label: "รายจ่าย",
      detail: !expensesReady ? "ต้องรัน 0027 ก่อน" : due.length ? `ถึงกำหนด ${due.length} รายการ` : `เดือนนี้ ${baht(summary.expense)}`,
      tone: due.length ? ("warn" as const) : undefined,
    },
  ];

  // สาขานี้มีสถานที่รายวันไหม (ไม่มี = ไม่เตือนให้เก็บค่าที่รายวัน)
  const dailyTypes = new Set(typeCats.filter((t) => flowOf({ category: t.category, rate_period: t.rate_period }) === "daily").map((t) => t.code));
  if (home)
    return (
      <div className="overview">
        {/* หัวกะทัดรัด: ชื่อ + ปุ่มแก้ไขบรรทัดเดียว ที่อยู่/เบอร์อีกบรรทัด (งานวันนี้ขึ้นมาเห็นเร็ว) */}
        <header className="mb-4 sm:mb-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="min-w-0 text-2xl font-bold tracking-tight sm:text-[1.75rem]">
              {b.name} {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
            </h1>
            <EditBranchButton branch={b} unitTypes={unitTypes} compact />
          </div>
          {(b.address || b.phone) && (
            <p className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted sm:text-sm">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{[b.address, b.phone && formatPhone(b.phone)].filter(Boolean).join(" · ")}</span>
            </p>
          )}
        </header>
        <div className="branch-home">
          <TodayWork mode={nav.mode} hasDaily={active.some((u) => dailyTypes.has(u.unit_type_code))} />
          <BranchDoors branchId={b.id} units={active} types={typeCats} />
          <section className="branch-money card card-dark p-4 sm:p-5" aria-label="รายรับ รายจ่าย คงเหลือ">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold">รายรับ − รายจ่าย <span className="whitespace-nowrap">· {shortMonth(month)}</span></h2>
              {expensesReady && (
                <AddExpenseButton
                  ctx={ctx}
                  branchId={b.id}
                  triggerClassName="-my-2 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-white/10 px-3.5 text-[13px] font-semibold hover:bg-white/16"
                >
                  <Plus className="size-4" /> รายจ่าย
                </AddExpenseButton>
              )}
            </div>
            <MoneyFlowCard income={summary.income} expense={summary.expense} />
            {expensesReady && <DueRows ctx={ctx} due={due} names={names} month={month} today={today} />}
            <Link href="/expenses" className="mt-2 -mb-2 inline-flex min-h-10 items-center gap-0.5 text-[13px] text-muted hover:text-ink">
              ดูรายจ่ายทั้งหมด <ChevronRight className="size-4" />
            </Link>
          </section>
        </div>
      </div>
    );

  return (
    <>
      <PageHeader
        back={{ href: "/branches", label: "สาขา" }}
        title={
          <span className="flex items-center gap-2">
            {b.name} {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap gap-x-4 gap-y-0.5">
            {b.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" /> {b.address}
              </span>
            )}
            {b.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" /> {formatPhone(b.phone)}
              </span>
            )}
          </span>
        }
        actions={<EditBranchButton branch={b} unitTypes={unitTypes} />}
      />

      <BranchPhoto branchId={b.id} url={photo} canEdit />

      {/* เงินเดือนนี้ของสาขา */}
      <Card className="mb-4 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">เดือนนี้ · {thMonthLong(month)}</h2>
          <Link
            href={`/expenses?branch=${b.id}`}
            className="-my-2 -mr-2 inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm text-muted hover:text-ink"
          >
            ดูรายละเอียด <ChevronRight className="size-4" />
          </Link>
        </div>
        <MoneySummary income={summary.income} expense={summary.expense} />
        {expensesReady && (
          <AddExpenseButton ctx={ctx} branchId={b.id} triggerClassName="btn btn-outline mt-3 w-full">
            <Plus className="size-4" /> เพิ่มรายจ่ายของสาขานี้
          </AddExpenseButton>
        )}
      </Card>

      {/* ทางลัดจัดการสาขา */}
      <h2 className="mb-2 px-1 text-xs font-semibold text-muted">จัดการสาขา</h2>
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card group flex min-w-0 flex-col gap-2.5 p-3.5 transition hover:border-ink/25 active:bg-canvas max-sm:odd:last:col-span-2">
            <span
              className={clsx(
                "grid size-10 place-items-center rounded-xl",
                t.tone === "bad" ? "bg-bad-soft text-bad" : t.tone === "warn" ? "bg-warn-soft text-warn" : "bg-brand-soft text-ink",
              )}
            >
              <t.icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="flex items-center justify-between gap-1 font-semibold">
                <span className="truncate">{t.label}</span>
                <ChevronRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              </span>
              {/* รายละเอียดขึ้นได้ 2 บรรทัด (กล่องครึ่งจอบนมือถือแคบ ตัดเหลือ "ค่าเช่าที่ดิน จ่า…") */}
              <span className={clsx("mt-0.5 line-clamp-2 text-xs", t.tone === "bad" ? "text-bad" : t.tone === "warn" ? "text-warn" : "text-muted")}>
                {t.detail}
              </span>
            </span>
          </Link>
        ))}
      </div>

      {expensesReady && <DueList ctx={ctx} due={due} names={names} month={month} today={today} showBranch={false} />}

      <Card className="mb-4 p-4 sm:p-5">
        <div className={clsx("grid gap-3", stats.length === 4 ? "grid-cols-2 sm:grid-cols-4" : stats.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
          {stats.map((st) => (
            <div key={st.label} className="rounded-xl bg-canvas px-3 py-2.5">
              <div className={`tabular text-2xl font-bold ${st.cls}`}>{st.value}</div>
              <div className="text-xs text-muted">{st.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-muted">อัตราการเช่า</span>
            <span className="tabular font-semibold">{rate}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-brand" style={{ width: `${rate}%` }} />
          </div>
        </div>
      </Card>

      <BranchStaffCard branchId={b.id} month={month} />

      {expensesReady && (
        <ExpenseList
          ctx={ctx}
          rows={summary.expenses.slice(0, 5)}
          names={names}
          showBranch={false}
          title="รายจ่ายล่าสุดเดือนนี้"
          empty="เดือนนี้ยังไม่มีรายจ่ายของสาขานี้"
          action={
            summary.expenses.length > 5 ? (
              <Link href={`/expenses?branch=${b.id}`} className="btn btn-ghost btn-sm shrink-0">
                ทั้งหมด {summary.expenses.length}
              </Link>
            ) : undefined
          }
        />
      )}

      <Card className="mb-4">
        <CardHeader title="ราคา" description="ของสาขานี้ · แก้ได้ที่ปุ่ม “แก้ไข” ด้านบน" />
        <ul className="divide-y divide-line">
          {unitTypes.map((t) => (
            <li key={t.code} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
              <span className="min-w-0">
                <span className="font-medium">{t.name}</span>
                {t.size_label && <span className="ml-2 text-sm text-muted">{t.size_label}</span>}
              </span>
              <span className="tabular shrink-0 font-semibold">
                {baht(t.default_monthly_price)}
                {periodSuffix(t.rate_period)}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {preview && (
        <div className="mt-8 flex justify-end">
          <PurgeButton kind="branch" id={b.id} name={b.name} preview={preview} />
        </div>
      )}
    </>
  );
}
