import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isDemo } from "./demo/mode";
import { PAY_LINK_OPEN } from "./features";
import { siteOrigin } from "./site-url";

/**
 * ลิงก์บิลให้ผู้เช่า (/pay/<token>): เปิดได้โดยไม่ต้องเข้าสู่ระบบ
 * token = เลขบิล + ลายเซ็น HMAC (กันเดาเลขบิลของคนอื่น) · ไม่เก็บอะไรในฐานข้อมูล
 * ความลับ: KEPZ_LINK_SECRET (แนะนำให้ตั้ง) ไม่มี = ใช้ SUPABASE_SECRET_KEY แทน (มีอยู่แล้วบนเซิร์ฟเวอร์)
 * เปลี่ยนความลับ = ลิงก์เก่าทุกอันใช้ไม่ได้
 */
function secret(): string {
  return process.env.KEPZ_LINK_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || (isDemo ? "kepz-demo" : "");
}

/** เปิดใช้ลิงก์บิลอยู่ และมีความลับให้เซ็นลิงก์ไหม (ไม่ = ซ่อนปุ่มส่งลิงก์ · ดู PAY_LINK_OPEN) */
export const payLinkReady = () => PAY_LINK_OPEN && Boolean(secret());

// รูปแบบเลขบิล (UUID · โหมดทดลองใช้ตัวอักษรอื่นนำหน้า) ความปลอดภัยอยู่ที่ลายเซ็น ไม่ใช่รูปแบบนี้
const UUID = /^[0-9a-z]{8}-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{12}$/i;

function sign(invoiceId: string): string {
  return createHmac("sha256", secret()).update(`pay:${invoiceId}`).digest("base64url").slice(0, 24);
}

export function payToken(invoiceId: string): string {
  return `${invoiceId}.${sign(invoiceId)}`;
}

/** ตรวจลายเซ็น · ถูก = เลขบิล · ผิด/ปลอม = null */
export function invoiceIdFromToken(token: string): string | null {
  if (!secret()) return null;
  const [id, sig] = decodeURIComponent(token).split(".");
  if (!id || !sig || !UUID.test(id)) return null;
  const want = Buffer.from(sign(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

export async function payUrl(invoiceId: string): Promise<string> {
  return `${await siteOrigin()}/pay/${payToken(invoiceId)}`;
}
