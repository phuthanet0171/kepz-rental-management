import { describe, expect, it } from "vitest";
import { unbilledRent } from "./move-out";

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
