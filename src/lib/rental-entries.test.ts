import { nextItemCodes } from "./categories";
import { describe, expect, it } from "vitest";
import { entryCodes, entryCount, entryError, entryFromType, newEntry, parseEntries, type RentalEntry } from "./rental-entries";

const full = (over: Partial<RentalEntry> = {}): RentalEntry => ({ ...newEntry("dorm", [], "a"), name: "ห้องแอร์", count: 3, price: 4500, ...over });
const send = (...e: RentalEntry[]) => parseEntries(JSON.stringify(e));

describe("แบบใหม่", () => {
  it("เลือกอักษรหน้ารหัสที่ยังไม่ถูกใช้ และชื่อ/จำนวน/ราคาว่างให้กรอกเอง", () => {
    const e = newEntry("parking", ["P"], "x");
    expect(e.prefix).not.toBe("P");
    expect([e.name, e.count, e.price]).toEqual(["", null, null]);
  });
  it("แผงตลาดและสิ่งของเริ่มที่รายวัน หอพักเริ่มที่รายเดือน", () => {
    expect(newEntry("market", [], "x").period).toBe("day");
    expect(newEntry("clothing", [], "x").period).toBe("day");
    expect(newEntry("dorm", [], "x").period).toBe("month");
  });
});

describe("รหัสที่จะได้", () => {
  it("ต่อจากของเดิมในสาขา", () => {
    expect(entryCodes(full({ prefix: "A" }), ["A-01", "A-02"])).toEqual(["A-03", "A-04", "A-05"]);
  });
  it("ตั้งชื่อเอง: นับตามบรรทัด ตัวพิมพ์ใหญ่", () => {
    const e = full({ names: "vip1\n\n vip2 " });
    expect(entryCodes(e, [])).toEqual(["VIP1", "VIP2"]);
    expect(entryCount(e)).toBe(2);
  });
});

describe("ตรวจก่อนบันทึก", () => {
  it("ครบ = ผ่าน", () => expect(entryError(full())).toBeNull());
  it.each([
    [{ name: "  " }, /ตั้งชื่อ/],
    [{ count: 0 }, /จำนวน/],
    [{ count: 1.5 }, /จำนวน/],
    [{ count: 501 }, /จำนวน/],
    [{ price: null }, /ราคา/],
    [{ price: 0 }, /ราคา/],
    [{ prefix: "ก" }, /อักษรหน้ารหัส/],
    [{ deposit: -1 }, /มัดจำ/],
    [{ names: "x".repeat(21) }, /20 ตัวอักษร/],
  ])("%o ไม่ผ่าน", (over, msg) => expect(entryError(full(over as Partial<RentalEntry>))).toMatch(msg));
});

describe("อ่านค่าจากฟอร์ม", () => {
  it("ว่าง พัง หรือหมวดแปลก = ปฏิเสธ", () => {
    for (const raw of ["", "[]", "{}", '[{"category":"x"}]', "[null]"]) expect(parseEntries(raw)).toHaveProperty("error");
  });
  it("แบบเดิมซ้ำ อักษรซ้ำ ชื่อซ้ำ = ปฏิเสธ", () => {
    const t = entryFromType({ code: "S", prefix: "S", name: "เล็ก", category: "storage", period: "month", price: 100, size: null }, "1");
    expect(send(t, t)).toHaveProperty("error");
    expect(send(full(), full({ name: "อื่น" }))).toHaveProperty("error");
    expect(send(full(), full({ prefix: "Z" }))).toHaveProperty("error");
  });
  it("ผ่านแล้วได้ค่าที่จัดรูปแบบแล้ว", () => {
    const r = send(full({ prefix: "b", name: " ห้อง ", price: 99.999 }));
    expect(r).toMatchObject([{ prefix: "B", name: "ห้อง", price: 100, count: 3 }]);
  });
});

it("รหัสใหม่เขียนแบบเดียวกับของเดิมในสาขา (มี/ไม่มีขีด)", () => {
  expect(nextItemCodes("S", ["S01", "S02", "SX9"], 2)).toEqual(["S03", "S04"]);
  expect(nextItemCodes("S", ["S-09"], 1)).toEqual(["S-10"]);
  expect(nextItemCodes("S", [], 1)).toEqual(["S-01"]);
});
