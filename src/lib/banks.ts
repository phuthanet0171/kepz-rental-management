import { digitsOf } from "./thai-validate";

/** ธนาคารที่ให้แตะเลือก (จุดสี = สีประจำธนาคาร ให้หาเจอเร็ว) · ธนาคารอื่นพิมพ์ชื่อเองได้ */
export const BANKS: { name: string; short: string; color: string }[] = [
  { name: "กสิกรไทย", short: "กสิกรไทย", color: "#138f2d" },
  { name: "ไทยพาณิชย์", short: "ไทยพาณิชย์", color: "#4e2e7f" },
  { name: "กรุงเทพ", short: "กรุงเทพ", color: "#1e4598" },
  { name: "กรุงไทย", short: "กรุงไทย", color: "#1ba5e1" },
  { name: "กรุงศรี", short: "กรุงศรี", color: "#fec43b" },
  { name: "ทหารไทยธนชาต (ttb)", short: "ttb", color: "#f26522" },
  { name: "ออมสิน", short: "ออมสิน", color: "#eb198d" },
  { name: "ธ.ก.ส.", short: "ธ.ก.ส.", color: "#4b9b1d" },
];

export type BankInfo = { bank: string; bankAccount: string; bankAccountName: string };

/** เลขบัญชี: 10–15 หลัก (ออมสิน ธ.ก.ส. ยาวกว่า 10) · null = ถูกต้องหรือไม่ได้ใส่ */
export function bankAccountError(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  const d = digitsOf(t);
  if (d.length !== t.replace(/[\s-]/g, "").length) return "เลขบัญชีใส่ได้เฉพาะตัวเลข";
  return d.length >= 10 && d.length <= 15 ? null : "เลขบัญชีต้องมี 10–15 หลัก ลองตรวจอีกครั้ง";
}

/** 10 หลัก: 123-4-56789-0 · ความยาวอื่นคงตามที่พิมพ์ (แต่ละธนาคารเว้นไม่เหมือนกัน) */
export function formatBankAccount(v: string): string {
  const d = digitsOf(v);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 4)}-${d.slice(4, 9)}-${d.slice(9)}` : v.trim();
}

/** บรรทัดบัญชีบนบิล: "กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย ใจดี" · ไม่มีเลขบัญชี = ไม่มีบรรทัดนี้ */
export function bankLine(b: BankInfo): string {
  const no = formatBankAccount(b.bankAccount);
  if (!no) return "";
  const name = b.bankAccountName.trim();
  return [b.bank.trim(), no, name && `ชื่อบัญชี ${name}`].filter(Boolean).join(" ");
}
