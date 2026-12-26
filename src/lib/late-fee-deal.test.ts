import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { agreeLateFee, lateFeeItem, lateFeesFor, lateWaivedUntil } from "./bill-extras";
import { termsOf } from "./item-terms";

/** ฐานข้อมูลจำลอง: บิลค้าง 1 ใบ ครบกำหนด 1 ธ.ค. ปรับวันละ 50 · view คิดจากรายการที่จดไว้แบบเดียวกับ 0028 */
type Charge = { id: string; invoice_id: string; charged_invoice_id: string | null; until_date: string; days: number; amount: number; created_at: string };
let charges: Charge[] = [];
let old0045 = false;
let n = 0;

function db() {
  const from = (table: string) => {
    const tests: ((r: Record<string, unknown>) => boolean)[] = [];
    let mode: "select" | "insert" | "delete" = "select";
    let fresh: Charge | null = null;
    const rows = (): Record<string, unknown>[] => {
      if (table === "late_fee_charges") return charges as unknown as Record<string, unknown>[];
      if (table === "v_late_fee_pending") {
        const billed = charges.filter((c) => c.charged_invoice_id).map((c) => c.until_date);
        const late_from = ["2026-12-01", ...billed].sort().at(-1)!;
        return [{ invoice_id: "i1", invoice_no: "INV1", contract_id: "c1", due_date: "2026-12-01", status: "unpaid", late_from, late_until: "2026-12-31" }];
      }
      if (table === "v_contracts") return [{ id: "c1", branch_id: "b1" }];
      if (table === "settings") return [{ id: 1, late_fee_per_day: 50 }];
      if (table === "branches") return [{ id: "b1", late_fee_per_day: null }];
      return [{ id: "i1", contract_id: "c1" }];
    };
    const run = () => {
      if (mode === "insert") {
        if (old0045 && fresh!.charged_invoice_id === null) return { data: null, error: { code: "23502", message: "null value" } };
        charges.push(fresh!);
        return { data: [fresh], error: null };
      }
      const hit = rows().filter((r) => tests.every((t) => t(r)));
      if (mode === "delete") charges = charges.filter((c) => !hit.includes(c as unknown as Record<string, unknown>));
      return { data: hit, error: null };
    };
    const q = {
      select: () => q,
      insert: (r: Omit<Charge, "id" | "created_at">) => ((mode = "insert"), (fresh = { ...r, id: `x${++n}`, created_at: String(n).padStart(4, "0") }), q),
      delete: () => ((mode = "delete"), q),
      eq: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
      neq: (c: string, v: unknown) => (tests.push((r) => r[c] !== v), q),
      in: (c: string, v: unknown[]) => (tests.push((r) => v.includes(r[c])), q),
      is: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
      or: () => (tests.push((r) => r.charged_invoice_id === null || r.charged_invoice_id === "i1"), q),
      order: () => q,
      limit: () => q,
      single: async () => { const r = run(); return { data: r.data?.[0] ?? null, error: r.error }; },
      maybeSingle: async () => { const r = run(); return { data: r.data?.[0] ?? null, error: r.error }; },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
  return { from } as never;
}
const fee = async (asOf: string) => (await lateFeesFor(db(), ["c1"], asOf)).get("c1")?.[0];

beforeEach(() => {
  charges = [];
  old0045 = false;
});

describe("ค่าปรับจ่ายช้า: คิดให้เอง ลดได้ ไม่คิดได้", () => {
  it("ไม่ได้ตกลงอะไร = คิดตามวันเหมือนเดิม", async () => {
    expect(await fee("2026-12-11")).toMatchObject({ days: 10, amount: 500 });
  });

  it("แก้ยอด: บิลถัดไปใช้ยอดที่ตกลง และวันที่ช้าต่อหลังตกลงยังคิดเพิ่ม", async () => {
    expect(await agreeLateFee(db(), "i1", "2026-12-11", 200)).toBeNull();
    const f = (await fee("2026-12-11"))!;
    expect(f).toMatchObject({ amount: 200, agreed: true });
    expect(lateFeeItem(f)).toMatchObject({ quantity: 1, unit_price: 200 });
    expect((await fee("2026-12-13"))!.amount).toBe(300);
  });

  it("แก้ซ้ำ = เหลือยอดล่าสุดยอดเดียว · เลือกคิดตามระบบ = กลับยอดเดิม", async () => {
    await agreeLateFee(db(), "i1", "2026-12-11", 200);
    await agreeLateFee(db(), "i1", "2026-12-11", 100);
    expect(charges).toHaveLength(1);
    expect((await fee("2026-12-11"))!.amount).toBe(100);
    await agreeLateFee(db(), "i1", "2026-12-11", "auto");
    expect((await fee("2026-12-11"))!.amount).toBe(500);
  });

  it("ไม่คิด: ไม่มีค่าปรับถึงวันนั้น ใช้ได้แม้ยังไม่รัน 0045 และยกเลิกกลับไปคิดได้", async () => {
    old0045 = true;
    expect(await agreeLateFee(db(), "i1", "2026-12-11", 0)).toBeNull();
    expect(await fee("2026-12-11")).toBeUndefined();
    expect(await lateWaivedUntil(db(), "i1")).toBe("2026-12-11");
    // ยังไม่จ่าย: วันที่ช้าต่อคิดเฉพาะส่วนใหม่ · "auto" ไม่ล้างช่วงที่เคยไม่คิด
    await agreeLateFee(db(), "i1", "2026-12-13", "auto");
    expect((await fee("2026-12-13"))!.amount).toBe(100);
    await agreeLateFee(db(), "i1", "2026-12-13", "reset");
    expect((await fee("2026-12-13"))!.amount).toBe(600);
  });

  it("ยอดที่ใส่ในบิลไปแล้ว ไม่กลับมาคิดซ้ำ", async () => {
    await agreeLateFee(db(), "i1", "2026-12-11", 200);
    charges.push({ id: "b", invoice_id: "i1", charged_invoice_id: "i2", until_date: "2026-12-11", days: 10, amount: 200, created_at: "9999" });
    expect(await fee("2026-12-11")).toBeUndefined();
    expect((await fee("2026-12-12"))!.amount).toBe(50);
  });

  it("แก้ยอดก่อนรัน 0045 = บอกให้รันไฟล์ และยอดเดิมไม่หาย", async () => {
    old0045 = true;
    expect(await agreeLateFee(db(), "i1", "2026-12-11", 200)).toContain("0045_item_terms.sql");
    expect((await fee("2026-12-11"))!.amount).toBe(500);
  });
});

describe("มัดจำและค่าปรับรายชิ้น", () => {
  const type = { default_deposit: 1500, late_fee: 300 };
  it("ไม่ได้ตั้งเอง = ใช้ของแบบ · ตั้ง 0 = ไม่มี", () => {
    expect(termsOf(null, type)).toEqual({ deposit: 1500, late_fee: 300 });
    expect(termsOf({ deposit: 0, late_fee: null }, type)).toEqual({ deposit: 0, late_fee: 300 });
    expect(termsOf({ deposit: 3000, late_fee: 400 }, null)).toEqual({ deposit: 3000, late_fee: 400 });
  });
});
