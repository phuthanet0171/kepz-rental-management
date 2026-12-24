import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("ปลายทาง ?next= ไปได้เฉพาะหน้าในเว็บนี้", () => {
  it("หน้าในเว็บ: ไปตามที่ระบุ พร้อมตัวกรองท้ายลิงก์", () => {
    expect(safeNext("/")).toBe("/");
    expect(safeNext("/contracts")).toBe("/contracts");
    expect(safeNext("/reset-password", "/start")).toBe("/reset-password");
    expect(safeNext("/invoices?tab=due&q=L01#top")).toBe("/invoices?tab=due&q=L01#top");
    // ลิงก์อื่นที่อยู่ในตัวกรองไม่ใช่ปลายทาง
    expect(safeNext("/menu?from=https://example.com//x")).toBe("/menu?from=https://example.com//x");
  });

  it.each([
    "//example.com",
    "/\\example.com",
    "/\\/example.com",
    "\\\\example.com",
    "/\t/example.com",
    "/\n/example.com",
    "/.//example.com",
    "/x/..//example.com",
    "https://example.com",
    "javascript:alert(1)",
    " //example.com",
    "example.com",
    "",
  ])("พาออกนอกเว็บหรือไม่ใช่หน้าในเว็บ: ใช้หน้าตั้งต้น (%j)", (v) => {
    expect(safeNext(v)).toBe("/");
    expect(safeNext(v, "/start")).toBe("/start");
  });

  it("ไม่มีค่า หรือระบุซ้ำหลายค่า: ใช้หน้าตั้งต้น", () => {
    expect(safeNext(null, "/start")).toBe("/start");
    expect(safeNext(undefined)).toBe("/");
    expect(safeNext(["/a", "/b"])).toBe("/");
  });

  it("ผลลัพธ์เปิดแล้วอยู่เว็บเดิมเสมอ", () => {
    for (const v of ["/a\\b", "/%5Cexample.com", "/%2F/example.com", "/a//b", "/@example.com"]) {
      expect(new URL(safeNext(v), "https://kepz.test").origin).toBe("https://kepz.test");
    }
  });
});
