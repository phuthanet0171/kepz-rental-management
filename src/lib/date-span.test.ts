import { describe, expect, it } from "vitest";
import { endAfterMonths, shiftEnd, spanOf, spanText } from "./date-span";

describe("ช่วงวันที่", () => {
  it("นับเดือนเต็มและเศษวัน", () => {
    expect(spanOf("2026-01-01", "2026-01-31")).toEqual({ months: 1, days: 0 });
    expect(spanOf("2026-02-01", "2026-02-28")).toEqual({ months: 1, days: 0 });
    expect(spanOf("2026-01-15", "2027-01-14")).toEqual({ months: 12, days: 0 });
    expect(spanOf("2026-01-15", "2026-01-15")).toEqual({ months: 0, days: 1 });
    expect(spanOf("2026-01-10", "2026-01-09")).toBeNull();
    expect(spanOf("", "2026-01-09")).toBeNull();
  });
  it("สัญญา n เดือนที่ระบบเติมให้ อ่านกลับได้ n เดือน (รวมวันที่ 29–31)", () => {
    for (const start of ["2026-12-24", "2026-01-31", "2026-08-31", "2027-02-28", "2028-02-29", "2026-11-30"])
      for (const n of [1, 2, 3, 6, 12, 24, 60]) expect(spanOf(start, endAfterMonths(start, n)), `${start} +${n}`).toEqual({ months: n, days: 0 });
  });
  it("ข้อความ", () => {
    expect(spanText("2026-01-01", "2026-12-31")).toBe("1 ปี");
    expect(spanText("2026-01-01", "2027-06-30")).toBe("1 ปี 6 เดือน");
    expect(spanText("2026-01-01", "2026-04-10")).toBe("3 เดือน 10 วัน");
    expect(spanText("2026-01-01", "2026-01-20")).toBe("20 วัน");
    expect(spanText("2026-01-02", "2026-01-01")).toBe("");
  });
  it("เลื่อนวันเริ่ม: เดือนเต็มคงระยะ · เลือกเองคงวันสิ้นสุด", () => {
    expect(shiftEnd("2026-01-01", "2026-12-31", "2026-02-01")).toBe("2027-01-31");
    expect(shiftEnd("2026-01-01", "2026-04-10", "2026-02-01")).toBe("2026-04-10");
    expect(shiftEnd("2026-01-01", "2026-01-10", "2026-02-01")).toBe("2026-02-10");
    expect(shiftEnd("2026-01-01", "2026-01-10", "")).toBe("2026-01-10");
  });
});
