/**
 * สัดส่วนรายรับ-รายจ่ายของเดือน (ช่องน้ำในหน้าภาพรวม)
 * kept = เหลือกี่บาทจากทุก 100 บาทที่รับ · spent = จ่ายกี่บาทจากทุก 100 บาท (เกิน 100 ได้) · ไม่มีรายรับ = null
 */
export function moneyFlow(income: number, expense: number) {
  if (income <= 0) return { kept: null, spent: null };
  let spent = Math.round((expense / income) * 100);
  // จ่ายไปบ้าง/เหลือบ้าง ต้องไม่ปัดเป็น 0 หรือ 100 พอดี
  if (expense > 0 && spent === 0) spent = 1;
  if (expense < income && spent === 100) spent = 99;
  if (expense > income && spent === 100) spent = 101;
  return { kept: Math.max(0, 100 - spent), spent };
}
