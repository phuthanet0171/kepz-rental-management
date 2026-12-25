import { describe, expect, it } from "vitest";
import { branchAlerts } from "./branch-alerts";

describe("branchAlerts", () => {
  it("ไม่มีเรื่อง = ไม่แสดงอะไร", () => {
    expect(branchAlerts({ units: 5, late: 0, dueExpenses: 0, net: 0 })).toEqual([]);
  });
  it("ผู้เช่าค้างชำระมาก่อน และไม่เกิน 2 เรื่อง", () => {
    expect(branchAlerts({ units: 5, late: 2, dueExpenses: 1, net: -10 })).toEqual(["ค้างชำระ 2 ราย", "รายจ่ายเลยกำหนด 1 รายการ"]);
    expect(branchAlerts({ units: 5, late: 3, dueExpenses: 0, net: -10 })).toEqual(["ค้างชำระ 3 ราย", "เดือนนี้จ่ายมากกว่ารับ"]);
  });
  it("สาขาเปล่า และยังไม่มีระบบรายจ่าย", () => {
    expect(branchAlerts({ units: 0, late: 0, dueExpenses: 0, net: null })).toEqual(["ยังไม่มีที่ให้เช่า"]);
  });
});
