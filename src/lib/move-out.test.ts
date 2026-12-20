import { describe, expect, it } from "vitest";
import { rentCredit, splitRentCredit, unbilledRent } from "./move-out";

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
