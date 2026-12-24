"use client";

import { Lock, Send } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { TaxPicker, TaxSummary } from "@/components/tax-picker";
import { Alert, Card, CardHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import { setInvoiceTax } from "../actions";

/** เลือกภาษีก่อนพิมพ์/ส่งใบวางบิล (แก้ได้จนกว่าจะมีการรับชำระ) */
export function InvoiceTaxPanel({
  invoiceId,
  itemsSum,
  depositSum = 0,
  initial,
  lockedReason,
  hasTaxId,
  payButton,
  voidButton,
  mobileBar = false,
  paid = false,
}: {
  invoiceId: string;
  itemsSum: number;
  depositSum?: number;
  initial: TaxChoice;
  lockedReason: string | null;
  hasTaxId: boolean;
  /** ปุ่มรับชำระ แสดงใต้ปุ่มพิมพ์ใบวางบิล (ซ่อนระหว่างแก้ภาษีที่ยังไม่บันทึก) */
  payButton?: ReactNode;
  /** ปุ่มยกเลิกบิล อยู่ล่างสุด แยกห่างจากปุ่มหลัก */
  voidButton?: ReactNode;
  /**
   * มือถือ: การ์ดนี้เหลือแค่ภาษี (อยู่ใต้รายการในบิล) เพราะแถบล่างมีปุ่มส่งบิล/รับชำระอยู่แล้ว
   * จึงซ่อนปุ่มสองตัวนั้นบนมือถือ · ปุ่มยกเลิกบิลบนมือถือหน้าบิลวางไว้ท้ายหน้าเอง (ไม่ให้ปุ่มแดงอยู่บนๆ) · คอมเหมือนเดิม
   * ซ่อนเฉพาะตัวปุ่ม ไม่ซ่อนกล่องครอบ: หน้าต่างรับเงิน (?pay=1 เปิดเอง) อยู่ข้างในกล่องเดียวกัน
   */
  mobileBar?: boolean;
  /** จ่ายครบแล้ว */
  paid?: boolean;
}) {
  const [tax, setTax] = useState<TaxChoice>(initial);
  const [saved, setSaved] = useState<TaxChoice>(initial);
  const dirty = tax.vat !== saved.vat || tax.wht !== saved.wht || (tax.vat && tax.inclusive !== saved.inclusive);
  const t = computeTax(itemsSum, tax, undefined, depositSum);

  return (
    // จ่ายครบแล้ว: ปุ่มเปิดบิล/ใบเสร็จอยู่บนสุดของหน้าแล้ว ซ่อนทั้งการ์ด (คงหน้าต่างรับเงินไว้ให้ปิดและขึ้นข้อความได้)
    <Card className={paid ? "hidden" : undefined}>
      <CardHeader
        title={
          mobileBar ? (
            <>
              <span className="lg:hidden">ภาษี</span>
              <span className="max-lg:hidden">{payButton ? "ส่งบิลและรับเงิน" : "ภาษีและใบวางบิล"}</span>
            </>
          ) : payButton ? (
            "ส่งบิลและรับเงิน"
          ) : (
            "ภาษีและใบวางบิล"
          )
        }
      />
      <ActionForm
        action={setInvoiceTax}
        resetOnSuccess={false}
        onSuccess={() => setSaved(tax)}
        className="space-y-4 px-4 pt-4 pb-4 sm:px-5 sm:pt-5 sm:pb-5"
      >
        <input type="hidden" name="id" value={invoiceId} />
        {lockedReason ? (
          <p className="flex items-start gap-2 text-xs text-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0" /> {lockedReason}
          </p>
        ) : (
          // ส่วนใหญ่ไม่มีภาษี: ย่อไว้บรรทัดเดียว กดเปิดเมื่อต้องใช้ (หน้าตาเดียวกับหน้าทำสัญญา)
          <details className="group rounded-xl border border-line px-3.5 py-2.5">
            <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-2 text-sm select-none">
              <span>
                <span className="text-muted">ภาษีในบิล: </span>
                <b>{[tax.vat && `VAT ${VAT_RATE}%`, tax.wht && `หัก ณ ที่จ่าย ${WHT_RATE}%`].filter(Boolean).join(" · ") || "ไม่มี"}</b>
              </span>
              <span className="text-xs font-medium underline underline-offset-2 group-open:hidden">เปลี่ยน</span>
            </summary>
            <div className="space-y-3 pt-3 pb-1">
              <TaxPicker value={tax} onChange={setTax} stacked />
              <TaxSummary t={t} choice={tax} className="rounded-xl bg-canvas px-3.5 py-3" />
            </div>
          </details>
        )}
        {tax.vat && !hasTaxId && !lockedReason && (
          <Alert tone="warn">กรอกเลขประจำตัวผู้เสียภาษีของกิจการที่ ตั้งค่า → ข้อมูลกิจการ ก่อนใช้ VAT</Alert>
        )}

        {dirty ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <SubmitButton className="btn btn-primary w-full" pendingText="กำลังบันทึก…">
              บันทึกภาษี
            </SubmitButton>
            <button type="button" className="btn btn-outline w-full" onClick={() => setTax(saved)}>
              ยกเลิก
            </button>
          </div>
        ) : null}
        {dirty && <p className="text-center text-xs text-muted">บันทึกก่อน แล้วจึงส่งหรือพิมพ์ใบวางบิลได้</p>}
      </ActionForm>
      {/* ปุ่มที่เปิดฟอร์มของตัวเอง ต้องอยู่นอกฟอร์มภาษี (ฟอร์มซ้อนกันจะส่งข้อมูลไม่ได้) */}
      {!dirty && (
        <div className={`space-y-2 px-4 pb-4 sm:px-5 sm:pb-5 ${mobileBar ? "max-lg:pb-0" : ""}`}>
          <Link href={`/print/invoice/${invoiceId}`} className={`btn btn-primary w-full ${mobileBar ? "max-lg:hidden" : ""}`}>
            <Send className="size-4" /> ส่งบิลให้ผู้เช่า / พิมพ์
          </Link>
          {payButton}
          {voidButton && <div className={`mt-3 border-t border-line pt-3 ${mobileBar ? "max-lg:hidden" : ""}`}>{voidButton}</div>}
        </div>
      )}
    </Card>
  );
}
