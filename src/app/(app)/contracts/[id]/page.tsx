import { OtherBranchNote } from "@/components/branch-note";
import { CalendarClock, ChevronDown, FilePlus2, FileSignature, HandCoins, KeyRound, LogOut, Phone, PiggyBank, Printer, ReceiptText, Wallet } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MissingCardNote } from "@/components/missing-card-note";
import { HeroCard } from "@/components/hero-card";
import { DarkBadge, QUICK_BUTTON, QuickLinks, type Quick } from "@/components/quick-links";
import { InvoiceStatusBadge } from "@/components/status";
import { getCurrentUser } from "@/lib/auth";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import { IconSteps } from "@/components/ui/icon-steps";
import { contractSteps } from "@/lib/progress-steps";
import { BILLING_CYCLE_LABEL, CONTRACT_STATUS_LABEL, daysBetween, EXTRA_BILL_LABEL, money, thDate, thDateTime, todayTH } from "@/lib/format";
import { categoryInfo, categoryOf, purposeFieldOf } from "@/lib/categories";
import { rentalsLabel } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { fetchAll, getMonthlyTypeCodes } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { BillingDue, ContractRenewal, ContractView, InvoiceView } from "@/lib/types";
import {
  DepositButton,
  EditContractInfoButton,
  EndContractButton,
  RenewContractButton,
  type EditTenantOption,
  type EditUnitOption,
} from "./contract-actions";

export const metadata: Metadata = { title: "สัญญาเช่า" };

const STEP_ICON = { sign: FileSignature, deposit: PiggyBank, rent: KeyRound, end: CalendarClock, refund: HandCoins };

export default async function ContractPage({ params, searchParams }: PageProps<"/contracts/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: cData }, { data: invData }, { data: renData }, { data: dueData }, { data: extra }] = await Promise.all([
    supabase.from("v_contracts").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("v_invoices")
      .select("*")
      .eq("contract_id", id)
      .order("issue_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("contract_renewals").select("*").eq("contract_id", id).order("created_at", { ascending: false }),
    supabase.from("v_billing_due").select("*").eq("contract_id", id).maybeSingle(),
    supabase.from("contracts").select("purpose, unit:units(unit_type:unit_types(*))").eq("id", id).maybeSingle(),
  ]);
  if (!cData) notFound();
  const c = cData as ContractView;
  const isOwner = (await getCurrentUser())?.role === "owner";
  const invoices = (invData ?? []) as InvoiceView[];
  const renewals = (renData ?? []) as ContractRenewal[];
  const nextBill = dueData as BillingDue | null;
  const today = todayTH();
  // วันวางบิล (0017) และวันตัดรอบ (0028) · select * : ยังไม่รันไฟล์ = ไม่มีคอลัมน์นั้น
  const { data: billRow } = await supabase.from("contracts").select("*").eq("id", id).maybeSingle();
  const row = (billRow ?? {}) as { bill_date?: string | null; cycle_day?: number | null };
  const billDate = row.bill_date ?? null;
  const has0028 = "cycle_day" in row;
  const cycleDay = has0028 ? (row.cycle_day ?? null) : undefined;
  // สรุปการย้ายออก (0028): มีแล้ว = พิมพ์ใบสรุปย้ายออกได้
  const { data: moveOutRow } =
    has0028 && c.status !== "active"
      ? await supabase.from("move_outs").select("refund, still_owed, settled, deposit_before").eq("contract_id", id).maybeSingle()
      : { data: null };
  const moveOut = moveOutRow as { refund: number; still_owed: number; settled: number; deposit_before: number } | null;
  const daysLeft = daysBetween(today, c.end_date);
  const active = c.status === "active";
  const purpose = (extra?.purpose as string | null) ?? null;
  const unitRel = extra?.unit as unknown as { unit_type: { kind: string; category?: string | null; name?: string; rate_period?: string } | null } | null;
  const isParking = unitRel?.unit_type?.kind === "parking";
  const category = unitRel?.unit_type ? categoryOf(unitRel.unit_type) : null;
  const purposeLabel = purposeFieldOf(category ?? "storage", isParking)?.label ?? null;
  // ปุ่มบิลที่ออกแล้ว → หน้าใบวางบิล (พิมพ์/รับชำระ/พิมพ์ใบเสร็จ): บิลค้างที่เก่าที่สุด ถ้าไม่มีค้างใช้บิลล่าสุด
  const openBills = invoices.filter((i) => i.status === "unpaid" || i.status === "partial");
  const billTarget = openBills[openBills.length - 1] ?? invoices.find((i) => i.status !== "void") ?? null;
  const depositReceived = Number(c.deposit_balance);
  // ยังไม่มีการรับชำระ = แก้ผู้เช่า ห้อง ยอดเงิน วันที่ ได้
  // รายการบิลบนหน้านี้: 6 ใบล่าสุด + ใบที่ยังค้างทุกใบ · ที่เหลือพับไว้ (สัญญายาวมีบิลหลายสิบใบ มือถือต้องเลื่อนนาน)
  const isOpen = (i: InvoiceView) => i.status === "unpaid" || i.status === "partial";
  const shownBills = invoices.filter((i, n) => n < RECENT_BILLS || isOpen(i));
  const olderBills = invoices.filter((i, n) => n >= RECENT_BILLS && !isOpen(i));
  const canEditCore = active && !invoices.some((i) => i.status !== "void" && Number(i.paid_amount) > 0);
  const monthlyTypes = canEditCore ? await getMonthlyTypeCodes() : null;
  const [allEditUnits, editTenants] = canEditCore
    ? await Promise.all([
        fetchAll<EditUnitOption & { status: string; type_sort: number; unit_type_code: string }>((from, to) =>
          supabase
            .from("v_units")
            .select("id, code, branch_name, unit_type_code, unit_type_name, effective_price, status, type_sort")
            .or(`status.eq.available,id.eq.${c.unit_id}`)
            .order("branch_name")
            .order("type_sort")
            .order("code")
            .range(from, to),
        ),
        fetchAll<EditTenantOption>((from, to) =>
          supabase.from("tenants").select("id, full_name, phone").order("full_name").range(from, to),
        ),
      ])
    : [[], []];
  // ย้ายไปได้เฉพาะของที่คิดรายเดือน (ของรายวันใช้การจอง)
  const editUnits = allEditUnits.filter((u) => u.id === c.unit_id || !monthlyTypes || monthlyTypes.has(u.unit_type_code));
  const depositAmount = Number(c.deposit_amount);
  const backLabel = rentalsLabel((await getNavContext()).mode);
  // ชื่อช่องตามหมวด: ห้องเก็บของ / ที่จอดรถ / แผงขายของ (ไม่ใช่ "ห้อง" ทุกหมวด)
  const unitLabel = category ? categoryInfo(category).thing : isParking ? "ที่จอดรถ" : "ห้อง";
  // ใกล้หมดสัญญา (ยังไม่เลยวันสิ้นสุด): ถามให้ตัดสินใจ ต่อ หรือ ย้ายออก
  const askRenew = active && c.is_expiring && daysLeft >= 0;
  const steps = contractSteps({
    status: c.status,
    deposit_amount: depositAmount,
    deposit_balance: depositReceived,
    is_expiring: c.is_expiring,
    daysLeft,
    daysToStart: daysBetween(today, c.start_date),
  });

  const actions: Quick[] = [
    ...(c.tenant_phone ? [{ href: `tel:${c.tenant_phone}`, icon: Phone, label: "โทร", main: true }] : []),
    { href: `/print/contract/${c.id}`, icon: Printer, label: "พิมพ์สัญญา" },
    ...(moveOut ? [{ href: `/print/move-out/${c.id}`, icon: Printer, label: "ใบย้ายออก" }] : []),
  ];

  return (
    <>
      <OtherBranchNote branchId={c.branch_id} here={`/contracts/${c.id}`} />
      <PageHeader
        back={{ href: "/contracts", label: backLabel }}
        title={
          <span className="inline-flex items-center">
            {c.contract_no}
            <CopyButton text={c.contract_no} label="คัดลอกเลขสัญญา" className="-my-2 ml-0.5" />
          </span>
        }
      />

      {sp.created === "1" && (
        <Alert tone={sp.invoice === "partial" || sp.invoice === "fail" ? "warn" : "ok"} className="mb-4">
          {sp.invoice === "ok"
            ? "สร้างสัญญาและใบวางบิลค่าเช่างวดแรกเรียบร้อยแล้ว พิมพ์สัญญาได้จากปุ่มในการ์ดดำ"
            : sp.invoice === "partial"
              ? "สร้างสัญญาแล้ว แต่สัญญาสั้นกว่า 1 รอบชำระ ระบบจึงไม่ออกบิลอัตโนมัติ กรุณากด “ออกบิลรอบถัดไป” เพื่อตรวจยอดเอง"
              : sp.invoice === "fail"
                ? "สร้างสัญญาแล้ว แต่ออกใบวางบิลงวดแรกไม่สำเร็จ กรุณากด “ออกบิลรอบถัดไป” เพื่อออกเอง"
                : "สร้างสัญญาเรียบร้อยแล้ว ขั้นต่อไปคือออกใบวางบิลรอบแรก"}
        </Alert>
      )}

      {sp.movedout === "1" && moveOut && (
        <Alert tone="ok" className="mb-4">
          บันทึกการย้ายออกแล้ว ที่เช่ากลับเป็นว่าง
          {Number(moveOut.settled) > 0 && ` · หักเงินประกัน ${money(moveOut.settled)} บาท`}
          {Number(moveOut.refund) > 0 && ` · คืนผู้เช่า ${money(moveOut.refund)} บาท`}
          {Number(moveOut.still_owed) > 0 && ` · ผู้เช่ายังค้าง ${money(moveOut.still_owed)} บาท`}{" "}
          <Link href={`/print/move-out/${c.id}`} className="font-semibold underline underline-offset-2">
            พิมพ์ใบสรุปย้ายออกให้ผู้เช่าเซ็น
          </Link>
        </Alert>
      )}

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ซ้าย: ใครเช่าอะไร เท่าไร ถึงเมื่อไร และงานถัดไป */}
        <div className="space-y-4">
          <HeroCard
            title={c.tenant_name}
            href={`/tenants/${c.tenant_id}`}
            sub={`${c.unit_code} · ${c.unit_type_name} · ${c.branch_name}`}
            badge={<ContractBadge c={c} daysLeft={daysLeft} />}
            label="ค่าเช่าต่อเดือน"
            amount={money(c.monthly_rent)}
            footer={
              <QuickLinks items={actions}>
                {active && (
                  <EditContractInfoButton
                    contract={c}
                    purpose={purpose}
                    isParking={isParking}
                    canEditCore={canEditCore}
                    units={editUnits}
                    tenants={editTenants}
                    openBills={openBills.map((i) => i.invoice_no)}
                    billDate={billDate}
                    cycleDay={cycleDay}
                    category={category}
                    triggerClassName={QUICK_BUTTON}
                  />
                )}
              </QuickLinks>
            }
          >
            <div className="mt-1 text-sm text-ink-2">
              {active ? (
                <>
                  ถึง <b className="font-semibold">{thDate(c.end_date)}</b> · {daysLeft >= 0 ? `อีก ${daysLeft} วัน` : `เลยมา ${-daysLeft} วัน`}
                </>
              ) : (
                <>
                  ย้ายออก <b className="font-semibold">{thDate(c.ended_on)}</b>
                </>
              )}
            </div>
            {Number(c.outstanding) > 0 && (
              <div className="tabular text-sm font-semibold text-bad">
                ค้างจ่าย {money(c.outstanding)} บาท{openBills.length > 1 && ` (${openBills.length} บิล)`}
              </div>
            )}
          </HeroCard>

          {/* ปุ่มเหลือง = งานถัดไป: ค้างจ่ายรับเงินก่อน (ใบเก่าสุด) · ไม่ค้างออกบิลรอบถัดไป */}
          <div className="space-y-2">
            {openBills.length > 0 && billTarget ? (
              <Link href={`/invoices/${billTarget.id}`} className="btn btn-brand min-h-12 w-full text-base">
                <Wallet className="size-4" /> รับเงิน <span className="tabular">{money(billTarget.outstanding)} บาท</span>
              </Link>
            ) : active && nextBill ? (
              <Link href={`/invoices/new?contract=${c.id}`} className="btn btn-brand min-h-12 w-full text-base">
                <FilePlus2 className="size-4" /> ออกบิลรอบถัดไป
              </Link>
            ) : null}
            <div className="page-actions mb-0! grid! *:px-2!">
              {openBills.length > 0 && active && nextBill ? (
                <Link href={`/invoices/new?contract=${c.id}`} className="btn btn-outline">
                  <FilePlus2 className="size-4" /> ออกบิล
                </Link>
              ) : (
                openBills.length === 0 &&
                billTarget && (
                  <Link href={`/invoices/${billTarget.id}`} className="btn btn-outline">
                    <ReceiptText className="size-4" /> บิลล่าสุด
                  </Link>
                )
              )}
              {active && !askRenew && <RenewContractButton contract={c} />}
              {/* ย้ายออกทำได้เฉพาะเจ้าของกิจการ · ใกล้หมดสัญญา = ปุ่มอยู่ในกล่องแจ้งเตือนข้างล่าง ไม่ซ้ำ */}
              {active &&
                isOwner &&
                (has0028 ? (
                  !askRenew && (
                    <Link href={`/contracts/${c.id}/move-out`} className="btn btn-danger">
                      <LogOut className="size-4" /> ย้ายออก
                    </Link>
                  )
                ) : (
                  <EndContractButton contract={c} today={today} />
                ))}
            </div>
          </div>

          {askRenew && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-card border border-warn/30 bg-warn-soft px-4 py-3">
              <CalendarClock className="size-5 shrink-0 self-start text-warn max-sm:mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-warn">{daysLeft === 0 ? "สัญญาหมดวันนี้" : `สัญญาจะหมดในอีก ${daysLeft} วัน`}</div>
                <div className="text-sm text-ink-2">
                  สิ้นสุด {thDate(c.end_date)} · ผู้เช่าจะอยู่ต่อ กด “ต่อสัญญา” · ถ้าจะย้ายออก กด “ย้ายออก”
                </div>
              </div>
              <div className="grid w-full auto-cols-fr grid-flow-col gap-2">
                <RenewContractButton contract={c} triggerClassName="btn btn-brand" />
                {isOwner && has0028 && (
                  <Link href={`/contracts/${c.id}/move-out`} className="btn btn-outline">
                    <LogOut className="size-4" /> ย้ายออก
                  </Link>
                )}
              </div>
            </div>
          )}

          {active && daysLeft < 0 && (
            <Alert tone="bad">
              สัญญาหมดอายุแล้ว {-daysLeft} วัน (สิ้นสุด {thDate(c.end_date)}) แต่ยังนับว่ามีผู้เช่าอยู่ ถ้าผู้เช่าย้ายออกแล้ว กด
              {has0028 ? "“ย้ายออก”" : "“สิ้นสุดสัญญา”"} · ถ้ายังเช่าต่อ กด “ต่อสัญญา”
            </Alert>
          )}

          {!active && depositReceived > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-card border border-warn/30 bg-warn-soft px-4 py-3">
              <span className="text-sm font-semibold text-warn">ยังถือเงินประกัน {money(depositReceived)} บาท</span>
              <DepositButton contract={c} today={today} label="คืน / หัก" />
            </div>
          )}

          {active && <MissingCardNote tenantId={c.tenant_id} unitId={c.unit_id} on={c.start_date} />}

          <Card className="px-2 py-3.5">
            <IconSteps compact steps={steps.map((s) => ({ ...s, icon: STEP_ICON[s.key] }))} />
          </Card>
        </div>

        {/* ขวา: บิล รายละเอียด ประวัติต่อสัญญา */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="บิล"
              description={
                nextBill
                  ? `รอบถัดไป ${thDate(nextBill.period_start)} – ${thDate(nextBill.period_end)}`
                  : invoices.length
                    ? "ออกบิลค่าเช่าครบทุกรอบแล้ว"
                    : undefined
              }
              action={
                nextBill || c.status === "cancelled" ? undefined : (
                  <Link
                    href={`/invoices/new?contract=${c.id}`}
                    className="btn btn-outline btn-sm min-h-10 shrink-0"
                    title="บิลแยกสำหรับค่าน้ำ-ไฟ ค่าปรับ ค่าเสียหาย หรือค่าใช้จ่ายอื่นที่ไม่ใช่ค่าเช่า"
                  >
                    <FilePlus2 className="size-3.5 shrink-0" /> <span className="sm:hidden">บิลอื่นๆ</span>
                    <span className="max-sm:hidden">บิล{EXTRA_BILL_LABEL}</span>
                  </Link>
                )
              }
            />
            {invoices.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">ยังไม่มีใบวางบิล</p>
            ) : (
              <>
                <BillList bills={shownBills} />
                {olderBills.length > 0 && (
                  <details className="group border-t border-line">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 px-4 text-sm font-medium text-muted select-none hover:text-ink">
                      <span className="group-open:hidden">ดูบิลเก่าอีก {olderBills.length} ใบ</span>
                      <span className="hidden group-open:inline">ซ่อนบิลเก่า</span>
                      <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="border-t border-line">
                      <BillList bills={olderBills} />
                    </div>
                  </details>
                )}
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="รายละเอียด" />
            <div className="p-4 sm:p-5">
              <DefinitionList
                items={[
                  { label: "วันเริ่มสัญญา", value: thDate(c.start_date) },
                  {
                    label: "วันสิ้นสุดสัญญา",
                    value: (
                      <>
                        {thDate(c.end_date)}
                        {active && (
                          <span className={`block text-xs ${daysLeft <= 30 ? "text-warn" : "text-muted"}`}>
                            {daysLeft >= 0 ? `อีก ${daysLeft} วัน` : `เลยมา ${-daysLeft} วัน`}
                          </span>
                        )}
                      </>
                    ),
                  },
                  {
                    label: "เงินประกัน",
                    value: (
                      <>
                        {money(depositAmount)} บาท
                        {depositAmount > 0 && (
                          <span className={`block text-xs ${depositReceived > 0 ? "text-ok" : "text-muted"}`}>
                            {depositReceived > 0
                              ? `รับแล้ว · ถือไว้ ${money(depositReceived)} บาท`
                              : active
                                ? "ยังไม่ได้รับ · รับพร้อมใบวางบิลแรก"
                                : moveOut
                                  ? [
                                      Number(moveOut.settled) > 0 && `หักชำระบิล ${money(moveOut.settled)}`,
                                      Number(moveOut.refund) > 0 && `คืนผู้เช่า ${money(moveOut.refund)}`,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ") || "ไม่มีเงินประกันคงเหลือ"
                                  : "ไม่มีเงินประกันคงเหลือ"}
                          </span>
                        )}
                      </>
                    ),
                  },
                  { label: "จ่ายค่าเช่า", value: BILLING_CYCLE_LABEL[c.billing_cycle] },
                  {
                    label: unitLabel,
                    value: (
                      <Link href={`/units/${c.unit_id}`} className="tap underline underline-offset-2">
                        {c.unit_code}
                      </Link>
                    ),
                  },
                  // หอพักไม่มีช่องนี้ · หมวดอื่นใช้ชื่อช่องตามหมวด (ทะเบียนรถ / เพื่อใช้เก็บ / ขายสินค้าประเภท)
                  ...(purposeLabel && purpose ? [{ label: purposeLabel, value: purpose }] : []),
                  ...(!active ? [{ label: "เหตุผลที่จบสัญญา", value: c.end_reason ?? "-" }] : []),
                  ...(c.note ? [{ label: "หมายเหตุ", value: c.note, full: true }] : []),
                ]}
              />
            </div>
          </Card>

          {renewals.length > 0 && (
            <Card>
              <CardHeader title="ประวัติการต่อสัญญา" />
              <ul className="divide-y divide-line text-sm">
                {renewals.map((r) => (
                  <li key={r.id} className="px-4 py-3 sm:px-5">
                    <div>
                      {thDate(r.previous_end_date)} → <b>{thDate(r.new_end_date)}</b>
                    </div>
                    <div className="text-xs text-muted">
                      ค่าเช่า {money(r.previous_rent)} → {money(r.new_rent)} · บันทึก {thDateTime(r.created_at)}
                    </div>
                    {r.note && <div className="text-xs text-muted">{r.note}</div>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function ContractBadge({ c, daysLeft }: { c: ContractView; daysLeft: number }) {
  if (c.status !== "active") return <DarkBadge>{CONTRACT_STATUS_LABEL[c.status]}</DarkBadge>;
  if (daysLeft < 0) return <DarkBadge tone="bad">หมดสัญญาแล้ว</DarkBadge>;
  if (c.is_expiring) return <DarkBadge tone="warn">เหลือ {daysLeft} วัน</DarkBadge>;
  return <DarkBadge tone="ok">กำลังเช่า</DarkBadge>;
}

/** จำนวนบิลล่าสุดที่แสดงในหน้าสัญญาก่อนกด "ดูบิลเก่า" */
const RECENT_BILLS = 6;

function BillList({ bills }: { bills: InvoiceView[] }) {
  return (
    <ul className="divide-y divide-line">
      {bills.map((i) => (
        <li key={i.id}>
          <Link
            href={`/invoices/${i.id}`}
            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5"
          >
            <div className="min-w-0">
              <div className={`font-medium ${i.status === "void" ? "text-muted line-through" : ""}`}>{i.invoice_no}</div>
              <div className="text-xs text-muted">
                {i.period_start ? `รอบ ${thDate(i.period_start)} – ${thDate(i.period_end)}` : EXTRA_BILL_LABEL} · ครบกำหนด{" "}
                {thDate(i.due_date)}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="tabular font-semibold">{money(i.total)}</span>
              <InvoiceStatusBadge status={i.status} overdue={i.is_overdue} days={i.days_overdue} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
