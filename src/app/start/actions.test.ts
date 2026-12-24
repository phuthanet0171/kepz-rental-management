import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Draft, emptyDraft, type RentalGroup, setFloors } from "@/lib/onboarding";

type Call = { table: string; op: string; value: unknown };
let calls: Call[] = [];
/** คอลัมน์ที่ฐานข้อมูลจำลองยังไม่มี (ยังไม่ได้รันไฟล์อัปเดต) */
let missingColumns: string[] = [];
let unitsFail = false;

function query(table: string) {
  let result: { data?: unknown; count?: number; error: { code: string; message: string } | null } = { data: null, count: 0, error: null };
  const q = {
    select: () => q,
    eq: () => q,
    delete: () => q,
    maybeSingle: async () => ({ data: { org_id: "org" }, error: null }),
    update: (value: Record<string, unknown>) => {
      calls.push({ table, op: "update", value: { ...value } });
      const col = missingColumns.find((c) => c in value);
      if (table === "settings" && col) result = { error: { code: "PGRST204", message: `Could not find the '${col}' column` } };
      return q;
    },
    insert: (value: unknown) => {
      calls.push({ table, op: "insert", value });
      if (table === "units" && unitsFail) result = { error: { code: "XX000", message: "boom" } };
      return q;
    },
    upsert: async () => ({ error: null }),
    then: (ok: (r: typeof result) => unknown) => Promise.resolve(result).then(ok),
  };
  return q;
}

vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "u", role: "owner" }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: query,
    rpc: async (name: string, value: unknown) => {
      calls.push({ table: name, op: "rpc", value });
      return { data: `branch-${calls.filter((c) => c.op === "rpc").length}`, error: null };
    },
  }),
}));

const { finishOnboarding } = await import("./actions");

const group = (id: string, p: Partial<RentalGroup> = {}): RentalGroup => ({
  id,
  category: "dorm",
  name: `ห้อง ${id}`,
  prefix: id.toUpperCase(),
  count: 0,
  price: 3000,
  period: "month",
  size: "",
  ...p,
});
const base = (p: Partial<Draft> = {}): Draft => {
  const d = emptyDraft();
  return {
    ...d,
    business: { name: "หอพักสุขใจ", types: ["dorm"], phone: "" },
    multi: false,
    groups: [setFloors(group("a", { floors: {} }), "", { floors: 2, per: 2 })],
    billing: { ...d.billing, bank: "กสิกรไทย", bankAccount: "1234567890", bankAccountName: "สมชาย ใจดี", waterRate: "18", electricRate: "7.5" },
    ...p,
  };
};
const values = (table: string, op: string) => calls.filter((c) => c.table === table && c.op === op).map((c) => c.value);

beforeEach(() => {
  calls = [];
  missingColumns = [];
  unitsFail = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("บันทึกการตั้งค่ากิจการครั้งแรก", () => {
  it("ที่เดียว: ชื่อสาขา = ชื่อกิจการ และสร้างห้อง 101 102 201 202 จริง", async () => {
    expect(await finishOnboarding(base())).toEqual({ ok: true, id: "branch-1", message: undefined });
    expect(values("create_branch", "rpc")).toEqual([expect.objectContaining({ p_name: "หอพักสุขใจ", p_counts: { A: 0 } })]);
    expect(values("units", "insert")[0]).toEqual(["101", "102", "201", "202"].map((code) => ({ branch_id: "branch-1", unit_type_code: "A", code })));
  });

  it("บันทึกค่าน้ำค่าไฟ และบัญชีพร้อมชื่อบัญชี", async () => {
    await finishOnboarding(base());
    expect(values("settings", "update")[0]).toMatchObject({
      water_rate: 18,
      electric_rate: 7.5,
      bank_account: "กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย ใจดี",
    });
  });

  it("แบบอักษรนำหน้ายังให้ create_branch เรียงเลขเหมือนเดิม", async () => {
    await finishOnboarding(base({ groups: [group("a", { count: 5 })] }));
    expect(values("create_branch", "rpc")[0]).toMatchObject({ p_counts: { A: 5 } });
    expect(values("units", "insert")).toEqual([]);
  });

  it("หลายสาขา: แต่ละสาขาได้ห้องตามชั้นของตัวเอง", async () => {
    const g = setFloors(setFloors(group("a", { floors: {} }), "", { floors: 1, per: 2 }), "x", { from: 2, floors: 1, per: 1 });
    await finishOnboarding(base({ multi: true, branch: { name: "พระราม 2", address: "" }, branches: [{ id: "x", name: "บางนา", address: "" }], groups: [g] }));
    const rooms = values("units", "insert") as { branch_id: string; code: string }[][];
    expect(rooms.map((r) => r.map((u) => `${u.branch_id}:${u.code}`))).toEqual([["branch-1:101", "branch-1:102"], ["branch-2:201"]]);
  });

  it("ฐานข้อมูลยังไม่ได้รัน 0028: บันทึกส่วนอื่นต่อ แล้วบอกว่าค่าน้ำค่าไฟยังไม่ได้บันทึก", async () => {
    missingColumns = ["water_rate"];
    const res = await finishOnboarding(base());
    expect(res?.ok).toBe(true);
    expect(res?.message).toContain("ค่าน้ำค่าไฟ");
    expect(values("settings", "update").at(-1)).not.toHaveProperty("electric_rate");
  });

  it("สร้างห้องไม่สำเร็จ: ไม่เงียบ บอกให้เพิ่มห้องเอง", async () => {
    unitsFail = true;
    const res = await finishOnboarding(base());
    expect(res?.ok).toBe(true);
    expect(res?.message).toContain("ยังสร้างห้อง");
  });

  it("เลขบัญชีผิด: ไม่บันทึก", async () => {
    const d = base();
    const res = await finishOnboarding({ ...d, billing: { ...d.billing, bankAccount: "123" } });
    expect(res?.error).toContain("เลขบัญชี");
    expect(calls).toEqual([]);
  });
});
