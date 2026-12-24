import { describe, expect, it } from "vitest";
import { nameSize, vanLoad } from "./rental-street";

describe("vanLoad: ของบนหลังคารถ", () => {
  it("หมวดเดียว = 3 ชิ้นคนละสี", () => {
    expect(vanLoad(["dorm", "dorm"])).toEqual([
      { category: "dorm", alt: 0 },
      { category: "dorm", alt: 1 },
      { category: "dorm", alt: 2 },
    ]);
  });
  it("2 หมวด = ชิ้นที่ 3 วนกลับมาหมวดแรก สีอื่น", () => {
    expect(vanLoad(["vehicle", "clothing"])).toEqual([
      { category: "vehicle", alt: 0 },
      { category: "clothing", alt: 0 },
      { category: "vehicle", alt: 1 },
    ]);
  });
  it("เกิน 3 หมวด = เอา 3 หมวดแรก", () => {
    expect(vanLoad(["dorm", "market", "parking", "storage"]).map((x) => x.category)).toEqual(["dorm", "market", "parking"]);
  });
  it("ไม่มีรายการเลยก็ยังมีของบนรถ", () => {
    expect(vanLoad([])).toHaveLength(3);
  });
});

describe("nameSize: ชื่อกิจการข้างรถ", () => {
  it("สระบนและวรรณยุกต์ไม่ทำให้ตัวเล็กลง", () => {
    expect(nameSize("หอพักบ้านสุขใจ")).toBe(nameSize("หอพกบานสขใจ"));
  });
  it("ชื่อยิ่งยาวตัวยิ่งเล็ก", () => {
    const [a, b, c] = ["ร้านฟ้าใส", "หอพักและที่จอดรถบ้านสุขใจ", "ห้างหุ้นส่วนจำกัด สุขใจให้เช่ารถและอุปกรณ์จัดงานเลี้ยง"].map(nameSize);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
  });
});
