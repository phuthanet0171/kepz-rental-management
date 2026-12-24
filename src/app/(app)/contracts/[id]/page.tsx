import { OtherBranchNote } from "@/components/branch-note";
import { CalendarClock, ChevronDown, FilePlus2, FileSignature, HandCoins, KeyRound, LogOut, Phone, PiggyBank, Printer, ReceiptText } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MissingCardNote } from "@/components/missing-card-note";
import { ContractStatusBadge, InvoiceStatusBadge } from "@/components/status";
import { getCurrentUser } from "@/lib/auth";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import { IconSteps } from "@/components/ui/icon-steps";
import { contractSteps } from "@/lib/progress-steps";
import { BILLING_CYCLE_LABEL, daysBetween, EXTRA_BILL_LABEL, money, thDate, thDateTime, todayTH } from "@/lib/format";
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
import { formatPhone } from "@/lib/thai-validate";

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

  return (
    <>
      <OtherBranchNote branchId={c.branch_id} here={`/contracts/${c.id}`} />
      <PageHeader
        back={{ href: "/contracts", label: backLabel }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center">
              {c.contract_no}
              <CopyButton text={c.contract_no} label="คัดลอกเลขสัญญา" className="-my-2 ml-0.5" />
            </span>
            <ContractStatusBadge status={c.status} expiring={c.is_expiring} />
          </span>
        }
        subtitle={`${c.unit_code} · ${c.unit_type_name} · ${c.branch_name}`}
        actions={
          <>
            <Link href={`/print/contract/${c.id}`} className="btn btn-outline">
              <Printer className="size-4" /> พิมพ์สัญญา
            </Link>
            {moveOut && (
              <Link href={`/print/move-out/${c.id}`} className="btn btn-outline">
                <Printer className="size-4" /> ใบสรุปย้ายออก
              </Link>
            )}
            {/* บิลที่ออกแล้ว: ค้างจ่าย = รับชำระ/พิมพ์ · ไม่มีค้าง = ดูบิลล่าสุด (คนละปุ่มกับออกบิลใหม่) */}
            {billTarget && (
              <Link href={`/invoices/${billTarget.id}`} className={openBills.length ? "btn btn-primary" : "btn btn-outline"}>
                <ReceiptText className="size-4" /> {openBills.length ? "รับเงินบิลค้าง" : "ดูบิลล่าสุด"}
              </Link>
            )}
            {active && nextBill && (
              <Link href={`/invoices/new?contract=${c.id}`} className={openBills.length ? "btn btn-outline" : "btn btn-primary"}>
                <FilePlus2 className="size-4" /> ออกบิลรอบถัดไป
              </Link>
            )}
          </>
        }
      />

      {sp.created === "1" && (
        <Alert tone={sp.invoice === "partial" || sp.invoice === "fail" ? "warn" : "ok"} className="mb-4">
          {sp.invoice === "ok"
            ? "สร้างสัญญาและใบวางบิลค่าเช่างวดแรกเรียบร้อยแล้ว พิมพ์สัญญาได้จากปุ่มด้านบน"
            : sp.invoice === "partial"
              ? "สร้างสัญญาแล้ว แต่สัญญาสั้นกว่า 1 รอบชำระ ระบบจึงไม่ออกบิลอัตโนมัติ กรุณากด “ออกใบวางบิล” เพื่อตรวจยอดเอง"
              : sp.invoice === "fail"
                ? "สร้างสัญญาแล้ว แต่ออกใบวางบิลงวดแรกไม่สำเร็จ กรุณากด “ออกใบวางบิล” เพื่อออกเอง"
                : "สร้างสัญญาเรียบร้อยแล้ว ขั้นต่อไปคือออกใบวางบิลรอบแรก"}
        </Alert>
      )}

      {active && <MissingCardNote tenantId={c.tenant_id} unitId={c.unit_id} on={c.start_date} />}

      {sp.movedout === "1" && moveOut && (
        <Alert tone="ok" className="mb-4">
          บันทึกการย้ายออกแล้ว ห้องกลับเป็นว่าง
          {Number(moveOut.settled) > 0 && ` · หักเงินประกัน ${money(moveOut.settled)} บาท`}
          {Number(moveOut.refund) > 0 && ` · คืนผู้เช่า ${money(moveOut.refund)} บาท`}
          {Number(moveOut.still_owed) > 0 && ` · ผู้เช่ายังค้าง ${money(moveOut.still_owed)} บาท`}{" "}
          <Link href={`/print/move-out/${c.id}`} className="font-semibold underline underline-offset-2">
            พิมพ์ใบสรุปย้ายออกให้ผู้เช่าเซ็น
          </Link>
        </Alert>
      )}

      {askRenew && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-card border border-warn/30 bg-warn-soft px-4 py-3">
          <CalendarClock className="size-5 shrink-0 self-start text-warn max-sm:mt-0.5" />
          <div className="min-w-0 flex-1 sm:min-w-[16rem]">
            <div className="font-semibold text-warn">{daysLeft === 0 ? "สัญญาหมดวันนี้" : `สัญญาจะหมดในอีก ${daysLeft} วัน`}</div>
            <div className="text-sm text-muted">
              สิ้นสุด {thDate(c.end_date)} · ผู้เช่าจะอยู่ต่อ กด “ต่อสัญญา” · ถ้าจะย้ายออก กด “ย้ายออก”
            </div>
          </div>
          <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
            <RenewContractButton contract={c} triggerClassName="btn btn-primary" />
            {isOwner && has0028 && (
              <Link href={`/contracts/${c.id}/move-out`} className="btn btn-outline">
                <LogOut className="size-4" /> ย้ายออก
              </Link>
            )}
          </div>
        </div>
      )}

      {active && daysLeft < 0 && (
        <Alert tone="bad" className="mb-4">
          สัญญาหมดอายุแล้ว {-daysLeft} วัน (สิ้นสุด {thDate(c.end_date)}) แต่ยังนับว่ามีผู้เช่าอยู่ ถ้าผู้เช่าย้ายออกแล้ว กด
          {has0028 ? "“ย้ายออก / สิ้นสุดสัญญา”" : "“สิ้นสุดสัญญา”"} · ถ้ายังเช่าต่อ กด “ต่อสัญญา”
        </Alert>
      )}

      {/* รายละเอียดเต็มความกว้าง · ใบวางบิลกับประวัติต่อสัญญาอยู่ข้างกันด้านล่าง (ไม่เหลือช่องว่างด้านขวา) */}
      <div className="space-y-4">
          <Card>
            <CardHeader title="รายละเอียดสัญญา" />
            <div className="border-b border-line px-1 py-4">
              <IconSteps steps={steps.map((s) => ({ ...s, icon: STEP_ICON[s.key] }))} className="mx-auto max-w-2xl" />
            </div>
            <div className="p-4 sm:p-5">
              <DefinitionList
                items={[
                  {
                    label: "ผู้เช่า",
                    value: (
                      <Link href={`/tenants/${c.tenant_id}`} className="tap underline">
                        {c.tenant_name}
                      </Link>
                    ),
                  },
                  {
                    label: "เบอร์โทร",
                    value: (
                      // ช่องแคบบนมือถือ: เบอร์ไม่ขาดกลางบรรทัด ปุ่มคัดลอกลงบรรทัดใหม่แทนถ้าไม่พอ
                      <span className="inline-flex flex-wrap items-center gap-x-1">
                        <a href={`tel:${c.tenant_phone}`} className="tap tabular gap-1 whitespace-nowrap underline">
                          <Phone className="size-3.5" /> {formatPhone(c.tenant_phone)}
                        </a>
                        <CopyButton text={c.tenant_phone} label="คัดลอกเบอร์" className="-my-2 h-8 min-w-8 max-sm:hidden" />
                      </span>
                    ),
                  },
                  {
                    label: unitLabel,
                    value: (
                      <Link href={`/units/${c.unit_id}`} className="underline">
                        {c.unit_code}
                      </Link>
                    ),
                  },
                  // หอพักไม่มีช่องนี้ · หมวดอื่นใช้ชื่อช่องตามหมวด (ทะเบียนรถ / เพื่อใช้เก็บ / ขายสินค้าประเภท)
                  ...(purposeLabel ? [{ label: purposeLabel, value: purpose ?? "-" }] : []),
                  { label: "ค่าเช่าต่อเดือน", value: `${money(c.monthly_rent)} บาท` },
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
                  { label: "รอบการชำระ", value: BILLING_CYCLE_LABEL[c.billing_cycle] },
                  {
                    label: "ยอดค้างชำระ",
                    value: <span className={Number(c.outstanding) > 0 ? "text-bad" : "text-ok"}>{money(c.outstanding)} บาท</span>,
                  },
                  ...(c.status !== "active"
                    ? [
                        { label: "วันที่ย้ายออก", value: thDate(c.ended_on) },
                        { label: "เหตุผล", value: c.end_reason ?? "-" },
                      ]
                    : []),
                  ...(c.note ? [{ label: "หมายเหตุ", value: c.note, full: true }] : []),
                ]}
              />
              {!active && depositReceived > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <span className="text-sm text-warn">ยังถือเงินประกันไว้ {money(depositReceived)} บาท</span>
                  <DepositButton contract={c} today={today} label="คืน / หักเงินประกัน" />
                </div>
              )}
              {active && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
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
                  />
                  {!askRenew && <RenewContractButton contract={c} />}
                  {/* ย้ายออกทำได้เฉพาะเจ้าของกิจการ · ใกล้หมดสัญญา = ปุ่มอยู่ในกล่องแจ้งเตือนด้านบนแล้ว ไม่ซ้ำ */}
                  {isOwner &&
                    (has0028 ? (
                      !askRenew && (
                      <Link href={`/contracts/${c.id}/move-out`} className="btn btn-danger">
                        <LogOut className="size-4" /> ย้ายออก / สิ้นสุดสัญญา
                      </Link>
                      )
                    ) : (
                      <EndContractButton contract={c} today={today} />
                    ))}
                </div>
              )}
            </div>
          </Card>

        <div className={renewals.length ? "grid grid-cols-1 items-start gap-4 lg:grid-cols-3" : undefined}>
          <Card className={renewals.length ? "lg:col-span-2" : undefined}>
            <CardHeader
              title="ใบวางบิล"
              description={
                nextBill
                  ? `รอบถัดไป ${thDate(nextBill.period_start)} – ${thDate(nextBill.period_end)}`
                  : invoices.length
                    ? "ออกบิลค่าเช่าครบทุกรอบแล้ว · กดที่ใบวางบิลด้านล่างเพื่อดูและพิมพ์"
                    : undefined
              }
              action={
                nextBill || c.status === "cancelled" ? undefined : (
                  <Link
                    href={`/invoices/new?contract=${c.id}`}
                    className="btn btn-outline btn-sm shrink-0"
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
