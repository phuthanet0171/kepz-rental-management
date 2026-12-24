import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let settings: Row = {};
/** สัญญาที่เคยออกบิลแล้ว */
let billed: string[] = [];
let rpcs: Row[] = [];

const contract = (id: string) => ({ id, unit_id: `u-${id}`, unit_code: id, branch_id: "b", status: "active", start_date: "2026-01-01" });
const due = (id: string) => ({
  contract_id: id,
  unit_code: id,
  billing_cycle: "monthly",
  monthly_rent: 3000,
  period_start: "2026-12-01",
  period_end: "2026-12-31",
  months: 1,
  is_partial: false,
  is_due: true,
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ ownerOnlyError: async () => null, getCurrentUser: async () => ({ id: "u", role: "owner" }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const eq: Row = {};
      const rows = () => {
        if (table === "v_billing_due") return ["old", "new"].map(due);
        if (table === "v_contracts") return ["old", "new"].map(contract);
        if (table === "invoices" && billed.includes(String(eq.contract_id))) return [{ id: "i" }];
        return [];
      };
      // ทุกตัวกรองคืนตัวเอง ยกเว้นจุดที่อ่านผล
      const q: Row = new Proxy({} as Row, {
        get: (_, k) => {
          if (k === "then") return (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok);
          if (k === "maybeSingle" || k === "single") return async () => ({ data: table === "settings" ? settings : null, error: null });
          if (k === "eq") return (c: string, v: unknown) => ((eq[c] = v), q);
          return () => q;
        },
      });
      return q;
    },
    rpc: async (_: string, value: Row) => (rpcs.push(value), { data: "inv", error: null }),
  }),
}));

const { createInvoicesBulk } = await import("./actions");
const run = () => {
  const fd = new FormData();
  fd.append("contract_id", "old");
  fd.append("contract_id", "new");
  return createInvoicesBulk(null, fd);
};
const byId = (id: string) => rpcs.find((r) => r.p_contract_id === id)!;

beforeEach(() => {
  rpcs = [];
  billed = ["old"];
});

describe("ออกบิลหลายห้อง: VAT ตั้งต้น", () => {
  it("ใส่ VAT เฉพาะสัญญาที่ยังไม่มีบิล · ที่มีบิลแล้วให้ฐานข้อมูลใช้ตามใบก่อนหน้า", async () => {
    settings = { vat_enabled: true, vat_inclusive: false, tax_id: "0105500000003" };
    expect((await run())?.ok).toBe(true);
    expect(byId("new")).toMatchObject({ p_vat: true, p_vat_inclusive: false, p_wht: false });
    expect(byId("old")).not.toHaveProperty("p_vat");
  });
  it("ไม่ได้เปิด VAT = ไม่ส่งค่าภาษีเลย (เหมือนเดิม)", async () => {
    settings = { vat_enabled: false, vat_inclusive: true, tax_id: "0105500000003" };
    await run();
    expect(rpcs).toHaveLength(2);
    for (const r of rpcs) expect(r).not.toHaveProperty("p_vat");
  });
});
