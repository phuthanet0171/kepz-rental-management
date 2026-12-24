import { describe, expect, it } from "vitest";
import { contractDueDay, cycleDays, dueDateFor, rentDueDate, rentLine, type RentPeriod, rentForRange } from "./due-date";

describe("rentDueDate", () => {
  it("วันที่ N แรกที่ไม่ก่อนวันเริ่มรอบ", () => {
    expect(rentDueDate("2026-12-01", 5, "2026-11-25")).toBe("2026-12-05");
    expect(rentDueDate("2026-12-19", 5, "2026-12-01")).toBe("2027-01-05");
  });

  it("เดือนสั้นกว่าวันที่ตั้งไว้ = วันสุดท้ายของเดือน", () => {
    expect(rentDueDate("2027-02-01", 31, "2027-01-20")).toBe("2027-02-28");
    expect(rentDueDate("2028-02-01", 31, "2028-01-20")).toBe("2028-02-29");
  });

  it("ออกบิลย้อนหลัง: ครบกำหนดไม่ก่อนวันออกบิล", () => {
    expect(rentDueDate("2026-10-01", 5, "2026-12-10")).toBe("2026-12-10");
  });

  it("ไม่ได้ตั้งวัน: ใช้วันเริ่มรอบหรือวันออกบิล อันที่ช้ากว่า", () => {
    expect(rentDueDate("2026-12-01", null, "2026-11-25")).toBe("2026-12-01");
    expect(rentDueDate("2026-12-01", 0, "2026-12-03")).toBe("2026-12-03");
    expect(rentDueDate("2026-12-01", 32, "2026-11-25")).toBe("2026-12-01");
  });
});

describe("dueDateFor", () => {
  it("แบบนับวัน: นับจากวันเริ่มรอบ", () => {
    expect(dueDateFor({ kind: "days", days: 7 }, "2026-12-01", "2026-11-28")).toBe("2026-12-08");
  });
  it("แบบนับวัน: ออกบิลช้ากว่าวันเริ่มรอบ นับจากวันออกบิล", () => {
    expect(dueDateFor({ kind: "days", days: 7 }, "2026-12-01", "2026-12-10")).toBe("2026-12-17");
  });
  it("แบบวันที่ของเดือน", () => {
    expect(dueDateFor({ kind: "day", day: 5 }, "2026-12-19", "2026-12-01")).toBe("2027-01-05");
  });
});

describe("contractDueDay", () => {
  it("เลขวันที่ที่พิมพ์ในสัญญา", () => {
    expect(contractDueDay({ kind: "day", day: 5 }, 1, 10)).toBe(5);
    expect(contractDueDay({ kind: "days", days: 7 }, 1, 10)).toBe(8);
    expect(contractDueDay({ kind: "days", days: 10 }, 25, 10)).toBe(4);
    expect(contractDueDay(null, 1, 10)).toBe(10);
  });
});

describe("cycleDays", () => {
  it("จำนวนวันของรอบเดือน", () => {
    expect(cycleDays("2026-12-10", 1)).toBe(31); // 1 ธ.ค. – 31 ธ.ค.
    expect(cycleDays("2027-02-10", 1)).toBe(28);
    expect(cycleDays("2028-02-10", 1)).toBe(29);
    expect(cycleDays("2026-12-20", 15)).toBe(31); // 15 ธ.ค. – 14 ม.ค.
    expect(cycleDays("2026-12-10", 15)).toBe(30); // 15 พ.ย. – 14 ธ.ค.
  });
  it("ตัดรอบวันที่ 31: เดือนสั้นใช้วันสุดท้าย", () => {
    expect(cycleDays("2027-02-28", 31)).toBe(31); // 28 ก.พ. – 30 มี.ค.
    expect(cycleDays("2027-01-31", 31)).toBe(28); // 31 ม.ค. – 27 ก.พ.
  });
});

describe("rentLine", () => {
  const base: RentPeriod = {
    unit_code: "A101",
    period_start: "2026-12-01",
    period_end: "2026-12-31",
    months: 1,
    is_partial: false,
    billing_cycle: "monthly",
    monthly_rent: 5000,
    cycle_day: 1,
  };

  it("รอบเต็ม = ค่าเช่า × จำนวนเดือน", () => {
    expect(rentLine(base)).toMatchObject({ quantity: 1, unit_price: 5000, amount: 5000, perDay: false });
    expect(rentLine({ ...base, months: 6, billing_cycle: "semiannual" })).toMatchObject({ amount: 30000 });
  });

  it("รอบแรกไม่เต็มเดือน คิดตามวัน: 5,000 ÷ 31 = 161.29/วัน × 13 วัน", () => {
    const l = rentLine({ ...base, period_start: "2026-12-19", is_partial: true });
    expect(l).toMatchObject({ quantity: 13, unit_price: 161.29, amount: 2096.77, perDay: true });
  });

  it("ไม่เต็มรอบแต่ครบจำนวนวันของรอบ = ค่าเช่าเต็ม", () => {
    expect(rentLine({ ...base, is_partial: true })).toMatchObject({ amount: 5000, perDay: false });
  });

  it("ยอด = จำนวนวัน × ราคาต่อวัน (ตรงกับที่พิมพ์ในบิล)", () => {
    for (const rent of [3333, 4550, 7999, 12345.5]) {
      for (let day = 2; day <= 31; day++) {
        const l = rentLine({ ...base, monthly_rent: rent, period_start: `2026-12-${String(day).padStart(2, "0")}`, is_partial: true });
        expect(l).not.toBeNull();
        const want = Math.round(l!.quantity * l!.unit_price * 100 + 1e-6) / 100;
        expect(l!.amount).toBeCloseTo(want, 10);
      }
    }
  });

  it("รายครึ่งปี/รายปีที่ไม่เต็มรอบ ให้ผู้ใช้ตรวจเอง (null)", () => {
    expect(rentLine({ ...base, billing_cycle: "annual", is_partial: true })).toBeNull();
  });
});

describe("ค่าเช่าตามช่วงวันที่เลือกเอง", () => {
  const f = (start: string, end: string) => rentForRange({ unit_code: "A01", start, end, monthly_rent: 3100 });
  it("เดือนเต็ม", () => {
    expect(f("2026-01-01", "2026-01-31")).toMatchObject({ quantity: 1, unit_price: 3100, amount: 3100, perDay: false });
    expect(f("2026-01-15", "2026-04-14")).toMatchObject({ quantity: 3, amount: 9300, perDay: false });
  });
  it("ไม่ถึงเดือน = คิดรายวัน", () => {
    expect(f("2026-01-01", "2026-01-10")).toMatchObject({ quantity: 10, unit_price: 100, amount: 1000, perDay: true });
  });
  it("เดือนเต็มกับเศษวัน = รวมรายการเดียว ยอดไม่ขาดเศษวัน", () => {
    expect(f("2026-01-01", "2026-02-14")).toMatchObject({ quantity: 1, amount: 3100 + 14 * 110.71, perDay: false });
    expect(f("2026-01-01", "2026-02-14")?.description).toContain("1 เดือน 14 วัน");
  });
  it("ช่วงไม่ถูกต้อง", () => {
    expect(f("2026-02-01", "2026-01-10")).toBeNull();
    expect(f("", "2026-01-10")).toBeNull();
  });
});
