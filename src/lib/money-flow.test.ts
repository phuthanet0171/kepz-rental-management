import { describe, expect, it } from "vitest";
import { moneyFlow } from "./money-flow";

describe("moneyFlow", () => {
  it("เหลือกับจ่ายรวมกันได้ 100 เสมอ", () => {
    expect(moneyFlow(122200, 53479)).toEqual({ kept: 56, spent: 44, coins: [1, 1, 1, 1, 1, 0.62, 0, 0, 0, 0] });
  });
  it("จ่ายมากกว่ารับ: ไม่เหลือเหรียญ", () => {
    const f = moneyFlow(1000, 1300);
    expect(f).toMatchObject({ kept: 0, spent: 130 });
    expect(f.coins!.every((c) => c === 0)).toBe(true);
    expect(moneyFlow(100000, 100001).spent).toBe(101);
  });
  it("ไม่มีรายจ่าย = เหลือเต็ม · ไม่มีรายรับ = คิดสัดส่วนไม่ได้", () => {
    expect(moneyFlow(500, 0)).toMatchObject({ kept: 100, spent: 0 });
    expect(moneyFlow(0, 0).coins).toBeNull();
    expect(moneyFlow(0, 900).kept).toBeNull();
  });
  it("จำนวนน้อยมากไม่ปัดหายไป", () => {
    expect(moneyFlow(100000, 100).kept).toBe(99);
    expect(moneyFlow(100000, 99900).kept).toBe(1);
  });
});
