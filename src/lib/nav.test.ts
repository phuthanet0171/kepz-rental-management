import { describe, expect, it } from "vitest";
import { activeHref, buildNav, type NavContext } from "./nav";

const ctx = (x: Partial<NavContext> = {}): NavContext => ({ role: "owner", mode: "month", branchCount: 1, setupDone: true, ...x });
const hrefs = (items: { href: string }[]) => items.map((i) => i.href);

describe("เมนูสาขาอยู่ในงานประจำ", () => {
  it("เจ้าของเห็นเสมอ: สาขาเดียว · เลือกสาขาแล้ว · ดูทุกสาขา", () => {
    for (const c of [ctx(), ctx({ multi: true, branchName: "สาขา 1" }), ctx({ multi: true })]) {
      const nav = buildNav(c);
      expect(hrefs(nav.work)).toContain("/branches");
      expect(hrefs(nav.manage)).not.toContain("/branches");
      expect(nav.labels.work).toBe("งานประจำ");
      expect(nav.bottom.length).toBeLessThanOrEqual(5);
    }
  });
  it("พนักงานไม่เห็น (หน้านี้เจ้าของเท่านั้น)", () => {
    for (const c of [ctx({ role: "staff" }), ctx({ role: "staff", multi: true })]) {
      const nav = buildNav(c);
      expect(hrefs([...nav.work, ...nav.manage, ...nav.bottom])).not.toContain("/branches");
    }
  });
  it("รายจ่ายอยู่ใต้การเงิน · เป็นเมนูเองเฉพาะที่ไม่มีเมนูการเงิน", () => {
    const both = { month: true, daily: true, booking: true };
    const daily = { month: false, daily: true, booking: false };
    const things = { month: false, daily: false, booking: true };
    for (const [c, money] of [
      [ctx(), "/invoices"],
      [ctx({ mode: "both", flows: both, multi: true, branchName: "สาขา 1" }), "/invoices"],
      [ctx({ mode: "both", flows: daily }), "/payments"],
    ] as const) {
      const nav = buildNav(c);
      expect(hrefs([...nav.work, ...nav.manage, ...nav.more])).not.toContain("/expenses");
      // แถบข้างและแถบล่างไฮไลต์การเงิน
      expect(activeHref("/expenses", [...nav.work, ...nav.manage])).toBe(money);
      expect(activeHref("/expenses", nav.bottom)).toBe(money);
    }
    // ดูทุกสาขา · จองสิ่งของอย่างเดียว
    for (const c of [ctx({ multi: true }), ctx({ mode: "short", flows: things })]) {
      const nav = buildNav(c);
      expect(hrefs(nav.work)).toContain("/expenses");
      expect(activeHref("/expenses", nav.work)).toBe("/expenses");
    }
  });
  it("หน้าของสาขาหนึ่งไฮไลต์เมนูสาขา", () => {
    expect(activeHref("/branches/abc", buildNav(ctx()).work)).toBe("/branches");
  });
});
