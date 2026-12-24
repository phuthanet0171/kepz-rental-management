import { digitsOf, formatPromptpay } from "./thai-validate";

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

/** ข้อความบัญชีรับเงิน (settings.bank_account) แยกเป็นช่อง · extra = ส่วนที่แยกไม่ออก เช่น บัญชีที่สอง เก็บไว้ตามเดิม */
export type PayFields = BankInfo & { promptpay: string; extra: string };

const PROMPTPAY_RE = /(?:พร้อมเพย์|prompt\s*pay)\s*[:：]?\s*([0-9][0-9\s-]{8,22}[0-9])/i;
const ACCOUNT_RE = /^(.*?)\s*(?:เลขที่บัญชี|เลขบัญชี|เลขที่)?\s*[:：]?\s*([0-9][0-9\s-]{8,22}[0-9])\s*(.*)$/;
const NAME_RE = /^\(?\s*ชื่อบัญชี\s*[:：]?\s*(.+?)\s*\)?$/;

/** "ธนาคารกสิกรไทย" / "ttb" → ชื่อในรายการที่ให้แตะเลือก · ไม่อยู่ในรายการ = คงตามที่พิมพ์ */
function bankName(v: string): string {
  const t = v.trim();
  const plain = t.replace(/^(ธนาคาร|ธ\.(?!ก))\s*/, "").toLowerCase();
  return BANKS.find((b) => [b.name, b.short].some((x) => x.toLowerCase() === plain))?.name ?? t;
}

/** แยกข้อความที่เจ้าของเคยพิมพ์รวมกันช่องเดียว · อ่านไม่ออก = อยู่ใน extra ครบ ไม่มีส่วนไหนหาย */
export function parsePayText(text: string | null | undefined): PayFields {
  const out: PayFields = { bank: "", bankAccount: "", bankAccountName: "", promptpay: "", extra: "" };
  const rest: string[] = [];
  let nameNext = false;
  for (const raw of (text ?? "").split(/\r?\n/)) {
    let line = raw.trim();
    const pp = out.promptpay ? null : line.match(PROMPTPAY_RE);
    if (pp && [10, 13, 15].includes(digitsOf(pp[1]).length)) {
      out.promptpay = formatPromptpay(pp[1]);
      line = line.replace(pp[0], "").replace(/^[\s·,|/]+|[\s·,|/]+$/g, "");
    }
    if (!line) continue;
    const name = line.match(NAME_RE);
    if (nameNext && name) {
      out.bankAccountName = name[1];
      nameNext = false;
      continue;
    }
    nameNext = false;
    const acc = out.bankAccount ? null : line.match(ACCOUNT_RE);
    const tail = acc?.[3].trim() ?? "";
    const tailName = tail.match(NAME_RE);
    const digits = acc ? digitsOf(acc[2]).length : 0;
    if (acc && acc[1].trim() && !/พร้อมเพย์|prompt/i.test(acc[1]) && digits >= 10 && digits <= 15 && (!tail || tailName)) {
      out.bank = bankName(acc[1]);
      out.bankAccount = formatBankAccount(acc[2]);
      if (tailName) out.bankAccountName = tailName[1];
      else nameNext = true;
      continue;
    }
    rest.push(line);
  }
  out.extra = rest.join("\n");
  return out;
}

/** รวมช่องกลับเป็นข้อความเดียวที่พิมพ์ท้ายบิล (รูปแบบเดียวกับตั้งค่ากิจการครั้งแรก · บรรทัดพร้อมเพย์ใช้ทำ QR) */
export function payText(f: PayFields): string {
  return [bankLine(f), f.extra.trim(), f.promptpay.trim() && `พร้อมเพย์ ${formatPromptpay(f.promptpay)}`].filter(Boolean).join("\n");
}
