/**
 * สัดส่วนรายรับ-รายจ่ายของเดือน (การ์ดน้ำ + เหรียญ 10 เหรียญ หน้าภาพรวม)
 * kept = เหลือกี่บาทจากทุก 100 บาทที่รับ · spent = จ่ายกี่บาทจากทุก 100 บาท (เกิน 100 ได้) · ไม่มีรายรับ = null
 * coins = 10 เหรียญ เหรียญละ 10% ของรายรับ · 1 = เหลือทั้งเหรียญ 0 = จ่ายไปแล้ว
 */
export function moneyFlow(income: number, expense: number) {
  if (income <= 0) return { kept: null, spent: null, coins: null };
  const left = Math.max(0, (income - expense) / income);
  let spent = Math.round((expense / income) * 100);
  // จ่ายไปบ้าง/เหลือบ้าง ต้องไม่ปัดเป็น 0 หรือ 100 พอดี
  if (expense > 0 && spent === 0) spent = 1;
  if (expense < income && spent === 100) spent = 99;
  if (expense > income && spent === 100) spent = 101;
  return {
    kept: Math.max(0, 100 - spent),
    spent,
    coins: Array.from({ length: 10 }, (_, i) => Math.round(Math.max(0, Math.min(1, left * 10 - i)) * 100) / 100),
  };
}
