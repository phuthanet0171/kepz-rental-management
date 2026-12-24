/** ตรวจ/จัดรูปแบบข้อมูลไทย ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ */

export const digitsOf = (v: string) => v.replace(/\D/g, "");

/** เลขบัตรประชาชน / เลขประจำตัวผู้เสียภาษี 13 หลัก ตรวจหลักสุดท้าย (กันพิมพ์ผิด) */
export function isThaiId(v: string): boolean {
  const d = digitsOf(v);
  if (!/^\d{13}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(d[12]);
}

/** ข้อความเตือนเลข 13 หลัก (null = ถูกต้อง) */
export function thaiIdError(v: string, label = "เลขบัตรประชาชน / เลขผู้เสียภาษี"): string | null {
  const d = digitsOf(v);
  if (d.length !== 13 || d.length !== v.replace(/[\s-]/g, "").length) return `${label}ต้องเป็นตัวเลข 13 หลัก`;
  if (!isThaiId(d)) return `${label}ไม่ถูกต้อง ลองตรวจตัวเลขอีกครั้ง`;
  return null;
}

/** จัดรูปแบบเลข 13 หลักระหว่างพิมพ์: 1-2345-67890-12-3 (พิมพ์ไม่ครบก็จัดเท่าที่มี) */
export function formatThaiId(v: string): string {
  const d = digitsOf(v).slice(0, 13);
  return [d.slice(0, 1), d.slice(1, 5), d.slice(5, 10), d.slice(10, 12), d.slice(12)].filter(Boolean).join("-");
}

/** เลขพาสปอร์ต: ตัวอักษรอังกฤษและตัวเลข 5–20 ตัว (null = ถูกต้อง) */
export function passportError(v: string): string | null {
  return /^[A-Z0-9]{5,20}$/i.test(v.replace(/[\s-]/g, "")) ? null : "เลขพาสปอร์ตใช้ตัวอักษรอังกฤษและตัวเลข 5–20 ตัว";
}

/** เลขที่เก็บไว้เป็นพาสปอร์ต (ไม่ใช่เลข 13 หลัก) */
export const isPassportNo = (v: string | null | undefined) => !!v && !/^\d{13}$/.test(digitsOf(v)) && /[A-Z]|^\d{5,12}$/i.test(v.trim());

/** ชื่อเอกสารของเลขนี้: เลขผู้เสียภาษี / เลขบัตรประชาชน / เลขพาสปอร์ต */
export function idNumberLabel(t: { tenant_type: string; id_number: string | null }): string {
  if (t.tenant_type === "company") return "เลขผู้เสียภาษี";
  return isPassportNo(t.id_number) ? "เลขพาสปอร์ต" : "เลขบัตรประชาชน";
}

/** แสดงเลข: 13 หลักใส่ขีด · พาสปอร์ตตามเดิม */
export const showIdNumber = (v: string) => (digitsOf(v).length === 13 ? formatThaiId(v) : v);

/** พร้อมเพย์: เบอร์มือถือ 10 หลัก · เลขบัตรประชาชน/ผู้เสียภาษี 13 หลัก · e-Wallet 15 หลัก (null = ถูกต้องหรือไม่ได้ใส่) */
export function promptpayError(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  const d = digitsOf(t);
  if (d.length !== t.replace(/[\s-]/g, "").length) return "พร้อมเพย์ใส่ได้เฉพาะตัวเลข";
  if (d.length === 10 && d.startsWith("0")) return null;
  if (d.length === 13) return isThaiId(d) ? null : "เลขพร้อมเพย์ 13 หลักไม่ถูกต้อง ลองตรวจตัวเลขอีกครั้ง";
  if (d.length === 15) return null;
  return "พร้อมเพย์ใช้เบอร์มือถือ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก";
}

/** จัดรูปแบบพร้อมเพย์ให้อ่านง่าย: 081-234-5678 / 1-2345-67890-12-3 */
export function formatPromptpay(v: string): string {
  const d = digitsOf(v);
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 13) return `${d[0]}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d[12]}`;
  return v.trim();
}

/**
 * จัดรูปแบบเบอร์โทรไทย: มือถือ 10 หลัก → 081-234-5678 · บ้าน 9 หลัก → 02-123-4567
 * รูปแบบอื่น (หลายเบอร์ เบอร์ต่างประเทศ เบอร์ต่อ) คงไว้ตามที่พิมพ์
 */
export function formatPhone(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  const d = digitsOf(t);
  if (!/^[0-9\s\-()]+$/.test(t)) return t;
  if (d.length === 10 && d.startsWith("0")) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 9 && d.startsWith("0")) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return t;
}
