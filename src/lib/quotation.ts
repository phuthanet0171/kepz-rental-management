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
  /** วันสิ้นสุดที่เลือกเอง (ใบเก่าไม่มี = คิดจาก months) */
  endDate?: string;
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

/** ใบเสนอราคาที่ออกล่าสุดของบัญชีนี้ในเครื่องนี้ (ไม่ได้เก็บในฐานข้อมูล) ล่าสุดก่อน ไม่เกิน 20 ใบ */
export const quoteHistoryKey = (userId: string) => `${QUOTE_KEY}:history:${userId}`;
const HISTORY_MAX = 20;

export function readQuoteHistory(userId: string): Quotation[] {
  try {
    const v = JSON.parse(localStorage.getItem(quoteHistoryKey(userId)) ?? "[]");
    return Array.isArray(v) ? (v as Quotation[]) : [];
  } catch {
    return [];
  }
}

/** เก็บใบนี้ไว้ในประวัติ (เลขเดียวกันแทนที่ของเดิม) แล้วตั้งเป็นใบที่หน้าเอกสารจะเปิด */
export function rememberQuote(userId: string, q: Quotation) {
  localStorage.removeItem(QUOTE_KEY);
  localStorage.setItem(quoteKey(userId), JSON.stringify(q));
  const list = [q, ...readQuoteHistory(userId).filter((x) => x.no !== q.no)].slice(0, HISTORY_MAX);
  try {
    localStorage.setItem(quoteHistoryKey(userId), JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event(QUOTE_HISTORY_EVENT));
}

/** แจ้งรายการประวัติในหน้าเดียวกันให้อ่านใหม่ (storage event แจ้งเฉพาะแท็บอื่น) */
export const QUOTE_HISTORY_EVENT = "kepz:quotation-history";
export function subscribeQuoteHistory(cb: () => void) {
  window.addEventListener(QUOTE_HISTORY_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(QUOTE_HISTORY_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
