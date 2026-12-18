import { describe, expect, it } from "vitest";
import { addLocal, billablePeriods, bookingMoney, busyUntil, isLocalDateTime, isOverdueOut, isoToLocal, isShortPeriod, latePeriods, localToIso, periodSuffix, settle, toRatePeriod } from "./bookings";

const t = (v: string) => localToIso(v);

describe("billablePeriods", () => {
  it("รายวัน: เศษวันปัดขึ้น", () => {
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-08T10:00"), "day")).toBe(3);
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-08T10:01"), "day")).toBe(4);
  });
  it("รายชั่วโมง: อย่างน้อย 1 ชั่วโมง", () => {
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-05T10:20"), "hour")).toBe(1);
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-05T13:00"), "hour")).toBe(3);
  });
  it("เวลาคืนไม่หลังเวลารับ = 0", () => {
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-05T10:00"), "day")).toBe(0);
    expect(billablePeriods(t("2026-12-05T10:00"), t("2026-12-04T10:00"), "hour")).toBe(0);
  });
});

describe("latePeriods", () => {
  it("รายวัน: ผ่อนผัน 1 ชั่วโมง", () => {
    expect(latePeriods(t("2026-12-08T10:00"), t("2026-12-08T11:00"), "day")).toBe(0);
    expect(latePeriods(t("2026-12-08T10:00"), t("2026-12-08T11:01"), "day")).toBe(1);
    expect(latePeriods(t("2026-12-08T10:00"), t("2026-12-10T09:00"), "day")).toBe(2);
  });
  it("รายชั่วโมง: ผ่อนผัน 15 นาที", () => {
    expect(latePeriods(t("2026-12-05T13:00"), t("2026-12-05T13:15"), "hour")).toBe(0);
    expect(latePeriods(t("2026-12-05T13:00"), t("2026-12-05T13:16"), "hour")).toBe(1);
    expect(latePeriods(t("2026-12-05T13:00"), t("2026-12-05T15:30"), "hour")).toBe(3);
  });
  it("คืนก่อนกำหนด = 0", () => {
    expect(latePeriods(t("2026-12-05T13:00"), t("2026-12-05T12:00"), "hour")).toBe(0);
  });
});

describe("settle", () => {
  it("จ่ายเกิน = คืนผู้เช่า", () => {
    expect(settle({ received: 3000, rent: 2000, lateFee: 0, damageFee: 0 })).toEqual({ owed: 2000, refund: 1000, collect: 0 });
  });
  it("ค่าปรับ + ค่าเสียหายเกินมัดจำ = เก็บเพิ่ม", () => {
    expect(settle({ received: 3000, rent: 2000, lateFee: 800, damageFee: 500 })).toEqual({ owed: 3300, refund: 0, collect: 300 });
  });
  it("พอดี", () => {
    expect(settle({ received: 2400.5, rent: 2000, lateFee: 400.5, damageFee: 0 })).toEqual({ owed: 2400.5, refund: 0, collect: 0 });
  });
  it("ไม่มีเศษทศนิยมลอย", () => {
    expect(settle({ received: 0.3, rent: 0.1, lateFee: 0.2, damageFee: 0 })).toEqual({ owed: 0.3, refund: 0, collect: 0 });
  });
});

describe("เวลาไทย", () => {
  it("แปลงไปกลับตรงกัน", () => {
    expect(localToIso("2026-12-05T10:00")).toBe("2026-12-05T10:00:00+07:00");
    expect(isoToLocal("2026-12-05T03:00:00Z")).toBe("2026-12-05T10:00");
    expect(isoToLocal(localToIso("2026-12-31T23:30"))).toBe("2026-12-31T23:30");
  });
  it("บวกเวลาข้ามวันข้ามปี", () => {
    expect(addLocal("2026-12-31T22:00", "hour", 3)).toBe("2027-01-01T01:00");
    expect(addLocal("2026-12-30T10:00", "day", 2)).toBe("2027-01-01T10:00");
  });
  it("ตรวจรูปแบบช่องกรอก", () => {
    expect(isLocalDateTime("2026-12-05T10:00")).toBe(true);
    expect(isLocalDateTime("2026-12-05 10:00")).toBe(false);
    expect(isLocalDateTime("2026-13-05T10:00")).toBe(false);
    expect(isLocalDateTime(null)).toBe(false);
  });
});

describe("busyUntil / isOverdueOut", () => {
  const now = Date.parse(t("2026-12-17T12:00"));
  it("ส่งของแล้วแต่เลยเวลาคืน = ไม่ว่างจนกว่าจะรับคืน", () => {
    const b = { status: "out", end_at: t("2026-12-16T10:00") };
    expect(busyUntil(b, now)).toBe(Infinity);
    expect(isOverdueOut(b, now)).toBe(true);
  });
  it("ส่งของแล้วยังไม่ถึงเวลาคืน = ว่างหลังเวลาคืน", () => {
    const b = { status: "out", end_at: t("2026-12-18T10:00") };
    expect(busyUntil(b, now)).toBe(Date.parse(b.end_at));
    expect(isOverdueOut(b, now)).toBe(false);
  });
  it("จองไว้ (ยังไม่ส่งของ) ใช้เวลาคืนตามนัด แม้เลยแล้ว", () => {
    const b = { status: "reserved", end_at: t("2026-12-16T10:00") };
    expect(busyUntil(b, now)).toBe(Date.parse(b.end_at));
    expect(isOverdueOut(b, now)).toBe(false);
  });
});

describe("toRatePeriod (ตัดรายชั่วโมงแล้ว)", () => {
  it("รายวัน และรายชั่วโมงเก่า = รายวัน", () => {
    expect(toRatePeriod("day")).toBe("day");
    expect(toRatePeriod("hour")).toBe("day");
  });
  it("รายเดือน หรือไม่มีค่า (ยังไม่ได้รัน 0020) = รายเดือน", () => {
    expect(toRatePeriod("month")).toBe("month");
    expect(toRatePeriod(null)).toBe("month");
    expect(toRatePeriod(undefined)).toBe("month");
  });
  it("ป้ายราคาและการจองไม่มีรายชั่วโมง", () => {
    expect(periodSuffix("hour")).toBe("/วัน");
    expect(periodSuffix("month")).toBe("/เดือน");
    expect(isShortPeriod("hour")).toBe(true);
    expect(isShortPeriod("month")).toBe(false);
  });
});

describe("bookingMoney (ยอดบนใบเสร็จเช่าของรายวัน)", () => {
  const base = { rent_amount: 1600, deposit_amount: 5000, received_amount: 0, late_fee: 0, damage_fee: 0, extra_received: 0, refund_amount: 0 };
  it("จองไว้ รับบางส่วน: ยอดรวม = ค่าเช่า + มัดจำ · ค้างส่วนที่เหลือ", () => {
    const m = bookingMoney({ ...base, status: "reserved", received_amount: 2000 });
    expect(m.total).toBe(6600);
    expect(m.paid).toBe(2000);
    expect(m.due).toBe(4600);
    expect(m.after.at(-1)).toEqual({ label: "คงค้าง", value: 4600, strong: true });
  });
  it("คืนแล้ว คืนมัดจำบางส่วน: ค่าเช่าสุทธิรวมค่าปรับ · ไม่ค้าง", () => {
    const m = bookingMoney({ ...base, status: "returned", received_amount: 6600, late_fee: 800, refund_amount: 4200 });
    expect(m.total).toBe(2400);
    expect(m.paid).toBe(2400);
    expect(m.due).toBe(0);
    expect(m.rows.map((r) => r.label)).toEqual(["ค่าเช่า", "ค่าปรับคืนช้า"]);
  });
  it("คืนแล้ว มัดจำไม่พอ เก็บเพิ่ม: รวมเงินที่เก็บเพิ่มด้วย", () => {
    const m = bookingMoney({ ...base, deposit_amount: 0, status: "returned", received_amount: 1600, damage_fee: 500, extra_received: 500 });
    expect(m.total).toBe(2100);
    expect(m.paid).toBe(2100);
  });
  it("ยกเลิก: เงินที่ร้านเก็บไว้ = รับไว้ − คืน", () => {
    const m = bookingMoney({ ...base, status: "cancelled", received_amount: 1000, refund_amount: 700 });
    expect(m.total).toBe(300);
    expect(m.paid).toBe(300);
  });
});
