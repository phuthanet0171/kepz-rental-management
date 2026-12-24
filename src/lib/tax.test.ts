import { describe, expect, it } from "vitest";
import { roundMoney } from "./money";
import { computeTax, defaultTax, taxLabel } from "./tax";

const none = { vat: false, inclusive: false, wht: false };

/**
 * คำนวณแบบเดียวกับ apply_invoice_tax ในฐานข้อมูล (0014) ด้วยเลขจำนวนเต็มล้วน
 * เพื่อเทียบว่าหน้าจอแสดงยอดตรงกับที่ฐานข้อมูลบันทึกจริงทุกสตางค์
 * หน่วยเป็นสตางค์ · round(x, 2) ของ Postgres = ครึ่งปัดออกจากศูนย์
 */
function dbTax(sumSatang: number, vat: "none" | "inc" | "exc", wht: boolean) {
  const roundDiv = (num: number, den: number) => Math.floor((2 * num + den) / (2 * den)); // num, den > 0
  let sub = sumSatang;
  let v = 0;
  if (vat === "inc") {
    v = roundDiv(sumSatang * 7, 107);
    sub = sumSatang - v;
  } else if (vat === "exc") {
    v = roundDiv(sumSatang * 7, 100);
  }
  const w = wht ? roundDiv(sub * 5, 100) : 0;
  return { subtotal: sub / 100, vat: v / 100, wht: w / 100, total: (sub + v - w) / 100 };
}

describe("computeTax", () => {
  it("ไม่มีภาษี: ยอดรวม = ยอดรายการ + เงินประกัน", () => {
    expect(computeTax(5000, none, 7, 10000)).toEqual({ subtotal: 5000, vat: 0, gross: 5000, wht: 0, deposit: 10000, total: 15000 });
  });

  it("VAT แยกนอก 7%", () => {
    const t = computeTax(5000, { vat: true, inclusive: false, wht: false });
    expect(t).toMatchObject({ subtotal: 5000, vat: 350, gross: 5350, total: 5350 });
  });

  it("VAT รวมใน 7%: 10,700 = 10,000 + 700", () => {
    const t = computeTax(10700, { vat: true, inclusive: true, wht: false });
    expect(t).toMatchObject({ subtotal: 10000, vat: 700, gross: 10700, total: 10700 });
  });

  it("หัก ณ ที่จ่าย 5% คิดจากยอดก่อน VAT", () => {
    const t = computeTax(10000, { vat: true, inclusive: false, wht: true });
    expect(t).toMatchObject({ subtotal: 10000, vat: 700, gross: 10700, wht: 500, total: 10200 });
  });

  it("เงินประกันไม่คิดภาษี", () => {
    const t = computeTax(10000, { vat: true, inclusive: false, wht: true }, 7, 20000);
    expect(t.vat).toBe(700);
    expect(t.wht).toBe(500);
    expect(t.total).toBe(30200);
  });

  it("ครึ่งสตางค์ปัดขึ้นเหมือนฐานข้อมูล: 14.50 × 7% = 1.015 → 1.02", () => {
    expect(computeTax(14.5, { vat: true, inclusive: false, wht: false }).vat).toBe(1.02);
    expect(computeTax(20.1, { vat: false, inclusive: false, wht: true }).wht).toBe(1.01);
  });

  it("ตรงกับฐานข้อมูลทุกสตางค์ ตั้งแต่ 0.01 ถึง 3,000.00 บาท ทุกแบบภาษี", () => {
    const modes = [
      ["none", false],
      ["none", true],
      ["inc", false],
      ["inc", true],
      ["exc", false],
      ["exc", true],
    ] as const;
    const wrong: string[] = [];
    for (let s = 1; s <= 300_000 && wrong.length < 5; s++) {
      for (const [vat, wht] of modes) {
        const app = computeTax(s / 100, { vat: vat !== "none", inclusive: vat === "inc", wht });
        const db = dbTax(s, vat, wht);
        if (app.subtotal !== db.subtotal || app.vat !== db.vat || app.wht !== db.wht || app.total !== db.total) {
          wrong.push(`${s / 100} ${vat} wht=${wht}: แอป ${JSON.stringify(app)} ฐานข้อมูล ${JSON.stringify(db)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    // ไล่ 300,000 ยอด × 6 แบบ ใช้ ~4–5 วิ เกินเพดาน 5 วิได้เมื่อเครื่องรันอย่างอื่นอยู่ด้วย
  }, 30_000);

  it("ยอดก้อนใหญ่ตรงกับฐานข้อมูล", () => {
    for (const baht of [12_345.67, 99_999.99, 1_234_567.85, 9_999_999.99]) {
      const s = Math.round(baht * 100);
      for (const vat of ["inc", "exc"] as const) {
        const app = computeTax(baht, { vat: true, inclusive: vat === "inc", wht: true });
        expect({ subtotal: app.subtotal, vat: app.vat, wht: app.wht, total: app.total }).toEqual(dbTax(s, vat, true));
      }
    }
  });
});

describe("roundMoney", () => {
  it.each([
    [1.005, 1.01],
    [1.015, 1.02],
    [2.675, 2.68],
    [0.125, 0.13],
    [10.5, 10.5],
    [-1.005, -1.01],
    [-0.001, 0],
    [0, 0],
    [1234567.895, 1234567.9],
  ])("%d → %d", (n, want) => {
    expect(roundMoney(n)).toBe(want);
  });

  it("ไม่ได้ -0", () => {
    expect(Object.is(roundMoney(-0.001), 0)).toBe(true);
  });
});

describe("taxLabel", () => {
  it("แสดงภาษีที่ใช้", () => {
    expect(taxLabel({ vat_rate: 7, wht_rate: 5 })).toBe("VAT 7% · หัก ณ ที่จ่าย 5%");
    expect(taxLabel({ vat_rate: 0, wht_rate: 0 })).toBe("ไม่มีภาษี");
    expect(taxLabel({ vat_rate: 7 })).toBe("VAT 7%");
  });
});

describe("defaultTax", () => {
  it("เปิด VAT ในตั้งค่าและมีเลขผู้เสียภาษี = ใส่ VAT ให้สัญญาที่ยังไม่มีบิล", () => {
    expect(defaultTax({ vat_enabled: true, vat_inclusive: false, tax_id: "0105500000000" })).toEqual({ vat: true, inclusive: false, wht: false });
  });
  it("ไม่มีเลขผู้เสียภาษี หรือไม่ได้เปิด = ไม่มี VAT", () => {
    expect(defaultTax({ vat_enabled: true, vat_inclusive: true, tax_id: null }).vat).toBe(false);
    expect(defaultTax({ vat_enabled: false, tax_id: "0105500000000" })).toEqual({ vat: false, inclusive: true, wht: false });
    expect(defaultTax({})).toEqual({ vat: false, inclusive: true, wht: false });
  });
});
