import { describe, expect, it } from "vitest";
import { parsePayText, payText } from "./banks";
import { promptpayIdFrom } from "./promptpay";

const none = { bank: "", bankAccount: "", bankAccountName: "", promptpay: "", extra: "" };

describe("บัญชีรับเงิน: แยกข้อความเดิมเป็นช่อง", () => {
  it("รูปแบบที่ตั้งค่าครั้งแรกบันทึกไว้ ไปกลับได้เหมือนเดิม", () => {
    const text = "กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย ใจดี\nพร้อมเพย์ 081-234-5678";
    expect(parsePayText(text)).toEqual({
      bank: "กสิกรไทย",
      bankAccount: "123-4-56789-0",
      bankAccountName: "สมชาย ใจดี",
      promptpay: "081-234-5678",
      extra: "",
    });
    expect(payText(parsePayText(text))).toBe(text);
  });
  it("ชื่อบัญชีอยู่คนละบรรทัด และมีคำว่าธนาคารนำหน้า", () => {
    const f = parsePayText("ธนาคารไทยพาณิชย์ 1234567890\nชื่อบัญชี บริษัท ก จำกัด\nพร้อมเพย์: 0812345678");
    expect(f).toEqual({
      bank: "ไทยพาณิชย์",
      bankAccount: "123-4-56789-0",
      bankAccountName: "บริษัท ก จำกัด",
      promptpay: "081-234-5678",
      extra: "",
    });
  });
  it("ธ.ก.ส. ttb และธนาคารที่ไม่อยู่ในรายการ", () => {
    expect(parsePayText("ธ.ก.ส. 012345678901").bank).toBe("ธ.ก.ส.");
    expect(parsePayText("TTB 123-4-56789-0").bank).toBe("ทหารไทยธนชาต (ttb)");
    expect(parsePayText("ธนาคารยูโอบี 123-4-56789-0").bank).toBe("ธนาคารยูโอบี");
  });
  it("มี 2 บัญชี: บัญชีที่สองไม่หาย", () => {
    const text = "กสิกรไทย 123-4-56789-0\nกรุงไทย 987-6-54321-0 ชื่อบัญชี ข\nพร้อมเพย์ 081-234-5678";
    const f = parsePayText(text);
    expect(f.extra).toBe("กรุงไทย 987-6-54321-0 ชื่อบัญชี ข");
    expect(payText(f)).toBe(text);
  });
  it("พร้อมเพย์อยู่บรรทัดเดียวกับบัญชี", () => {
    const f = parsePayText("กรุงเทพ 123-4-56789-0 · พร้อมเพย์ 081-234-5678");
    expect(f).toMatchObject({ bank: "กรุงเทพ", bankAccount: "123-4-56789-0", promptpay: "081-234-5678", extra: "" });
  });
  it("ข้อความที่อ่านไม่ออกอยู่ใน extra ครบ", () => {
    for (const t of ["จ่ายเงินสดที่สำนักงาน", "กสิกรไทย 123-4-56789-0 สาขาบางนา ชื่อ สมชาย", "พร้อมเพย์ 12345"]) {
      expect(parsePayText(t)).toEqual({ ...none, extra: t });
      expect(payText(parsePayText(t))).toBe(t);
    }
    expect(parsePayText(null)).toEqual(none);
  });
  it("ข้อความที่รวมแล้วยังทำ QR พร้อมเพย์ได้", () => {
    expect(promptpayIdFrom(payText({ ...none, promptpay: "0812345678" }))).toBe("0812345678");
    expect(promptpayIdFrom(payText({ ...none, promptpay: "1234567890121" }))).toBe("1234567890121");
  });
});
