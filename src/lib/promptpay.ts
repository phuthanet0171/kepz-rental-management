/**
 * QR พร้อมเพย์ (มาตรฐาน EMVCo / Thai QR Payment) ใส่ยอดเงินไว้ในตัว
 * ผู้เช่าสแกนด้วยแอปธนาคารไหนก็ได้ ยอดขึ้นให้เอง ไม่ต้องพิมพ์
 *
 * เลขพร้อมเพย์อ่านจากช่อง "บัญชีรับชำระ" ที่เจ้าของพิมพ์ไว้ เช่น "พร้อมเพย์ 081-234-5678"
 * (ตัวช่วยตั้งค่ากิจการบันทึกในรูปแบบนี้อยู่แล้ว) จึงไม่ต้องเพิ่มช่องใหม่ในฐานข้อมูล
 */

/** หาเลขพร้อมเพย์ในข้อความบัญชีรับเงิน: มือถือ 10 หลัก · เลขบัตร/ผู้เสียภาษี 13 หลัก · e-Wallet 15 หลัก */
export function promptpayIdFrom(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.match(/(?:พร้อมเพย์|promptpay|prompt\s*pay)\s*[:：]?\s*([0-9][0-9\s-]{8,22}[0-9])/i);
  if (!m) return null;
  const d = m[1].replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("0")) return d;
  if (d.length === 13 || d.length === 15) return d;
  return null;
}

const field = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

/** CRC-16/CCITT-FALSE ตามที่มาตรฐาน QR ชำระเงินกำหนด */
function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** ข้อความที่จะใส่ใน QR (amount ว่าง = ให้ผู้จ่ายพิมพ์ยอดเอง) */
export function promptpayPayload(id: string, amount?: number | null): string {
  const d = id.replace(/\D/g, "");
  const target =
    d.length === 10
      ? field("01", `0066${d.slice(1)}`) // มือถือ: 0812345678 → 0066812345678
      : d.length === 13
        ? field("02", d)
        : field("03", d);
  const hasAmount = typeof amount === "number" && Number.isFinite(amount) && amount > 0;
  const body = [
    field("00", "01"),
    field("01", hasAmount ? "12" : "11"),
    field("29", field("00", "A000000677010111") + target),
    field("58", "TH"),
    field("53", "764"),
    hasAmount ? field("54", amount.toFixed(2)) : "",
  ].join("");
  const withCrcTag = `${body}6304`;
  return withCrcTag + crc16(withCrcTag);
}

/** รูป QR เป็น SVG (สร้างฝั่งเซิร์ฟเวอร์ ไม่ต้องโหลดสคริปต์เพิ่มในหน้า) */
export async function promptpayQrSvg(id: string, amount?: number | null): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toString(promptpayPayload(id, amount), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
}
