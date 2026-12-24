import { describe, expect, it } from "vitest";
import { contractSteps, invoiceSteps } from "./progress-steps";

const inv = { status: "unpaid", outstanding: 3500, is_overdue: false, days_overdue: 0 };
const con = { status: "active", deposit_amount: 5000, deposit_balance: 5000, is_expiring: false, daysLeft: 200, daysToStart: -30 };
const show = (s: { label: string; state: string }[] | null) => s?.map((x) => `${x.label}:${x.state}`);
const moving = (s: { state: string }[]) => s.filter((x) => x.state === "now" || x.state === "late").length;

describe("ขั้นตอนของบิล", () => {
  it("รอรับเงิน", () => expect(show(invoiceSteps(inv))).toEqual(["ออกบิลแล้ว:done", "รอรับเงิน:now", "ใบเสร็จ:later"]));
  it("เกินกำหนด = แดง บอกจำนวนวัน", () =>
    expect(show(invoiceSteps({ ...inv, is_overdue: true, days_overdue: 31 }))![1]).toBe("ค้าง 31 วัน:late"));
  it("จ่ายบางส่วนบอกยอดที่ขาด และยังแดงถ้าเกินกำหนด", () => {
    expect(show(invoiceSteps({ ...inv, status: "partial", outstanding: 1200 }))![1]).toMatch(/^ขาดอีก 1,200.*:now$/);
    expect(invoiceSteps({ ...inv, status: "partial", is_overdue: true, days_overdue: 3 })![1].state).toBe("late");
  });
  it("มีสลิปรอตรวจ", () => expect(invoiceSteps({ ...inv, slips: 1 })![1].label).toBe("รอตรวจสลิป"));
  it("จ่ายครบ = เขียวหมด · ยกเลิก = ไม่มีขั้นตอน", () => {
    expect(invoiceSteps({ ...inv, status: "paid" })!.every((s) => s.state === "done")).toBe(true);
    expect(invoiceSteps({ ...inv, status: "void" })).toBeNull();
  });
});

describe("ขั้นตอนของสัญญา", () => {
  it("เช่าปกติ: ไม่มีอะไรขยับ", () => {
    expect(show(contractSteps(con))).toEqual(["ทำสัญญา:done", "รับเงินประกัน:done", "กำลังเช่า:here", "ครบสัญญา:later"]);
    expect(moving(contractSteps(con))).toBe(0);
  });
  it("ยังไม่ได้เงินประกัน = ขยับที่เงินประกัน", () => expect(show(contractSteps({ ...con, deposit_balance: 0 }))![1]).toBe("รอเงินประกัน:now"));
  it("ใกล้หมด / หมดวันนี้ / เลยแล้ว", () => {
    expect(show(contractSteps({ ...con, is_expiring: true, daysLeft: 6 }))!.at(-1)).toBe("เหลือ 6 วัน:now");
    expect(show(contractSteps({ ...con, is_expiring: true, daysLeft: 0 }))!.at(-1)).toBe("หมดวันนี้:now");
    expect(show(contractSteps({ ...con, daysLeft: -4 }))!.at(-1)).toBe("เลยมา 4 วัน:late");
  });
  it("ขยับไม่เกินขั้นเดียวแม้ค้างหลายเรื่อง", () =>
    expect(moving(contractSteps({ ...con, deposit_balance: 0, is_expiring: true, daysLeft: 6 }))).toBe(1));
  it("ยังไม่เริ่มเช่า", () => expect(show(contractSteps({ ...con, daysToStart: 5 }))![2]).toBe("เริ่มอีก 5 วัน:later"));
  it("ไม่มีเงินประกัน = ไม่มีขั้นนี้", () => expect(contractSteps({ ...con, deposit_amount: 0, deposit_balance: 0 })).toHaveLength(3));
  it("จบแล้ว: ยังถือประกัน = รอคืน", () => {
    expect(show(contractSteps({ ...con, status: "ended" }))).toEqual(["ทำสัญญา:done", "เช่าจบแล้ว:done", "รอคืนประกัน:now"]);
    expect(moving(contractSteps({ ...con, status: "cancelled", deposit_balance: 0 }))).toBe(0);
  });
});
