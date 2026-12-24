import { describe, expect, it } from "vitest";
import { categoryOf, categorySql, flowOf, hasFloorPlan, kindOf, PLAN_CATEGORIES } from "./categories";
import { draftFlows, draftMode, groupFlow } from "./onboarding";

describe("categorySql", () => {
  it("บอกไฟล์ SQL ที่ต้องรันตามหมวดที่ฐานข้อมูลยังไม่รับ", () => {
    expect(categorySql(["dorm", "jewelry"])).toBe("0032_places_things.sql");
    expect(categorySql(["dorm", "misc"])).toBe("0041_other_things.sql");
    expect(categorySql(["office", "misc"])).toBe("0042_office.sql");
  });
});

describe("kindOf", () => {
  it("สถานที่ / สิ่งของ", () => {
    expect(["dorm", "office", "storage", "parking", "market", "other"].map((c) => kindOf(c as never))).toEqual(Array(6).fill("place"));
    expect(["vehicle", "clothing", "jewelry", "equipment"].map((c) => kindOf(c as never))).toEqual(Array(4).fill("thing"));
    expect(kindOf("misc")).toBe("misc");
  });
  it("จัดผังได้เฉพาะสถานที่", () => {
    expect([...PLAN_CATEGORIES].every((c) => kindOf(c) === "place")).toBe(true);
    expect(PLAN_CATEGORIES.size).toBe(6);
  });
});

describe("flowOf", () => {
  it("ราคารายเดือน = สัญญา ไม่ว่าหมวดไหน", () => {
    expect(flowOf({ category: "market", rate_period: "month" })).toBe("month");
    expect(flowOf({ category: "vehicle", rate_period: "month" })).toBe("month");
  });
  it("สถานที่รายวัน = เก็บค่าเช่ารายวัน", () => {
    expect(flowOf({ category: "market", rate_period: "day" })).toBe("daily");
    expect(flowOf({ category: "parking", rate_period: "day" })).toBe("daily");
  });
  it("สิ่งของรายวัน = จอง ส่งของ รับคืน", () => {
    expect(flowOf({ category: "clothing", rate_period: "day" })).toBe("booking");
    expect(flowOf({ category: "jewelry", rate_period: "day" })).toBe("booking");
    expect(flowOf({ category: "equipment", rate_period: "day" })).toBe("booking");
    // อื่นๆ ใช้งานเหมือนสิ่งของ: รายวัน = จอง · รายเดือน = สัญญา · ไม่มีผัง
    expect(flowOf({ category: "misc", rate_period: "day" })).toBe("booking");
    expect(flowOf({ category: "misc", rate_period: "month" })).toBe("month");
    expect(hasFloorPlan("misc")).toBe(false);
  });
  it("ยังไม่มีหมวด: เดาจากชื่อ", () => {
    expect(flowOf({ name: "แผงขายของ", rate_period: "day" })).toBe("daily");
    expect(flowOf({ name: "ชุดราตรี", rate_period: "day" })).toBe("booking");
  });
  it("รายชั่วโมงแบบเก่าอ่านเป็นรายวัน", () => {
    expect(flowOf({ category: "market", rate_period: "hour" })).toBe("daily");
  });
});

describe("categoryOf", () => {
  it("เดาหมวดสิ่งของรายวันจากชื่อ", () => {
    expect(categoryOf({ name: "ชุดเจ้าสาว", rate_period: "day" })).toBe("clothing");
    expect(categoryOf({ name: "สร้อยคอทอง", rate_period: "day" })).toBe("jewelry");
    expect(categoryOf({ name: "กล้องถ่ายรูป", rate_period: "day" })).toBe("equipment");
    expect(categoryOf({ name: "รถตู้", rate_period: "day" })).toBe("vehicle");
  });
  it("ห้องรายเดือนไม่ถูกเดาเป็นสิ่งของ", () => {
    expect(categoryOf({ name: "ห้องพัดลม", rate_period: "month" })).toBe("dorm");
    expect(categoryOf({ name: "ห้องเก็บของ", rate_period: "month" })).toBe("storage");
    expect(categoryOf({ name: "ห้องออฟฟิศ", rate_period: "month" })).toBe("office");
  });
});

describe("ตั้งค่าครั้งแรก", () => {
  const g = (category: string, period: "month" | "day") => ({ category: category as never, period });
  it("groupFlow ตรงกับ flowOf", () => {
    expect(groupFlow(g("market", "day"))).toBe("daily");
    expect(groupFlow(g("clothing", "day"))).toBe("booking");
    expect(groupFlow(g("dorm", "month"))).toBe("month");
  });
  it("draftMode: สถานที่รายวันอย่างเดียวไม่ใช่โหมดจอง", () => {
    const only = (gs: ReturnType<typeof g>[]) => ({ groups: gs as never });
    expect(draftMode(only([g("market", "day")]))).toBe("month");
    expect(draftFlows(only([g("market", "day")]))).toEqual({ month: false, daily: true, booking: false });
    expect(draftMode(only([g("clothing", "day")]))).toBe("short");
    expect(draftMode(only([g("dorm", "month"), g("jewelry", "day")]))).toBe("both");
  });
});
