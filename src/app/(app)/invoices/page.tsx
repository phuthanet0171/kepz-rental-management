import clsx from "clsx";
import { RowMenuButton, SwipeRow, type RowAction } from "@/components/ui/swipe-row";
import { CalendarCheck, Gauge, Phone, ReceiptText, Search, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InvoiceStatusBadge } from "@/components/status";
import { BranchChip } from "@/components/branch-chip";
import { pageBranchInfo } from "@/lib/branch-scope";
import { MoneySwitch } from "@/components/money-switch";
import { Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { extrasFor, extrasTotal } from "@/lib/bill-extras";
import { fetchAll, getBranchName, getSettings, getTypeCategories } from "@/lib/data";
import { addDays, money, thDate, todayTH } from "@/lib/format";
import { defaultTax, type TaxChoice } from "@/lib/tax";
import { createClient } from "@/lib/supabase/server";
import type { BillingDue, InvoiceView } from "@/lib/types";
import { BulkBilling } from "./bulk-billing";
import { RemindOverdue, type OverdueTenant } from "./remind-overdue";
import { MonthInput } from "@/components/ui/date-input";

export const metadata: Metadata = { title: "การเงิน" };

const TABS = [
  { key: "due", label: "ถึงเวลาออกบิล" },
  { key: "unpaid", label: "ค้างชำระ" },
  { key: "all", label: "ทั้งหมด" },
] as const;

export default async function InvoicesPage({ searchParams }: PageProps<"/invoices">) {
  const sp = await searchParams;
  const supabase = await createClient();

  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayTH().slice(0, 7);
  // แท็บ "ทั้งหมด" ต้องเลือกเองเท่านั้น (ค่าเริ่มต้นเป็น ถึงเวลาออกบิล/ค้างชำระ) จึงรู้ตั้งแต่ต้นว่าต้องโหลดบิลของเดือน
  const wantAll = sp.tab === "all";
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;

  // โหลดทุกอย่างพร้อมกันรอบเดียว (เดิมรอสาขาก่อน แล้วค่อยรายการ แล้วค่อยบิลของเดือน)
  // สาขา: เปิดจากหน้าจัดการสาขา = เฉพาะสาขานั้น · กรองด้วยโค้ดหลังโหลด จึงไม่ต้องรอสาขาก่อน
  const [{ branch, pinned }, allDue, allUnpaid, settings, types, owner, inMonth] = await Promise.all([
    pageBranchInfo(sp.branch),
    fetchAll<BillingDue>((from, to) =>
      supabase.from("v_billing_due").select("*").eq("is_due", true).order("period_start").order("contract_id").range(from, to),
    ),
    fetchAll<InvoiceView>((from, to) =>
      supabase.from("v_invoices").select("*").in("status", ["unpaid", "partial"]).order("due_date").order("id").range(from, to),
    ),
    getSettings(),
    getTypeCategories(),
    isOwner(),
    wantAll
      ? fetchAll<InvoiceView>((from, to) =>
          supabase
            .from("v_invoices")
            .select("*")
            .gte("issue_date", `${month}-01`)
            .lt("issue_date", `${next}-01`)
            .order("issue_date", { ascending: false })
            .order("invoice_no", { ascending: false })
            .range(from, to),
        )
      : Promise.resolve([] as InvoiceView[]),
  ]);
  const inBranch = <T extends { branch_id: string }>(rows: T[]) => (branch ? rows.filter((r) => r.branch_id === branch) : rows);
  const due = inBranch(allDue);
  const unpaid = inBranch(allUnpaid);
  const reminders = overdueTenants(unpaid, settings.business_name, settings.bank_account);

  const defaultTab = due.length > 0 ? "due" : "unpaid";
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]["key"]) : defaultTab;

  let list: InvoiceView[] = [];
  if (tab === "unpaid") list = unpaid;
  if (tab === "all") list = inBranch(inMonth);
  if (q) {
    const ql = q.toLowerCase();
    list = list.filter(
      (i) =>
        i.invoice_no.toLowerCase().includes(ql) || i.unit_code.toLowerCase().includes(ql) || i.tenant_name.toLowerCase().includes(ql),
    );
  }
  const outstandingTotal = unpaid.reduce((a, i) => a + Number(i.outstanding), 0);

  // รอบที่สอง (พร้อมกัน): ใบเสร็จล่าสุดของแถว · ค่าน้ำไฟ/ค่าปรับ · ภาษีของบิลรอบนี้ · ชื่อสาขาที่ลิงก์ระบุ
  const chunks = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / 150) }, (_, k) => xs.slice(k * 150, k * 150 + 150));
  const paidIds = list.filter((i) => Number(i.paid_amount) > 0).map((i) => i.id);
  const showExtras = tab === "due" && due.length > 0 && due.every((d) => d.unit_id);
  const taxSince = addDays(todayTH(), -400);
  const [receiptRows, ex, taxRows, branchName] = await Promise.all([
    // ใบเสร็จล่าสุดของบิลที่รับเงินแล้ว: ปุ่ม "ใบเสร็จ" ในเมนูของแถว (ไม่ต้องเปิดบิลก่อน)
    Promise.all(
      chunks(paidIds).map(async (ids) => {
        const { data } = await supabase
          .from("payments")
          .select("id, invoice_id")
          .in("invoice_id", ids)
          .eq("is_void", false)
          .order("paid_on")
          .order("created_at");
        return (data ?? []) as { id: string; invoice_id: string }[];
      }),
    ),
    // ค่าน้ำไฟจากมิเตอร์ + ค่าปรับจ่ายช้า ที่จะรวมในบิลของแต่ละสัญญา (ต้องรัน 0028 · ยังไม่รัน = ไม่มี unit_id)
    showExtras
      ? extrasFor(
          supabase,
          due.map((d) => ({ contract_id: d.contract_id, unit_id: d.unit_id!, branch_id: d.branch_id, start_date: d.start_date })),
          todayTH(),
        )
      : Promise.resolve(null),
    // ภาษีที่บิลรอบนี้จะได้ = ตามบิลล่าสุด (ไม่ยกเลิก) ของสัญญานั้น เหมือน create_invoice · ดูย้อนหลัง 400 วันพอ (รอบยาวสุด 1 ปี)
    tab === "due" && due.length
      ? Promise.all(
          chunks(due.map((d) => d.contract_id)).map((chunk) =>
            fetchAll<{ contract_id: string; vat_rate: number; vat_inclusive: boolean; wht_rate: number | null }>((from, to) =>
              supabase
                .from("invoices")
                .select("contract_id, vat_rate, vat_inclusive, wht_rate")
                .in("contract_id", chunk)
                .neq("status", "void")
                .gte("issue_date", taxSince)
                .order("created_at", { ascending: false })
                .range(from, to),
            ),
          ),
        )
      : Promise.resolve([]),
    pinned && branch ? getBranchName(branch) : Promise.resolve(null),
  ]);

  // ชุดใบเสร็จเรียงตามชุดของบิล และในชุดเรียงตามวันรับเงิน: ใบหลังสุดทับ = ใบเสร็จล่าสุด (เหมือนเดิม)
  const lastReceipt = new Map<string, string>();
  for (const p of receiptRows.flat()) lastReceipt.set(p.invoice_id, p.id);

  const extraLines: Record<string, { amount: number; text: string }> = {};
  if (ex) {
    for (const [id, e] of ex) {
      const amount = extrasTotal(e);
      if (!amount) continue;
      const util = e.utilities.reduce((a, u) => a + (u.item ? u.amount : 0), 0);
      const late = e.late.reduce((a, f) => a + f.amount, 0);
      extraLines[id] = {
        amount,
        text: [util && `ค่าน้ำไฟ ${money(util)}`, late && `ค่าปรับจ่ายช้า ${money(late)}`].filter(Boolean).join(" · "),
      };
    }
  }

  // แต่ละสัญญาอยู่ชุดเดียว (แบ่งชุดตามสัญญา) แถวแรกของสัญญา = บิลล่าสุด
  const lastTax: Record<string, TaxChoice> = {};
  for (const r of taxRows.flat()) {
    if (lastTax[r.contract_id]) continue;
    lastTax[r.contract_id] = { vat: Number(r.vat_rate) > 0, inclusive: r.vat_inclusive, wht: Number(r.wht_rate) > 0 };
  }
  // สัญญาที่ยังไม่มีบิล: ภาษีตามหน้าตั้งค่า (ตรงกับ createInvoicesBulk)
  for (const d of due) lastTax[d.contract_id] ??= defaultTax(settings);

  // การ์ดจดมิเตอร์: เฉพาะกิจการที่มีห้องเช่ารายเดือน (ร้านเช่าของรายวัน/ที่จอดรถอย่างเดียวไม่มีมิเตอร์น้ำไฟ)
  const hasMeterUnits = types.some(
    (t) => t.rate_period === "month" && !["parking", "equipment", "vehicle", "misc"].includes(t.category),
  );

  return (
    <>
      <PageHeader title="การเงิน" subtitle={`ยอดค้างชำระ${branch ? "ของสาขานี้" : "ทั้งหมด"} ${money(outstandingTotal)} บาท`} />
      <MoneySwitch active="bills" owner={owner} />
      {pinned && branch && <BranchChip id={branch} name={branchName ?? "สาขาที่เลือก"} clearHref={`/invoices?tab=${tab}`} />}

      <Tabs
        items={TABS.map((t) => ({
          href: `/invoices?tab=${t.key}${branch ? `&branch=${branch}` : ""}`,
          label: t.label,
          active: tab === t.key,
          count: t.key === "due" ? due.length : t.key === "unpaid" ? unpaid.length : undefined,
        }))}
      />

      {tab === "due" ? (
        <>
        <Card className="overflow-hidden">
          {due.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck className="size-6" />}
              title="ยังไม่มีสัญญาที่ถึงเวลาออกบิล"
              description="สัญญาจะแสดงที่นี่ล่วงหน้าก่อนวันเริ่มรอบบิลตามจำนวนวันที่ตั้งไว้ในหน้าตั้งค่า"
            />
          ) : (
            <BulkBilling rows={due} today={todayTH()} extras={extraLines} taxes={lastTax} showBranch={!branch} />
          )}
        </Card>
        {hasMeterUnits && (
        <Link
          href="/invoices/meters"
          className="card mt-3 flex items-center gap-3 px-4 py-3.5 transition hover:border-ink/25 hover:shadow-sm sm:px-5"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-brand">
            <Gauge className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">จดมิเตอร์น้ำ / ไฟ</span>
            <span className="block text-xs text-muted">จดเลขทุกห้องในหน้าเดียว แล้วออกบิลค่าเช่า + ค่าน้ำไฟทั้งตึกพร้อมกัน</span>
          </span>
        </Link>
        )}
        </>
      ) : (
        <>
          <form className="mb-4 flex flex-col gap-2 sm:flex-row" action="/invoices">
            <input type="hidden" name="tab" value={tab} />
            {branch && <input type="hidden" name="branch" value={branch} />}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
              <input
                name="q"
                defaultValue={q}
                placeholder="ค้นหาเลขที่บิล รหัสห้อง หรือชื่อผู้เช่า"
                className="input pl-10"
                type="search"
                aria-label="ค้นหาเลขที่บิล รหัสห้อง หรือชื่อผู้เช่า"
                enterKeyHint="search"
              />
            </div>
            {tab === "unpaid" && reminders.length > 0 && (
              <RemindOverdue rows={reminders} total={money(reminders.reduce((a, r) => a + r.sum, 0))} />
            )}
            {tab === "all" && (
              <div className="flex gap-2">
                <MonthInput name="month" defaultValue={month} className="sm:w-44" wrapperClassName="flex-1 sm:flex-none" aria-label="เดือนที่ออกบิล" />
                <button className="btn btn-outline">แสดง</button>
              </div>
            )}
          </form>

          <Card className="overflow-hidden">
            {list.length === 0 ? (
              <EmptyState
                icon={<ReceiptText className="size-6" />}
                title={tab === "unpaid" ? "ไม่มีใครค้างจ่าย" : "ไม่มีใบวางบิลในเดือนนี้"}
                description={
                  q ? "ลองค้นหาด้วยคำอื่น" : tab === "unpaid" ? "บิลที่ออกแล้วแต่ยังไม่ได้รับเงิน จะขึ้นที่นี่ พร้อมปุ่มรับเงินและโทรตาม" : undefined
                }
              />
            ) : (
              <>
                {/* แถวเดียวต่อบิล ทั้งมือถือและคอม: ห้อง · ผู้เช่า · เลขบิล/รอบ/ครบกำหนด · ยอด · สถานะ · ปุ่มรับเงิน */}
                <ul className="divide-y divide-line">
                  {list.map((i) => {
                    const voided = i.status === "void";
                    const owe = !voided && Number(i.outstanding) > 0;
                    // ปัดซ้าย / กดค้าง / ปุ่ม ⋯ : รับเงิน · โทร · ดูบิล · พิมพ์/ส่ง
                    const receipt = !voided ? lastReceipt.get(i.id) : undefined;
                    const actions: RowAction[] = [
                      ...(payable(i) ? [{ label: "รับเงิน", href: `/invoices/${i.id}?pay=1`, icon: "wallet", tone: "brand" } as const] : []),
                      // จ่ายครบแล้ว: ใบเสร็จขึ้นก่อน (สิ่งที่ผู้เช่าขอบ่อยที่สุดหลังจ่าย)
                      ...(receipt ? [{ label: "ใบเสร็จ", href: `/print/receipt/${receipt}`, icon: "receipt", tone: payable(i) ? "ok" : "brand" } as const] : []),
                      ...(i.tenant_phone ? [{ label: "โทร", href: `tel:${i.tenant_phone}`, icon: "phone", tone: "ok" } as const] : []),
                      { label: "ดูบิล", href: `/invoices/${i.id}`, icon: "view", tone: "ink" },
                      { label: receipt ? "ใบวางบิล" : "พิมพ์ / ส่งบิล", href: `/print/invoice/${i.id}`, icon: "print", tone: "muted" },
                    ];
                    return (
                      <SwipeRow
                        key={i.id}
                        title={`${i.tenant_name} · ${i.invoice_no}`}
                        actions={actions}
                        className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-canvas/60 sm:px-5 md:py-4"
                      >
                        <span className="grid h-11 min-w-14 shrink-0 place-items-center rounded-xl bg-canvas px-2 text-[15px] font-bold whitespace-nowrap">
                          {i.unit_code}
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/invoices/${i.id}`}
                            className={`line-clamp-2 font-semibold break-words after:absolute after:inset-0 hover:underline ${voided ? "text-muted line-through" : ""}`}
                          >
                            {i.tenant_name}
                          </Link>
                          {/* ไม่ตัดข้อความ: จอไม่ถึง 1280px วันครบกำหนดขึ้นบรรทัดของตัวเอง และไม่แสดงรอบบิล (เคยทับยอดเงินกับปุ่มรับเงินบนแท็บเล็ต) */}
                          <div className="mt-0.5 text-xs text-muted sm:text-sm">
                            <span className="whitespace-nowrap">{i.invoice_no}</span>
                            {i.period_start && (
                              <span className="whitespace-nowrap max-xl:hidden">
                                {" "}
                                · รอบ {thDate(i.period_start)} – {thDate(i.period_end)}
                              </span>
                            )}
                            <span className="whitespace-nowrap max-xl:block">
                              <span className="max-xl:hidden"> · </span>ครบกำหนด {thDate(i.due_date)}
                            </span>
                          </div>
                        </div>
                        <div className="text-right max-md:ml-auto">
                          <div className={`tabular text-sm font-semibold whitespace-nowrap sm:text-base ${owe ? "text-bad" : ""}`}>
                            {voided ? "-" : money(tab === "unpaid" ? i.outstanding : i.total)}
                          </div>
                          {tab !== "unpaid" && owe && Number(i.outstanding) < Number(i.total) && (
                            <div className="tabular text-xs whitespace-nowrap text-bad">ค้าง {money(i.outstanding)}</div>
                          )}
                        </div>
                        <div className="relative z-10 flex items-center gap-2 max-md:w-full max-md:justify-between md:min-w-64 md:shrink-0 md:justify-end">
                          <InvoiceStatusBadge status={i.status} overdue={i.is_overdue} days={i.days_overdue} />
                          <span className="flex items-center gap-1">
                            {payable(i) && <QuickActions i={i} />}
                            <RowMenuButton className="-mr-2" />
                          </span>
                        </div>
                      </SwipeRow>
                    );
                  })}
                </ul>
              </>
            )}
          </Card>
        </>
      )}
    </>
  );
}

/** ผู้เช่าที่มีบิลเกินกำหนด (รวมหลายบิล/หลายห้องของคนเดียวกันเป็นข้อความเดียว) เกินนานสุดก่อน */
function overdueTenants(rows: InvoiceView[], business: string, bank: string | null): (OverdueTenant & { sum: number })[] {
  const groups = new Map<string, InvoiceView[]>();
  for (const i of rows) {
    if (!i.is_overdue || !payable(i)) continue;
    const k = i.tenant_id || i.tenant_name;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return [...groups.entries()]
    .map(([key, bills]) => {
      const first = bills[0];
      const sum = bills.reduce((a, i) => a + Number(i.outstanding), 0);
      const units = [...new Set(bills.map((i) => i.unit_code))].join(", ");
      const lines = bills.map(
        (i) => `- ${i.invoice_no} ครบกำหนด ${thDate(i.due_date)} ค้าง ${money(i.outstanding)} บาท (เกิน ${i.days_overdue} วัน)`,
      );
      const message = [
        `เรียน ${first.tenant_name}`,
        `แจ้งยอดค้างชำระค่าเช่า ${units}`,
        ...lines,
        ...(bills.length > 1 ? [`รวมค้างชำระ ${money(sum)} บาท`] : []),
        ...(bank ? [`ชำระได้ที่ ${bank}`] : []),
        "รบกวนชำระโดยเร็ว หากชำระแล้วขออภัยและขอบคุณมาก",
        business,
      ].join("\n");
      return {
        key,
        name: first.tenant_name,
        phone: first.tenant_phone || null,
        units,
        total: money(sum),
        sum,
        days: Math.max(...bills.map((i) => i.days_overdue)),
        message,
      };
    })
    .sort((a, b) => b.days - a.days);
}

/** บิลที่ยังรับเงินได้ */
const payable = (i: InvoiceView) => i.status === "unpaid" || i.status === "partial";

/** ปุ่มด่วนในแถวบิลค้าง: รับเงิน (เปิดกล่องรับชำระทันที) และโทรหาผู้เช่า */
function QuickActions({ i, className, compact }: { i: InvoiceView; className?: string; compact?: boolean }) {
  // ในตาราง (compact) เหลือแค่ไอคอน ไม่ให้ตารางกว้างจนคอลัมน์ท้ายถูกตัด
  const size = compact ? "btn-sm size-9 p-0" : "btn-sm whitespace-nowrap";
  return (
    <div className={clsx("flex gap-2", className)}>
      <Link href={`/invoices/${i.id}?pay=1`} className={clsx("btn btn-brand", size)} aria-label={`รับเงิน ${i.invoice_no}`} title="รับเงิน">
        <Wallet className={clsx("size-4", !compact && "max-[359px]:hidden")} /> {!compact && "รับเงิน"}
      </Link>
      {i.tenant_phone && (
        <a href={`tel:${i.tenant_phone}`} className={clsx("btn btn-outline", size)} aria-label={`โทรหา ${i.tenant_name}`} title={`โทร ${i.tenant_phone}`}>
          {/* จอ 320px: เหลือแค่ไอคอน ไม่ให้ปุ่ม ⋯ ท้ายแถวหลุดขอบจอ */}
          <Phone className="size-4" /> {!compact && <span className="max-[359px]:hidden">โทร</span>}
        </a>
      )}
    </div>
  );
}
