"use client";

import { useState } from "react";
import { TaxPicker, TaxSummary } from "@/components/tax-picker";
import { Alert, Card } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import { setInvoiceTax } from "../actions";

/** ภาษีในบิล: ส่วนใหญ่ไม่มี จึงย่อไว้บรรทัดเดียว กดเปลี่ยนเมื่อต้องใช้ (หน้าบิลแสดงเฉพาะตอนที่ยังไม่มีการรับเงิน) */
export function InvoiceTaxPanel({
  invoiceId,
  itemsSum,
  depositSum = 0,
  initial,
  hasTaxId,
}: {
  invoiceId: string;
  itemsSum: number;
  depositSum?: number;
  initial: TaxChoice;
  hasTaxId: boolean;
}) {
  const [tax, setTax] = useState<TaxChoice>(initial);
  const [saved, setSaved] = useState<TaxChoice>(initial);
  const dirty = tax.vat !== saved.vat || tax.wht !== saved.wht || (tax.vat && tax.inclusive !== saved.inclusive);
  const t = computeTax(itemsSum, tax, undefined, depositSum);

  return (
    <Card>
      <ActionForm action={setInvoiceTax} resetOnSuccess={false} onSuccess={() => setSaved(tax)} className="px-4 sm:px-5">
        <input type="hidden" name="id" value={invoiceId} />
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-sm select-none [&::-webkit-details-marker]:hidden">
            <span>
              <span className="text-muted">ภาษีในบิล: </span>
              <b>{[tax.vat && `VAT ${VAT_RATE}%`, tax.wht && `หัก ณ ที่จ่าย ${WHT_RATE}%`].filter(Boolean).join(" · ") || "ไม่มี"}</b>
            </span>
            <span className="font-medium underline underline-offset-2 group-open:hidden">เปลี่ยน</span>
          </summary>
          <div className="space-y-3 pb-4">
            <TaxPicker value={tax} onChange={setTax} stacked />
            <TaxSummary t={t} choice={tax} className="rounded-xl bg-canvas px-3.5 py-3" />
            {tax.vat && !hasTaxId && <Alert tone="warn">กรอกเลขประจำตัวผู้เสียภาษีของกิจการที่ ตั้งค่า → ข้อมูลกิจการ ก่อนใช้ VAT</Alert>}
          </div>
        </details>
        {dirty && (
          <div className="space-y-2 pb-4">
            <div className="grid grid-cols-2 gap-2">
              <SubmitButton className="btn btn-primary w-full" pendingText="กำลังบันทึก…">
                บันทึกภาษี
              </SubmitButton>
              <button type="button" className="btn btn-outline w-full" onClick={() => setTax(saved)}>
                ยกเลิก
              </button>
            </div>
            <p className="text-center text-xs text-muted">บันทึกก่อน แล้วจึงส่งบิลหรือรับเงิน</p>
          </div>
        )}
      </ActionForm>
    </Card>
  );
}
