import clsx from "clsx";
import {
  Building2,
  ChevronRight,
  Coins,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Hourglass,
  LayoutGrid,
  ReceiptText,
  Wallet,
  Users,
  Warehouse,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getBranchScope, pageBranch } from "@/lib/branch-scope";
import { fetchAll, getBranches, getParkingTypeCodes } from "@/lib/data";
import { getExpenses, getIncomeRows, sumBy } from "@/lib/expenses-server";
import { baht, money, thDate, thMonth, todayTH } from "@/lib/format";
import { getNavContext } from "@/lib/nav-context";
import {
  AGING_BUCKETS,
  agingBucket,
  depositByInvoice,
  depositShares,
  getInvoicesInRange,
  getOutstanding,
  getPaymentsInRange,
} from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import type { UnitView } from "@/lib/types";
import { MoneySummary } from "../expenses/parts";

export const metadata: Metadata = { title: "รายงาน" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  await requireOwner();
  const sp = await searchParams;
  const supabase = await createClient();
  const today = todayTH();
  const currentYear = Number(today.slice(0, 4));
  const year = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : currentYear;
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;

  const [nav, allBranches, payRows, invRows, outRows, unitRows, incRows, expenseRes, scope, asked] = await Promise.all([
    getNavContext(),
    getBranches(),
    getPaymentsInRange(from, to),
    getInvoicesInRange(from, to),
    getOutstanding(),
    fetchAll<
      Pick<UnitView, "id" | "code" | "branch_id" | "unit_type_code" | "unit_type_name" | "type_sort" | "status" | "effective_price" | "contract_rent">
    >((a, b) =>
      supabase
        .from("v_units")
        .select("id, code, branch_id, unit_type_code, unit_type_name, type_sort, status, effective_price, contract_rent")
        .order("id")
        .range(a, b),
    ),
    // รายรับ (ไม่รวมเงินประกัน รวมเช่ารายวัน) และรายจ่าย ของทั้งปี: ใช้คิดกำไร
    getIncomeRows(from, to),
    getExpenses({ from, to }),
    getBranchScope(),
    pageBranch(sp.branch),
  ]);
  // สาขาที่ดู: เปิดมาตามสาขาที่ทำงานอยู่ (ตรงกับชื่อด้านบน) · ?branch=all = ทุกสาขา · ไฟล์ PDF/CSV ใช้สาขาเดียวกัน
  const branchId = sp.branch === "all" || !allBranches.some((b) => b.id === asked) ? null : asked;
  const branchName = branchId ? allBranches.find((b) => b.id === branchId)?.name : null;
  const mine = (id: string) => !branchId || id === branchId;
  const branches = allBranches.filter((b) => mine(b.id));
  const payments = payRows.filter((p) => mine(p.invoices.contracts.units.branch_id));
  const invoices = invRows.filter((i) => mine(i.branch_id));
  const outstanding = outRows.filter((i) => mine(i.branch_id));
  const allUnits = unitRows.filter((u) => mine(u.branch_id));
  const incomeRows = incRows.filter((r) => mine(r.branch_id));
  const units = allUnits.filter((u) => u.status !== "inactive");
  const expenses = expenseRes.rows.filter((e) => mine(e.branch_id));
  /** ลิงก์เปลี่ยนปี/สาขา: เก็บตัวเลือกอีกอันไว้ */
  const hrefOf = (p: { year?: number; branch?: string | null }) => {
    const u = new URLSearchParams();
    const y = p.year ?? year;
    const b = p.branch === undefined ? branchId : p.branch;
    if (y !== currentYear) u.set("year", String(y));
    if (b !== scope.id) u.set("branch", b ?? "all");
    return u.size ? `/reports?${u}` : "/reports";
  };

  const activePayments = payments.filter((p) => !p.is_void);
  const validInvoices = invoices.filter((i) => i.status !== "void");
  // แยกเงินประกันออกจากค่าเช่า: เงินประกันต้องคืนผู้เช่า ไม่ใช่รายได้
  const [depShare, invDeposit] = await Promise.all([
    depositShares(activePayments),
    depositByInvoice(validInvoices.map((i) => i.id)),
  ]);
  const dep = (p: { id: string }) => depShare.get(p.id) ?? 0;

  // ปีปัจจุบันแสดงถึงเดือนนี้ ปีที่ผ่านมาแสดงครบ 12 เดือน
  const lastMonth = year === currentYear ? Number(today.slice(5, 7)) : 12;
  const months = Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const monthly = months.map((m) => {
    const ps = activePayments.filter((p) => p.paid_on.startsWith(m));
    const inv = validInvoices.filter((i) => i.issue_date.startsWith(m));
    const received = ps.reduce((a, p) => a + Number(p.amount), 0);
    const deposit = ps.reduce((a, p) => a + dep(p), 0);
    return {
      month: m,
      invoiced: inv.reduce((a, i) => a + Number(i.total), 0),
      vat: inv.reduce((a, i) => a + Number(i.vat_amount), 0),
      transfer: ps.filter((p) => p.method === "transfer").reduce((a, p) => a + Number(p.amount), 0),
      cash: ps.filter((p) => p.method === "cash").reduce((a, p) => a + Number(p.amount), 0),
      card: ps.filter((p) => p.method === "credit_card").reduce((a, p) => a + Number(p.amount), 0),
      // ตอนย้ายออก: หักค่าเช่าที่ค้างจากเงินประกัน (ไม่ใช่เงินที่รับเข้ามาใหม่)
      fromDeposit: ps.filter((p) => p.method === "deposit").reduce((a, p) => a + Number(p.amount), 0),
      received,
      deposit,
      rent: received - deposit,
    };
  });
  // ตารางไม่แสดงเดือนก่อนเริ่มมีรายการ (ช่วงที่ยังไม่ได้ใช้ระบบ) ให้ดูไม่รก
  const firstActive = monthly.findIndex((m) => m.received > 0 || m.invoiced > 0);
  const tableMonths = firstActive < 0 ? [] : monthly.slice(firstActive);
  type Key = "invoiced" | "vat" | "transfer" | "cash" | "card" | "fromDeposit" | "received" | "deposit" | "rent";
  const sum = (k: Key) => monthly.reduce((a, m) => a + m[k], 0);
  const invoicedDeposit = validInvoices.reduce((a, i) => a + (invDeposit.get(i.id) ?? 0), 0);

  // กำไร = รายรับ − รายจ่าย (รายเดือน แยกสาขา แยกห้อง)
  const profitMonths = months.map((m) => ({
    month: m,
    income: incomeRows.filter((r) => r.on.startsWith(m)).reduce((a, r) => a + r.amount, 0),
    expense: expenses.filter((e) => e.paid_on.startsWith(m)).reduce((a, e) => a + Number(e.amount), 0),
  }));
  const firstProfit = profitMonths.findIndex((m) => m.income > 0 || m.expense > 0);
  const profitTable = firstProfit < 0 ? [] : profitMonths.slice(firstProfit);
  const yearIncome = profitMonths.reduce((a, m) => a + m.income, 0);
  const yearExpense = profitMonths.reduce((a, m) => a + m.expense, 0);
  const incByBranch = sumBy(incomeRows, (r) => r.branch_id, (r) => r.amount);
  const expByBranch = sumBy(expenses, (e) => e.branch_id, (e) => Number(e.amount));
  const incByUnit = sumBy(incomeRows, (r) => r.unit_id, (r) => r.amount);
  const expByUnit = sumBy(expenses, (e) => e.unit_id ?? `branch:${e.branch_id}`, (e) => Number(e.amount));

  const byBranch = branches.map((b) => {
    const income = incByBranch.get(b.id) ?? 0;
    const expense = expByBranch.get(b.id) ?? 0;
    // ห้องที่มีรายรับหรือรายจ่ายในปีนี้ + ค่าใช้จ่ายรวมของสาขา
    const unitRows = allUnits
      .filter((u) => u.branch_id === b.id && (incByUnit.has(u.id) || expByUnit.has(u.id)))
      .sort((x, y) => x.type_sort - y.type_sort || x.code.localeCompare(y.code, "th", { numeric: true }))
      .map((u) => ({ id: u.id, code: u.code, type: u.unit_type_name, income: incByUnit.get(u.id) ?? 0, expense: expByUnit.get(u.id) ?? 0 }));
    return {
      id: b.id,
      name: b.name,
      income,
      expense,
      shared: expByUnit.get(`branch:${b.id}`) ?? 0,
      unitRows,
      outstanding: outstanding.filter((i) => i.branch_id === b.id).reduce((a, i) => a + Number(i.outstanding), 0),
    };
  });
  const unitWord = nav.mode === "month" ? "ห้อง" : "รายการ";

  const aging = AGING_BUCKETS.map((label) => {
    const rows = outstanding.filter((i) => agingBucket(i) === label);
    return { label, count: rows.length, amount: rows.reduce((a, i) => a + Number(i.outstanding), 0) };
  });
  const outstandingTotal = aging.reduce((a, b) => a + b.amount, 0);
  const overdueTotal = aging.slice(1).reduce((a, b) => a + b.amount, 0);

  // ที่จอดรถนับเป็น "ช่อง" ไม่ใช่ "ห้อง"
  const parkingTypes = await getParkingTypeCodes();
  const typeMap = new Map<string, { name: string; sort: number; total: number; occ: number; rent: number; potential: number; noun: string }>();
  for (const u of units) {
    const t = typeMap.get(u.unit_type_code) ?? {
      name: u.unit_type_name,
      sort: u.type_sort,
      total: 0,
      occ: 0,
      rent: 0,
      potential: 0,
      noun: parkingTypes.has(u.unit_type_code) ? "ช่อง" : nav.mode === "month" ? "ห้อง" : "รายการ",
    };
    t.total++;
    t.potential += Number(u.effective_price);
    if (u.status === "occupied") {
      t.occ++;
      t.rent += Number(u.contract_rent ?? 0);
    }
    typeMap.set(u.unit_type_code, t);
  }
  const types = [...typeMap.values()].sort((a, b) => a.sort - b.sort);
  const rentNow = types.reduce((a, t) => a + t.rent, 0);
  const potentialNow = types.reduce((a, t) => a + t.potential, 0);
  const years = Array.from({ length: 4 }, (_, i) => currentYear - i);
  const maxRent = Math.max(1, ...monthly.map((m) => m.received));
  const be = year + 543;
  // รายรับ = ค่าเช่าและรายการอื่นในบิล (+ เช่ารายวัน) ไม่รวมเงินประกันที่ต้องคืน · ตรงกับส่วนกำไรด้านล่าง
  const bookingIncome = Math.max(0, yearIncome - sum("rent"));
  const showDepositCol = sum("fromDeposit") > 0;

  return (
    <div className="print-report">
      {/* เมนูของตัวเองในกลุ่ม "หลังบ้าน" */}
      <PageHeader
        inlineActions
        actions={
          <a href="#downloads" className="btn btn-outline no-print">
            ดาวน์โหลดเอกสาร
          </a>
        }
        title="รายงาน"
        subtitle={allBranches.length > 1 ? `ตัวเลขของ${branchName ?? "ทุกสาขารวมกัน"}` : "รายรับ รายจ่าย ยอดค้าง และการเช่า"} />
      <p className="mb-4 hidden text-sm text-muted print:block">
        {branchName ? `${branchName} · ` : ""}ปี พ.ศ. {be} · พิมพ์เมื่อ {thDate(today)}
      </p>

      {/* เลือกสาขาและปี: แตะแล้วเปลี่ยนทันที ไม่ต้องกดปุ่มแสดง */}
      {allBranches.length > 1 && (
        <nav className="no-print no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
          {[{ id: null as string | null, name: "ทุกสาขา" }, ...allBranches].map((b) => (
            <Link
              key={b.id ?? "all"}
              href={hrefOf({ branch: b.id })}
              aria-current={b.id === branchId ? "true" : undefined}
              className={clsx(
                "inline-flex items-center min-h-10 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition",
                b.id === branchId ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      <nav className="no-print no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="เลือกปี">
        {years.map((y) => (
          <Link
            key={y}
            href={hrefOf({ year: y })}
              aria-current={y === year ? "true" : undefined}
            className={clsx(
              "inline-flex items-center min-h-10 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition",
              y === year ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
            )}
          >
            พ.ศ. {y + 543}
          </Link>
        ))}
      </nav>

      {/* รายรับทั้งปี (ไม่รวมเงินประกัน) · เงินประกันแสดงแยก เพราะต้องคืนผู้เช่า */}
      <section className="mb-3 overflow-hidden rounded-card bg-ink text-white" aria-label="รายรับทั้งปี">
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-end lg:gap-10">
          <div>
            <div className="text-sm text-white/60">รายรับปี {be}</div>
            <div className="tabular mt-1 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">{baht(yearIncome)}</div>
            <div className="mt-1 text-xs text-white/50">ไม่รวมเงินประกัน</div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md">
              <div className="rounded-xl bg-brand px-3.5 py-2.5 text-ink">
                <div className="text-xs font-medium text-ink/70">{bookingIncome > 0 ? "ค่าเช่าตามบิล" : "ค่าเช่าและค่าอื่นในบิล"}</div>
                <div className="tabular text-base font-bold [overflow-wrap:anywhere] sm:text-xl">{baht(sum("rent"))}</div>
                {bookingIncome > 0 && <div className="tabular mt-0.5 text-xs text-ink/70">+ เช่ารายวัน {baht(bookingIncome)}</div>}
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
                <div className="text-xs font-medium text-white/60">เงินประกันที่รับไว้</div>
                <div className="tabular text-base font-bold [overflow-wrap:anywhere] sm:text-xl">{baht(sum("deposit"))}</div>
                <div className="mt-0.5 text-xs text-white/50">ต้องคืน ไม่นับเป็นรายรับ</div>
              </div>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2 text-xs text-white/60">
              <span>เงินที่รับแต่ละเดือน</span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-brand" /> ค่าเช่า
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-white/30" /> เงินประกัน
                </span>
              </span>
            </div>
            <div
              className="grid h-28 gap-1 sm:h-36 sm:gap-1.5"
              style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
              role="img"
              aria-label="รายรับรายเดือน"
            >
              {monthly.map((m) => {
                const h = m.received > 0 ? Math.max(5, (m.received / maxRent) * 100) : 0;
                return (
                  <div key={m.month} className="flex min-w-0 flex-col items-center gap-1.5" title={`${thMonth(m.month)}: ${money(m.received)} บาท`}>
                    <div className="relative w-full flex-1">
                      {h ? (
                        <div
                          className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden rounded-t sm:inset-x-0.5"
                          style={{ height: `${h}%` }}
                        >
                          {/* บน = เงินประกัน (เทา) · ล่าง = ค่าเช่า (เหลือง) */}
                          <span className="bg-white/30" style={{ flexGrow: m.deposit }} />
                          <span className="bg-brand" style={{ flexGrow: m.rent }} />
                        </div>
                      ) : (
                        <div className="absolute inset-x-0 bottom-0 h-0.5 rounded bg-white/15 sm:inset-x-0.5" />
                      )}
                    </div>
                    <span className="text-xs text-white/60">{thMonth(m.month).split(" ")[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="ออกใบวางบิลทั้งปี" value={baht(sum("invoiced"))} icon={<FileText className="size-4" />}>
          {invoicedDeposit > 0 && `รวมเงินประกัน ${baht(invoicedDeposit)}`}
        </Stat>
        <Stat
          label="ค้างชำระตอนนี้"
          value={baht(outstandingTotal)}
          icon={<Hourglass className="size-4" />}
          tone={overdueTotal > 0 ? "bad" : undefined}
        >
          {overdueTotal > 0 ? <span className="font-semibold text-bad">เกินกำหนด {baht(overdueTotal)}</span> : "ไม่มียอดเกินกำหนด"}
        </Stat>
        <Stat
          label="ภาษีขาย (VAT) ทั้งปี"
          value={baht(sum("vat"))}
          icon={<ReceiptText className="size-4" />}
          className="max-lg:col-span-2"
        >
          จากใบวางบิลที่ออกในปีนี้
        </Stat>
      </div>

      {/* กำไร: รายรับ (ไม่รวมเงินประกัน) − รายจ่าย */}
      <Section icon={<Coins className="size-4" />} title={`กำไรปี ${be}`}>
        <div className="p-3 sm:p-4">
          <MoneySummary income={yearIncome} expense={yearExpense} />
          <p className="mt-2 px-1 text-xs text-muted">
            รายรับ = ค่าเช่าที่รับแล้ว{nav.mode === "both" ? " รวมเช่ารายวัน" : ""} ไม่รวมเงินประกันที่ต้องคืน · รายจ่าย = ที่บันทึกในหน้ารายจ่าย
          </p>
        </div>
        {expenseRes.missing ? (
          <p className="border-t border-line px-4 py-4 text-sm text-muted sm:px-5">ยังไม่มีตารางรายจ่าย กรุณารันไฟล์ 0027_expenses.sql ใน Supabase ก่อน</p>
        ) : (
          <>
          <MoneyList
            className="border-t border-line"
            empty={`ยังไม่มีรายรับหรือรายจ่ายในปี ${be}`}
            rows={profitTable.map((m) => ({ key: m.month, name: thMonth(m.month), income: m.income, expense: m.expense }))}
            total={{ income: yearIncome, expense: yearExpense }}
          />
          <div className="table-wrap mx-0 border-t border-line max-sm:hidden print:block!">
            <table className="table">
              <thead>
                <tr>
                  <th>เดือน</th>
                  <th className="text-right">รายรับ</th>
                  <th className="text-right">รายจ่าย</th>
                  <th className="text-right">กำไร</th>
                </tr>
              </thead>
              <tbody>
                {profitTable.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted">
                      ยังไม่มีรายรับหรือรายจ่ายในปี {be}
                    </td>
                  </tr>
                )}
                {profitTable.map((m) => (
                  <tr key={m.month}>
                    <td className="whitespace-nowrap">{thMonth(m.month)}</td>
                    <td className="tabular text-right">{money(m.income)}</td>
                    <td className="tabular text-right">{money(m.expense)}</td>
                    <td className={clsx("tabular text-right font-semibold", m.income - m.expense < 0 && "text-bad")}>{signed(m.income - m.expense)}</td>
                  </tr>
                ))}
                <tr className="bg-canvas font-bold">
                  <td>รวม</td>
                  <td className="tabular text-right">{money(yearIncome)}</td>
                  <td className="tabular text-right">{money(yearExpense)}</td>
                  <td className={clsx("tabular text-right", yearIncome - yearExpense < 0 && "text-bad")}>{signed(yearIncome - yearExpense)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          </>
        )}
      </Section>

      {/* รับชำระรายเดือน: ค่าเช่า (รายรับ) + เงินประกัน = รับชำระรวม · แยกตามวิธีรับเงิน */}
      <Section
        icon={<LayoutGrid className="size-4" />}
        title="รับชำระรายเดือน"
        action={<ExportLinks kind="payments" year={year} branch={branchId} />}
      >
        {/* มือถือ: เดือนละแถว (ยอดรวม + ค่าเช่า/เงินประกัน) ไม่ต้องเลื่อนตารางไปทางขวา */}
        <ul className="divide-y divide-line sm:hidden print:hidden">
          {tableMonths.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">ยังไม่มีการรับชำระในปี {be}</li>}
          {[...tableMonths, ...(tableMonths.length ? [null] : [])].map((m) => (
            <li key={m?.month ?? "total"} className={clsx("px-4 py-3", !m && "bg-canvas")}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold">{m ? thMonth(m.month) : "รวม"}</span>
                <span className="tabular font-bold">{money(m ? m.received : sum("received"))}</span>
              </div>
              <div className="tabular mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
                <span>ค่าเช่า {money(m ? m.rent : sum("rent"))}</span>
                <span>เงินประกัน {money(m ? m.deposit : sum("deposit"))}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="table-wrap mx-0 max-sm:hidden print:block!">
          <table className="table">
            <thead>
              <tr>
                <th>เดือน</th>
                <th className="text-right">ค่าเช่า (รายรับ)</th>
                <th className="text-right">เงินประกัน</th>
                <th className="text-right">รับชำระรวม</th>
                <th className="text-right max-md:hidden print-show">โอน/พร้อมเพย์</th>
                <th className="text-right max-md:hidden print-show">เงินสด</th>
                <th className="text-right max-md:hidden print-show">บัตรเครดิต</th>
                {showDepositCol && <th className="text-right max-md:hidden print-show">หักจากเงินประกัน</th>}
                <th className="text-right max-md:hidden print-show">ออกบิล</th>
              </tr>
            </thead>
            <tbody>
              {tableMonths.length === 0 && (
                <tr>
                  <td colSpan={showDepositCol ? 9 : 8} className="py-8 text-center text-muted">
                    ยังไม่มีการรับชำระในปี {be}
                  </td>
                </tr>
              )}
              {tableMonths.map((m) => (
                <tr key={m.month} className={clsx(m.received === 0 && m.invoiced === 0 && "text-muted/70")}>
                  <td className="whitespace-nowrap">{thMonth(m.month)}</td>
                  <td className="tabular text-right font-semibold">{money(m.rent)}</td>
                  <td className="tabular text-right">{money(m.deposit)}</td>
                  <td className="tabular text-right">{money(m.received)}</td>
                  <td className="tabular text-right text-muted max-md:hidden print-show">{money(m.transfer)}</td>
                  <td className="tabular text-right text-muted max-md:hidden print-show">{money(m.cash)}</td>
                  <td className="tabular text-right text-muted max-md:hidden print-show">{money(m.card)}</td>
                  {showDepositCol && <td className="tabular text-right text-muted max-md:hidden print-show">{money(m.fromDeposit)}</td>}
                  <td className="tabular text-right text-muted max-md:hidden print-show">{money(m.invoiced)}</td>
                </tr>
              ))}
              <tr className="bg-canvas font-bold">
                <td>รวม</td>
                <td className="tabular text-right">{money(sum("rent"))}</td>
                <td className="tabular text-right">{money(sum("deposit"))}</td>
                <td className="tabular text-right">{money(sum("received"))}</td>
                <td className="tabular text-right max-md:hidden print-show">{money(sum("transfer"))}</td>
                <td className="tabular text-right max-md:hidden print-show">{money(sum("cash"))}</td>
                <td className="tabular text-right max-md:hidden print-show">{money(sum("card"))}</td>
                {showDepositCol && <td className="tabular text-right max-md:hidden print-show">{money(sum("fromDeposit"))}</td>}
                <td className="tabular text-right max-md:hidden print-show">{money(sum("invoiced"))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {nav.mode === "both" && bookingIncome > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-xs text-muted sm:px-5">
            ตารางนี้นับเฉพาะเงินที่รับตามบิลรายเดือน · เช่ารายวัน ดูในส่วนกำไรด้านบน
          </p>
        )}
      </Section>

      <div className={clsx("mb-4 grid gap-4", !branchId && "lg:grid-cols-2")}>
        {/* ค้างชำระตามอายุหนี้ */}
        <Section
          icon={<Hourglass className="size-4" />}
          title="ยอดค้างชำระตามอายุหนี้"
          action={<ExportLinks kind="outstanding" branch={branchId} />}
          className="mb-0"
        >
          <ul className="divide-y divide-line">
            {aging.map((a, i) => (
              <li key={a.label} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className={clsx(
                    "size-2.5 shrink-0 rounded-full",
                    i === 0 ? "bg-ok" : a.amount > 0 ? "bg-bad" : "bg-line",
                  )}
                />
                <span className="min-w-0 flex-1 text-sm">{a.label}</span>
                <span className="tabular text-xs text-muted">{a.count} ใบ</span>
                <span className={clsx("tabular w-24 text-right text-sm font-semibold", i > 0 && a.amount > 0 && "text-bad")}>
                  {money(a.amount)}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {/* แยกตามสาขา: รายรับ รายจ่าย กำไร (ดูทุกสาขาอยู่เท่านั้น) */}
        {!branchId && <Section icon={<Building2 className="size-4" />} title={`กำไรแยกตามสาขา (ปี ${be})`} className="mb-0">
          <ul className="divide-y divide-line">
            {byBranch.map((b) => (
              <li key={b.id}>
                <Link href={`/branches/${b.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-canvas/60 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{b.name}</div>
                    <div className="tabular text-xs text-muted">
                      รายรับ {money(b.income)} · รายจ่าย {money(b.expense)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={clsx("tabular text-sm font-semibold", b.income - b.expense < 0 && "text-bad")}>
                      กำไร {signed(b.income - b.expense)}
                    </div>
                    <div className={clsx("tabular text-xs", b.outstanding > 0 ? "font-semibold text-bad" : "text-muted")}>
                      {b.outstanding > 0 ? `ค้าง ${baht(b.outstanding)}` : "ไม่มีค้าง"}
                    </div>
                  </div>
                  <ChevronRight className="no-print size-4 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>}
      </div>

      {/* แยกตามห้อง: เฉพาะห้องที่มีรายรับหรือรายจ่ายในปีนี้ · เลื่อนดูในกรอบ (พิมพ์ออกมาครบทุกแถว) */}
      <Section
        icon={<Wallet className="size-4" />}
        title={`รายรับ–รายจ่ายแยก${unitWord} (ปี ${be})`}
        action={<ExportLinks kind="profit" year={year} branch={branchId} />}
      >
        <div className="max-h-[26rem] overflow-y-auto sm:hidden print:hidden">
          {byBranch.every((b) => b.unitRows.length === 0 && b.shared === 0) && (
            <p className="px-4 py-8 text-center text-sm text-muted">ยังไม่มีรายรับหรือรายจ่ายในปี {be}</p>
          )}
          {byBranch
            .filter((b) => b.unitRows.length > 0 || b.shared > 0)
            .map((b) => (
              <div key={b.id}>
                {!branchId && <div className="sticky top-0 bg-canvas px-4 py-1.5 text-xs font-semibold text-ink-2">{b.name}</div>}
                <MoneyList
                  rows={[
                    ...b.unitRows.map((u) => ({ key: u.id, name: u.code, href: `/units/${u.id}`, income: u.income, expense: u.expense })),
                    ...(b.shared > 0 ? [{ key: "shared", name: "ค่าใช้จ่ายรวมสาขา", income: 0, expense: b.shared }] : []),
                  ]}
                />
              </div>
            ))}
        </div>
        <div className="table-wrap mx-0 max-h-[26rem] overflow-y-auto max-sm:hidden print:block! print:max-h-none print:overflow-visible">
          <table className="table">
            <thead className="sticky top-0 z-[1] bg-surface">
              <tr>
                <th>{unitWord}</th>
                <th className="text-right">รายรับ</th>
                <th className="text-right">รายจ่าย</th>
                <th className="text-right">กำไร</th>
              </tr>
            </thead>
            <tbody>
              {byBranch.every((b) => b.unitRows.length === 0 && b.shared === 0) && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted">
                    ยังไม่มีรายรับหรือรายจ่ายในปี {be}
                  </td>
                </tr>
              )}
              {byBranch
                .filter((b) => b.unitRows.length > 0 || b.shared > 0)
                .map((b) => (
                  <BranchRows key={b.id} branch={b} />
                ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ตามประเภทห้อง */}
      <Section
        icon={<Warehouse className="size-4" />}
        title="อัตราการเช่าตามประเภทห้อง (ตอนนี้)"
        action={<ExportLinks kind="units" branch={branchId} />}
      >
        <div className="border-b border-line px-4 py-3 text-sm sm:px-5">
          ค่าเช่าตามสัญญาตอนนี้ <b className="tabular">{baht(rentNow)}</b> / เดือน จากเต็มศักยภาพ{" "}
          <span className="tabular text-muted">{baht(potentialNow)}</span>{" "}
          <span className="tabular font-semibold">({potentialNow ? Math.round((rentNow / potentialNow) * 100) : 0}%)</span>
        </div>
        <ul className="divide-y divide-line">
          {types.map((t) => {
            const rate = t.total ? Math.round((t.occ / t.total) * 100) : 0;
            return (
              <li key={t.name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="tabular grid h-10 w-14 shrink-0 place-items-center rounded-xl bg-canvas text-sm font-bold">{rate}%</span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{t.name}</span>
                    <span className="tabular shrink-0 text-xs text-muted">
                      {t.occ}/{t.total} {t.noun}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${rate}%` }} />
                  </div>
                </div>
                <div className="w-28 shrink-0 text-right max-sm:hidden">
                  <div className="tabular text-sm font-semibold">{money(t.rent)}</div>
                  <div className="tabular text-xs text-muted">จาก {money(t.potential)}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* ส่งออก */}
      <span id="downloads" className="block scroll-mt-20" />
      <Section icon={<FileSpreadsheet className="size-4" />} title={`ดาวน์โหลดเอกสาร (PDF / Excel)${branchName ? ` · ${branchName}` : ""}`} className="no-print">
        <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
          <ExportTile
            kind="payments"
            branch={branchId}
            year={year}
            icon={<ReceiptText className="size-4" />}
            title={`ใบเสร็จ ปี ${be}`}
            desc="แยกค่าเช่า / เงินประกัน ทุกใบ"
          />
          <ExportTile
            kind="invoices"
            branch={branchId}
            year={year}
            icon={<FileText className="size-4" />}
            title={`ใบวางบิล ปี ${be}`}
            desc="ยอดบิล ภาษี และเงินประกันในบิล"
          />
          <ExportTile
            kind="expenses"
            branch={branchId}
            year={year}
            icon={<Wallet className="size-4" />}
            title={`รายจ่าย ปี ${be}`}
            desc="ทุกรายการ แยกสาขา ห้อง และหมวด"
          />
          <ExportTile
            kind="profit"
            branch={branchId}
            year={year}
            icon={<Coins className="size-4" />}
            title={`กำไรแยก${unitWord} ปี ${be}`}
            desc="รายรับ รายจ่าย กำไร ของแต่ละห้อง"
          />
          <ExportTile kind="outstanding" branch={branchId} icon={<Hourglass className="size-4" />} title="ยอดค้างชำระ" desc="ทุกบิลที่ยังไม่ได้รับเงิน" />
          <ExportTile kind="contracts" branch={branchId} icon={<FileText className="size-4" />} title="สัญญาเช่า" desc="ทุกสัญญา พร้อมเงินประกันคงเหลือ" />
          <ExportTile kind="tenants" icon={<Users className="size-4" />} title="ผู้เช่า" desc={branchId ? "รายชื่อทั้งกิจการ (ผู้เช่าไม่แยกสาขา)" : "รายชื่อและข้อมูลติดต่อ"} />
          <ExportTile kind="units" branch={branchId} icon={<Warehouse className="size-4" />} title="ห้องและที่จอด" desc="สถานะและราคาทุกห้อง" />
        </div>
      </Section>
    </div>
  );
}

/** จำนวนเงินมีเครื่องหมายลบ (ขาดทุน) */
function signed(n: number) {
  return `${n < 0 ? "−" : ""}${money(Math.abs(n))}`;
}

type MoneyRow = { key: string; name: string; href?: string; income: number; expense: number };

/** มือถือ: รายการละแถว ชื่อ + กำไร แล้วรายรับ/รายจ่ายอยู่บรรทัดล่าง (แทนตาราง 4 คอลัมน์ที่ต้องเลื่อนไปทางขวา) */
function MoneyList({ rows, total, empty, className }: { rows: MoneyRow[]; total?: { income: number; expense: number }; empty?: string; className?: string }) {
  const all: MoneyRow[] = [...rows, ...(total && rows.length ? [{ key: "total", name: "รวม", ...total }] : [])];
  return (
    <ul className={clsx("divide-y divide-line sm:hidden print:hidden", className)}>
      {!rows.length && empty && <li className="px-4 py-8 text-center text-sm text-muted">{empty}</li>}
      {all.map((r) => {
        const net = r.income - r.expense;
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold">{r.name}</span>
              <span className={clsx("tabular font-bold", net < 0 && "text-bad")}>
                <span className="mr-1.5 text-xs font-normal text-muted">กำไร</span>
                {signed(net)}
              </span>
            </span>
            <span className="tabular mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
              <span>รายรับ {money(r.income)}</span>
              <span>รายจ่าย {money(r.expense)}</span>
            </span>
          </>
        );
        return (
          <li key={r.key} className={clsx(r.key === "total" && "bg-canvas")}>
            {r.href ? (
              <Link href={r.href} className="block px-4 py-3 active:bg-canvas">
                {body}
              </Link>
            ) : (
              <div className="px-4 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** แถวของสาขาหนึ่งในตารางแยกห้อง: หัวสาขา → ห้อง → ค่าใช้จ่ายรวมของสาขา */
function BranchRows({
  branch,
}: {
  branch: { id: string; name: string; shared: number; unitRows: { id: string; code: string; type: string; income: number; expense: number }[] };
}) {
  return (
    <>
      <tr className="bg-canvas">
        <td colSpan={4} className="py-1.5 text-xs font-semibold text-ink-2">
          {branch.name}
        </td>
      </tr>
      {branch.unitRows.map((u) => (
        <tr key={u.id}>
          <td className="whitespace-nowrap">
            <Link href={`/units/${u.id}`} className="font-medium hover:underline">
              {u.code}
            </Link>
            <span className="ml-1.5 text-xs text-muted max-sm:hidden">{u.type}</span>
          </td>
          <td className="tabular text-right">{money(u.income)}</td>
          <td className="tabular text-right">{money(u.expense)}</td>
          <td className={clsx("tabular text-right font-semibold", u.income - u.expense < 0 && "text-bad")}>{signed(u.income - u.expense)}</td>
        </tr>
      ))}
      {branch.shared > 0 && (
        <tr>
          <td className="text-muted">ค่าใช้จ่ายรวมสาขา</td>
          <td className="tabular text-right text-muted">-</td>
          <td className="tabular text-right">{money(branch.shared)}</td>
          <td className="tabular text-right font-semibold text-bad">{signed(-branch.shared)}</td>
        </tr>
      )}
    </>
  );
}

function Stat({
  label,
  value,
  icon,
  tone,
  className,
  children,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: "bad";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Card className={clsx("p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted sm:text-sm">{label}</span>
        <span className={clsx("grid size-8 place-items-center rounded-lg", tone === "bad" ? "bg-bad-soft text-bad" : "bg-canvas text-ink-2")}>
          {icon}
        </span>
      </div>
      <div className="tabular mt-2 text-lg leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">{value}</div>
      {children && <div className="mt-0.5 text-xs text-muted">{children}</div>}
    </Card>
  );
}

function Section({
  icon,
  title,
  action,
  className,
  children,
}: {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={clsx("mb-4 overflow-hidden", className)}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-brand">{icon}</span>
        {/* ชื่อขึ้นได้หลายบรรทัด ไม่ถูกปุ่ม PDF/CSV เบียดจนเหลือ "ยอดค้างชำระ…" บนมือถือ */}
        <h2 className="min-w-0 flex-1 leading-snug font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** ลิงก์เอกสาร: PDF = หน้าเอกสาร A4 (เปิดหน้าต่างบันทึก PDF ให้ทันที) · CSV = ไฟล์เปิดด้วย Excel */
function exportHrefs(kind: string, year?: number, branch?: string | null) {
  const q = new URLSearchParams({ ...(year ? { year: String(year) } : {}), ...(branch ? { branch } : {}) }).toString();
  return { pdf: `/print/report/${kind}${q ? `?${q}` : ""}`, csv: `/api/export/${kind}${q ? `?${q}` : ""}` };
}

function ExportLinks({ kind, year, branch, full }: { kind: string; year?: number; branch?: string | null; full?: boolean }) {
  const h = exportHrefs(kind, year, branch);
  const btn = clsx("btn btn-outline btn-sm", full && "w-full");
  return (
    <div className={clsx("no-print shrink-0 gap-1.5", full ? "mt-2.5 grid grid-cols-2" : "flex")}>
      <Link href={h.pdf} className={btn} prefetch={false}>
        <FileDown className="size-3.5" /> PDF
      </Link>
      <Link href={h.csv} className={btn} prefetch={false}>
        <Download className="size-3.5" /> {full ? "Excel (CSV)" : "CSV"}
      </Link>
    </div>
  );
}

function ExportTile({ kind, year, branch, icon, title, desc }: { kind: string; year?: number; branch?: string | null; icon: ReactNode; title: string; desc: string }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-ink-2">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug font-semibold">{title}</span>
          <span className="block text-xs text-muted">{desc}</span>
        </span>
      </div>
      <ExportLinks kind={kind} year={year} branch={branch} full />
    </div>
  );
}
