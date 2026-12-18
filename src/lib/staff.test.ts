import { describe, expect, it } from "vitest";
import { emptyEmployee, employedIn, payroll, teamPayroll, withPaid, type Employee } from "./staff";

const emp = (patch: Partial<Employee>): Employee => ({ ...emptyEmployee(), firstName: "ทดสอบ", lastName: "ระบบ", ...patch });

describe("payroll", () => {
  it("เงินเดือน + OT − เบิกล่วงหน้าที่หักเดือนนั้น · รายจ่าย = เงินเดือน + OT", () => {
    const e = emp({
      salary: 15000,
      ot: [{ id: "a", date: "2026-11-08", hours: 2, rate: 100, note: "" }],
      advances: [
        { id: "b", date: "2026-11-15", amount: 2000, reason: "", deductMonth: "2026-11" },
        { id: "c", date: "2026-11-20", amount: 500, reason: "", deductMonth: "2026-12" },
      ],
    });
    const p = payroll(e, "2026-11");
    expect(p.otPay).toBe(200);
    expect(p.advances).toBe(2000);
    expect(p.net).toBe(13200);
    expect(p.cost).toBe(15200);
  });
});

describe("withPaid", () => {
  it("บันทึกจ่ายซ้ำไม่เพิ่มเดือนซ้ำ และยกเลิกได้", () => {
    const e = emp({ paidMonths: ["2026-10"] });
    const paid = withPaid(withPaid(e, "2026-11", true), "2026-11", true);
    expect(paid.paidMonths.filter((m) => m === "2026-11")).toHaveLength(1);
    expect(withPaid(paid, "2026-11", false).paidMonths).toEqual(["2026-10"]);
  });
});

describe("teamPayroll", () => {
  it("รวมทั้งทีม แยกจ่ายแล้ว/ยังไม่จ่าย และไม่นับคนที่ยังไม่เริ่มงาน", () => {
    const a = emp({ salary: 10000, paidMonths: ["2026-12"] });
    const b = emp({
      salary: 8000,
      advances: [{ id: "x", date: "2026-12-01", amount: 1000, reason: "", deductMonth: "2026-12" }],
    });
    const later = emp({ salary: 9000, startDate: "2027-01-05" });
    const t = teamPayroll([a, b, later], "2026-12");
    expect(t.n).toBe(2);
    expect(t.cost).toBe(18000);
    expect(t.paidCost).toBe(10000);
    expect(t.paidN).toBe(1);
    expect(t.dueNet).toBe(7000);
    expect(employedIn(later, "2027-01")).toBe(true);
  });
});
