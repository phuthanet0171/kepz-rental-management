import { OtherBranchNote } from "@/components/branch-note";
import { FileText, Lock, Paperclip, Phone, Printer, ReceiptText, Send, UserRound, Wallet } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HeroCard } from "@/components/hero-card";
import { DarkBadge, QuickLinks, type Quick } from "@/components/quick-links";
import { Alert, Badge, Card, CardHeader, FormActions, PageHeader } from "@/components/ui";
import { IconSteps } from "@/components/ui/icon-steps";
import { invoiceSteps } from "@/lib/progress-steps";
import { EXTRA_BILL_LABEL, money, num, PAYMENT_METHOD_LABEL, thDate, thDateTime, todayTH } from "@/lib/format";
import { lateFeesFor, lateWaivedUntil } from "@/lib/bill-extras";
import { isOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { roundMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceItem, InvoiceView, Payment } from "@/lib/types";
import { LateFeeButton, RecordPaymentButton, RestoreLateFeeButton, VoidInvoiceButton, VoidPaymentButton, type LateInfo } from "./payment-actions";
import { BillDiscount } from "./discount-sheet";
import { InvoiceTaxPanel } from "./tax-panel";
import { payLinkReady, payUrl } from "@/lib/pay-link";
import { getInvoiceNotices } from "@/lib/payment-notices";
import { NoticesPanel, ShareBillLink } from "./notices";

export const metadata: Metadata = { title: "ใบวางบิล" };

const STEP_ICON = { bill: FileText, pay: Wallet, receipt: ReceiptText };

/** บิล 1 ใบ: การ์ดดำ (ค้างเท่าไร ของใคร + ปุ่มลัด) → ขั้นตอน → รายการ → ใบเสร็จ · หน้าต่างรับเงินเปิดเมื่อกดปุ่มรับเงินในหน้านี้เท่านั้น */
export default async function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: invData }, { data: itemData }, { data: payData }, settings] = await Promise.all([
    supabase.from("v_invoices").select("*").eq("id", id).maybeSingle(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("payments").select("*").eq("invoice_id", id).order("paid_on").order("created_at"),
    getSettings(),
  ]);
  if (!invData) notFound();
  const inv = invData as InvoiceView;
  const items = (itemData ?? []) as InvoiceItem[];
  const payments = (payData ?? []) as Payment[];
  const { data: tenantRow } = inv.tenant_id
    ? await supabase.from("tenants").select("address").eq("id", inv.tenant_id).maybeSingle()
    : { data: null };
  const tenantAddress = (tenantRow as { address: string | null } | null)?.address ?? null;
  // ค่าปรับจ่ายช้าที่สะสมของบิลนี้ (ระบบใส่ในบิลถัดไปของสัญญานี้ให้)
  const late =
    inv.status !== "void" && inv.contract_id
      ? ((await lateFeesFor(supabase, [inv.contract_id], todayTH())).get(inv.contract_id) ?? []).find((f) => f.invoice_id === inv.id)
      : undefined;

  const owner = await isOwner();
  const lateInfo: LateInfo | undefined = late && owner ? { from: late.from, rate: late.rate, agreed: late.agreed ? late.amount : null } : undefined;
  const waivedUntil = !late && inv.status !== "void" && inv.contract_id ? await lateWaivedUntil(supabase, inv.id) : null;

  const slipPaths = payments.map((p) => p.slip_path).filter((p): p is string => Boolean(p));
  const slipUrls = new Map<string, string>();
  if (slipPaths.length) {
    const { data } = await supabase.storage.from("slips").createSignedUrls(slipPaths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) slipUrls.set(s.path, s.signedUrl);
  }

  const canPay = inv.status === "unpaid" || inv.status === "partial";
  // ลิงก์บิลให้ผู้เช่า + สลิปที่ผู้เช่าแจ้งโอนมา (0037)
  const [notices, link] = await Promise.all([
    canPay ? getInvoiceNotices(inv.id) : Promise.resolve([]),
    canPay && payLinkReady() ? payUrl(inv.id) : Promise.resolve(null),
  ]);
  const hasActivePayments = payments.some((p) => !p.is_void);
  // ใบเสร็จล่าสุด: ปุ่มอยู่บนการ์ดดำ (เดิมต้องเลื่อนลงไปหาในประวัติการรับชำระ)
  const lastReceipt = payments.findLast((p) => !p.is_void);
  const depositSum = items.filter((it) => it.item_type === "deposit").reduce((a, it) => a + Number(it.amount), 0);
  const itemsSum = items.reduce((a, it) => a + Number(it.amount), 0) - depositSum;
  const taxBase = Number(inv.subtotal) - depositSum;
  const hasVat = Number(inv.vat_rate) > 0;
  const hasWht = Number(inv.wht_rate) > 0;
  const taxLocked =
    inv.status === "void"
      ? "ใบนี้ถูกยกเลิกแล้ว"
      : hasActivePayments
        ? "มีการรับชำระแล้ว เปลี่ยนภาษีไม่ได้ (ต้องยกเลิกใบเสร็จก่อน)"
        : null;

  // ส่วนลด: บิลที่ยังจ่ายไม่ครบ (มีภาษีและรับเงินบางส่วนแล้ว = แก้ไม่ได้ เพราะใบเสร็จออกไปแล้ว)
  const canDiscount = owner && canPay && !((hasVat || hasWht) && hasActivePayments);
  const discountSheet = (item?: InvoiceItem) => (
    <BillDiscount
      key={item ? `${item.id}-${item.amount}-${item.description}` : "new"}
      invoiceId={inv.id}
      rent={roundMoney(items.filter((it) => it.item_type === "rent").reduce((a, it) => a + Number(it.amount), 0))}
      max={roundMoney(itemsSum - (item ? Number(item.amount) : 0))}
      deposit={depositSum}
      tax={{ vat: hasVat, inclusive: inv.vat_inclusive, wht: hasWht }}
      paid={Number(inv.paid_amount)}
      item={item && { id: item.id, description: item.description, amount: Number(item.amount) }}
    />
  );

  const steps = invoiceSteps({
    status: inv.status,
    is_overdue: inv.is_overdue,
    slips: notices.length,
  });

  const owed = canPay ? Number(inv.outstanding) : 0;
  const paidPart = canPay && Number(inv.paid_amount) > 0;
  const actions: Quick[] = [
    ...(inv.status === "paid" && lastReceipt ? [{ href: `/print/receipt/${lastReceipt.id}`, icon: Printer, label: "พิมพ์ใบเสร็จ", main: true }] : []),
    ...(inv.status !== "void" ? [{ href: `/print/invoice/${inv.id}`, icon: Send, label: canPay ? "ส่งบิล" : "ใบวางบิล", main: canPay }] : []),
    ...(inv.tenant_phone ? [{ href: `tel:${inv.tenant_phone}`, icon: Phone, label: "โทร" }] : []),
    ...(canPay && lastReceipt ? [{ href: `/print/receipt/${lastReceipt.id}`, icon: Printer, label: "ใบเสร็จ" }] : []),
    { href: `/tenants/${inv.tenant_id}`, icon: UserRound, label: "ผู้เช่า" },
  ];
  // ปุ่มเดียวกัน 2 ที่: มือถือติดล่างจอ · คอมอยู่ใต้การ์ดดำ (จ่ายครบแล้วซ่อนปุ่ม แต่คงหน้าต่างไว้ให้ปิดและขึ้นข้อความได้)
  const payButton = (className: string) => (
    <RecordPaymentButton
      invoiceId={inv.id}
      outstanding={Number(inv.outstanding)}
      today={todayTH()}
      late={lateInfo}
      label={
        <>
          รับเงิน <span className="tabular">{money(inv.outstanding)} บาท</span>
        </>
      }
      triggerClassName={className}
      hidden={!canPay}
    />
  );

  return (
    <>
      <OtherBranchNote branchId={inv.branch_id} here={`/invoices/${inv.id}`} />
      <PageHeader
        back={{ href: `/contracts/${inv.contract_id}`, label: inv.contract_no }}
        title={
          <span className="inline-flex items-center">
            {inv.invoice_no}
            <CopyButton text={inv.invoice_no} label="คัดลอกเลขบิล" className="-my-2 ml-0.5" />
          </span>
        }
      />

      {/* มือถือเรียงเป็นแถวเดียวตาม order · คอม: ซ้าย = ยอดและปุ่ม ขวา = รายการและใบเสร็จ */}
      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="max-lg:contents lg:space-y-4">
          <div className="order-1">
            <HeroCard
              title={inv.tenant_name}
              href={`/tenants/${inv.tenant_id}`}
              sub={inv.unit_code}
              badge={<BillBadge inv={inv} />}
              label={inv.status === "void" ? "ยอดตามบิล" : canPay ? "ยอดค้าง" : "รับเงินครบแล้ว"}
              amount={
                <span className={inv.status === "void" ? "text-muted line-through" : inv.status === "paid" ? "text-ok" : undefined}>
                  {money(canPay ? owed : inv.total)}
                </span>
              }
              footer={<QuickLinks items={actions}>{canDiscount && discountSheet()}</QuickLinks>}
            >
              <div className="mt-1 text-sm text-ink-2">
                ครบกำหนด <span className={inv.is_overdue ? "font-semibold text-bad" : "font-semibold"}>{thDate(inv.due_date)}</span>
              </div>
              {paidPart && (
                <div className="tabular text-sm text-ink-2">
                  รับแล้ว {money(inv.paid_amount)} จาก {money(inv.total)}
                </div>
              )}
            </HeroCard>
          </div>

          {inv.status !== "void" && <div className={canPay ? "max-lg:hidden" : "hidden"}>{payButton("btn btn-brand w-full")}</div>}

          {steps && (
            <Card className="order-3 px-2 py-3.5">
              <IconSteps compact steps={steps.map((s) => ({ ...s, icon: STEP_ICON[s.key] }))} />
            </Card>
          )}

          {late && (
            <section aria-label="ค่าปรับจ่ายช้า" className="order-4 rounded-card border border-warn/25 bg-warn-soft px-4 py-3">
              <div className="flex items-baseline justify-between gap-3 font-semibold">
                <span>ค่าปรับจ่ายช้า {late.days} วัน</span>
                <span className="tabular shrink-0">{money(late.amount)} บาท</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <p className="text-[13px] text-ink-2">
                  {late.agreed ? "ยอดที่ตกลงกัน" : `วันละ ${money(late.rate)} บาท${late.open ? " จนกว่าจะจ่าย" : ""}`} · รวมในบิลใบถัดไปให้เอง
                </p>
                {lateInfo && <LateFeeButton invoiceId={inv.id} late={lateInfo} today={todayTH()} />}
              </div>
            </section>
          )}
          {waivedUntil && (
            <section aria-label="ค่าปรับจ่ายช้า" className="order-4 flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
              <p className="text-sm">
                <b className="font-semibold">ไม่คิดค่าปรับจ่ายช้า</b>
                <span className="block text-[13px] text-muted">ถึง {thDate(waivedUntil)}</span>
              </p>
              {owner && <RestoreLateFeeButton invoiceId={inv.id} />}
            </section>
          )}

          {link && (
            <div className="order-5">
              <ShareBillLink
                url={link}
                text={`ใบวางบิล ${inv.invoice_no} ${settings.business_name}\nยอดที่ต้องชำระ ${money(inv.outstanding)} บาท ครบกำหนด ${thDate(inv.due_date)}\nดูบิล สแกนจ่าย และแนบสลิปได้ที่ลิงก์นี้`}
              />
            </div>
          )}

          {canPay && !taxLocked && (
            <div className="order-8">
              <InvoiceTaxPanel
                key={`${inv.vat_rate}-${inv.vat_inclusive}-${inv.wht_rate}`}
                invoiceId={inv.id}
                itemsSum={itemsSum}
                depositSum={depositSum}
                initial={{ vat: hasVat, inclusive: inv.vat_inclusive, wht: hasWht }}
                hasTaxId={Boolean(settings.tax_id)}
              />
            </div>
          )}

          {/* ยกเลิกบิลอยู่ท้ายหน้าโดยตั้งใจ ไม่ให้กดพลาด */}
          {inv.status !== "void" && !hasActivePayments && (
            <div className="order-9 text-center">
              <VoidInvoiceButton invoiceId={inv.id} />
            </div>
          )}
        </div>

        <div className="max-lg:contents lg:space-y-4">
          {inv.status === "void" && (
            <Alert tone="bad" className="order-2">
              ยกเลิกเมื่อ {thDateTime(inv.voided_at)} · เหตุผล: {inv.void_reason}
            </Alert>
          )}

          <NoticesPanel notices={notices} outstanding={Number(inv.outstanding)} />

          <Card className="order-6 overflow-hidden">
            <CardHeader
              title="รายการในบิล"
              description={inv.period_start ? `รอบ ${thDate(inv.period_start)} – ${thDate(inv.period_end)}` : EXTRA_BILL_LABEL}
            />
            <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <div className="font-medium">{it.description}</div>
                    {it.item_type !== "discount" && (
                      <div className="tabular text-xs text-muted">
                        {num(it.quantity)} × {money(Math.abs(it.unit_price))}
                      </div>
                    )}
                  </div>
                  {it.item_type === "discount" && canDiscount && <div className="ml-auto">{discountSheet(it)}</div>}
                  <span className={`tabular shrink-0 font-medium ${it.amount < 0 ? "text-bad" : ""}`}>{money(it.amount)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1.5 border-t border-line bg-canvas/60 px-4 py-4 text-sm sm:px-5">
              {hasVat && (
                <>
                  <div className="flex justify-between text-muted">
                    <span>มูลค่าก่อนภาษี</span>
                    <span className="tabular">{money(taxBase)}</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>ภาษีมูลค่าเพิ่ม {Number(inv.vat_rate)}%</span>
                    <span className="tabular">{money(inv.vat_amount)}</span>
                  </div>
                </>
              )}
              {hasWht && (
                <>
                  <div className="flex justify-between text-muted">
                    <span>{hasVat ? "รวมเป็นเงิน" : "ค่าเช่าและบริการ"}</span>
                    <span className="tabular">{money(taxBase + Number(inv.vat_amount))}</span>
                  </div>
                  <div className="flex justify-between text-bad">
                    <span>หัก ณ ที่จ่าย {Number(inv.wht_rate)}%</span>
                    <span className="tabular">−{money(inv.wht_amount)}</span>
                  </div>
                </>
              )}
              {depositSum > 0 && (hasVat || hasWht) && (
                <div className="flex justify-between text-muted">
                  <span>เงินประกัน (ไม่คิดภาษี)</span>
                  <span className="tabular">{money(depositSum)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <span>{hasWht ? "ยอดชำระสุทธิ" : "ยอดรวมทั้งสิ้น"}</span>
                <span className="tabular">{money(inv.total)}</span>
              </div>
              {paidPart && (
                <>
                  <div className="flex justify-between text-ok">
                    <span>รับแล้ว</span>
                    <span className="tabular">{money(inv.paid_amount)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-bad">
                    <span>ค้างอยู่</span>
                    <span className="tabular">{money(inv.outstanding)}</span>
                  </div>
                </>
              )}
            </div>
            <dl className="space-y-1 border-t border-line px-4 py-3 text-[13px] sm:px-5">
              <Info label="ออกบิลเมื่อ">{thDate(inv.issue_date)}</Info>
              {tenantAddress && <Info label="ที่อยู่ผู้เช่า">{tenantAddress}</Info>}
              {inv.note && <Info label="หมายเหตุ">{inv.note}</Info>}
              {taxLocked && canPay && (
                <p className="flex items-start gap-1.5 text-muted">
                  <Lock className="mt-0.5 size-3.5 shrink-0" /> {taxLocked}
                </p>
              )}
            </dl>
          </Card>

          {payments.length > 0 && (
            <Card className="order-7">
              <CardHeader title="ใบเสร็จ" />
              <ul className="divide-y divide-line">
                {payments.map((p) => (
                  <li key={p.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-medium ${p.is_void ? "text-muted line-through" : ""}`}>{p.receipt_no}</span>
                          {p.is_void && <Badge tone="bad">ยกเลิก</Badge>}
                        </div>
                        <div className="text-xs text-muted">
                          {thDate(p.paid_on)} · {PAYMENT_METHOD_LABEL[p.method]}
                          {p.reference && ` · อ้างอิง ${p.reference}`}
                        </div>
                        {p.note && <div className="text-xs text-muted">{p.note}</div>}
                        {p.is_void && <div className="text-xs text-bad">เหตุผล: {p.void_reason}</div>}
                      </div>
                      <span className={`tabular shrink-0 font-semibold ${p.is_void ? "text-muted line-through" : "text-ok"}`}>
                        {money(p.amount)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {!p.is_void && (
                        <Link href={`/print/receipt/${p.id}`} className="btn btn-outline btn-sm min-h-10">
                          <Printer className="size-3.5" /> ใบเสร็จ
                        </Link>
                      )}
                      {p.slip_path && slipUrls.get(p.slip_path) && (
                        <a href={slipUrls.get(p.slip_path)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm min-h-10">
                          <Paperclip className="size-3.5" /> ดูสลิป
                        </a>
                      )}
                      {!p.is_void && <VoidPaymentButton paymentId={p.id} receiptNo={p.receipt_no} />}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {/* มือถือ: ปุ่มรับเงินติดล่างจอ ไม่ต้องเลื่อนหา */}
      {inv.status !== "void" && <FormActions className={canPay ? "mt-4 lg:hidden" : "hidden"}>{payButton("btn btn-brand")}</FormActions>}
    </>
  );
}

function BillBadge({ inv }: { inv: InvoiceView }) {
  if (inv.status === "paid") return <DarkBadge tone="ok">จ่ายครบ</DarkBadge>;
  if (inv.status === "void") return <DarkBadge>ยกเลิกแล้ว</DarkBadge>;
  if (inv.is_overdue) return <DarkBadge tone="bad">เลยกำหนด {inv.days_overdue} วัน</DarkBadge>;
  return <DarkBadge>{inv.status === "partial" ? "รับแล้วบางส่วน" : "รอรับเงิน"}</DarkBadge>;
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line">{children}</dd>
    </div>
  );
}
