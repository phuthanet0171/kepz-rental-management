import clsx from "clsx";
import { Building2, CalendarDays, ChevronRight, Download, FileDown, Hourglass, LayoutGrid, ReceiptText, Warehouse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getBranchScope, pageBranch } from "@/lib/branch-scope";
import { fetchAll, getBranches, getMonthlyTypeCodes } from "@/lib/data";
import { getExpenses, getIncomeRows, sumBy } from "@/lib/expenses-server";
import { money, thDate, thMonth, thMonthLong, todayTH } from "@/lib/format";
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
import { FoldRow } from "@/components/ui/fold-row";
import { DownloadButton, ShowMore, YearButton, type ReportDoc } from "./fold";
import { ProfitCard } from "./profit-card";
import { signed } from "./signed";

export const metadata: Metadata = { title: "รายงานประจำปี" };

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
  /** ลิงก์เปลี่ยนปี: ยังดูสาขาเดิม (สาขาเปลี่ยนที่ตัวเลือกด้านบนของแอป) */
  const yearHref = (y: number) => {
    const u = new URLSearchParams();
    if (y !== currentYear) u.set("year", String(y));
    if (branchId !== scope.id) u.set("branch", branchId ?? "all");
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

  // นับเฉพาะที่เช่ารายเดือน: ของรายวันไม่มีสัญญา (สถานะเป็นว่างเสมอ) และราคาเป็นต่อวัน เอามารวมเป็นต่อเดือนไม่ได้
  const monthlyTypes = await getMonthlyTypeCodes();
  const typeMap = new Map<string, { name: string; sort: number; total: number; occ: number; rent: number; potential: number }>();
  for (const u of units) {
    if (monthlyTypes && !monthlyTypes.has(u.unit_type_code)) continue;
    const t = typeMap.get(u.unit_type_code) ?? {
      name: u.unit_type_name,
      sort: u.type_sort,
      total: 0,
      occ: 0,
      rent: 0,
      potential: 0,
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
  const be = year + 543;
  // เช่ารายวัน (การจอง + ค่าที่รายวัน) ไม่ผ่านบิลรายเดือน จึงแยกบรรทัดในเรื่อง "เงินที่รับ"
  const bookingIncome = Math.max(0, yearIncome - sum("rent"));
  const showDepositCol = sum("fromDeposit") > 0;
  const lastProfit = profitTable.at(-1);
  const thisMonth = year === currentYear && lastProfit?.month === months.at(-1) ? lastProfit : null;
  const multi = allBranches.length > 1;
  // ห้องที่กำไรมากอยู่บน · ค่าใช้จ่ายรวมของสาขาติดลบจึงอยู่ท้าย
  const unitCount = byBranch.reduce((a, b) => a + b.unitRows.length, 0);
  const unitMoney: MoneyRow[] = byBranch
    .flatMap((b) => [
      ...b.unitRows.map((u) => ({
        key: u.id,
        name: u.code,
        sub: !branchId && multi ? `${u.type} · ${b.name}` : u.type,
        href: `/units/${u.id}`,
        income: u.income,
        expense: u.expense,
      })),
      ...(b.shared > 0 ? [{ key: `shared-${b.id}`, name: "ค่าใช้จ่ายรวมสาขา", sub: !branchId && multi ? b.name : undefined, income: 0, expense: b.shared }] : []),
    ])
    .sort((x, y) => y.income - y.expense - (x.income - x.expense));
  const best = unitMoney[0]?.href && unitMoney[0].income > unitMoney[0].expense ? unitMoney[0] : null;
  const occ = types.reduce((a, t) => a + t.occ, 0);
  const total = types.reduce((a, t) => a + t.total, 0);
  const methods = (
    [
      ["โอน / พร้อมเพย์", sum("transfer")],
      ["เงินสด", sum("cash")],
      ["บัตรเครดิต", sum("card")],
      ["หักจากเงินประกัน", sum("fromDeposit")],
    ] as const
  ).filter(([, n]) => n > 0);
  const doc = (title: string, kind: string, o: { year?: boolean; branch?: boolean } = {}): ReportDoc => ({
    title,
    ...exportHrefs(kind, o.year ? year : undefined, o.branch === false ? null : branchId),
  });
  const docs = [
    doc(`ใบเสร็จ ปี ${be}`, "payments", { year: true }),
    doc(`ใบวางบิล ปี ${be}`, "invoices", { year: true }),
    doc(`รายจ่าย ปี ${be}`, "expenses", { year: true }),
    doc(`กำไรแยก${unitWord} ปี ${be}`, "profit", { year: true }),
    doc("ยอดค้างชำระ", "outstanding"),
    doc("สัญญาเช่า", "contracts"),
    doc(multi ? "ผู้เช่า (ทุกสาขา)" : "ผู้เช่า", "tenants", { branch: false }),
    doc("ห้องและที่จอด", "units"),
  ];

  return (
    <div className="print-report">
      <PageHeader
        inlineActions
        title="รายงานประจำปี"
        // ปกติดูสาขาเดียวกับที่เลือกไว้ด้านบน บอกเฉพาะตอนลิงก์พามาดูสาขาอื่น
        subtitle={branchId !== scope.id ? `ตัวเลขของ${branchName ?? "ทุกสาขารวมกัน"}` : undefined}
        actions={
          <>
            <YearButton year={year} years={years.map((y) => ({ year: y, href: yearHref(y) }))} />
            <DownloadButton docs={docs} description={`เปิดเป็น PDF หรือไฟล์ Excel (CSV)${branchName ? ` · ${branchName}` : ""}`} />
          </>
        }
      />
      <p className="mb-4 hidden text-sm text-muted print:block">
        {branchName ? `${branchName} · ` : ""}ปี {be} · พิมพ์เมื่อ {thDate(today)}
      </p>

      {/* กำไร = รายรับ (ไม่รวมเงินประกันที่ต้องคืน) − รายจ่าย · key: เปลี่ยนปีแล้วเลิกเลือกเดือนเดิม */}
      <ProfitCard key={year} year={year} months={profitMonths} />
      {expenseRes.missing && (
        <p className="no-print mb-3.5 rounded-xl bg-brand-soft px-4 py-3 text-sm">ยังไม่มีตารางรายจ่าย กรุณารันไฟล์ 0027_expenses.sql ใน Supabase ก่อน</p>
      )}

      <Card className="print-flow divide-y divide-line overflow-hidden">
        <FoldRow
          icon={<CalendarDays />}
          title="รายเดือน"
          sub={thisMonth ? (thisMonth.income < thisMonth.expense ? "เดือนนี้ขาดทุน" : "เดือนนี้เหลือ") : undefined}
          value={thisMonth ? signed(thisMonth.income - thisMonth.expense) : `${profitTable.length} เดือน`}
        >
          <MoneyRows
            first="เดือน"
            empty={`ยังไม่มีรายรับหรือรายจ่ายในปี ${be}`}
            rows={[...profitTable].reverse().map((m) => ({ key: m.month, name: thMonthLong(m.month), income: m.income, expense: m.expense }))}
            total
          />
        </FoldRow>

        <FoldRow
          icon={<Hourglass />}
          title="ค้างชำระ"
          sub={overdueTotal > 0 ? `เกินกำหนด ${money(overdueTotal)}` : "ไม่มียอดเกินกำหนด"}
          bad={overdueTotal > 0}
          value={money(outstandingTotal)}
        >
          <ul className="divide-y divide-line">
            {aging.map((a, i) => (
              <Line key={a.label} label={a.label} sub={a.count > 0 ? `${a.count} ใบ` : undefined} value={money(a.amount)} bad={i > 0 && a.amount > 0} />
            ))}
          </ul>
          {/* หน้าการเงินใช้สาขาที่เลือกด้านบน: แสดงปุ่มเฉพาะตอนดูสาขาเดียวกัน */}
          {outstandingTotal > 0 && branchId === scope.id && (
            <Link href="/invoices?tab=unpaid" className="btn btn-brand no-print mt-3 w-full sm:w-auto">
              ดูบิลที่ค้าง
            </Link>
          )}
          <ExportLinks kind="outstanding" branch={branchId} />
        </FoldRow>

        {!branchId && multi && (
          <FoldRow icon={<Building2 />} title="กำไรแยกสาขา" value={`${byBranch.length} สาขา`}>
            <MoneyRows
              first="สาขา"
              rows={[...byBranch]
                .sort((x, y) => y.income - y.expense - (x.income - x.expense))
                .map((b) => ({
                  key: b.id,
                  name: b.name,
                  sub: b.outstanding > 0 ? `ค้างชำระ ${money(b.outstanding)}` : undefined,
                  bad: true,
                  href: `/branches/${b.id}`,
                  income: b.income,
                  expense: b.expense,
                }))}
            />
          </FoldRow>
        )}

        <FoldRow icon={<LayoutGrid />} title={`กำไรแยก${unitWord}`} sub={best ? `มากสุด ${best.name}` : undefined} value={`${unitCount} ${unitWord}`}>
          <MoneyRows first={unitWord} empty={`ยังไม่มีรายรับหรือรายจ่ายในปี ${be}`} rows={unitMoney.slice(0, UNIT_ROWS)} />
          {unitMoney.length > UNIT_ROWS && (
            <ShowMore label={`ดูทั้งหมด ${unitMoney.length} รายการ`}>
              <MoneyRows rows={unitMoney.slice(UNIT_ROWS)} />
            </ShowMore>
          )}
          <ExportLinks kind="profit" year={year} branch={branchId} />
        </FoldRow>

        {total > 0 && <FoldRow icon={<Warehouse />} title="มีคนเช่ารายเดือน" sub={`ค่าเช่า ${money(rentNow)}/เดือน`} value={`${occ} จาก ${total}`}>
          <ul className="divide-y divide-line">
            {types.map((t) => (
              <li key={t.name} className="flex items-center gap-3 py-2.5">
                <span className="tabular grid h-10 w-14 shrink-0 place-items-center rounded-xl bg-canvas text-sm font-bold">
                  {t.total ? Math.round((t.occ / t.total) * 100) : 0}%
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-medium">{t.name}</span>
                  <span className="tabular block text-[13px] text-muted">
                    ค่าเช่า {money(t.rent)} จาก {money(t.potential)}
                  </span>
                </span>
                <span className="tabular shrink-0 text-sm font-semibold">
                  {t.occ} จาก {t.total}
                </span>
              </li>
            ))}
            <Line label="ราคาเต็มทุกที่รวมกัน" value={`${money(potentialNow)}/เดือน`} strong />
          </ul>
          <ExportLinks kind="units" branch={branchId} />
        </FoldRow>}

        <FoldRow icon={<ReceiptText />} title="เงินที่รับและภาษี" sub={sum("deposit") > 0 ? `เงินประกันที่ต้องคืน ${money(sum("deposit"))}` : undefined} value={money(sum("received") + bookingIncome)}>
          <ul className="divide-y divide-line">
            <Line label="ค่าเช่าและค่าอื่นในบิล" value={money(sum("rent"))} />
            {bookingIncome > 0 && <Line label="เช่ารายวัน" value={money(bookingIncome)} />}
            <Line label="เงินประกัน" sub="ต้องคืนผู้เช่า ไม่นับเป็นรายรับ" value={money(sum("deposit"))} />
            <Line label="รวมเงินที่รับ" value={money(sum("received") + bookingIncome)} strong />
          </ul>
          {methods.length > 0 && (
            <>
              <Sub>รับตามบิลทางไหน</Sub>
              <ul className="divide-y divide-line">
                {methods.map(([label, n]) => (
                  <Line key={label} label={label} value={money(n)} />
                ))}
              </ul>
            </>
          )}
          {tableMonths.length > 0 && (
            <>
              <Sub>รับตามบิลแต่ละเดือน</Sub>
              {/* มือถือ: เดือนละแถว · จอกว้างและตอนพิมพ์: ตารางแยกวิธีรับเงิน */}
              <ul className="divide-y divide-line sm:hidden print:hidden">
                {[...tableMonths].reverse().map((m) => (
                  <Line key={m.month} label={thMonthLong(m.month)} sub={m.deposit > 0 ? `มีเงินประกัน ${money(m.deposit)}` : undefined} value={money(m.received)} />
                ))}
              </ul>
              <div className="table-wrap mx-0 max-sm:hidden print:block!">
                <table className="table">
                  <thead>
                    <tr>
                      <th>เดือน</th>
                      <th className="text-right">ค่าเช่า</th>
                      <th className="text-right">เงินประกัน</th>
                      <th className="text-right">รวม</th>
                      <th className="text-right max-lg:hidden print-show">โอน/พร้อมเพย์</th>
                      <th className="text-right max-lg:hidden print-show">เงินสด</th>
                      <th className="text-right max-lg:hidden print-show">บัตรเครดิต</th>
                      {showDepositCol && <th className="text-right max-lg:hidden print-show">หักจากเงินประกัน</th>}
                      <th className="text-right max-lg:hidden print-show">ออกบิล</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...tableMonths].reverse().map((m) => (
                      <tr key={m.month}>
                        <td className="whitespace-nowrap">{thMonth(m.month)}</td>
                        <td className="tabular text-right">{money(m.rent)}</td>
                        <td className="tabular text-right">{money(m.deposit)}</td>
                        <td className="tabular text-right font-semibold">{money(m.received)}</td>
                        <td className="tabular text-right text-muted max-lg:hidden print-show">{money(m.transfer)}</td>
                        <td className="tabular text-right text-muted max-lg:hidden print-show">{money(m.cash)}</td>
                        <td className="tabular text-right text-muted max-lg:hidden print-show">{money(m.card)}</td>
                        {showDepositCol && <td className="tabular text-right text-muted max-lg:hidden print-show">{money(m.fromDeposit)}</td>}
                        <td className="tabular text-right text-muted max-lg:hidden print-show">{money(m.invoiced)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <ExportLinks kind="payments" year={year} branch={branchId} />
          <Sub>บิลที่ออกทั้งปี</Sub>
          <ul className="divide-y divide-line">
            <Line label="ออกใบวางบิล" sub={invoicedDeposit > 0 ? `รวมเงินประกัน ${money(invoicedDeposit)}` : undefined} value={money(sum("invoiced"))} />
            <Line label="ภาษีขาย (VAT)" value={money(sum("vat"))} />
          </ul>
          <ExportLinks kind="invoices" year={year} branch={branchId} />
        </FoldRow>
      </Card>
    </div>
  );
}

/** กำไรแยกห้อง: แสดงกี่แถวก่อนกด "ดูทั้งหมด" */
const UNIT_ROWS = 8;

type MoneyRow = { key: string; name: string; sub?: string; /** sub เป็นสีแดง */ bad?: boolean; href?: string; income: number; expense: number };

/** ชื่อ + กำไร · มือถือ: รายรับ/รายจ่ายอยู่บรรทัดล่าง · จอกว้างและตอนพิมพ์: 4 คอลัมน์ */
function MoneyRows({ rows, first, total, empty }: { rows: MoneyRow[]; /** หัวคอลัมน์แรก (จอกว้าง) */ first?: string; /** แถวรวมท้ายรายการ */ total?: boolean; empty?: string }) {
  if (!rows.length) return empty ? <p className="py-6 text-center text-sm text-muted">{empty}</p> : null;
  const grid = "sm:grid sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] sm:items-center sm:gap-3 print:grid print:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]";
  const sum = (k: "income" | "expense") => rows.reduce((a, r) => a + r[k], 0);
  const all: MoneyRow[] = total ? [...rows, { key: "total", name: "รวม", income: sum("income"), expense: sum("expense") }] : rows;
  return (
    <>
      {first && (
        <div aria-hidden className={clsx(grid, "hidden border-b border-line py-2 text-xs font-medium text-muted *:nth-[n+2]:text-right", rows.some((r) => r.href) && "pr-7 print:pr-0")}>
          <span>{first}</span>
          <span>รายรับ</span>
          <span>รายจ่าย</span>
          <span>กำไร</span>
        </div>
      )}
      <ul className="divide-y divide-line">
        {all.map((r) => {
          const net = r.income - r.expense;
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className={clsx(grid, "block")}>
                  <span className="flex items-baseline justify-between gap-3 sm:contents print:contents">
                    <span className="min-w-0">
                      <span className={clsx("block leading-snug", r.key === "total" ? "font-bold" : "font-medium")}>{r.name}</span>
                      {r.sub && <span className={clsx("tabular block text-[13px]", r.bad ? "text-bad" : "text-muted")}>{r.sub}</span>}
                    </span>
                    <span className={clsx("tabular shrink-0 font-semibold sm:order-last sm:text-right print:order-last print:text-right", net < 0 && "text-bad")}>{signed(net)}</span>
                  </span>
                  <span className="tabular flex flex-wrap gap-x-1.5 text-[13px] text-muted sm:contents sm:text-sm print:contents">
                    <span className="sm:text-right print:text-right">
                      <span className="sm:sr-only print:sr-only">รับ </span>
                      {money(r.income)}
                    </span>
                    <span aria-hidden className="sm:hidden print:hidden">
                      ·
                    </span>
                    <span className="sm:text-right print:text-right">
                      <span className="sm:sr-only print:sr-only">จ่าย </span>
                      {money(r.expense)}
                    </span>
                  </span>
                </span>
              </span>
              {r.href && <ChevronRight className="no-print size-4 shrink-0 text-muted" aria-hidden />}
            </>
          );
          return (
            <li key={r.key} className={clsx(r.key === "total" && "border-t-2 border-t-ink!")}>
              {r.href ? (
                <Link href={r.href} className="flex items-center gap-3 py-2.5 transition hover:bg-canvas/60">
                  {body}
                </Link>
              ) : (
                <div className="flex items-center gap-3 py-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** บรรทัดชื่อ + จำนวนเงินในเรื่องที่กางออก */
function Line({ label, sub, value, bad, strong }: { label: string; sub?: string; value: string; bad?: boolean; strong?: boolean }) {
  return (
    <li className="flex min-h-12 items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className={clsx("block leading-snug", strong && "font-bold")}>{label}</span>
        {sub && <span className="tabular block text-[13px] text-muted">{sub}</span>}
      </span>
      <span className={clsx("tabular shrink-0", strong ? "font-bold" : "font-semibold", bad && "text-bad")}>{value}</span>
    </li>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-1 text-sm font-semibold text-muted">{children}</h3>;
}

/** ลิงก์เอกสาร: PDF = หน้าเอกสาร A4 (เปิดหน้าต่างบันทึก PDF ให้ทันที) · CSV = ไฟล์เปิดด้วย Excel */
function exportHrefs(kind: string, year?: number, branch?: string | null) {
  const q = new URLSearchParams({ ...(year ? { year: String(year) } : {}), ...(branch ? { branch } : {}) }).toString();
  return { pdf: `/print/report/${kind}${q ? `?${q}` : ""}`, csv: `/api/export/${kind}${q ? `?${q}` : ""}` };
}

function ExportLinks({ kind, year, branch }: { kind: string; year?: number; branch?: string | null }) {
  const h = exportHrefs(kind, year, branch);
  return (
    <div className="no-print mt-3 grid grid-cols-2 gap-2 sm:flex sm:*:min-w-32">
      <Link href={h.pdf} className="btn btn-outline" prefetch={false}>
        <FileDown className="size-4" aria-hidden /> PDF
      </Link>
      {/* ไฟล์ดาวน์โหลด ไม่ใช่หน้าเว็บ */}
      <a href={h.csv} className="btn btn-outline">
        <Download className="size-4" aria-hidden /> Excel
      </a>
    </div>
  );
}
