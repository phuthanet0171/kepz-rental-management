import { describe, expect, it } from "vitest";
import { type OpenBill, rentCredit, settleOpenBills, splitRentCredit, unbilledRent } from "./move-out";

const base = { monthlyRent: 5000, anchorDay: 1, unitCode: "A101" };

describe("unbilledRent", () => {
  it("อยู่ครบรอบ = ค่าเช่าเต็มเดือน", () => {
    expect(unbilledRent({ ...base, from: "2026-12-01", to: "2026-12-31" })).toMatchObject({ amount: 5000, months: 1, days: 0 });
  });

  it("ย้ายออกกลางเดือน คิดตามวัน: 10 วันของธ.ค. = 10 × 161.29", () => {
    expect(unbilledRent({ ...base, from: "2026-12-01", to: "2026-12-10" })).toMatchObject({ amount: 1612.9, months: 0, days: 10 });
  });

  it("เต็มเดือนหนึ่งเดือน + บางวันของเดือนถัดไป", () => {
    // ม.ค. 2027 มี 31 วัน: 5 × 161.29 = 806.45
    expect(unbilledRent({ ...base, from: "2026-12-01", to: "2027-01-05" })).toMatchObject({ amount: 5806.45, months: 1, days: 5 });
  });

  it("กุมภาพันธ์คิดจาก 28 วัน", () => {
    // 5000 / 28 = 178.57 × 14 = 2499.98
    expect(unbilledRent({ ...base, from: "2027-02-01", to: "2027-02-14" })).toMatchObject({ amount: 2499.98, days: 14 });
  });

  it("ตัดรอบวันที่ 15", () => {
    // รอบ 15 ธ.ค. – 14 ม.ค. (31 วัน) อยู่ 15–24 ธ.ค. = 10 วัน
    expect(unbilledRent({ ...base, anchorDay: 15, from: "2026-12-15", to: "2026-12-24" })).toMatchObject({ amount: 1612.9, days: 10 });
  });

  it("ไม่มีค่าเช่าที่ต้องเก็บ", () => {
    expect(unbilledRent({ ...base, from: "2026-12-10", to: "2026-12-09" })).toBeNull();
    expect(unbilledRent({ ...base, monthlyRent: 0, from: "2026-12-01", to: "2026-12-31" })).toBeNull();
  });

  it("ยอดเป็นสตางค์เสมอ (ไม่มีเศษทศนิยมเกิน)", () => {
    for (let d = 1; d <= 31; d++) {
      const r = unbilledRent({ ...base, monthlyRent: 7777, from: "2026-11-03", to: `2027-01-${String(d).padStart(2, "0")}` });
      expect(r).not.toBeNull();
      expect(Number.isInteger(Math.round(r!.amount * 100 * 1e6) / 1e6)).toBe(true);
    }
  });
});

describe("rentCredit (ออกบิลค่าเช่าเลยวันย้ายออก)", () => {
  it("ย้ายออก 21 ธ.ค. ออกบิลถึง 31 ธ.ค. = คืน 10 วัน (22–31 ธ.ค.)", () => {
    const r = rentCredit({ ...base, movedOut: "2026-12-21", billedUntil: "2026-12-31" });
    expect(r).toMatchObject({ amount: 1612.9, days: 10, from: "2026-12-22", to: "2026-12-31" });
    expect(r!.description).toMatch(/^คืนค่าเช่า A101 /);
  });

  it("ย้ายออกวันสุดท้ายของรอบที่ออกบิล = ไม่มีอะไรคืน", () => {
    expect(rentCredit({ ...base, movedOut: "2026-12-31", billedUntil: "2026-12-31" })).toBeNull();
    expect(rentCredit({ ...base, movedOut: "2027-01-05", billedUntil: "2026-12-31" })).toBeNull();
  });

  it("ออกบิลล่วงหน้าเกินทั้งเดือน = คืนเต็มเดือน + วันที่เหลือ", () => {
    // ย้ายออก 20 พ.ย. ออกบิลถึง 31 ธ.ค.: 21–30 พ.ย. (10 วัน × 166.67) + ธ.ค. เต็มเดือน
    expect(rentCredit({ ...base, movedOut: "2026-11-20", billedUntil: "2026-12-31" })).toMatchObject({
      amount: 6666.7,
      months: 1,
      days: 10,
    });
  });
});

describe("splitRentCredit (หักในบิลสุดท้าย ส่วนที่เกินคืนเป็นเงิน)", () => {
  it("ค่าใช้จ่ายมากกว่าค่าเช่าที่คืน = หักในบิลทั้งหมด", () => {
    expect(splitRentCredit(780, 1500)).toEqual({ discount: 780, extra: 0 });
  });

  it("ค่าใช้จ่ายน้อยกว่า = หักได้เท่าค่าใช้จ่าย ที่เหลือคืนเป็นเงิน", () => {
    expect(splitRentCredit(780, 500.5)).toEqual({ discount: 500.5, extra: 279.5 });
  });

  it("ไม่มีค่าใช้จ่ายเลย = คืนเป็นเงินทั้งหมด (บิลสุดท้ายติดลบไม่ได้)", () => {
    expect(splitRentCredit(780, 0)).toEqual({ discount: 0, extra: 780 });
  });

  it("ไม่คืน หรือยอดผิด = ไม่มีทั้งสองอย่าง", () => {
    expect(splitRentCredit(0, 1000)).toEqual({ discount: 0, extra: 0 });
    expect(splitRentCredit(-5, 1000)).toEqual({ discount: 0, extra: 0 });
    expect(splitRentCredit(Number.NaN, 1000)).toEqual({ discount: 0, extra: 0 });
  });

  it("ยอดเป็นสตางค์ ไม่มีเศษลอยตัว", () => {
    expect(splitRentCredit(0.3, 0.1)).toEqual({ discount: 0.1, extra: 0.2 });
  });
});

describe("settleOpenBills (บิลที่ค้างตอนย้ายออก)", () => {
  const noTax = { vat: false, inclusive: true, wht: false };
  const bill = (p: Partial<OpenBill>): OpenBill => ({
    id: "a",
    invoice_no: "INV-1",
    due_date: "2026-12-10",
    outstanding: 3000,
    paid: 0,
    deposit: 0,
    taxable: 3000,
    tax: noTax,
    vatRate: 7,
    ...p,
  });

  it("บิลแรกจ่ายมาเท่าเงินประกัน = ค้างค่าเช่าเต็ม (หักจากเงินประกันต่อได้)", () => {
    const r = settleOpenBills([bill({ deposit: 3000, paid: 3000 })], 0);
    expect(r.bills[0]).toMatchObject({ waived: 0, owed: 3000 });
  });

  it("บิลแรกไม่จ่ายเลย = ไม่ต้องเก็บเงินประกันแล้ว ค้างแค่ค่าเช่า", () => {
    const r = settleOpenBills([bill({ deposit: 3000, outstanding: 6000 })], 0);
    expect(r.bills[0]).toMatchObject({ waived: 3000, owed: 3000 });
  });

  it("จ่ายเงินประกันมาไม่ครบ = ไม่เก็บเฉพาะส่วนที่ยังไม่จ่าย", () => {
    const r = settleOpenBills([bill({ deposit: 3000, paid: 1000, outstanding: 5000 })], 0);
    expect(r.bills[0]).toMatchObject({ waived: 2000, owed: 3000 });
  });

  it("ค่าเช่าที่คืนลดบิลที่ค้างก่อน ไม่คืนเป็นเงิน", () => {
    const r = settleOpenBills([bill({})], 1548.32);
    expect(r.bills[0]).toMatchObject({ credit: 1548.32, creditTotal: 1548.32, owed: 1451.68 });
    expect(r.cash).toBe(0);
  });

  it("ลดใบใหม่ก่อน เหลือจึงไปใบเก่า แล้วจึงคืนเป็นเงิน (ลำดับผลลัพธ์เท่าเดิม)", () => {
    const bills = [bill({ id: "old", due_date: "2026-11-10", taxable: 1000, outstanding: 1000 }), bill({ id: "new", taxable: 500, outstanding: 500 })];
    const r = settleOpenBills(bills, 1700);
    expect(r.bills.map((b) => [b.id, b.credit, b.owed])).toEqual([
      ["old", 1000, 0],
      ["new", 500, 0],
    ]);
    expect(r.cash).toBe(200);
  });

  it("มีภาษี: ลดก่อนภาษี และยอดบิลใหม่ไม่ต่ำกว่าเงินที่จ่ายมาแล้ว", () => {
    const tax = { vat: true, inclusive: false, wht: true };
    const full = settleOpenBills([bill({ taxable: 10000, outstanding: 10200, tax })], 5000);
    expect(full.bills[0]).toMatchObject({ credit: 5000, creditTotal: 5100, owed: 5100 });
    const part = settleOpenBills([bill({ taxable: 10000, paid: 8000, outstanding: 2200, tax })], 5000);
    expect(part.bills[0].owed).toBeGreaterThanOrEqual(0);
    expect(part.bills[0].owed).toBeLessThanOrEqual(0.02);
    expect(part.cash).toBeCloseTo(5000 - part.bills[0].credit, 2);
  });

  it("ไม่มีบิลค้าง = คืนเป็นเงินทั้งหมดเหมือนเดิม", () => {
    expect(settleOpenBills([], 780)).toEqual({ bills: [], cash: 780 });
  });
});
