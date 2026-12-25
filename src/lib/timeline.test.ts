import { describe, expect, it } from "vitest";
import { dayTicks, monthTicks, span } from "./timeline";

describe("แถบเวลา", () => {
  it("ขีดเดือน: วันที่ 1 ของทุกเดือนหลังวันเริ่ม ข้ามปีได้", () => {
    const t = monthTicks("2026-12-26", 365);
    expect(t).toHaveLength(12);
    expect(t[0].label).toBe("ม.ค.");
    expect(t[0].at).toBeCloseTo((6 / 365) * 100, 0);
    expect(monthTicks("2027-01-01", 31)).toEqual([{ at: 0, label: "ม.ค." }]);
  });
  it("ขีดวัน: ไม่เกินจำนวนที่กำหนด ข้ามเดือนได้", () => {
    expect(dayTicks("2026-12-28", 14).map((t) => t.label)).toEqual(["28", "30", "1", "3", "5", "7", "9"]);
    expect(dayTicks("2026-12-01", 37).length).toBeLessThanOrEqual(7);
  });
  it("แถบ: นับวันสุดท้ายด้วย ตัดส่วนที่เลยขอบ", () => {
    expect(span("2026-12-20", 10, "2026-12-22", "2026-12-23")).toEqual({ left: 20, width: 20, before: false, after: false });
    expect(span("2026-12-20", 10, "2026-12-01", "2027-02-01")).toEqual({ left: 0, width: 100, before: true, after: true });
  });
  it("แถบนอกช่วงหรือสั้นมาก: ยังเห็นติดขอบ", () => {
    expect(span("2026-12-26", 365, "2026-12-26", "2026-12-26")).toMatchObject({ left: 0, width: 4 });
    expect(span("2026-12-20", 10, "2027-03-01", "2027-03-05")).toMatchObject({ left: 96, width: 4, after: true });
    expect(span("2026-12-26", 365, "2026-12-26", "2026-12-01")).toMatchObject({ left: 0, width: 4 });
  });
});
