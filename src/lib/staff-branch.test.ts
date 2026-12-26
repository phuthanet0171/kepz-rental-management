import { beforeEach, describe, expect, it, vi } from "vitest";

/** พนักงานที่ยังไม่ระบุสาขา ในกิจการที่มีสาขาเดียว (เจ้าของแจ้ง 26 ธ.ค. 2569: เมนูพนักงานเห็น 2 คน แต่หน้าสาขาว่าง) */
const db = vi.hoisted(() => ({
  branches: [] as { id: string; name: string; is_active: boolean }[],
  staff: [] as Record<string, unknown>[],
  expenses: [] as Record<string, unknown>[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/ui", () => ({ Badge: () => null, Card: () => null }));
vi.mock("@/lib/auth", () => ({ ownerOnlyError: async () => null }));
vi.mock("@/lib/demo/mode", () => ({ isDemo: false }));
vi.mock("@/lib/data", () => ({ getBranches: async () => db.branches }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: "staff_members" | "expenses") {
      let rows = table === "expenses" ? db.expenses : db.staff;
      let saved: Record<string, unknown> | null = null;
      const q = {
        select: () => q,
        order: () => q,
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col === "data->>branchId" ? "branchId" : col] === v)), q),
        maybeSingle: async () => ({ data: rows[0] ? { data: rows[0] } : null, error: null }),
        single: async () => ({ data: { org_id: "org" }, error: null, saved }),
        upsert(row: Record<string, unknown> | Record<string, unknown>[]) {
          if (table === "expenses") db.expenses.push(...(row as Record<string, unknown>[]));
          else {
            saved = (row as { data: Record<string, unknown> }).data;
            db.staff = db.staff.map((r) => (r.id === saved!.id ? saved! : r));
          }
          return q;
        },
        then: (ok: (v: unknown) => unknown) => ok({ data: rows, error: null }),
      };
      return q;
    },
  }),
}));

import { getBranchStaff } from "@/app/(app)/branches/[id]/branch-staff";
import { saveStaffMember } from "@/app/(app)/staff/actions";
import { emptyEmployee } from "./staff";

const A = { id: "a", name: "สาขาหลัก", is_active: true };
const B = { id: "b", name: "สาขาสอง", is_active: true };
const person = (id: string, branchId: string | null) => ({ ...emptyEmployee(), id, firstName: id, salary: 12000, branchId });
const ids = async (branch: string) => (await getBranchStaff(branch))?.map((e) => e.id);

beforeEach(() => {
  db.branches = [A];
  db.staff = [person("noey", null), person("guy", null)];
  db.expenses = [];
});

describe("พนักงานที่ยังไม่ระบุสาขา", () => {
  it("มีสาขาเดียว: หน้าสาขาเห็นครบ", async () => {
    expect(await ids("a")).toEqual(["noey", "guy"]);
  });

  it("สาขาที่เคยผูกถูกลบไปแล้ว: นับเป็นของสาขาเดียวที่เหลือ", async () => {
    db.staff = [person("noey", "gone")];
    expect(await ids("a")).toEqual(["noey"]);
  });

  it("มีหลายสาขา: ไม่เดา เห็นเฉพาะคนที่ผูกไว้", async () => {
    db.branches = [A, B];
    db.staff = [person("noey", null), person("guy", "b")];
    expect(await ids("a")).toEqual([]);
    expect(await ids("b")).toEqual(["guy"]);
  });

  it("สาขาอื่นปิดใช้งาน: คนของสาขานั้นไม่ย้ายมา แต่คนที่ยังไม่ระบุนับเป็นของสาขาที่เปิดอยู่", async () => {
    db.branches = [A, { ...B, is_active: false }];
    db.staff = [person("noey", null), person("guy", "b")];
    expect(await ids("a")).toEqual(["noey"]);
  });

  it("กดจ่ายค่าจ้าง: ลงรายจ่ายของสาขาเดียวที่มี", async () => {
    const r = await saveStaffMember({ ...person("noey", null), paidMonths: ["2026-12"] });
    expect(r).toEqual({ ok: true });
    expect(db.expenses).toEqual([expect.objectContaining({ branch_id: "a", category: "ค่าจ้าง", amount: 12000 })]);
  });
});
