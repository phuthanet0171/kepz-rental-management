import { describe, expect, it } from "vitest";
import { expenseIcon } from "./expense-icon";
import { SUGGESTED_CATEGORIES } from "./expenses";

describe("expenseIcon", () => {
  it("หมวดแนะนำได้รูปตรงหมวด", () => {
    expect(SUGGESTED_CATEGORIES.map(expenseIcon)).toEqual(["rent", "care", "power", "water", "repair", "clean", "wage", "internet", "receipt"]);
  });
  it("หมวดที่พิมพ์เอง: ซ่อมไฟเป็นงานซ่อม ค่าน้ำมันไม่ใช่ค่าน้ำ", () => {
    expect(["ซ่อมไฟ", "ค่าน้ำมันรถ", "Wifi", "อื่นๆ"].map(expenseIcon)).toEqual(["repair", "receipt", "internet", "receipt"]);
  });
});
