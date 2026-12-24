import { OtherBranchNote } from "@/components/branch-note";
import { FileText, Paperclip, Phone, Printer, ReceiptText, Send, StickyNote, Wallet } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceStatusBadge } from "@/components/status";
import { Alert, Badge, Card, CardHeader, FormActions, PageHeader } from "@/components/ui";
import { IconSteps } from "@/components/ui/icon-steps";
import { invoiceSteps } from "@/lib/progress-steps";
import { EXTRA_BILL_LABEL, money, num, PAYMENT_METHOD_LABEL, thDate, thDateTime, todayTH } from "@/lib/format";
import { lateFeesFor } from "@/lib/bill-extras";
import { getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceItem, InvoiceView, Payment } from "@/lib/types";
import { RecordPaymentButton, VoidInvoiceButton, VoidPaymentButton } from "./payment-actions";
import { InvoiceTaxPanel } from "./tax-panel";
import { formatPhone } from "@/lib/thai-validate";
import { payLinkReady, payUrl } from "@/lib/pay-link";
import { getInvoiceNotices } from "@/lib/payment-notices";
import { NoticesPanel, ShareBillLink } from "./notices";

export const metadata: Metadata = { title: "ใบวางบิล" };

const STEP_ICON = { bill: FileText, pay: Wallet, receipt: ReceiptText };

export default async function InvoicePage({ params, searchParams }: PageProps<"/invoices/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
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
  // ที่อยู่ผู้เช่า แสดงในกรอบผู้เช่า (ชื่อ เบอร์ ที่อยู่ อยู่ที่เดียว)
  const { data: tenantRow } = inv.tenant_id
    ? await supabase.from("tenants").select("address").eq("id", inv.tenant_id).maybeSingle()
    : { data: null };
  const tenantAddress = (tenantRow as { address: string | null } | null)?.address ?? null;
  // ค่าปรับจ่ายช้าที่สะสมของบิลนี้ (ระบบใส่ในบิลถัดไปของสัญญานี้ให้)
  const late =
    inv.status !== "void" && inv.contract_id
      ? ((await lateFeesFor(supabase, [inv.contract_id], todayTH())).get(inv.contract_id) ?? []).find((f) => f.invoice_id === inv.id)
      : undefined;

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
  // ใบเสร็จล่าสุด: ปุ่มพิมพ์อยู่บนสุดของหน้า (เดิมต้องเลื่อนลงไปหาในประวัติการรับชำระ)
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

  const steps = invoiceSteps({
    status: inv.status,
    outstanding: Number(inv.outstanding),
    is_overdue: inv.is_overdue,
    days_overdue: inv.days_overdue,
    slips: notices.length,
  });

  return (
    <>
      <OtherBranchNote branchId={inv.branch_id} here={`/invoices/${inv.id}`} />
      <PageHeader
        back={{ href: `/contracts/${inv.contract_id}`, label: inv.contract_no }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center">
              {inv.invoice_no}
              <CopyButton text={inv.invoice_no} label="คัดลอกเลขบิล" className="-my-2 ml-0.5" />
            </span>
            <InvoiceStatusBadge status={inv.status} overdue={inv.is_overdue} days={inv.days_overdue} />
          </span>
        }
        subtitle={`${inv.unit_code} · ${inv.tenant_name}`}
        actions={
          lastReceipt && (
            <>
              <Link href={`/print/receipt/${lastReceipt.id}`} className={`btn ${canPay ? "btn-outline" : "btn-brand"}`}>
                <Printer className="size-4" /> {payments.filter((p) => !p.is_void).length > 1 ? "ใบเสร็จล่าสุด" : "พิมพ์ใบเสร็จ"}
              </Link>
              <Link href={`/print/invoice/${inv.id}`} className="btn btn-outline">
                <Send className="size-4" /> ใบวางบิล
              </Link>
            </>
          )
        }
      />

      {inv.status === "void" && (
        <Alert tone="bad" className="mb-4">
          ใบวางบิลนี้ถูกยกเลิกเมื่อ {thDateTime(inv.voided_at)} · เหตุผล: {inv.void_reason}
        </Alert>
      )}

      {late && (
        <Alert tone="warn" className="mb-4">
          {late.open ? "ค้างชำระเกินกำหนด" : "ชำระช้ากว่ากำหนด"} {late.days} วัน · ค่าปรับ {money(late.rate)} บาท/วัน รวม{" "}
          <b className="tabular">{money(late.amount)} บาท</b>
          {late.open ? " (ยังเพิ่มขึ้นทุกวันจนกว่าจะชำระ)" : ""} · ระบบใส่ในบิลถัดไปของสัญญานี้ให้ ลบออกได้ตอนออกบิล
        </Alert>
      )}

      <NoticesPanel notices={notices} outstanding={Number(inv.outstanding)} />

      {/* ข้อมูลหลักของบิล ไว้บนสุดให้เห็นทันทีที่เข้าหน้า */}
      <Card className="mb-4 overflow-hidden">
        {steps && (
          <div className="border-b border-line px-2 py-4">
            <IconSteps steps={steps.map((s) => ({ ...s, icon: STEP_ICON[s.key] }))} className="mx-auto max-w-xl" />
          </div>
        )}
        <div className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
          <InfoTile label={inv.status === "void" ? "ยอดตามบิล" : "ยอดคงค้าง"} highlight={inv.status !== "void" && Number(inv.outstanding) > 0}>
            <span className="tabular">{money(inv.status === "void" ? inv.total : inv.outstanding)}</span>
            <span className="ml-1 text-sm font-medium">บาท</span>
          </InfoTile>
          <InfoTile label="ครบกำหนดชำระ">
            <span className={inv.is_overdue ? "text-bad" : undefined}>{thDate(inv.due_date)}</span>
            {inv.is_overdue && <span className="block text-xs font-medium text-bad">เกินกำหนด {inv.days_overdue} วัน</span>}
          </InfoTile>
          <InfoTile label="รอบบิล">
            {inv.period_start ? (
              <span className="text-[15px]">
                {thDate(inv.period_start)} – {thDate(inv.period_end)}
              </span>
            ) : (
              <span className="text-[15px]">{EXTRA_BILL_LABEL}</span>
            )}
            <span className="block text-xs font-normal text-muted">ออกเมื่อ {thDate(inv.issue_date)}</span>
          </InfoTile>
          <InfoTile label="ผู้เช่า">
            <Link href={`/tenants/${inv.tenant_id}`} className="block truncate text-[15px] underline-offset-2 hover:underline">
              {inv.tenant_name}
            </Link>
            <span className="flex flex-wrap items-center gap-0.5">
              <a href={`tel:${inv.tenant_phone}`} className="tap tabular gap-1 text-sm font-medium whitespace-nowrap text-ink-2 underline-offset-2 hover:underline">
                <Phone className="size-3.5 shrink-0" /> {formatPhone(inv.tenant_phone)}
              </a>
              <CopyButton text={inv.tenant_phone} label="คัดลอกเบอร์" className="-my-2 h-8 min-w-8 max-sm:hidden" />
            </span>
            {tenantAddress && (
              <span className="mt-1 block text-xs leading-snug font-normal whitespace-pre-line text-muted">
                ที่อยู่ {tenantAddress}
              </span>
            )}
          </InfoTile>
        </div>
        {inv.note && (
          <div className="flex gap-2 border-t border-line bg-canvas/60 px-4 py-2.5 text-sm sm:px-5">
            <StickyNote className="mt-0.5 size-4 shrink-0 text-muted" />
            <span>
              <span className="text-muted">หมายเหตุ: </span>
              {inv.note}
            </span>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* มือถือ: รายการ → พิมพ์/รับชำระ → ประวัติใบเสร็จ · คอม: ซ้าย 2 ส่วน ขวา 1 ส่วน */}
        <div className="max-lg:contents lg:col-span-2 lg:space-y-4">
          <Card className="overflow-hidden max-lg:order-1">
            <CardHeader title="รายการ" />
            <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <div className="font-medium">{it.description}</div>
                    <div className="tabular text-xs text-muted">
                      {num(it.quantity)} × {money(Math.abs(it.unit_price))}
                    </div>
                  </div>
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
              <div className="flex justify-between text-ok">
                <span>ชำระแล้ว</span>
                <span className="tabular">{money(inv.paid_amount)}</span>
              </div>
              {inv.status !== "void" && (
                <div className={`flex justify-between font-semibold ${Number(inv.outstanding) > 0 ? "text-bad" : "text-ok"}`}>
                  <span>คงค้าง</span>
                  <span className="tabular">{money(inv.outstanding)}</span>
                </div>
              )}
            </div>
          </Card>

          <Card className="max-lg:order-3">
            <CardHeader title="การรับเงิน / ใบเสร็จ" description={`${payments.length} รายการ`} />
            {payments.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการชำระ</p>
            ) : (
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
                        <Link href={`/print/receipt/${p.id}`} className="btn btn-outline btn-sm">
                          <Printer className="size-3.5" /> ใบเสร็จ
                        </Link>
                      )}
                      {p.slip_path && slipUrls.get(p.slip_path) && (
                        <a href={slipUrls.get(p.slip_path)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                          <Paperclip className="size-3.5" /> ดูสลิป
                        </a>
                      )}
                      {!p.is_void && <VoidPaymentButton paymentId={p.id} receiptNo={p.receipt_no} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* มือถือ: แยกการ์ดในคอลัมน์ขวาออกมาเรียงเอง · ภาษีพับเป็นบรรทัดเดียวใต้รายการ (ส่วนใหญ่ไม่ใช้) */}
        <div className="max-lg:contents lg:space-y-4">
          {link && (
            <div className="max-lg:order-2">
              <ShareBillLink
                url={link}
                text={`ใบวางบิล ${inv.invoice_no} ${settings.business_name}\nยอดที่ต้องชำระ ${money(inv.outstanding)} บาท ครบกำหนด ${thDate(inv.due_date)}\nดูบิล สแกนจ่าย และแนบสลิปได้ที่ลิงก์นี้`}
              />
            </div>
          )}
          <div className="max-lg:order-2">
          <InvoiceTaxPanel
            key={`${inv.vat_rate}-${inv.vat_inclusive}-${inv.wht_rate}`}
            invoiceId={inv.id}
            itemsSum={itemsSum}
            depositSum={depositSum}
            initial={{ vat: hasVat, inclusive: inv.vat_inclusive, wht: hasWht }}
            lockedReason={taxLocked}
            hasTaxId={Boolean(settings.tax_id)}
            mobileBar={!taxLocked && canPay}
            paid={inv.status === "paid"}
            payButton={
              inv.status !== "void" && (
                <RecordPaymentButton
                  invoiceId={inv.id}
                  outstanding={Number(inv.outstanding)}
                  today={todayTH()}
                  label="รับเงิน"
                  triggerClassName={`btn btn-brand w-full ${!taxLocked && canPay ? "max-lg:hidden" : ""}`}
                  hidden={!canPay}
                  autoOpen={canPay && sp.pay === "1"}
                />
              )
            }
            voidButton={
              inv.status !== "void" &&
              !hasActivePayments && <VoidInvoiceButton invoiceId={inv.id} triggerClassName="btn btn-danger w-full" />
            }
          />
          </div>
        </div>
      </div>

      {/* มือถือ: ปุ่มยกเลิกบิลอยู่ท้ายหน้า ไม่ปนกับการ์ดภาษี (เงื่อนไขเดียวกับ mobileBar ของการ์ดภาษี) */}
      {!taxLocked && canPay && (
        <div className="mt-4 lg:hidden">
          <VoidInvoiceButton invoiceId={inv.id} triggerClassName="btn btn-danger w-full" />
        </div>
      )}

      {/* มือถือ: ปุ่มรับชำระติดล่างจอ ไม่ต้องเลื่อนผ่านรายการก่อน (ซ่อนเมื่อชำระครบ แต่คงหน้าต่างไว้ให้เปิดใบเสร็จต่อได้) */}
      {inv.status !== "void" && (
        <FormActions
          className={canPay ? "mt-4 lg:hidden" : "hidden"}
          summary={
            <>
              <span className="text-muted">ยอดคงค้าง</span>
              <span className="tabular font-bold">{money(inv.outstanding)} บาท</span>
            </>
          }
        >
          {canPay && (
            <Link href={`/print/invoice/${inv.id}`} className="btn btn-outline max-lg:flex-none!">
              <Send className="size-4" /> ส่งบิล
            </Link>
          )}
          <RecordPaymentButton
            invoiceId={inv.id}
            outstanding={Number(inv.outstanding)}
            today={todayTH()}
            label="รับเงิน"
            triggerClassName="btn btn-brand"
            hidden={!canPay}
          />
        </FormActions>
      )}
    </>
  );
}

function InfoTile({ label, highlight, children }: { label: string; highlight?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 border-b border-line px-4 py-3.5 sm:border-b-0 sm:px-5 ${highlight ? "bg-brand-soft" : ""}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 text-lg leading-snug font-bold">{children}</div>
    </div>
  );
}
