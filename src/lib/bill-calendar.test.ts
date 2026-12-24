import { describe, expect, it } from "vitest";
import { billCalendar, nextBillDate } from "./bill-calendar";

const kinds = (c: ReturnType<typeof billCalendar>, k: string) => c.days.filter((d) => d.kind === k).map((d) => d.date);

describe("ปฏิทินรอบบิลในหน้าตั้งค่า", () => {
  it("รอบถัดไป: ยังไม่ถึงวัน = เดือนนี้ · ถึงหรือเลยแล้ว = เดือนหน้า ข้ามปีได้", () => {
    expect(nextBillDate(28, "2026-12-25")).toBe("2026-12-28");
    expect(nextBillDate(25, "2026-12-25")).toBe("2027-01-25");
    expect(nextBillDate(1, "2026-12-25")).toBe("2027-01-01");
  });
  it("ออกบิลวันที่ 1 จ่ายภายในวันที่ 5: เริ่มปรับวันที่ 6", () => {
    const c = billCalendar(1, { kind: "day", day: 5 }, "2026-12-25");
    expect(c.days).toHaveLength(31);
    expect(kinds(c, "bill")).toEqual(["2027-01-01"]);
    expect(kinds(c, "due")).toEqual(["2027-01-05"]);
    expect(kinds(c, "late")[0]).toBe("2027-01-06");
  });
  it("ออกบิลวันที่ 25 จ่ายภายในวันที่ 5 = วันที่ 5 ของเดือนถัดไป", () => {
    expect(billCalendar(25, { kind: "day", day: 5 }, "2026-12-01").due).toBe("2027-01-05");
  });
  it("จ่ายวันเดียวกับที่ออกบิล และให้เวลานานกว่า 1 รอบ", () => {
    expect(billCalendar(1, { kind: "days", days: 0 }, "2026-12-25").days[0].kind).toBe("due");
    const long = billCalendar(1, { kind: "days", days: 45 }, "2026-12-25");
    expect(long.due).toBe("2027-02-15");
    expect(kinds(long, "due")).toEqual([]);
    expect(kinds(long, "late")).toEqual([]);
  });
});
