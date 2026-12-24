import clsx from "clsx";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  MapPin,
  ReceiptText,
  ShieldCheck,
  Users,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MonthPicker, OccupancyDonut, TrendChart } from "@/components/dashboard-overview";
import { Card, EmptyState } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { getNavContext } from "@/lib/nav-context";
import { BookingDashboard } from "./booking-overview";
import { BranchHome } from "./branches/[id]/branch-home";
import { getBranchScope } from "@/lib/branch-scope";
import { GettingStarted } from "./getting-started";
import { ProfitStrip } from "./profit-strip";
import { fetchAll, getBranches, getMonthlyTypeCodes, getParkingTypeCodes, getSettings } from "@/lib/data";
import { getIncomeRows, type IncomeRow } from "@/lib/expenses-server";
import { addMonths, baht, shortMonth, thMonth, todayTH } from "@/lib/format";
import { depositShares } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import type { Branch, UnitView } from "@/lib/types";

type Pay = { id: string; invoice_id: string; paid_on: string; amount: number; created_at: string; invoices: { contracts: { units: { branch_id: string } } } };
type Lease = { unit_id: string; tenant_id: string; start_date: string; end_date: string; ended_on: string | null; status: string };
type BranchPhoto = Branch & { photo_path?: string | null };

/**
 * ภาพรวมธุรกิจ (ทุกสาขา)
 * บน: รายได้รวม (ค่าเช่า + เงินประกันที่รับ) / ค่าเช่ารวม / เงินประกันรับ ของเดือนที่เลือก · กลาง: กราฟ 6 เดือน (รายได้รวม หรือ อัตราการเช่า)
 * ล่าง: สถานะห้อง + สรุปเดือน แล้วการ์ดรายได้แต่ละสาขา · งานวันนี้อยู่ที่กระดิ่งด้านบน และหน้าของแต่ละสาขา
 */
export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const supabase = await createClient();
  // สิทธิ์ · สาขาที่เลือก · เมนู โหลดพร้อมกัน (เดิมรอทีละอย่าง)
  const [owner, scopeNow, { mode }] = await Promise.all([isOwner(), getBranchScope(), getNavContext()]);
  const today = todayTH();
  const thisMonth = today.slice(0, 7);
  const monthOptions = Array.from({ length: 12 }, (_, i) => addMonths(`${thisMonth}-01`, -i).slice(0, 7));
  const month = typeof sp.month === "string" && monthOptions.includes(sp.month) ? sp.month : thisMonth;
  // เช่ารายวันอย่างเดียว: ภาพรวมจากการจอง (รายได้ งานวันนี้ ของที่อยู่กับผู้เช่า) แทนสัญญา/บิล
  // เลือกสาขาไว้ด้านบน (กิจการหลายสาขา): หน้าแรก = หน้าของสาขานั้น
  if (scopeNow.multi && scopeNow.id) return <BranchHome id={scopeNow.id} home />;
  if (mode === "short") return <BookingDashboard month={month} monthOptions={monthOptions} owner={owner} />;
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${month}-01`, i - 5).slice(0, 7));
  const monthEnd = addMonths(`${month}-01`, 1).slice(0, 10);
  const prevMonth = months[4];
  const isCurrent = month === thisMonth;

  const [branches, allUnits, leases, overdueInv, expiring, payments, monthlyTypes, parkingTypes, incomeRows, settings] = await Promise.all([
    getBranches() as Promise<BranchPhoto[]>,
    fetchAll<Pick<UnitView, "branch_id" | "status" | "unit_type_code">>((a, b) =>
      supabase.from("v_units").select("branch_id, status, unit_type_code").neq("status", "inactive").order("id").range(a, b),
    ),
    fetchAll<Lease>((a, b) =>
      supabase
        .from("contracts")
        .select("unit_id, tenant_id, start_date, end_date, ended_on, status")
        .neq("status", "cancelled")
        .lt("start_date", monthEnd)
        .order("id")
        .range(a, b),
    ),
    fetchAll<{ branch_id: string; tenant_id: string }>((a, b) =>
      supabase.from("v_invoices").select("branch_id, tenant_id").in("status", ["unpaid", "partial"]).eq("is_overdue", true).order("id").range(a, b),
    ),
    supabase.from("v_contracts").select("id", { count: "exact", head: true }).eq("status", "active").eq("is_expiring", true),
    owner
      ? fetchAll<Pay>((a, b) =>
          supabase
            .from("payments")
            .select("id, invoice_id, paid_on, amount, created_at, invoices!inner(contracts!inner(units!inner(branch_id)))")
            .eq("is_void", false)
            .gte("paid_on", `${months[0]}-01`)
            .lt("paid_on", monthEnd)
            .order("id")
            .range(a, b),
        )
      : Promise.resolve([] as Pay[]),
    getMonthlyTypeCodes(),
    getParkingTypeCodes(),
    owner ? getIncomeRows(`${months[0]}-01`, monthEnd) : Promise.resolve([] as IncomeRow[]),
    getSettings(),
  ]);
  // อัตราการเช่า/สถานะห้อง นับเฉพาะของที่เช่ารายเดือน (ชุด กล้อง ฯลฯ ที่เช่ารายวัน ดูในการจอง)
  const units = allUnits.filter((u) => !monthlyTypes || monthlyTypes.has(u.unit_type_code));
  // ห้องกับที่จอดรถนับแยกกัน: "16 ห้อง · 8 ช่องจอด"
  const countText = (list: { unit_type_code: string }[]) => {
    const park = list.filter((u) => parkingTypes.has(u.unit_type_code)).length;
    const rooms = list.length - park;
    return [rooms > 0 || park === 0 ? `${rooms} ห้อง` : null, park > 0 ? `${park} ช่องจอด` : null].filter(Boolean).join(" · ");
  };

  if (branches.length === 0) return <Welcome owner={owner} />;

  // ---- เงินประกันที่รับ (ส่วนของใบเสร็จที่เป็นเงินประกัน) ----
  // หน้านี้ "รายได้รวม" = ค่าเช่า + เงินประกันที่รับ (เงินเข้าจริง) ตามที่เจ้าของเลือก
  // หน้ารายงาน/รายจ่าย/สาขา ยังนับรายได้ไม่รวมเงินประกัน (ต้องคืนผู้เช่า)
  // รูปสาขา (ต้องรัน 0018 ก่อน · ยังไม่รัน = ไม่มีรูป ใช้กรอบสีแทน) · โหลดพร้อมเงินประกัน
  const active = branches.filter((b) => b.is_active);
  const photoPaths = active.map((b) => b.photo_path).filter((p): p is string => Boolean(p));
  const [depShare, signed] = await Promise.all([
    owner ? depositShares(payments) : Promise.resolve(new Map<string, number>()),
    photoPaths.length ? supabase.storage.from("branch-photos").createSignedUrls(photoPaths, 60 * 60) : Promise.resolve(null),
  ]);
  const depRows = payments
    .map((p) => ({ branch_id: p.invoices.contracts.units.branch_id, on: p.paid_on, amount: depShare.get(p.id) ?? 0 }))
    .filter((r) => r.amount > 0);
  // ค่าเช่า = ค่าเช่าตามบิล (ไม่รวมเงินประกัน) + เช่ารายวัน · คิดแบบเดียวกับหน้ารายงาน
  const rentRows = incomeRows.map((r) => ({ branch_id: r.branch_id, on: r.on, amount: r.amount }));
  const allRows = [...rentRows, ...depRows];
  const sumMonth = (rows: { on: string; amount: number }[], m: string) => rows.reduce((a, r) => (r.on.startsWith(m) ? a + r.amount : a), 0);
  const income = (m: string) => sumMonth(allRows, m);
  // เดือนปัจจุบันยังไม่จบ: เทียบกับช่วงเดียวกันของเดือนก่อน (วันที่ 1 ถึงวันนี้) ไม่งั้นจะดูลดลงทุกครั้ง
  const cutoff = isCurrent ? `${prevMonth}-${today.slice(8, 10)}` : null;
  const inPrev = (on: string) => on.startsWith(prevMonth) && (!cutoff || on <= cutoff);
  const prevTotal = allRows.filter((r) => inPrev(r.on)).reduce((a, r) => a + r.amount, 0);
  const change = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

  // ---- รายได้รวมแต่ละสาขา เดือนนี้กับเดือนก่อน ----
  const branchMoney = new Map<string, { now: number; before: number }>();
  for (const r of allRows) {
    const isNow = r.on.startsWith(month);
    if (!isNow && !inPrev(r.on)) continue;
    const x = branchMoney.get(r.branch_id) ?? { now: 0, before: 0 };
    if (isNow) x.now += r.amount;
    else x.before += r.amount;
    branchMoney.set(r.branch_id, x);
  }

  // ---- อัตราการเช่า: ห้องที่มีสัญญามีผลในวันอ้างอิงของแต่ละเดือน (สิ้นเดือน หรือวันนี้ถ้าเป็นเดือนปัจจุบัน) ----
  const totalUnits = units.length;
  const activeAt = (ref: string) => leases.filter((l) => l.start_date <= ref && l.end_date >= ref && (!l.ended_on || l.ended_on >= ref));
  const refOf = (m: string) => {
    const end = addMonths(`${m}-01`, 1);
    const last = new Date(`${end}T00:00:00Z`);
    last.setUTCDate(last.getUTCDate() - 1);
    const e = last.toISOString().slice(0, 10);
    return e > today ? today : e;
  };
  const occupancy = months.map((m) => (totalUnits ? (new Set(activeAt(refOf(m)).map((l) => l.unit_id)).size / totalUnits) * 100 : 0));
  const leasesNow = activeAt(refOf(month));

  // ---- สถานะห้องตอนนี้ ----
  const mix = { occupied: 0, available: 0, maintenance: 0 };
  for (const u of units) if (u.status in mix) mix[u.status as keyof typeof mix]++;

  const overdueByBranch = new Map<string, Set<string>>();
  for (const i of overdueInv) {
    const s = overdueByBranch.get(i.branch_id) ?? new Set<string>();
    s.add(i.tenant_id);
    overdueByBranch.set(i.branch_id, s);
  }
  const overdueTenants = new Set(overdueInv.map((i) => i.tenant_id)).size;

  const photoUrl = new Map<string, string>();
  for (const s of signed?.data ?? []) if (s.path && s.signedUrl) photoUrl.set(s.path, s.signedUrl);

  const scope = active.length > 1 ? "ทุกสาขา" : (active[0]?.name ?? "");
  const totalNow = income(month);
  const totalChange = change(totalNow, prevTotal);
  // การ์ดสาขาที่รายได้สูงสุดเดือนนี้ได้กรอบเหลือง
  const topBranch = [...branchMoney.entries()].sort((a, b) => b[1].now - a[1].now)[0];
  const topId = topBranch && topBranch[1].now > 0 ? topBranch[0] : null;

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          ภาพรวมธุรกิจ <span className="font-medium text-muted">({scope})</span>
        </h1>
        <MonthPicker value={month} options={monthOptions} />
      </header>
      {owner && <GettingStarted mode={mode} />}

      {owner && (
        <>
          {/* เงินเข้าของเดือนที่เลือก: รายได้รวม = ค่าเช่า + เงินประกันรับ */}
          <section
            // มือถือ: รายได้รวมเต็มแถว อีก 2 ใบแบ่งครึ่ง (3 ใบเรียงกัน ยอดหลักแสนล้นการ์ด)
            className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3"
            aria-label="รายได้"
          >
            <div className="col-span-2 flex flex-col justify-center rounded-card border-2 border-brand-strong bg-brand px-3 py-3 shadow-[0_8px_24px_-12px_rgb(255_210_31/0.9)] sm:col-span-1 sm:px-4 sm:py-3.5">
              <div className="text-xs leading-tight font-semibold text-ink/80 sm:text-sm">
                รายได้รวม{active.length > 1 ? <span className="max-sm:hidden">ทุกสาขา</span> : null}
                <span className="block text-[11px] font-medium text-ink/65 sm:inline sm:text-xs"> (รวมเงินประกัน)</span>
              </div>
              <div className="tabular mt-0.5 text-[1.7rem] leading-tight font-bold tracking-tight sm:text-2xl md:text-[1.7rem] xl:text-[2rem]">{baht(totalNow)}</div>
              <Change value={totalChange} className="mt-0.5" sameDays={isCurrent} />
            </div>
            <MoneyCard
              icon={<Coins className="size-4" />}
              label="ค่าเช่ารวม"
              value={sumMonth(rentRows, month)}
              title="ค่าเช่าตามใบเสร็จ (ไม่รวมเงินประกัน) รวมค่าเช่ารายวัน"
            />
            <MoneyCard
              icon={<ShieldCheck className="size-4" />}
              label="เงินประกันรับ"
              value={sumMonth(depRows, month)}
              title="เงินประกันที่รับเดือนนี้ (ต้องคืนผู้เช่าเมื่อย้ายออก)"
            />
          </section>

          {/* รายจ่าย และรายรับหักรายจ่าย (คงเหลือ) ของเดือนเดียวกัน */}
          <ProfitStrip month={month} />

          <Card className="card-dark mb-3 p-4">
            <TrendChart months={months} revenue={months.map(income)} occupancy={occupancy} />
          </Card>
        </>
      )}

      <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-3">
        <Card className="card-dark p-3 sm:p-4">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold sm:gap-2 sm:text-[15px]">
            <Warehouse className="size-4 shrink-0" /> สถานะห้อง <span className="font-normal text-muted max-sm:hidden">({scope})</span>
          </h2>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap sm:gap-5">
            <OccupancyDonut {...mix} />
            <ul className="w-full space-y-1.5 text-[13px] sm:w-auto sm:min-w-[10rem] sm:flex-1 sm:space-y-2 sm:text-sm">
              <MixRow dot="bg-brand" label="มีผู้เช่า" value={countText(units.filter((u) => u.status === "occupied"))} />
              <MixRow dot="bg-[#9ca3af]" label="ว่าง" value={countText(units.filter((u) => u.status === "available"))} />
              <MixRow dot="bg-[#e5e7eb]" label="ปิดปรับปรุง" value={countText(units.filter((u) => u.status === "maintenance"))} />
              <li className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line pt-2 font-semibold sm:pt-2.5">
                <span className="whitespace-nowrap">ทั้งหมด</span>
                <MixValue text={countText(units)} />
              </li>
            </ul>
          </div>
        </Card>

        <Card className="card-dark p-3 sm:p-4">
          <h2 className="mb-1 flex items-center gap-1.5 text-sm font-semibold sm:mb-2 sm:gap-2 sm:text-[15px]">
            <ClipboardList className="size-4 shrink-0" /> <span>
              สรุป<span className="max-sm:hidden">ธุรกิจ</span>เดือน {shortMonth(month)}
            </span>
          </h2>
          <ul className="divide-y divide-line text-[13px] sm:text-sm">
            <SummaryRow icon={<Users className="size-4" />} label="ผู้เช่าทั้งหมด" shortLabel="ผู้เช่า" value={`${new Set(leasesNow.map((l) => l.tenant_id)).size} ราย`} />
            <SummaryRow icon={<ReceiptText className="size-4" />} label="สัญญาที่มีผล" shortLabel="สัญญา" value={`${leasesNow.length} สัญญา`} />
            <SummaryRow
              icon={<AlertTriangle className="size-4" />}
              label={`ค้างชำระ${isCurrent ? "" : " (ตอนนี้)"}`}
              value={`${overdueTenants} ราย`}
              tone={overdueTenants ? "bad" : undefined}
              href="/invoices?tab=unpaid"
            />
            <SummaryRow
              icon={<Clock className="size-4" />}
              label={`ใกล้หมดสัญญา (${settings.expiring_soon_days} วัน)`}
              shortLabel="ใกล้หมดสัญญา"
              value={`${expiring.count ?? 0} ราย`}
              tone={expiring.count ? "warn" : undefined}
              href="/contracts?tab=expiring"
            />
          </ul>
        </Card>
      </div>

      {/* รายได้แต่ละสาขา กดเพื่อเข้าไปจัดการสาขานั้น (สาขาเดียวไม่ต้องแสดง ตัวเลขซ้ำกับด้านบน) */}
      {active.length > 1 && (
        <section className="mb-5" aria-label="รายได้รายสาขา">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold tracking-tight">
            <MapPin className="size-4" /> {owner ? "รายได้รายสาขา" : "สาขา"} <span className="font-medium text-muted">({shortMonth(month)})</span>
          </h2>
          <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
            {active.map((b) => {
              const bu = units.filter((u) => u.branch_id === b.id);
              const taken = bu.filter((u) => u.status === "occupied").length;
              const m = branchMoney.get(b.id) ?? { now: 0, before: 0 };
              const photo = b.photo_path ? photoUrl.get(b.photo_path) : undefined;
              const late = overdueByBranch.get(b.id)?.size ?? 0;
              return (
                <li key={b.id} className="w-[78%] max-w-xs shrink-0 snap-start sm:w-auto sm:max-w-none">
                  {/* <a>: เข้าสาขาต้องโหลดหน้าใหม่ทั้งหน้า (ตั้งสาขาที่เลือกใน cookie) */}
                  <a
                    href={`/branch/${b.id}`}
                    className={clsx(
                      "card card-dark group block overflow-hidden transition hover:shadow-md",
                      owner && b.id === topId ? "border-2 border-brand-strong shadow-[0_8px_24px_-14px_rgb(255_210_31/0.9)]" : "hover:border-ink/25",
                    )}
                  >
                    <div className="relative h-24 bg-[#111] sm:h-28">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt={`รูปสาขา ${b.name}`} className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center bg-[linear-gradient(135deg,#1b1a17,#3a372f)] text-brand">
                          <Building2 className="size-8" strokeWidth={1.5} />
                        </div>
                      )}
                    </div>
                    <div className="p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <b className="truncate">{b.name}</b>
                        <ChevronRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
                      </div>
                      {owner && (
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="tabular text-xl font-bold sm:text-2xl">{baht(m.now)}</span>
                          <Change value={change(m.now, m.before)} small />
                        </div>
                      )}
                      <dl className="mt-2 space-y-1.5 text-[13px]">
                        <Stat icon={<Building2 className="size-3.5" />} label="ทั้งหมด" value={countText(bu)} />
                        <Stat
                          icon={<Users className="size-3.5" />}
                          label="มีผู้เช่า"
                          value={`${countText(bu.filter((u) => u.status === "occupied"))} (${bu.length ? Math.round((taken / bu.length) * 100) : 0}%)`}
                        />
                        <Stat icon={<ReceiptText className="size-3.5" />} label="ค้างชำระ" value={`${late} ราย`} bad={late > 0} />
                      </dl>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {owner && !isCurrent && (
        <p className="mt-3 text-xs text-muted">กำลังดูเดือน {thMonth(month)} · สถานะห้อง ค้างชำระ และสัญญาใกล้หมด เป็นข้อมูล ณ ตอนนี้</p>
      )}
    </>
  );
}

function Change({ value, small, sameDays, className }: { value: number | null; small?: boolean; sameDays?: boolean; className?: string }) {
  if (value === null) return <span className={clsx("text-xs text-ink/75", className)}>ไม่มีข้อมูลเดือนก่อน</span>;
  const up = value >= 0;
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-0.5 font-semibold",
        small ? "text-xs" : "text-xs sm:text-sm",
        // ตัวใหญ่อยู่บนการ์ดเหลือง: ใช้เขียว/แดงเข้มกว่าปกติ ให้อ่านชัด
        small ? (up ? "text-ok" : "text-bad") : up ? "text-[#0b5a29]" : "text-[#8f1414]",
        className,
      )}
    >
      {up ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
      {up ? "+" : ""}
      {value.toFixed(1)}%
      {!small && <span className="font-medium max-sm:hidden">{sameDays ? " เทียบช่วงเดียวกันเดือนก่อน" : " จากเดือนก่อน"}</span>}
    </span>
  );
}

function MoneyCard({ icon, label, value, sub, title }: { icon: ReactNode; label: string; value: number; sub?: string; title?: string }) {
  return (
    // การ์ดดำคู่กับการ์ดเหลือง (สีแบรนด์)
    <div className="flex flex-col justify-center rounded-card bg-ink px-3 py-3 text-white sm:px-4 sm:py-3.5" title={title}>
      <div className="flex flex-col items-start gap-1.5 text-xs leading-tight text-white/75 sm:flex-row sm:items-center sm:gap-2 sm:text-sm">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand text-ink">{icon}</span>
        {label}
      </div>
      <div className="tabular mt-1 text-lg font-bold tracking-tight sm:mt-1.5 md:text-xl xl:text-2xl">{baht(value)}</div>
      {sub && <div className="tabular mt-0.5 text-xs leading-tight text-white/70">{sub}</div>}
    </div>
  );
}

/** value = จำนวนที่แยกห้องกับช่องจอด เช่น "42 ห้อง · 15 ช่องจอด" */
function MixRow({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="flex items-center gap-2 whitespace-nowrap">
        <span className={clsx("size-3 shrink-0 self-center rounded-full", dot)} />
        {label}
      </span>
      <MixValue text={value} className="font-semibold" />
    </li>
  );
}

/** "42 ห้อง · 15 ช่องจอด": จอแคบให้ขึ้นบรรทัดใหม่ตรง · เท่านั้น ไม่ตัดกลางคำ */
function MixValue({ text, className }: { text: string; className?: string }) {
  const parts = text.split(" · ");
  return (
    <span className={clsx("tabular ml-auto text-right", className)}>
      {parts.map((p, i) => (
        <span key={i} className="inline-block whitespace-nowrap">
          {p}
          {i < parts.length - 1 && <>&nbsp;·&nbsp;</>}
        </span>
      ))}
    </span>
  );
}

function SummaryRow({
  icon,
  label,
  shortLabel,
  value,
  tone,
  href,
}: {
  icon: ReactNode;
  label: string;
  /** ชื่อสั้นบนมือถือ (การ์ดครึ่งจอ) */
  shortLabel?: string;
  value: string;
  tone?: "bad" | "warn";
  href?: string;
}) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-ink-2 sm:gap-2.5">
        <span className="shrink-0 max-sm:[&>svg]:size-3.5">{icon}</span>
        <span className="truncate">
          {shortLabel ? (
            <>
              <span className="sm:hidden">{shortLabel}</span>
              <span className="max-sm:hidden">{label}</span>
            </>
          ) : (
            label
          )}
        </span>
      </span>
      <span className={clsx("tabular shrink-0 font-bold", tone === "bad" && "text-bad", tone === "warn" && "text-warn")}>{value}</span>
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex min-h-10 items-center justify-between gap-2 py-1.5 hover:underline sm:gap-3 sm:py-2">
          {body}
        </Link>
      ) : (
        <div className="flex min-h-10 items-center justify-between gap-2 py-1.5 sm:gap-3 sm:py-2">{body}</div>
      )}
    </li>
  );
}

function Stat({ icon, label, value, bad }: { icon?: ReactNode; label: string; value: string; bad?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="flex items-center gap-1.5 text-muted">
        {icon}
        {label}
      </dt>
      <dd className={clsx("tabular font-medium", bad && "font-semibold text-bad")}>{value}</dd>
    </div>
  );
}

function Welcome({ owner }: { owner: boolean }) {
  return (
    <>
      <h1 className="mb-5 text-2xl font-bold tracking-tight sm:text-[1.75rem]">ภาพรวมธุรกิจ</h1>
      <Card>
        <EmptyState
          icon={<Warehouse className="size-6" />}
          title="ยินดีต้อนรับสู่ Kepz Management"
          description={
            owner
              ? "เริ่มต้นด้วยการเพิ่มสาขาและระบุจำนวนห้องแต่ละไซส์กับที่จอดรถ จากนั้นตั้งค่าข้อมูลกิจการสำหรับออกเอกสาร"
              : "ยังไม่มีสาขาในระบบ กรุณาติดต่อเจ้าของกิจการ"
          }
          action={
            owner && (
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/start" className="btn btn-primary">
                  ตั้งค่ากิจการ (4 ขั้น)
                </Link>
                <Link href="/branches/new" className="btn btn-outline">
                  เพิ่มสาขาเอง
                </Link>
                <Link href="/settings?section=business" className="btn btn-outline">
                  ตั้งค่ากิจการ
                </Link>
              </div>
            )
          }
        />
      </Card>
    </>
  );
}
