import { describe, expect, it } from "vitest";
import { bookingMoney, bookingReceipt } from "./bookings";
import { discountAmount, discountLabel, isAutoLabel, missingDiscount } from "./discount";

describe("ส่วนลด", () => {
  it("เป็นบาท หรือเป็น % ของยอด ปัดสตางค์", () => {
    expect(discountAmount({ unit: "baht", text: "150.5" }, 1000)).toBe(150.5);
    expect(discountAmount({ unit: "percent", text: "10" }, 3900)).toBe(390);
    expect(discountAmount({ unit: "percent", text: "15" }, 333.33)).toBe(50);
    expect(discountAmount({ unit: "percent", text: "250" }, 1000)).toBe(1000);
  });
  it("ยังไม่กรอกหรือกรอกไม่ถูก = ไม่ลด", () => {
    for (const text of ["", "0", ".", "1.2.3"]) expect(discountAmount({ unit: "baht", text }, 1000)).toBe(0);
    expect(discountAmount(null, 1000)).toBe(0);
  });
  it("ข้อความในบิล และไม่ทับชื่อโปรที่พิมพ์เอง", () => {
    expect(discountLabel({ unit: "percent", text: "10" })).toBe("ส่วนลด 10%");
    expect(discountLabel({ unit: "baht", text: "100" })).toBe("ส่วนลด");
    expect(isAutoLabel("ส่วนลด 10%")).toBe(true);
    expect(isAutoLabel("ส่วนลด โปรปีใหม่")).toBe(false);
  });
  it("ยังไม่รัน 0045 = รู้จากรหัสผิดพลาด", () => {
    expect(missingDiscount({ code: "PGRST202" })).toBe(true);
    expect(missingDiscount({ code: "P0001" })).toBe(false);
    expect(missingDiscount(null)).toBe(false);
  });
});

describe("ใบเสร็จการจองที่มีส่วนลด", () => {
  // ค่าเช่าเต็ม 1,600 ลด 160 = เก็บจริง 1,440
  const b = { rent_amount: 1440, discount: 160, deposit_amount: 1500, received_amount: 2940, late_fee: 0, damage_fee: 0, extra_received: 0, refund_amount: 0 };
  const sum = (rows: { value: number }[]) => rows.reduce((a, r) => a + r.value, 0);
  const row = (id: string, amount: number) => ({ id, kind: "receive" as const, amount, method: "cash" as const, paid_on: "2026-12-01" });

  it("แสดงราคาเต็มแล้วหักส่วนลด ยอดรวมตรงกับที่เก็บ", () => {
    for (const status of ["reserved", "returned"] as const) {
      const m = bookingMoney({ ...b, status, refund_amount: status === "returned" ? 1500 : 0 });
      expect(m.rows.slice(0, 2)).toEqual([{ label: "ค่าเช่า", value: 1600 }, { label: "ส่วนลด", value: -160 }]);
      expect(sum(m.rows)).toBe(m.total);
      expect(m.due).toBe(0);
    }
  });
  it("รับครบครั้งเดียว: ทุกบรรทัดรวมกันเท่ายอดที่รับ", () => {
    const r = bookingReceipt(b, [row("a", 2940)], "a")!;
    expect(r.rows[1]).toEqual({ label: "ส่วนลด", value: -160 });
    expect(sum(r.rows)).toBe(2940);
  });
  it("รับค่าเช่าเป็นงวด: ไม่โชว์ส่วนลดซ้ำทุกใบ แต่บอกว่ายอดทั้งหมดหักแล้ว", () => {
    const log = [row("a", 1000), row("b", 1940)];
    for (const [id, got] of [["a", 1000], ["b", 1940]] as const) {
      const r = bookingReceipt(b, log, id)!;
      expect(r.rows.some((x) => x.label === "ส่วนลด")).toBe(false);
      expect(sum(r.rows)).toBe(got);
      expect(r.after[0]).toEqual({ label: "ค่าเช่าและมัดจำทั้งหมด (หักส่วนลดแล้ว)", value: 2940 });
    }
  });
});
