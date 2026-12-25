import { rentLine } from "./due-date";
import { computeTax, VAT_RATE, type TaxChoice } from "./tax";
import type { BillingDue } from "./types";

/** ค่าน้ำไฟ + ค่าปรับ ที่จะรวมในบิลของสัญญานั้น */
export type DueExtra = { amount: number; text: string };

/** ยอดของบิลที่กำลังจะออก: ค่าเช่าของรอบ + ค่าน้ำไฟ/ค่าปรับ + ภาษี · รอบไม่เต็มที่คิดเองไม่ได้ = ค่าเช่า 0 (ออกทีละใบ) */
export function dueAmount(r: BillingDue, extra?: DueExtra, tax?: TaxChoice) {
  const sum = (rentLine(r)?.amount ?? 0) + (extra?.amount ?? 0);
  return tax && (tax.vat || tax.wht) ? computeTax(sum, tax, VAT_RATE).total : sum;
}
