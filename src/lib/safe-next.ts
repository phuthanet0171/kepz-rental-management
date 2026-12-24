/** เว็บสมมติไว้แปลงลิงก์ (ไม่ได้เปิดจริง) */
const BASE = "http://kepz.invalid";

/**
 * ปลายทางหลังเข้าสู่ระบบ/สลับสาขา ที่มากับลิงก์ (?next=) : ไปได้เฉพาะหน้าในเว็บนี้
 * แปลงเป็น URL แบบเดียวกับเบราว์เซอร์ก่อนแล้วค่อยเทียบ เพราะตรวจแค่ตัวอักษรต้นลิงก์ไม่พอ
 * (เบราว์เซอร์อ่าน \ เป็น / และข้ามแท็บ/ขึ้นบรรทัดใหม่) · ไม่ผ่าน = ใช้ fallback
 */
export function safeNext(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  // หลังแปลงแล้วยังขึ้นต้นด้วย // ได้ (เช่น /.//example.com) ซึ่งเบราว์เซอร์อ่านเป็นเว็บอื่น
  if (url.origin !== BASE || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}
