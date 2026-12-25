import { Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BranchChip } from "@/components/branch-chip";
import { Chips, DateTile, MoneyPath, SearchBox, StepArrow } from "@/components/money-path";
import { InvoiceStatusBadge } from "@/components/status";
import { EmptyState } from "@/components/ui";
import { RowMenuButton, SwipeRow, type RowAction } from "@/components/ui/swipe-row";
import { isOwner } from "@/lib/auth";
import { pageBranchInfo } from "@/lib/branch-scope";
import { fetchAll, getBranchName, getSettings, getTypeCategories } from "@/lib/data";
import { isMonth, shiftMonth } from "@/lib/expenses";
import { addMonths, bahtTrim, daysBetween, money, thDate, thMonthLong, todayTH } from "@/lib/format";
import { getDueBills, getMoneyPath, getUnpaid } from "@/lib/money-path-server";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceView } from "@/lib/types";
import { BulkBilling } from "./bulk-billing";
import { RemindOverdue, type OverdueTenant } from "./remind-overdue";

export const metadata: Metadata = { title: "การเงิน" };

/** บิลที่ออกในเดือนนั้นทุกใบ (รวมที่จ่ายแล้วและที่ยกเลิก) */
async function getMonthInvoices(month: string) {
  const supabase = await createClient();
  return fetchAll<InvoiceView>((from, to) =>
    supabase
      .from("v_invoices")
      .select("*")
      .gte("issue_date", `${month}-01`)
      .lt("issue_date", addMonths(`${month}-01`, 1))
      .order("issue_date", { ascending: false })
      .order("invoice_no", { ascending: false })
      .range(from, to),
  );
}

/** ใบเสร็จล่าสุดของแต่ละบิลที่รับเงินแล้ว: ปุ่ม "ใบเสร็จ" ในเมนูของแถว (ไม่ต้องเปิดบิลก่อน) */
async function getLastReceipts(ids: string[]) {
  const supabase = await createClient();
  const chunks = Array.from({ length: Math.ceil(ids.length / 150) }, (_, k) => ids.slice(k * 150, k * 150 + 150));
  const rows = await Promise.all(
    chunks.map(async (part) => {
      const { data } = await supabase.from("payments").select("id, invoice_id").in("invoice_id", part).eq("is_void", false).order("paid_on").order("created_at");
      return (data ?? []) as { id: string; invoice_id: string }[];
    }),
  );
  // บิลเดียวกันอยู่ชุดเดียวกัน เรียงตามวันรับเงิน: ใบหลังสุดทับ = ใบเสร็จล่าสุด
  return new Map(rows.flat().map((p) => [p.invoice_id, p.id]));
}

/** การเงิน (เจ้าของเลือกแบบ "เส้นทาง" 26 ธ.ค. 2569): ต้องออกบิล · ค้างจ่าย · ใบวางบิลทั้งเดือน (tab=all) · "รับแล้ว" อยู่ /payments */
export default async function InvoicesPage({ searchParams }: PageProps<"/invoices">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [{ branch, pinned }, owner] = await Promise.all([pageBranchInfo(sp.branch), isOwner()]);
  const today = todayTH();
  const thisMonth = today.slice(0, 7);
  const month = isMonth(sp.month) ? sp.month : thisMonth;
  const wantAll = sp.tab === "all";

  const [path, due, unpaid, settings, types, inMonth, branchName] = await Promise.all([
    getMoneyPath({ branch, owner, month: thisMonth }),
    getDueBills(branch),
    getUnpaid(branch),
    getSettings(),
    getTypeCategories(),
    wantAll ? getMonthInvoices(month) : [],
    pinned && branch ? getBranchName(branch) : null,
  ]);
  const tab = wantAll ? "all" : sp.tab === "due" || sp.tab === "unpaid" ? sp.tab : due.rows.length > 0 ? "due" : "unpaid";

  const late = sp.show === "late";
  const base = tab === "all" ? inMonth.filter((i) => !branch || i.branch_id === branch) : unpaid;
  const needle = q.toLowerCase();
  const found = base.filter((i) => !needle || [i.invoice_no, i.unit_code, i.tenant_name].some((t) => t.toLowerCase().includes(needle)));
  const list = tab === "unpaid" && late ? found.filter((i) => i.is_overdue) : found;
  const receipts = tab === "due" ? new Map<string, string>() : await getLastReceipts(list.filter((i) => Number(i.paid_amount) > 0).map((i) => i.id));
  const reminders = overdueTenants(unpaid, settings.business_name, settings.bank_account);

  // จดมิเตอร์: เฉพาะกิจการที่มีห้องเช่ารายเดือน (ร้านเช่าของรายวัน/ที่จอดรถอย่างเดียวไม่มีมิเตอร์น้ำไฟ)
  const hasMeterUnits = types.some((t) => t.rate_period === "month" && !["parking", "equipment", "vehicle", "misc"].includes(t.category));
  const href = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const all = { tab, q: q || null, branch: pinned ? branch : null, month: tab === "all" && month !== thisMonth ? month : null, show: late ? "late" : null, ...p };
    for (const [k, v] of Object.entries(all)) if (v) u.set(k, v);
    return `/invoices?${u}`;
  };
  const meters = hasMeterUnits && (
    <Link href="/invoices/meters" className="btn btn-outline">
      จดมิเตอร์น้ำ / ไฟ
    </Link>
  );

  return (
    <div className="overview">
      <h1 className="mb-3 text-2xl font-bold tracking-tight sm:text-[1.75rem] lg:mb-4">การเงิน</h1>
      {pinned && branch && <BranchChip id={branch} name={branchName ?? "สาขาที่เลือก"} clearHref={`/invoices?tab=${tab}`} />}
      <MoneyPath active={tab === "due" ? "due" : tab === "unpaid" ? "owe" : null} {...path} branch={pinned ? branch : null} />

      <section className="card overflow-clip p-4 lg:p-5" aria-label={tab === "due" ? "ต้องออกบิล" : tab === "unpaid" ? "ค้างจ่าย" : "ใบวางบิลทั้งเดือน"}>
        {tab === "due" ? (
          due.rows.length === 0 ? (
            <>
              <EmptyState scene="calendar" title="ออกบิลครบแล้ว" description="บิลรอบถัดไปจะขึ้นที่นี่เมื่อถึงเวลาออก" />
              {meters && <div className="card-foot justify-center">{meters}</div>}
            </>
          ) : (
            <BulkBilling rows={due.rows} today={today} extras={due.extras} taxes={due.taxes} showBranch={!branch}>
              {meters}
            </BulkBilling>
          )
        ) : (
          <>
            {tab === "all" && (
              <div className="mb-3 flex items-center justify-between gap-2 md:justify-start md:gap-4">
                <StepArrow dir="prev" href={href({ month: shiftMonth(month, -1) })} label="เดือนก่อน" />
                <h2 className="text-center font-bold">ใบวางบิล {thMonthLong(month)}</h2>
                <StepArrow dir="next" href={month < thisMonth ? href({ month: shiftMonth(month, 1) }) : null} label="เดือนถัดไป" />
              </div>
            )}
            {(base.length > 0 || q) && (
              <div className="mb-1 grid gap-2.5">
                <SearchBox action="/invoices" q={q} placeholder="ค้นหาห้อง ชื่อ หรือเลขบิล" keep={{ tab, branch: pinned ? branch : null, month: tab === "all" ? month : null, show: late ? "late" : null }} />
                {tab === "unpaid" && (
                  <Chips
                    label="กรองบิลค้างจ่าย"
                    items={[
                      { href: href({ show: null }), label: "ทั้งหมด", n: found.length, active: !late },
                      { href: href({ show: "late" }), label: "เลยกำหนด", n: found.filter((i) => i.is_overdue).length, active: late },
                    ]}
                  />
                )}
              </div>
            )}
            {list.length === 0 ? (
              <EmptyState
                scene={q ? "find" : tab === "unpaid" ? "paid" : "calendar"}
                title={q ? "ไม่พบบิลที่ค้นหา" : tab === "all" ? "ไม่มีใบวางบิลในเดือนนี้" : late && base.length ? "ไม่มีบิลที่เลยกำหนด" : "ไม่มีใครค้างจ่าย"}
                description={q ? "ลองค้นหาด้วยคำอื่น" : tab === "unpaid" && !base.length ? "บิลที่ออกแล้วแต่ยังไม่ได้รับเงิน จะขึ้นที่นี่ พร้อมปุ่มรับเงินและโทรตาม" : undefined}
              />
            ) : (
              <ul className="divide-y divide-line">
                {list.map((i) => (
                  <InvoiceRow key={i.id} i={i} today={today} all={tab === "all"} showBranch={!branch} receipt={receipts.get(i.id)} />
                ))}
              </ul>
            )}
            {(reminders.length > 0 || !owner) && tab === "unpaid" && (
              <div className="card-foot">
                {reminders.length > 0 && <RemindOverdue rows={reminders} total={money(reminders.reduce((a, r) => a + r.sum, 0))} />}
                {/* เจ้าของไปจาก "รับแล้ว" · พนักงานไม่เห็นจุดนั้น จึงมีทางไปบิลที่จ่ายแล้วจากตรงนี้ */}
                {!owner && (
                  <Link href="/invoices?tab=all" className="btn btn-outline">
                    ใบวางบิลทั้งเดือน
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/** บิล 1 ใบ: วันครบกำหนดหน้าแถว · ชื่อ ยอด ปุ่มรับเงิน · แตะแถว = เปิดบิล · ปัดซ้าย / กดค้าง / ⋯ = เมนู */
function InvoiceRow({ i, today, all, showBranch, receipt }: { i: InvoiceView; today: string; all: boolean; showBranch: boolean; receipt?: string }) {
  const voided = i.status === "void";
  const pay = payable(i);
  const left = daysBetween(today, i.due_date);
  const actions: RowAction[] = [
    ...(pay ? [{ label: "รับเงิน", href: `/invoices/${i.id}?pay=1`, icon: "wallet", tone: "brand" } as const] : []),
    // จ่ายครบแล้ว: ใบเสร็จขึ้นก่อน (สิ่งที่ผู้เช่าขอบ่อยที่สุดหลังจ่าย)
    ...(receipt && !voided ? [{ label: "ใบเสร็จ", href: `/print/receipt/${receipt}`, icon: "receipt", tone: pay ? "ok" : "brand" } as const] : []),
    ...(i.tenant_phone ? [{ label: "โทร", href: `tel:${i.tenant_phone}`, icon: "phone", tone: "ok" } as const] : []),
    { label: "ดูบิล", href: `/invoices/${i.id}`, icon: "view", tone: "ink" },
    { label: receipt ? "ใบวางบิล" : "พิมพ์ / ส่งบิล", href: `/print/invoice/${i.id}`, icon: "print", tone: "muted" },
  ];
  return (
    <SwipeRow title={`${i.tenant_name} · ${i.invoice_no}`} actions={actions} className="money-row">
      <span className="row-tile">
        <DateTile date={all ? i.issue_date : i.due_date} late={!all && i.is_overdue} />
      </span>
      <Link href={`/invoices/${i.id}`} className={`row-name after:absolute after:inset-0 hover:underline ${voided ? "text-muted line-through" : ""}`}>
        <b>{i.unit_code}</b> {i.tenant_name}
      </Link>
      <div className="row-sub">
        {all ? (
          <InvoiceStatusBadge status={i.status} overdue={i.is_overdue} days={i.days_overdue} />
        ) : i.is_overdue ? (
          <span className="font-semibold text-bad">เลยกำหนด {i.days_overdue} วัน</span>
        ) : left <= 0 ? (
          <span className="font-semibold text-ink">ครบกำหนดวันนี้</span>
        ) : (
          `ครบกำหนดอีก ${left} วัน`
        )}
        {pay && Number(i.paid_amount) > 0 && <span className="block">{all ? `ค้าง ${bahtTrim(i.outstanding)}` : `จ่ายแล้ว ${bahtTrim(i.paid_amount)}`}</span>}
        <span className="max-md:hidden">
          {" "}
          · {i.invoice_no}
          {i.period_start && ` · รอบ ${thDate(i.period_start)} – ${thDate(i.period_end)}`}
        </span>
        {showBranch && <span className="block">{i.branch_name}</span>}
      </div>
      <div className={`row-sum tabular ${voided ? "text-muted line-through" : ""}`}>{bahtTrim(all ? i.total : i.outstanding)}</div>
      <div className="row-act">
        {i.tenant_phone && pay && (
          <a href={`tel:${i.tenant_phone}`} className="btn btn-outline size-11 p-0 max-md:hidden" aria-label={`โทรหา ${i.tenant_name}`} title={`โทร ${i.tenant_phone}`}>
            <Phone className="size-4" />
          </a>
        )}
        <RowMenuButton className={pay ? "max-[359px]:hidden" : undefined} />
        {pay && (
          <Link href={`/invoices/${i.id}?pay=1`} className="btn btn-brand" aria-label={`รับเงิน ${i.invoice_no}`}>
            รับเงิน
          </Link>
        )}
      </div>
    </SwipeRow>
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
