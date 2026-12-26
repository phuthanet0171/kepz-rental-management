import clsx from "clsx";
import { ChevronDown, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Chips, MoneyPath, SearchBox, StepArrow } from "@/components/money-path";
import { Badge, EmptyState } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import type { BookingStatus } from "@/lib/bookings";
import { getBranchScope, pageBranchInfo } from "@/lib/branch-scope";
import { getDailyFees } from "@/lib/daily-fees";
import { fetchAll, getBranches } from "@/lib/data";
import { isMonth, shiftMonth } from "@/lib/expenses";
import { bookingIncome, getMonthIncome } from "@/lib/expenses-server";
import { PAYMENT_METHOD_LABEL, addMonths, bahtTrim, dateOfTH, shortMonth, thDate, todayTH } from "@/lib/format";
import { getMoneyPath } from "@/lib/money-path-server";
import { createClient } from "@/lib/supabase/server";
import type { Payment, PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "ใบเสร็จ" };

/** คำสั้นสำหรับปุ่มกรองและแถว */
const METHOD: Record<PaymentMethod, string> = { ...PAYMENT_METHOD_LABEL, transfer: "โอน", credit_card: "บัตร" };

type Row = Payment & {
  invoices: { invoice_no: string; contracts: { units: { code: string; branch_id: string }; tenants: { full_name: string } } };
};
type BookingRow = {
  id: string;
  booking_no: string;
  unit_code: string;
  tenant_name: string;
  branch_id: string;
  start_at: string;
  status: BookingStatus;
  received_amount: number;
  extra_received: number;
  refund_amount: number;
  deposit_amount: number;
};

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  await requireOwner();
  const sp = await searchParams;
  const thisMonth = todayTH().slice(0, 7);
  const month = isMonth(sp.month) ? sp.month : thisMonth;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const { branch } = await pageBranchInfo(sp.branch);
  const method = typeof sp.method === "string" && sp.method in PAYMENT_METHOD_LABEL ? (sp.method as PaymentMethod) : null;
  const next = addMonths(`${month}-01`, 1).slice(0, 7);
  const startTs = new Date(`${month}-01T00:00:00+07:00`).toISOString();
  const endTs = new Date(`${next}-01T00:00:00+07:00`).toISOString();

  const supabase = await createClient();
  const [rows, bookingRes, incomeRows, branches, ledgerRes, dailyRes, scope, path] = await Promise.all([
    fetchAll<Row>((from, to) =>
      supabase
        .from("payments")
        .select("*, invoices!inner(invoice_no, contracts!inner(units!inner(code, branch_id), tenants!inner(full_name)))")
        .gte("paid_on", `${month}-01`)
        .lt("paid_on", `${next}-01`)
        .order("paid_on", { ascending: false })
        .order("receipt_no", { ascending: false })
        .range(from, to),
    ),
    // เงินจากการจองเช่ารายวัน (ไม่มีใบเสร็จ) นับเข้าเดือนที่เริ่มเช่า เหมือนหน้าภาพรวมและรายงาน · ยังไม่ได้รัน 0020 = ไม่มี
    fetchAll<BookingRow>((from, to) =>
      supabase
        .from("v_bookings")
        .select("id, booking_no, unit_code, tenant_name, branch_id, start_at, status, received_amount, extra_received, refund_amount, deposit_amount")
        .gte("start_at", startTs)
        .lt("start_at", endTs)
        .order("start_at", { ascending: false })
        .range(from, to),
    ).catch(() => [] as BookingRow[]),
    getMonthIncome(month),
    getBranches({ activeOnly: true }),
    // เงินจากการจองที่รับ/คืนจริงในเดือนนี้ แยกวิธี (ตาราง booking_payments จาก 0030 · ยังไม่ได้รัน = ไม่มี)
    supabase
      .from("booking_payments")
      .select("kind, amount, method, bookings!inner(units!inner(branch_id))")
      .gte("paid_on", `${month}-01`)
      .lt("paid_on", `${next}-01`)
      .limit(5000),
    // ค่าเช่ารายวันของสถานที่ (0032 · ยังไม่ได้รัน = ไม่มี) รวมใบที่ยกเลิก (แสดงขีดฆ่า)
    getDailyFees({ from: `${month}-01`, to: `${next}-01`, branch, withVoid: true }),
    getBranchScope(),
    getMoneyPath({ branch, owner: true, month }),
  ]);
  const ledger = (ledgerRes.error ? [] : (ledgerRes.data ?? [])) as unknown as {
    kind: "receive" | "extra" | "refund";
    amount: number;
    method: PaymentMethod;
    bookings: { units: { branch_id: string } };
  }[];

  // ---- รายได้เดือนนี้ (สูตรเดียวกับหน้าภาพรวม/รายงาน) แยกเป็นใบเสร็จ หักเงินประกัน และเงินจากการจอง ----
  const inBranch = (id: string) => !branch || id === branch;
  const income = incomeRows.filter((r) => inBranch(r.branch_id));
  const incomeTotal = income.reduce((a, r) => a + r.amount, 0);
  const bookingTotal = income.filter((r) => r.source === "booking").reduce((a, r) => a + r.amount, 0);
  const dailyTotal = income.filter((r) => r.source === "daily").reduce((a, r) => a + r.amount, 0);
  const receiptAll = rows.filter((r) => !r.is_void && inBranch(r.invoices.contracts.units.branch_id)).reduce((a, r) => a + Number(r.amount), 0);
  const depositPart = Math.max(0, receiptAll - (incomeTotal - bookingTotal - dailyTotal));

  // ---- ตัวกรอง: สาขา วิธีชำระ คำค้น ----
  const needle = q.toLowerCase();
  const hit = (...texts: string[]) => !needle || texts.some((t) => t.toLowerCase().includes(needle));
  const ofMethod = (m: PaymentMethod) => !method || m === method;
  const receipts = rows.filter(
    (r) => inBranch(r.invoices.contracts.units.branch_id) && hit(r.receipt_no ?? "", r.invoices.invoice_no, r.invoices.contracts.units.code, r.invoices.contracts.tenants.full_name),
  );
  const fees = dailyRes.rows.filter((d) => hit(d.receipt_no, d.payer_name));
  const bookings = bookingRes
    .filter((k) => inBranch(k.branch_id) && hit(k.booking_no, k.unit_code, k.tenant_name))
    .map((k) => ({ ...k, income: bookingIncome(k) }))
    .filter((k) => k.income > 0);
  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((a, x) => a + f(x), 0);
  const live = <T extends { is_void: boolean; amount: number }>(list: T[]) => sum(list, (x) => (x.is_void ? 0 : Number(x.amount)));
  // โอน เงินสด บัตร แสดงเสมอ · หักจากเงินประกัน (ตอนย้ายออก) แสดงเฉพาะเดือนที่มี
  const methods = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[])
    .map((k) => ({ key: k, sum: live(receipts.filter((r) => r.method === k)) + live(fees.filter((d) => d.method === k)) }))
    .filter((m) => m.key !== "deposit" || m.sum > 0 || method === "deposit");
  // เงินจากการจองด้วยวิธีที่กรองอยู่ (รับ − คืน) ตามวันที่รับจริง: รายการการจองไม่แยกวิธี จึงบอกเป็นยอดรวมท้ายรายการ
  const bookingByMethod = method
    ? sum(
        ledger.filter((m) => m.method === method && inBranch(m.bookings.units.branch_id)),
        (m) => (m.kind === "refund" ? -1 : 1) * Number(m.amount),
      )
    : 0;

  // ---- รวมทุกอย่างที่รับ แยกตามวัน วันล่าสุดก่อน ----
  type Day = { on: string; receipts: Row[]; fees: typeof fees; bookings: typeof bookings };
  const days = new Map<string, Day>();
  const day = (on: string) => {
    const d = days.get(on) ?? { on, receipts: [], fees: [], bookings: [] };
    days.set(on, d);
    return d;
  };
  for (const r of receipts) if (ofMethod(r.method)) day(r.paid_on).receipts.push(r);
  for (const f of fees) if (ofMethod(f.method)) day(f.fee_date).fees.push(f);
  if (!method) for (const k of bookings) day(dateOfTH(k.start_at)).bookings.push(k);
  const list = [...days.values()].sort((a, b) => b.on.localeCompare(a.on));
  const dayTotal = (d: Day) => live(d.receipts) + live(d.fees) + sum(d.bookings, (k) => k.income);
  const total = sum(list, dayTotal);

  const href = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ month: month === thisMonth ? null : month, q: q || null, branch: scope.id === branch ? null : branch, method, ...p })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/payments?${s}` : "/payments";
  };
  const filtered = !!(q || method);
  const oldest = addMonths(`${thisMonth}-01`, -23).slice(0, 7);

  return (
    <div className="overview">
      <header className="mb-3 flex items-center justify-between gap-2 lg:mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">การเงิน</h1>
        <div className="flex items-center gap-1 sm:gap-2">
          <StepArrow dir="prev" href={month > oldest ? href({ month: shiftMonth(month, -1) }) : null} label="เดือนก่อน" />
          <b className="min-w-18 text-center whitespace-nowrap">{shortMonth(month)}</b>
          <StepArrow dir="next" href={month < thisMonth ? href({ month: shiftMonth(month, 1) }) : null} label="เดือนถัดไป" />
        </div>
      </header>

      {/* เลือกสาขาด้านบนแล้ว = แสดงเฉพาะสาขานั้น ไม่ต้องมีปุ่มสาขา */}
      {branches.length > 1 && !scope.id && (
        <nav className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" aria-label="เลือกสาขา">
          {[{ id: null as string | null, name: "ทุกสาขา" }, ...branches].map((b) => (
            <Link
              key={b.id ?? "all"}
              href={href({ branch: b.id })}
              aria-current={branch === b.id ? "true" : undefined}
              className={clsx(
                "inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
                branch === b.id ? "bg-ink text-white" : "bg-surface hover:bg-line/60",
              )}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      <MoneyPath active="got" {...path} branch={scope.id === branch ? null : branch} />

      <section className="card overflow-clip p-4 lg:p-5" aria-label="รับแล้ว">
        {path.due && (
          <div className="page-actions">
            <Link href={`/invoices?tab=all${month === thisMonth ? "" : `&month=${month}`}${scope.id === branch ? "" : `&branch=${branch}`}`} className="btn btn-outline">
              ใบวางบิลทั้งเดือน
            </Link>
          </div>
        )}
        <div className="mb-1 grid gap-2.5">
          <SearchBox
            action="/payments"
            q={q}
            placeholder="ค้นหาชื่อ ห้อง หรือเลขใบเสร็จ"
            keep={{ month: month === thisMonth ? null : month, branch: scope.id === branch ? null : branch, method }}
          />
          <Chips
            label="กรองวิธีรับเงิน"
            items={[
              { href: href({ method: null }), label: "ทั้งหมด", active: !method },
              ...methods.map((m) => ({ href: href({ method: m.key }), label: METHOD[m.key], n: m.sum ? bahtTrim(m.sum) : undefined, active: method === m.key })),
            ]}
          />
        </div>

        {list.length === 0 ? (
          <EmptyState
            scene={filtered ? "find" : "calendar"}
            title={filtered ? "ไม่พบใบเสร็จที่ตรงกับตัวกรอง" : "ยังไม่ได้รับเงินในเดือนนี้"}
            description={filtered ? undefined : "พอกด “รับเงิน” จากบิลหรือการจอง Kepz ออกใบเสร็จให้เอง แล้วจะขึ้นที่นี่"}
          />
        ) : (
          list.map((d) => (
            <section key={d.on} className="got-day">
              <h2 className="flex items-baseline justify-between gap-3 text-sm">
                <b>{thDate(d.on)}</b>
                {d.receipts.length + d.bookings.length + Math.min(1, d.fees.length) > 1 && <span className="tabular text-muted">รวม {bahtTrim(dayTotal(d))}</span>}
              </h2>
              <ul>
                {d.receipts.map((r) => (
                  <li key={r.id} className="flex items-center">
                    {/* แตะแถว = เปิดใบเสร็จ (พิมพ์/บันทึกรูป/ส่งต่อได้ในหน้านั้น) */}
                    <Link href={`/print/receipt/${r.id}`} className="got-row">
                      <span className="min-w-0 flex-1">
                        <span className={clsx("line-clamp-2 [overflow-wrap:anywhere]", r.is_void && "text-muted line-through")}>
                          <b>{r.invoices.contracts.units.code}</b> {r.invoices.contracts.tenants.full_name}
                        </span>
                        <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
                          {METHOD[r.method]} · {r.receipt_no}
                          {r.is_void && <Badge tone="bad">ยกเลิก</Badge>}
                        </span>
                      </span>
                      <span className={clsx("tabular shrink-0 font-bold", r.is_void && "text-muted line-through")}>{bahtTrim(r.amount)}</span>
                    </Link>
                    <Link
                      href={`/invoices/${r.invoice_id}`}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink"
                      aria-label={`ดูใบวางบิล ${r.invoices.invoice_no}`}
                      title={`ใบวางบิล ${r.invoices.invoice_no}`}
                    >
                      <FileText className="size-4.5" />
                    </Link>
                  </li>
                ))}
                {/* การจองเช่าของรายวัน นับเข้าวันที่เริ่มเช่า (หักมัดจำที่ต้องคืนแล้ว) */}
                {d.bookings.map((k) => (
                  <li key={k.id}>
                    <Link href={`/bookings/${k.id}`} className="got-row pr-11">
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 [overflow-wrap:anywhere]">
                          <b>{k.unit_code}</b> {k.tenant_name}
                        </span>
                        <span className="block text-[13px] text-muted">เช่าของรายวัน · {k.booking_no}</span>
                      </span>
                      <span className="tabular shrink-0 font-bold">{bahtTrim(k.income)}</span>
                    </Link>
                  </li>
                ))}
                {/* ค่าที่รายวันมีได้เป็นร้อยใบต่อเดือน (แผงตลาดเก็บทุกวัน): พับไว้วันละแถว */}
                {d.fees.length > 0 && (
                  <li>
                    <details className="group">
                      <summary className="got-row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 flex-1">
                          <b>ค่าที่รายวัน</b>
                          <span className="block text-[13px] text-muted">{d.fees.length} ใบ</span>
                        </span>
                        <span className="tabular shrink-0 font-bold">{bahtTrim(live(d.fees))}</span>
                        <span className="-ml-3 grid size-11 shrink-0 place-items-center text-muted">
                          <ChevronDown className="size-4.5 transition-transform group-open:rotate-180" />
                        </span>
                      </summary>
                      <ul className="mb-2 rounded-2xl bg-canvas px-3.5">
                        {d.fees.map((f) => (
                          <li key={f.id}>
                            <Link href={`/print/daily/${f.id}`} className="got-row">
                              <span className="min-w-0 flex-1">
                                <span className={clsx("line-clamp-2 [overflow-wrap:anywhere]", f.is_void && "text-muted line-through")}>{f.payer_name}</span>
                                <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
                                  {METHOD[f.method]} · {f.receipt_no}
                                  {f.is_void && <Badge tone="bad">ยกเลิก</Badge>}
                                </span>
                              </span>
                              <span className={clsx("tabular shrink-0 font-bold", f.is_void && "text-muted line-through")}>{bahtTrim(f.amount)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                )}
              </ul>
            </section>
          ))
        )}

        {list.length > 0 && (
          <dl className="tabular mt-1 grid gap-1 border-t-2 border-dashed border-ink pt-3 text-sm *:flex *:justify-between *:gap-3">
            {filtered ? (
              <>
                <div className="text-base font-bold">
                  <dt>รวมที่แสดง</dt>
                  <dd>{bahtTrim(total)}</dd>
                </div>
                {bookingByMethod !== 0 && !q && (
                  <div className="text-muted">
                    <dt>เช่าของรายวันที่รับเป็น{METHOD[method!]} (ไม่อยู่ในรายการนี้)</dt>
                    <dd>{bahtTrim(bookingByMethod)}</dd>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* รับมาทั้งหมด − เงินประกันที่ต้องคืน = รายได้ (ตรงกับหน้าภาพรวมและรายงาน) */}
                {depositPart > 0 && (
                  <>
                    <div>
                      <dt>รับมาทั้งหมด</dt>
                      <dd>{bahtTrim(total)}</dd>
                    </div>
                    <div>
                      <dt>หักเงินประกันที่ต้องคืน</dt>
                      <dd>−{bahtTrim(depositPart)}</dd>
                    </div>
                  </>
                )}
                <div className="text-base font-bold">
                  <dt>รายได้เดือนนี้</dt>
                  <dd>{bahtTrim(incomeTotal)}</dd>
                </div>
              </>
            )}
          </dl>
        )}
      </section>
    </div>
  );
}
