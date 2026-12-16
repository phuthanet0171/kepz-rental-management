import { describe, expect, it } from "vitest";
import { usesMeter, utilityItem, type Rates } from "./meter-calc";

const rates: Rates = { water_rate: 18, water_min: 100, electric_rate: 7.5, electric_min: 0 };

describe("utilityItem", () => {
  it("คิดตามหน่วย × อัตรา", () => {
    const r = utilityItem("electric", 120, 1000, 1120, rates);
    expect(r.amount).toBe(900);
    expect(r.item).toMatchObject({ quantity: 120, unit_price: 7.5 });
  });

  it("ต่ำกว่าขั้นต่ำ = เก็บขั้นต่ำ", () => {
    const r = utilityItem("water", 3, 50, 53, rates);
    expect(r.amount).toBe(100);
    expect(r.item).toMatchObject({ quantity: 1, unit_price: 100 });
  });

  it("ใช้ 0 หน่วยและไม่มีขั้นต่ำ = ไม่มีรายการ", () => {
    expect(utilityItem("electric", 0, 1000, 1000, rates)).toEqual({ amount: 0, item: null });
  });

  it("หน่วยมีทศนิยม ปัดเป็นสตางค์ตรงกับฐานข้อมูล", () => {
    // 12.3 × 4.5 = 55.35 (ในเครื่องเป็น 55.349999…)
    expect(utilityItem("electric", 12.3, 0, 12.3, { ...rates, electric_rate: 4.5 }).amount).toBe(55.35);
  });
});

describe("usesMeter", () => {
  it("ใช้มิเตอร์เมื่อมีอัตราหรือขั้นต่ำ", () => {
    expect(usesMeter(rates, "water")).toBe(true);
    expect(usesMeter(rates, "electric")).toBe(true);
    expect(usesMeter({ water_rate: 0, water_min: 0, electric_rate: 0, electric_min: 0 }, "water")).toBe(false);
  });
});
