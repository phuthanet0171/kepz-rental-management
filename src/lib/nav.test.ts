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
  it("หน้าของสาขาหนึ่งไฮไลต์เมนูสาขา", () => {
    expect(activeHref("/branches/abc", buildNav(ctx()).work)).toBe("/branches");
  });
});
