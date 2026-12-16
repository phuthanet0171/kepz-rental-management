import { describe, expect, it } from "vitest";
import { byCategory, categoryChoices, duePlans, isMonth, monthRange, planDueOn, planRunsIn, shiftMonth, type ExpensePlan } from "./expenses";

const plan = (over: Partial<ExpensePlan>): ExpensePlan => ({
  id: "p1",
  branch_id: "b1",
  unit_id: null,
  category: "ค่าเช่า",
  amount: 20000,
  day_of_month: 5,
  start_month: "2026-01-01",
  end_month: null,
  is_active: true,
  note: null,
  ...over,
});

describe("เดือน", () => {
  it("เลื่อนเดือนข้ามปี", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-06", -18)).toBe("2024-12");
  });
  it("ช่วงของเดือน (วันสุดท้ายไม่รวม)", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
  });
  it("ตรวจรูปแบบเดือน", () => {
    expect(isMonth("2026-12")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-1")).toBe(false);
    expect(isMonth(202612)).toBe(false);
  });
});

describe("รายจ่ายประจำ", () => {
  it("วันที่ต้องจ่าย: เดือนสั้นใช้วันสุดท้าย", () => {
    expect(planDueOn({ day_of_month: 31 }, "2027-02")).toBe("2027-02-28");
    expect(planDueOn({ day_of_month: 31 }, "2028-02")).toBe("2028-02-29");
    expect(planDueOn({ day_of_month: 5 }, "2026-12")).toBe("2026-12-05");
  });

  it("ต้องจ่ายเฉพาะเดือนในช่วงที่ตั้งไว้", () => {
    const p = plan({ start_month: "2026-03-01", end_month: "2026-06-01" });
    expect(planRunsIn(p, "2026-02")).toBe(false);
    expect(planRunsIn(p, "2026-03")).toBe(true);
    expect(planRunsIn(p, "2026-06")).toBe(true);
    expect(planRunsIn(p, "2026-07")).toBe(false);
    expect(planRunsIn({ ...p, is_active: false }, "2026-04")).toBe(false);
  });

  it("ค้างจ่าย = ที่ยังไม่ได้บันทึกในเดือนนั้น เรียงตามวันที่ต้องจ่าย", () => {
    const plans = [plan({ id: "a", day_of_month: 25 }), plan({ id: "b", day_of_month: 3 }), plan({ id: "c", day_of_month: 10 })];
    const paid = [
      { plan_id: "c", period: "2026-12-01" },
      { plan_id: "a", period: "2026-11-01" }, // จ่ายของเดือนก่อน ไม่นับ
    ];
    expect(duePlans(plans, paid, "2026-12").map((d) => [d.plan.id, d.dueOn])).toEqual([
      ["b", "2026-12-03"],
      ["a", "2026-12-25"],
    ]);
  });
});

describe("byCategory", () => {
  it("รวมตามหมวด มากไปน้อย", () => {
    expect(
      byCategory([
        { category: "ค่าไฟ", amount: 1200 },
        { category: "ค่าเช่า", amount: 20000 },
        { category: "ค่าไฟ", amount: 800 },
      ]),
    ).toEqual([
      { category: "ค่าเช่า", total: 20000 },
      { category: "ค่าไฟ", total: 2000 },
    ]);
  });
  it("ยอดที่มาเป็นข้อความจากฐานข้อมูลยังรวมเป็นตัวเลข", () => {
    expect(byCategory([{ category: "ค่าน้ำ", amount: "150.50" as unknown as number }, { category: "ค่าน้ำ", amount: 49.5 }])).toEqual([
      { category: "ค่าน้ำ", total: 200 },
    ]);
  });
});

describe("categoryChoices", () => {
  it("หมวดแนะนำก่อน ตามด้วยหมวดที่เคยใช้ ไม่ซ้ำ", () => {
    const c = categoryChoices(["ค่าไฟ", "ค่าการตลาด", "", "ค่าการตลาด"]);
    expect(c[0]).toBe("ค่าเช่า");
    expect(c.filter((x) => x === "ค่าไฟ")).toHaveLength(1);
    expect(c.at(-1)).toBe("ค่าการตลาด");
    expect(c).not.toContain("");
  });
});
