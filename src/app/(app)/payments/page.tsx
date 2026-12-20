import { MonthPicker } from "@/components/dashboard-overview";
import { requireOwner } from "@/lib/auth";
import clsx from "clsx";
import { CalendarCheck, ChevronDown, FileText, Printer, Search, Store, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MoneySwitch } from "@/components/money-switch";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { BOOKING_STATUS_LABEL, type BookingStatus } from "@/lib/bookings";
import { fetchAll, getBranches } from "@/lib/data";
import { bookingIncome, getIncomeRows } from "@/lib/expenses-server";
import { PAYMENT_METHOD_LABEL, addMonths, dateOfTH, money, thDate, thMonth, todayTH } from "@/lib/format";
import { getBranchScope, pageBranchInfo } from "@/lib/branch-scope";
import { getDailyFees } from "@/lib/daily-fees";
import { createClient } from "@/lib/supabase/server";
import type { Payment, PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "ใบเสร็จ" };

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
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayTH().slice(0, 7);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const { branch } = await pageBranchInfo(sp.branch);
  const method = typeof sp.method === "string" && sp.method in PAYMENT_METHOD_LABEL ? (sp.method as PaymentMethod) : null;
  const next = addMonths(`${month}-01`, 1).slice(0, 7);
  const startTs = new Date(`${month}-01T00:00:00+07:00`).toISOString();
  const endTs = new Date(`${next}-01T00:00:00+07:00`).toISOString();

  const supabase = await createClient();
  const [rows, bookingRes, incomeRows, branches, ledgerRes, dailyRes, scope] = await Promise.all([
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
    getIncomeRows(`${month}-01`, `${next}-01`),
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
  const inScope = rows.filter(
    (r) =>
      inBranch(r.invoices.contracts.units.branch_id) &&
      hit(r.receipt_no ?? "", r.invoices.invoice_no, r.invoices.contracts.units.code, r.invoices.contracts.tenants.full_name),
  );
  const shown = method ? inScope.filter((r) => r.method === method) : inScope;
  const active = inScope.filter((r) => !r.is_void);
  const total = active.filter((r) => !method || r.method === method).reduce((a, r) => a + Number(r.amount), 0);
  // โอน เงินสด บัตร แสดงเสมอ · หักจากเงินประกัน (ตอนย้ายออก) แสดงเฉพาะเดือนที่มี
  const byMethod = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[])
    .map((k) => ({
      key: k,
      label: PAYMENT_METHOD_LABEL[k],
      sum: active.filter((r) => r.method === k).reduce((a, r) => a + Number(r.amount), 0),
      // เงินจากการจองด้วยวิธีนี้ (รับ − คืน) ตามวันที่รับจริง
      booking: ledger
        .filter((m) => m.method === k && inBranch(m.bookings.units.branch_id))
        .reduce((a, m) => a + (m.kind === "refund" ? -1 : 1) * Number(m.amount), 0),
      daily: dailyRes.rows.filter((d) => !d.is_void && d.method === k).reduce((a, d) => a + d.amount, 0),
    }))
    .filter((b) => b.key !== "deposit" || b.sum > 0);
  const bookings = bookingRes
    .filter((k) => inBranch(k.branch_id) && hit(k.booking_no, k.unit_code, k.tenant_name))
    .map((k) => ({ ...k, income: bookingIncome(k) }))
    .filter((k) => k.income > 0);
  const dailyShown = dailyRes.rows.filter((d) => (!method || d.method === method) && hit(d.receipt_no, d.payer_name));
  // ค่าที่รายวันมีได้เป็นร้อยใบต่อเดือน (แผงตลาดเก็บทุกวัน): จัดกลุ่มตามวัน กดเปิดดูทีละวัน · วันล่าสุดก่อน
  const dayMap = new Map<string, typeof dailyShown>();
  for (const d of dailyShown) dayMap.set(d.fee_date, [...(dayMap.get(d.fee_date) ?? []), d]);
  const dailyByDay = [...dayMap]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, list]) => ({ day, list, total: list.filter((d) => !d.is_void).reduce((a, d) => a + d.amount, 0) }));

  const href = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ month, q: q || null, branch, method, ...p })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/payments?${s}` : "/payments";
  };
  const filtered = !!(q || method);

  return (
    <>
      <PageHeader
        title="การเงิน"
        subtitle={`ใบเสร็จเดือน ${thMonth(month)}`}
        actions={
          // เลือกเดือนเป็นภาษาไทย ย้อนหลัง 24 เดือน (เลือกแล้วแสดงทันที ไม่ต้องกดปุ่ม)
          <MonthPicker
            value={month}
            basePath="/payments"
            options={Array.from({ length: 24 }, (_, i) => addMonths(`${todayTH().slice(0, 7)}-01`, -i).slice(0, 7))}
          />
        }
      />
      <MoneySwitch active="receipts" owner />

      {/* เลือกสาขาด้านบนแล้ว = แสดงเฉพาะสาขานั้น ไม่ต้องมีปุ่มสาขา */}
      {branches.length > 1 && !scope.id && (
        <nav className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
          {[{ id: null as string | null, name: "ทุกสาขา" }, ...branches].map((b) => (
            <Link
              key={b.id ?? "all"}
              href={href({ branch: b.id })}
              className={clsx(
                "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                branch === b.id ? "border-ink bg-ink font-semibold text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}

      {/* รายได้เดือนนี้ = ใบเสร็จ − ส่วนที่เป็นเงินประกัน + เงินจากการจอง (ตรงกับหน้าภาพรวมและรายงาน) */}
      <Card className="mb-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm text-muted">รายได้เดือนนี้</span>
          <span className="tabular text-2xl font-bold">฿{money(incomeTotal)}</span>
        </div>
        <div className="tabular mt-1 text-xs text-muted">
          ใบเสร็จ ฿{money(receiptAll)}
          {depositPart > 0 && <> − เงินประกัน (ต้องคืน) ฿{money(depositPart)}</>}
          {bookingTotal > 0 && <> + เงินจากการจอง ฿{money(bookingTotal)}</>}
          {dailyTotal > 0 && <> + ค่าเช่ารายวัน ฿{money(dailyTotal)}</>}
          {" · "}ตรงกับหน้าภาพรวมและรายงาน
        </div>
      </Card>

      {/* มือถือ: ยอดแยกวิธีรับเงินเป็นแถวปัดซ้าย-ขวา ไม่ดันรายการใบเสร็จลงไปไกล */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="col-span-2 bg-ink px-4 py-3 text-white sm:col-span-1 sm:p-4">
          <div className="text-sm text-white/60">รับชำระรวม{method ? ` · ${PAYMENT_METHOD_LABEL[method]}` : ""}</div>
          <div className="tabular mt-1 text-2xl font-bold">{money(total)}</div>
          <div className="text-xs text-white/50">{active.filter((r) => !method || r.method === method).length} ใบเสร็จ</div>
        </Card>
        <div className="no-scrollbar col-span-2 -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:contents">
          {byMethod.map((b) => (
            <Link
              key={b.key}
              href={href({ method: method === b.key ? null : b.key })}
              aria-pressed={method === b.key}
              className={clsx(
                "card block shrink-0 px-3.5 py-2.5 transition hover:border-ink/30 max-sm:min-w-[8.5rem] sm:p-4",
                method === b.key && "ring-2 ring-ink",
              )}
            >
              <div className="text-sm whitespace-nowrap text-muted">{b.label}</div>
              <div className="tabular mt-0.5 text-lg font-bold sm:mt-1 sm:text-xl">{money(b.sum)}</div>
              {b.booking !== 0 && <div className="tabular text-xs whitespace-nowrap text-muted">{b.booking > 0 ? "+" : "−"} การจอง {money(Math.abs(b.booking))}</div>}
              {b.daily > 0 && <div className="tabular text-xs whitespace-nowrap text-muted">+ รายวัน {money(b.daily)}</div>}
            </Link>
          ))}
        </div>
      </div>

      <form className="relative mb-4" action="/payments">
        <input type="hidden" name="month" value={month} />
        {branch && <input type="hidden" name="branch" value={branch} />}
        {method && <input type="hidden" name="method" value={method} />}
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <input
          name="q"
          defaultValue={q}
          placeholder="ค้นหาเลขใบเสร็จ เลขบิล รหัสห้อง หรือชื่อผู้เช่า"
          aria-label="ค้นหาเลขใบเสร็จ เลขบิล รหัสห้อง หรือชื่อผู้เช่า"
          className="input pl-10"
          type="search"
          enterKeyHint="search"
        />
      </form>
      {filtered && (
        <p className="mb-3 text-sm text-muted">
          พบ {shown.length} ใบเสร็จ ·{" "}
          <Link href={href({ q: null, method: null })} className="font-medium text-ink underline underline-offset-2">
            ล้างตัวกรอง
          </Link>
        </p>
      )}

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState
            icon={<Wallet className="size-6" />}
            title={filtered ? "ไม่พบใบเสร็จที่ตรงกับตัวกรอง" : "ไม่มีการรับชำระในเดือนนี้"}
            description={filtered ? undefined : "พอกด “รับเงิน” จากบิลหรือการจอง Kepz ออกใบเสร็จให้เอง แล้วจะขึ้นที่นี่"}
          />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <li key={r.id} className="flex items-center gap-2 pr-3 hover:bg-canvas/50 sm:pr-4">
                {/* แตะแถว = เปิดใบเสร็จ (พิมพ์/บันทึกรูป/ส่งต่อได้ในหน้านั้น) */}
                <Link href={`/print/receipt/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 sm:pl-5">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-muted">
                    <Printer className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-medium ${r.is_void ? "text-muted line-through" : ""}`}>{r.receipt_no}</span>
                      {r.is_void && <Badge tone="bad">ยกเลิก</Badge>}
                    </div>
                    {/* มือถือแคบ: ห้อง + ชื่อผู้เช่าอยู่บรรทัดของตัวเอง ไม่ถูกตัดเพราะวันที่/วิธีจ่าย */}
                    <div className="line-clamp-2 text-sm break-words text-ink-2">
                      {r.invoices.contracts.units.code} · {r.invoices.contracts.tenants.full_name}
                    </div>
                    <div className="text-xs text-muted">
                      {thDate(r.paid_on)} · {PAYMENT_METHOD_LABEL[r.method]}
                    </div>
                  </div>
                  <span className={`tabular shrink-0 font-semibold ${r.is_void ? "text-muted line-through" : ""}`}>{money(r.amount)}</span>
                </Link>
                <Link
                  href={`/invoices/${r.invoice_id}`}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs text-muted hover:bg-canvas hover:text-ink"
                  aria-label={`ดูใบวางบิล ${r.invoices.invoice_no}`}
                  title={`ใบวางบิล ${r.invoices.invoice_no}`}
                >
                  <FileText className="size-4" />
                  <span className="max-sm:hidden">บิล</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ค่าเช่ารายวันของสถานที่ (แผงตลาด ที่จอดรายวัน): ใบเสร็จออกทันทีตอนรับเงิน */}
      {dailyShown.length > 0 && (
        <Card className="mt-4 overflow-hidden">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Store className="size-4" /> ค่าที่รายวัน
            </h2>
            <p className="text-xs text-muted">
              ใบเสร็จจากหน้าเก็บค่าที่รายวัน · {dailyShown.filter((d) => !d.is_void).length} ใบ · แตะวันที่เพื่อดูรายการ
            </p>
          </div>
          <ul className="divide-y divide-line">
            {dailyByDay.map((g) => (
              <li key={g.day}>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block font-medium">{thDate(g.day)}</span>
                      <span className="block text-xs text-muted">{g.list.length} ใบ</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tabular font-semibold">{money(g.total)}</span>
                      <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
                    </span>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line bg-canvas/40">
                    {g.list.map((d) => (
                      <li key={d.id}>
                        <Link href={`/print/daily/${d.id}`} className="flex items-center justify-between gap-3 py-3 pr-4 pl-6 hover:bg-canvas sm:pr-5 sm:pl-8">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`font-medium ${d.is_void ? "text-muted line-through" : ""}`}>{d.receipt_no}</span>
                              {d.is_void && <Badge tone="bad">ยกเลิก</Badge>}
                            </div>
                            <div className="line-clamp-2 text-sm break-words text-ink-2">{d.payer_name}</div>
                            <div className="text-xs text-muted">{PAYMENT_METHOD_LABEL[d.method]}</div>
                          </div>
                          <span className={`tabular shrink-0 font-semibold ${d.is_void ? "text-muted line-through" : ""}`}>{money(d.amount)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* เงินจากการจองไม่แยกวิธีรับเงิน: แสดงแยก เพื่อให้รวมแล้วตรงกับรายได้ด้านบน · ใบเสร็จพิมพ์จากหน้าการจอง */}
      {!method && bookings.length > 0 && (
        <Card className="mt-4 overflow-hidden">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <CalendarCheck className="size-4" /> เงินจากเช่าของรายวัน
            </h2>
            <p className="text-xs text-muted">แตะรายการเพื่อพิมพ์ใบเสร็จ · นับเข้าเดือนที่เริ่มเช่า · การจองที่ยังไม่ปิดหักมัดจำที่ต้องคืนแล้ว</p>
          </div>
          <ul className="divide-y divide-line">
            {bookings.map((k) => (
              <li key={k.id}>
                <Link href={`/bookings/${k.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5">
                  <div className="min-w-0">
                    <div className="font-medium">{k.booking_no}</div>
                    <div className="line-clamp-2 text-sm break-words text-ink-2">
                      {k.unit_code} · {k.tenant_name}
                    </div>
                    <div className="text-xs text-muted">
                      {thDate(dateOfTH(k.start_at))} · {BOOKING_STATUS_LABEL[k.status]}
                    </div>
                  </div>
                  <span className="tabular shrink-0 font-semibold">{money(k.income)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
