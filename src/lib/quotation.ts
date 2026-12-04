/** ใบเสนอราคาค่าเช่าสำหรับผู้เช่าใหม่ (ยังไม่บันทึกในฐานข้อมูล: ส่งข้อมูลจากฟอร์มไปหน้าเอกสารผ่านที่เก็บในเบราว์เซอร์) */
export type Quotation = {
  no: string;
  issueDate: string;
  validUntil: string;
  customerName: string;
  customerPhone: string;
  branchName: string;
  unitLabel: string;
  monthlyRent: number;
  deposit: number;
  months: number;
  startDate: string;
  note: string;
};

/** ที่ส่งข้อมูลไปหน้าเอกสาร แยกตามบัญชี (บัญชีอื่นในเครื่องเดียวกันเปิดไม่เห็น) */
export const QUOTE_KEY = "kepz:quotation";
export const quoteKey = (userId: string) => `${QUOTE_KEY}:${userId}`;

/** เลขที่ใบเสนอราคาจากวันเวลา เช่น QT2569-1130-1425 */
export function quoteNo(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `QT${d.getFullYear() + 543}-${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
