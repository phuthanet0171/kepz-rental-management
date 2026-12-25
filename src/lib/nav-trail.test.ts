import { describe, expect, it } from "vitest";
import { backTarget, gateTarget, visit, type Trail } from "./nav-trail";

/** เดินหน้าไปทีละหน้า */
const walk = (...urls: string[]) => urls.reduce<Trail | null>((t, u, i) => visit(t, u, undefined, i + 2), null);

describe("ลิงก์ย้อนกลับ", () => {
  it("เปิดหน้าตรงๆ ไม่มีหน้าก่อนหน้า = ใช้ปลายทางปกติ", () => {
    expect(backTarget(walk("/bookings/1"), "/bookings")).toBeNull();
    expect(backTarget(null, "/bookings")).toBeNull();
  });

  it("กลับหน้าที่มาจริง พร้อมแท็บและคำค้นเดิม", () => {
    expect(backTarget(walk("/", "/units/9", "/bookings/1"), "/bookings")).toEqual({ url: "/units/9", delta: -1 });
    expect(backTarget(walk("/bookings", "/bookings?view=out", "/bookings/1"), "/bookings")?.url).toBe("/bookings?view=out");
    expect(backTarget(walk("/contracts?q=สม&tab=ended", "/contracts/3"), "/contracts")?.url).toBe("/contracts?q=สม&tab=ended");
  });

  it("ข้ามฟอร์มที่บันทึกไปแล้ว และข้ามหน้าเดียวกันที่เปลี่ยนแค่ ?…", () => {
    expect(backTarget(walk("/units/9", "/bookings/new?unit=9", "/bookings/1?created=1"), "/bookings")).toEqual({ url: "/units/9", delta: -2 });
    expect(backTarget(walk("/contracts", "/contracts/3", "/contracts/3/move-out", "/contracts/3?movedout=1"), "/contracts")).toEqual({
      url: "/contracts",
      delta: -3,
    });
  });

  it("เพิ่มผู้เช่าระหว่างทำสัญญา: กลับไปฟอร์มสัญญาได้ เพราะเป็นปลายทางปกติ", () => {
    const t = walk("/contracts", "/contracts/new?unit=9", "/tenants/new?next=x");
    expect(backTarget(t, "/contracts/new?unit=9")?.url).toBe("/contracts/new?unit=9");
    expect(backTarget(t, "/tenants")?.url).toBe("/contracts");
  });

  it("หมวดย่อยของหน้ารายการ = ขึ้นหน้ารวม ไม่ใช่ย้อนกลับ", () => {
    expect(backTarget(walk("/", "/units?cat=vehicle"), "/units")).toBeNull();
  });

  it("ย้อนแล้วเดินต่อ: ใช้ช่องที่อยู่จริง ลืมทางเดิมที่ทิ้งไป", () => {
    const three = walk("/", "/bookings", "/bookings/1");
    const back = visit(three, "/bookings", 1, 4);
    expect(back.cur).toBe(1);
    const next = visit(back, "/units/9", undefined, 4);
    expect(next.urls).toEqual({ 0: "/", 1: "/bookings", 2: "/units/9" });
    expect(backTarget(next, "/units")?.url).toBe("/bookings");
  });

  it("แก้ที่อยู่ในช่องเดิม ไม่นับเป็นหน้าใหม่", () => {
    const t = walk("/bookings", "/invoices/1?created=1")!;
    expect(visit(t, "/invoices/1", undefined, t.len).cur).toBe(t.cur);
  });

  it("แท็บใหม่ไม่ใช้ทางเดินของแท็บเดิม", () => {
    expect(visit(walk("/", "/bookings"), "/bookings/1", undefined, 1)).toEqual({ cur: 0, urls: { 0: "/bookings/1" }, len: 1 });
  });
});

describe("gateTarget: ปุ่มย้อนกลับก่อนเข้าสู่ระบบ", () => {
  it("สมัคร/เข้าสู่ระบบ กลับไปหน้าเข้าใช้งาน แม้สลับไปมาระหว่างสองหน้า", () => {
    expect(gateTarget(walk("/welcome", "/enter", "/signup"), "/enter")).toEqual({ url: "/enter", delta: -1 });
    expect(gateTarget(walk("/welcome", "/enter", "/signup", "/login", "/signup"), "/enter")).toEqual({ url: "/enter", delta: -3 });
  });
  it("เปิดจากลิงก์ตรงๆ ไม่เคยผ่านหน้าก่อนหน้า = ใช้ลิงก์ปกติ", () => {
    expect(gateTarget(walk("/login"), "/enter")).toBeNull();
    expect(gateTarget(null, "/enter")).toBeNull();
  });
  it("นโยบาย กลับไปหน้าที่เพิ่งมา", () => {
    expect(gateTarget(walk("/welcome", "/enter", "/signup", "/privacy"), null)).toEqual({ url: "/signup", delta: -1 });
  });
  it("ในระบบ: ลิงก์ย้อนกลับไม่พาออกไปหน้าเข้าใช้งาน", () => {
    expect(backTarget(walk("/welcome", "/enter", "/login", "/units/9"), "/units")).toBeNull();
  });
});
