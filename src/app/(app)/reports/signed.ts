import { money } from "@/lib/format";

/** จำนวนเงินมีเครื่องหมายลบ (ขาดทุน) */
export function signed(n: number) {
  return `${n < 0 ? "−" : ""}${money(Math.abs(n))}`;
}
