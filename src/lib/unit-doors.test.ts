import { describe, expect, it } from "vitest";
import { doorSpan, pickDoors, statusToday, type Door, typeSlots } from "./unit-doors";

const door = (code: string, status: Door["status"] = "occupied", sort = 1): Door => ({ id: code, code, sort, status });

describe("ประตูบนหน้าแรกของสาขา", () => {
  it("เรียงตามประเภท แล้วตามเลข (2 มาก่อน 10)", () => {
    expect(pickDoors([door("A10"), door("P1", "available", 2), door("A2")]).shown.map((d) => d.code)).toEqual(["A2", "A10", "P1"]);
  });
  it("พอดีจอ = แสดงครบ", () => {
    const { shown, more } = pickDoors(Array.from({ length: 42 }, (_, i) => door(`A${i}`)));
    expect([shown.length, more]).toEqual([42, 0]);
  });
  it("เยอะเกินจอ = ที่ว่างขึ้นก่อน และจำนวนที่เหลือถูกต้อง", () => {
    const { shown, more } = pickDoors([...Array.from({ length: 100 }, (_, i) => door(`A${i}`)), door("Z1", "available"), door("Z2", "maintenance")]);
    expect(shown.slice(0, 2).map((d) => d.code)).toEqual(["Z1", "Z2"]);
    expect(shown.length + more).toBe(102);
    expect(shown.length).toBe(41);
  });
  it("ชื่อยาวกินหลายช่อง ชื่อสั้นช่องเดียว", () => {
    expect(["S01", "A101", "ห้อง 101", "VIOS ทะเบียน กก5678"].map(doorSpan)).toEqual([1, 1, 2, 4]);
  });
  it("ของรายวัน: ใช้สถานะของวันนี้ ไม่ใช่สัญญา · ปิดปรับปรุงยังเป็นปิดปรับปรุง", () => {
    expect(statusToday("available", false, true)).toBe("occupied");
    expect(statusToday("occupied", false, false)).toBe("available");
    expect(statusToday("maintenance", false, true)).toBe("maintenance");
    expect(statusToday("occupied", true, false)).toBe("occupied");
  });
  it("นับแยกประเภท: เช่า ว่าง ปิด รวมกันเท่ากับทั้งหมด ไม่นับที่ปิดใช้งาน", () => {
    const m = typeSlots([
      { type: "S", status: "occupied" },
      { type: "S", status: "available" },
      { type: "S", status: "maintenance" },
      { type: "S", status: "inactive" },
      { type: "P", status: "inactive" },
    ]);
    expect(m.get("S")).toEqual({ total: 3, taken: 1, free: 1, shut: 1 });
    expect(m.has("P")).toBe(false);
  });
});
