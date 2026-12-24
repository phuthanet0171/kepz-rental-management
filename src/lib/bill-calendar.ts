import { dueDateFor, type DueRule } from "./due-date";
import { addDays, addMonths, daysBetween } from "./format";

export type BillDay = { date: string; kind: "bill" | "wait" | "due" | "late" };
export type BillCalendar = { start: string; due: string; days: BillDay[] };

/** รอบบิลถัดไปเริ่มวันไหน (วันที่ออกบิลของเดือนนี้ ถ้าผ่านมาแล้วหรือเป็นวันนี้ = เดือนหน้า) */
export function nextBillDate(billDay: number, today: string): string {
  const first = `${today.slice(0, 7)}-01`;
  const base = Number(today.slice(8, 10)) < billDay ? first : addMonths(first, 1);
  return addDays(base, billDay - 1);
}

/**
 * ปฏิทิน 1 รอบบิลสำหรับหน้าตั้งค่า: วันออกบิล → วันสุดท้ายที่ต้องจ่าย → วันที่เริ่มปรับ
 * ครบกำหนดหลังรอบนี้ (ให้เวลานานกว่า 1 เดือน) = ในปฏิทินไม่มีวันครบกำหนด ดูวันที่จาก due
 */
export function billCalendar(billDay: number, rule: DueRule, today: string): BillCalendar {
  const start = nextBillDate(billDay, today);
  const due = dueDateFor(rule, start, start);
  const len = daysBetween(start, addMonths(start, 1));
  const days = Array.from({ length: len }, (_, i): BillDay => {
    const date = addDays(start, i);
    return { date, kind: date === due ? "due" : i === 0 ? "bill" : date < due ? "wait" : "late" };
  });
  return { start, due, days };
}
