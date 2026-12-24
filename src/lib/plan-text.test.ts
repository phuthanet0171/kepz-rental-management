import { describe, expect, it } from "vitest";
import { fitFont, isTight, MIN_CODE, MIN_TIGHT, tileName, tileText, visibleLength } from "./plan-text";

const both = { name: true, exp: true };

describe("ตัวหนังสือบนช่องของผัง", () => {
  it("เปิดมาบนมือถือ (ช่อง 64px): รหัสใหญ่ชัด ไม่ยัดชื่อที่อ่านไม่ออก", () => {
    expect(tileText("S01", 64, 64, both)).toEqual({ code: 18, name: null, exp: null });
  });
  it("ช่องเตี้ย (ที่จอดรถ) รหัสยังชัด", () => {
    expect(tileText("P01", 64, 42, both).code).toBeGreaterThanOrEqual(14);
  });
  it("ช่องใหญ่พอ: ขึ้นชื่อและวันหมดสัญญาที่ 12px", () => {
    expect(tileText("S01", 107, 107, both)).toEqual({ code: 18, name: 12, exp: 12 });
  });
  it("ย่อดูทั้งผัง (ช่อง 20px): ไม่แสดงตัวหนังสือจิ๋ว", () => {
    expect(tileText("S01", 20, 20, both)).toEqual({ code: null, name: null, exp: null });
  });
  it("ดูทั้งผังบนมือถือ 375px (ช่อง 22px): รหัสสั้นยังเห็น", () => {
    expect(tileText("S01", 21.8, 21.8, both).code).toBeGreaterThanOrEqual(MIN_TIGHT);
  });
  it("ไม่เคยเล็กกว่าขนาดที่อ่านออก ทุกขนาดช่อง", () => {
    for (let w = 10; w < 200; w += 3)
      for (let h = 10; h < 200; h += 7)
        for (const c of ["1", "S01", "A-101", "ห้อง 101", "แผงหน้าตลาด 12"]) {
          const t = tileText(c, w, h, both);
          if (t.code !== null) expect(t.code).toBeGreaterThanOrEqual(isTight(w) ? MIN_TIGHT : MIN_CODE);
          if (t.name !== null) expect(t.code).not.toBeNull();
        }
  });
  it("รหัสยาวขึ้นหลายบรรทัดแทนการย่อ", () => {
    expect(fitFont("ห้อง 101", 50, 50, 18)).toBeGreaterThanOrEqual(12);
  });
  it("ไม่นับสระบนล่างและวรรณยุกต์", () => expect(visibleLength("ที่นี่")).toBe(2));
  it("ตัดคำว่าคุณ เฉพาะที่เป็นคำนำหน้า", () => {
    expect(tileName("คุณมาลี ทองดี")).toBe("มาลี ทองดี");
    expect(tileName("บริษัท คุณภาพ จำกัด")).toBe("บริษัท คุณภาพ จำกัด");
  });
});
