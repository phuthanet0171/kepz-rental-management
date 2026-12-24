import { addDays, addMonths, daysBetween } from "./format";

/** ช่วงวันที่นับทั้งวันแรกและวันสุดท้าย เป็นกี่เดือนเต็ม กับอีกกี่วัน (1 ม.ค. – 31 ม.ค. = 1 เดือน) */
export function spanOf(start: string, end: string): { months: number; days: number } | null {
  if (!start || !end || end < start) return null;
  const until = addDays(end, 1);
  let months = Math.max(0, Math.floor(daysBetween(start, until) / 31));
  while (addMonths(start, months + 1) <= until) months++;
  return { months, days: daysBetween(addMonths(start, months), until) };
}

/** "1 ปี" "3 เดือน 10 วัน" "45 วัน" ว่าง = ช่วงไม่ถูกต้อง */
export function spanText(start: string, end: string): string {
  const s = spanOf(start, end);
  if (!s) return "";
  const years = Math.floor(s.months / 12);
  const months = s.months % 12;
  return [years && `${years} ปี`, months && `${months} เดือน`, s.days && `${s.days} วัน`].filter(Boolean).join(" ");
}

/** วันสุดท้ายของสัญญา n เดือน ที่เริ่มวันนี้ */
export function endAfterMonths(start: string, months: number): string {
  return addDays(addMonths(start, months), -1);
}

/**
 * เปลี่ยนวันเริ่มแล้ววันสิ้นสุดควรเป็นวันไหน
 * ช่วงเดิมเต็มเดือนพอดี (1 เดือน, 1 ปี) = คงระยะเดิม · ผู้ใช้เลือกวันสิ้นสุดเอง = คงวันนั้นไว้ ยกเว้นตกก่อนวันเริ่ม
 */
export function shiftEnd(oldStart: string, oldEnd: string, start: string): string {
  const s = spanOf(oldStart, oldEnd);
  if (!s || !start) return oldEnd;
  if (s.months > 0 && s.days === 0) return endAfterMonths(start, s.months);
  return oldEnd >= start ? oldEnd : addDays(start, daysBetween(oldStart, oldEnd));
}
