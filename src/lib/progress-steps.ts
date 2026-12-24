import { money } from "./format";

/** done = เสร็จแล้ว · now = ต้องทำต่อ (ขยับ) · late = เลยกำหนด (แดง ขยับ) · here = อยู่ขั้นนี้ ไม่ต้องทำอะไร · later = ยังไม่ถึง */
export type StepState = "done" | "now" | "late" | "here" | "later";
export type Step<K extends string> = { key: K; label: string; state: StepState };

/** บิล: ออกบิล → รับเงิน → ใบเสร็จ · บิลที่ยกเลิกแล้วไม่มีขั้นตอน (null) */
export function invoiceSteps(inv: {
  status: string;
  outstanding: number;
  is_overdue: boolean;
  days_overdue: number;
  /** สลิปที่ผู้เช่าส่งมาแล้วรอตรวจ */
  slips?: number;
}): Step<"bill" | "pay" | "receipt">[] | null {
  if (inv.status === "void") return null;
  const bill = { key: "bill", label: "ออกบิลแล้ว", state: "done" } as const;
  if (inv.status === "paid")
    return [bill, { key: "pay", label: "รับเงินครบแล้ว", state: "done" }, { key: "receipt", label: "มีใบเสร็จแล้ว", state: "done" }];
  const label = inv.slips
    ? "รอตรวจสลิป"
    : inv.status === "partial"
      ? `ขาดอีก ${money(inv.outstanding)}`
      : inv.is_overdue
        ? `ค้าง ${inv.days_overdue} วัน`
        : "รอรับเงิน";
  return [bill, { key: "pay", label, state: inv.is_overdue ? "late" : "now" }, { key: "receipt", label: "ใบเสร็จ", state: "later" }];
}

/**
 * สัญญา: ทำสัญญา → เงินประกัน → กำลังเช่า → ครบสัญญา · จบแล้ว: ทำสัญญา → เช่าจบ → คืนเงินประกัน
 * ขยับขั้นเดียว: ใกล้หมด/เลยวันหมด มาก่อนเงินประกันที่ยังไม่ได้รับ
 */
export function contractSteps(c: {
  status: string;
  deposit_amount: number;
  deposit_balance: number;
  is_expiring: boolean;
  /** วันที่เหลือถึงวันสิ้นสุด (ติดลบ = เลยแล้ว) */
  daysLeft: number;
  /** วันที่เหลือก่อนเริ่มเช่า (0 หรือติดลบ = เริ่มแล้ว) */
  daysToStart: number;
}): Step<"sign" | "deposit" | "rent" | "end" | "refund">[] {
  const sign = { key: "sign", label: "ทำสัญญา", state: "done" } as const;
  if (c.status !== "active") {
    const over = { key: "end", label: c.status === "cancelled" ? "ยกเลิกแล้ว" : "เช่าจบแล้ว", state: "done" } as const;
    if (c.deposit_balance > 0) return [sign, over, { key: "refund", label: "รอคืนประกัน", state: "now" }];
    return c.deposit_amount > 0 ? [sign, over, { key: "refund", label: "จบเรื่องประกัน", state: "done" }] : [sign, over];
  }
  const expired = c.daysLeft < 0;
  const ending = expired || c.is_expiring;
  const noDeposit = c.deposit_amount > 0 && c.deposit_balance <= 0;
  return [
    sign,
    ...(c.deposit_amount > 0
      ? [
          {
            key: "deposit",
            label: noDeposit ? "รอเงินประกัน" : "รับเงินประกัน",
            state: noDeposit ? (ending ? "here" : "now") : "done",
          } as const,
        ]
      : []),
    c.daysToStart > 0
      ? { key: "rent", label: `เริ่มอีก ${c.daysToStart} วัน`, state: "later" }
      : { key: "rent", label: "กำลังเช่า", state: ending ? "done" : "here" },
    {
      key: "end",
      label: expired ? `เลยมา ${-c.daysLeft} วัน` : !ending ? "ครบสัญญา" : c.daysLeft === 0 ? "หมดวันนี้" : `เหลือ ${c.daysLeft} วัน`,
      state: expired ? "late" : ending ? "now" : "later",
    },
  ];
}
