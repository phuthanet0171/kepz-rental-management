import { describe, expect, it } from "vitest";
import { bankAccountError, bankLine, formatBankAccount } from "./banks";
import {
  branchCodes,
  branchNames,
  cleanRate,
  type Draft,
  emptyDraft,
  groupCodes,
  hasMonthlyRooms,
  parseRate,
  presetGroups,
  type RentalGroup,
  sampleCode,
  setFloors,
  setMulti,
  syncFloors,
  totalCount,
} from "./onboarding";

const group = (id: string, p: Partial<RentalGroup> = {}): RentalGroup => ({
  id,
  category: "dorm",
  name: id,
  prefix: id.toUpperCase(),
  count: 0,
  price: 3000,
  period: "month",
  size: "",
  ...p,
});
const draft = (groups: RentalGroup[], p: Partial<Draft> = {}): Draft => ({ ...emptyDraft(), groups, ...p });

describe("เลขห้องตามชั้น", () => {
  it("2 ชั้น ชั้นละ 3 ห้อง = 101–103, 201–203 และนับจำนวนให้", () => {
    const g = setFloors(group("a", { floors: {} }), "", { floors: 2, per: 3 });
    expect(g.count).toBe(6);
    expect(groupCodes(draft([g]), g)).toEqual(["101", "102", "103", "201", "202", "203"]);
  });

  it("เริ่มที่ชั้นอื่นได้", () => {
    const g = setFloors(group("a", { floors: {} }), "", { from: 9, floors: 2, per: 1 });
    expect(groupCodes(draft([g]), g)).toEqual(["901", "1001"]);
  });

  it("สองแบบอยู่ชั้นเดียวกัน: นับต่อกัน เลขไม่ซ้ำ", () => {
    const fan = setFloors(group("a", { floors: {} }), "", { floors: 2, per: 2 });
    const air = setFloors(group("b", { floors: {} }), "", { from: 2, floors: 2, per: 2 });
    const codes = branchCodes(draft([fan, air]));
    expect(codes.a).toEqual(["101", "102", "201", "202"]);
    expect(codes.b).toEqual(["203", "204", "301", "302"]);
  });

  it("ชั้นที่เกิน 99 ห้อง ใช้เลข 3 หลัก ไม่ชนกับชั้น 11", () => {
    const gs = ["a", "b"].map((id) => setFloors(group(id, { floors: {} }), "", { floors: 11, per: 60 }));
    const all = Object.values(branchCodes(draft(gs))).flat();
    expect(all).toHaveLength(1320);
    expect(new Set(all).size).toBe(all.length);
    expect(all[0]).toBe("1001");
  });

  it("แต่ละสาขามีจำนวนชั้นของตัวเอง และเลขเริ่มใหม่", () => {
    const branches = [{ id: "x", name: "บางนา", address: "" }];
    const g = setFloors(setFloors(group("a", { floors: {} }), "", { floors: 1, per: 2 }), "x", { floors: 2, per: 1 });
    const d = draft([g], { branches, multi: true });
    expect(totalCount(g, d)).toBe(4);
    expect(branchCodes(d, 0).a).toEqual(["101", "102"]);
    expect(branchCodes(d, 1).a).toEqual(["101", "201"]);
  });

  it("ค่าที่ส่งมาผิดปกติ ไม่ได้จำนวนเพี้ยน และจำนวนคิดจากชั้นเสมอ", () => {
    const g = syncFloors(group("a", { count: 999, floors: { "": { from: -3, floors: 2.9, per: Number.NaN } } }));
    expect(g.floors?.[""]).toEqual({ from: 1, floors: 2, per: 0 });
    expect(g.count).toBe(0);
  });

  it("แบบอักษรนำหน้ายังได้ A-01 เหมือนเดิม ทุกสาขา", () => {
    const g = group("a", { count: 2, split: { x: 1 } });
    const d = draft([g], { branches: [{ id: "x", name: "", address: "" }], multi: true });
    expect(branchCodes(d, 0).a).toEqual(["A-01", "A-02"]);
    expect(branchCodes(d, 1).a).toEqual(["A-01"]);
  });

  it("หอพักเริ่มที่เลขตามชั้น หมวดอื่นเริ่มที่อักษรนำหน้า", () => {
    const [dorm, storage] = presetGroups(["dorm", "storage"]);
    expect(dorm.floors).toBeDefined();
    expect(storage.floors).toBeUndefined();
    expect(sampleCode(draft([dorm]), dorm)).toBe("101");
    expect(sampleCode(draft([storage]), storage)).toBe("S-01");
  });
});

describe("ที่เดียว / หลายสาขา", () => {
  it("ที่เดียว: ใช้ชื่อกิจการเป็นชื่อสาขา ไม่ต้องถาม", () => {
    const d = { ...emptyDraft(), business: { name: "หอพักสุขใจ", types: [], phone: "" } };
    expect(branchNames(d)).toEqual(["หอพักสุขใจ"]);
  });

  it("เปลี่ยนเป็นที่เดียวแล้วเปลี่ยนใจ สาขาที่พิมพ์ไว้ยังอยู่", () => {
    const many = setMulti(emptyDraft(), true);
    expect(many.branches).toHaveLength(1);
    many.branches![0].name = "บางนา";
    const one = setMulti(many, false);
    expect(one.branches).toEqual([]);
    expect(setMulti(one, true).branches?.[0].name).toBe("บางนา");
  });
});

describe("ค่าน้ำค่าไฟ", () => {
  it("ถามเฉพาะห้องรายเดือน", () => {
    expect(hasMonthlyRooms(draft([group("a")]))).toBe(true);
    expect(hasMonthlyRooms(draft([group("a", { period: "day" })]))).toBe(false);
    expect(hasMonthlyRooms(draft([group("a", { category: "parking" })]))).toBe(false);
    expect(hasMonthlyRooms(draft([group("a", { category: "clothing", period: "day" })]))).toBe(false);
  });

  it("พิมพ์ทศนิยมได้ ว่างหรือ 0 = ไม่คิด", () => {
    expect(cleanRate("7.")).toBe("7.");
    expect(cleanRate("7.555บาท")).toBe("7.55");
    expect(parseRate("7.5")).toBe(7.5);
    expect(parseRate("")).toBeNull();
    expect(parseRate("0")).toBeNull();
    expect(parseRate(undefined)).toBeNull();
  });
});

describe("บัญชีธนาคาร", () => {
  it("บรรทัดบนบิลมีชื่อบัญชีให้ผู้เช่าเช็ก", () => {
    expect(bankLine({ bank: "กสิกรไทย", bankAccount: "1234567890", bankAccountName: " สมชาย ใจดี " })).toBe(
      "กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย ใจดี",
    );
    expect(bankLine({ bank: "กสิกรไทย", bankAccount: "", bankAccountName: "สมชาย" })).toBe("");
  });

  it("ตรวจความยาวเลขบัญชี", () => {
    expect(bankAccountError("")).toBeNull();
    expect(bankAccountError("123-4-56789-0")).toBeNull();
    expect(bankAccountError("020123456789")).toBeNull();
    expect(bankAccountError("12345")).toBeTruthy();
    expect(formatBankAccount("020123456789")).toBe("020123456789");
  });
});
