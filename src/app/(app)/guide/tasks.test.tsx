import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Flows, NavContext } from "@/lib/nav";
import { guideFaq, guideTasks } from "./tasks";

const ctx = (flows: Partial<Flows>, more: Partial<NavContext> = {}): NavContext => {
  const f = { month: false, daily: false, booking: false, ...flows };
  return {
    role: "owner",
    mode: f.booking ? (f.month || f.daily ? "both" : "short") : "month",
    flows: f,
    kinds: { place: f.month || f.daily, thing: f.booking },
    branchCount: 1,
    setupDone: true,
    multi: false,
    branchName: null,
    ...more,
  };
};
const text = (c: NavContext) =>
  renderToStaticMarkup(
    <>
      {guideTasks(c).flatMap((g) => g.tasks.flatMap((t, i) => [...t.steps, t.tip].map((s, k) => <p key={`${g.id}${i}-${k}`}>{s}</p>)))}
      {guideFaq(c).map((f) => (
        <p key={f.q}>{f.a}</p>
      ))}
    </>,
  );

describe("วิธีใช้งานตามแบบกิจการ", () => {
  const all: Partial<Flows>[] = [
    { month: true },
    { daily: true },
    { booking: true },
    { month: true, daily: true },
    { month: true, booking: true },
    { daily: true, booking: true },
    { month: true, daily: true, booking: true },
  ];
  it("ทุกขั้นมีชื่อเมนูครบ ไม่มีปุ่มว่าง (ทุกแบบเช่า ทั้งเจ้าของและพนักงาน สาขาเดียวและหลายสาขา)", () => {
    for (const f of all)
      for (const role of ["owner", "staff"] as const)
        for (const branch of [{}, { multi: true }, { multi: true, branchName: "สาขา 1" }]) {
          const html = text(ctx(f, { role, ...branch }));
          expect(html, JSON.stringify({ f, role, branch })).not.toMatch(/<b class="guide-key"><\/b>|undefined/);
        }
  });
  it("แสดงเฉพาะแบบที่กิจการนี้มี", () => {
    expect(guideTasks(ctx({ month: true })).map((g) => g.id)).toEqual(["start", "month", "money"]);
    expect(guideTasks(ctx({ booking: true }, { role: "staff" })).map((g) => g.id)).toEqual(["start", "booking"]);
  });
  it("ดูทุกสาขาอยู่ = บอกให้เลือกสาขาก่อน · เลือกแล้วไม่ต้องบอก", () => {
    expect(text(ctx({ month: true }, { multi: true }))).toContain("เลือกสาขาที่ชื่อสาขาด้านบน");
    expect(text(ctx({ month: true }, { multi: true, branchName: "สาขา 1" }))).not.toContain("เลือกสาขาที่ชื่อสาขาด้านบน");
  });
});
