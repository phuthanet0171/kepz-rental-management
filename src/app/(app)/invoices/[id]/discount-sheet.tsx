"use client";

import { Tag } from "lucide-react";
import { useState } from "react";
import { DiscountField } from "@/components/discount-field";
import { QUICK_BUTTON } from "@/components/quick-links";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { discountAmount, discountLabel, isAutoLabel, NO_DISCOUNT, type Discount } from "@/lib/discount";
import { money } from "@/lib/format";
import { computeTax, type TaxChoice } from "@/lib/tax";
import { saveInvoiceDiscount } from "../actions";

/**
 * ให้ส่วนลดในบิลที่ยังจ่ายไม่ครบ · item = แก้หรือเอาส่วนลดรายการนั้นออก
 * max = ยอดที่ลดได้ (ค่าเช่าและค่าใช้จ่าย ไม่รวมเงินประกัน หลังหักส่วนลดรายการอื่น) · rent = ค่าเช่าในบิล ใช้คิด %
 */
export function BillDiscount({
  invoiceId,
  max,
  rent,
  deposit,
  tax,
  paid,
  item,
}: {
  invoiceId: string;
  max: number;
  rent: number;
  deposit: number;
  tax: TaxChoice;
  paid: number;
  item?: { id: string; description: string; amount: number };
}) {
  const [d, setD] = useState<Discount>(item ? { unit: "baht", text: String(Math.abs(item.amount)) } : NO_DISCOUNT);
  const [label, setLabel] = useState(item && !isAutoLabel(item.description) ? item.description : "");
  const amount = discountAmount(d, rent || max);
  const left = computeTax(max - amount, tax, undefined, deposit).total - paid;
  // ยังไม่ได้แก้ตัวเลข = ข้อความเดิม (ส่วนลด 10% ที่บันทึกไว้เป็นบาท ไม่ให้กลายเป็น "ส่วนลด")
  const auto = item && isAutoLabel(item.description) && amount === Math.abs(item.amount) && d.unit === "baht" ? item.description : discountLabel(d);
  const ok = amount > 0 && amount <= max && left >= 0;

  return (
    <Sheet
      title={item ? "แก้ส่วนลด" : "ให้ส่วนลด"}
      triggerClassName={item ? "btn btn-ghost btn-sm -my-1.5 min-h-10 shrink-0" : QUICK_BUTTON}
      trigger={
        item ? (
          "แก้"
        ) : (
          <>
            <Tag strokeWidth={1.8} />
            ส่วนลด
          </>
        )
      }
    >
      {(close) => (
        <div className="space-y-3">
          <ActionForm
            action={saveInvoiceDiscount}
            onSuccess={() => {
              close();
              if (!item) {
                setD(NO_DISCOUNT);
                setLabel("");
              }
              toast("บันทึกส่วนลดแล้ว", { tone: "ok" });
            }}
          >
            <input type="hidden" name="invoice_id" value={invoiceId} />
            <input type="hidden" name="item_id" value={item?.id ?? ""} />
            <input type="hidden" name="amount" value={String(amount)} />
            <input type="hidden" name="label" value={label.trim() || auto} />
            <DiscountField base={rent || max} max={max} of={rent ? "ค่าเช่า" : "ยอดบิล"} value={d} onChange={setD} autoFocus />
            <Field label="ชื่อโปร (ไม่บังคับ)" hint="ขึ้นในบิลและใบเสร็จของผู้เช่า">
              <input className="input" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="เช่น โปรปีใหม่" />
            </Field>
            <div className="flex items-baseline justify-between gap-3 rounded-2xl bg-canvas px-4 py-3">
              <span className="text-sm text-muted">ผู้เช่าต้องจ่ายอีก</span>
              <b className="tabular text-lg">{money(Math.max(left, 0))} บาท</b>
            </div>
            {amount > 0 && amount <= max && left < 0 && <p className="text-sm font-medium text-bad">รับเงินไปแล้ว {money(paid)} บาท ลดเหลือน้อยกว่านี้ไม่ได้</p>}
            <SubmitButton className="btn btn-primary w-full" disabled={!ok}>
              บันทึกส่วนลด
            </SubmitButton>
          </ActionForm>
          {item && (
            <ActionForm
              action={saveInvoiceDiscount}
              onSuccess={() => {
                close();
                toast("เอาส่วนลดออกแล้ว", { tone: "ok" });
              }}
            >
              <input type="hidden" name="invoice_id" value={invoiceId} />
              <input type="hidden" name="item_id" value={item.id} />
              <input type="hidden" name="amount" value="0" />
              <SubmitButton className="btn btn-ghost w-full text-bad">เอาส่วนลดออก</SubmitButton>
            </ActionForm>
          )}
        </div>
      )}
    </Sheet>
  );
}
