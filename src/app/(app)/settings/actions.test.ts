import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let updates: { table: string; value: Row }[] = [];
let failWith: Record<string, { code: string; message: string }> = {};
let owner = true;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ ownerOnlyError: async () => (owner ? null : "เฉพาะเจ้าของ") }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      update: (value: Row) => {
        const r = { data: [], error: failWith[table] ?? null };
        if (!r.error) updates.push({ table, value });
        const q = { eq: () => q, select: () => q, then: (ok: (x: typeof r) => unknown) => Promise.resolve(r).then(ok) };
        return q;
      },
    }),
  }),
}));

const { saveBilling, saveBusiness, saveDocuments, savePaymentAccount, saveUtilities } = await import("./actions");

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const saved = (table: string) => updates.filter((u) => u.table === table).map((u) => u.value);

beforeEach(() => {
  updates = [];
  failWith = {};
  owner = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("บัญชีรับเงิน", () => {
  it("รวมช่องเป็นข้อความเดียวที่ใช้ทำ QR ได้", async () => {
    const r = await savePaymentAccount(
      null,
      form({ bank: "กสิกรไทย", bank_account_no: "1234567890", bank_account_name: "สมชาย  ใจดี", promptpay: "0812345678", extra: "โอนแล้วส่งสลิป" }),
    );
    expect(r?.ok).toBe(true);
    expect(saved("settings")).toEqual([
      { bank_account: "กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย ใจดี\nโอนแล้วส่งสลิป\nพร้อมเพย์ 081-234-5678" },
    ]);
  });
  it("เลขผิด หรือกรอกไม่ครบ ไม่บันทึก", async () => {
    const cases: Record<string, string>[] = [
      { promptpay: "12345" },
      { bank: "กสิกรไทย", bank_account_no: "123" },
      { bank: "กสิกรไทย" },
      { bank_account_no: "1234567890" },
    ];
    for (const bad of cases) {
      expect((await savePaymentAccount(null, form(bad)))?.error).toBeTruthy();
    }
    expect(updates).toEqual([]);
  });
  it("ลบหมดทุกช่อง = ไม่มีบัญชี", async () => {
    await savePaymentAccount(null, form({}));
    expect(saved("settings")).toEqual([{ bank_account: null }]);
  });
});

describe("ข้อมูลกิจการ: VAT ตั้งต้น", () => {
  it("ไม่มีเลขผู้เสียภาษี เปิด VAT ไม่ได้", async () => {
    await saveBusiness(null, form({ business_name: "ก", vat_enabled: "1", vat_inclusive: "1" }));
    expect(saved("settings")[0]).toMatchObject({ vat_enabled: false, tax_id: null });
  });
  it("มีเลขแล้วเปิดได้ · ฟอร์มที่ไม่มีช่อง VAT ไม่แก้ค่าเดิม", async () => {
    await saveBusiness(null, form({ business_name: "ก", tax_id: "0105500000003", vat_enabled: "1", vat_inclusive: "0" }));
    await saveBusiness(null, form({ business_name: "ก" }));
    expect(saved("settings")[0]).toMatchObject({ vat_enabled: true, vat_inclusive: false });
    expect(saved("settings")[1]).not.toHaveProperty("vat_enabled");
  });
});

describe("เลขและโลโก้เอกสาร", () => {
  const prefix = { invoice_prefix: "inv", receipt_prefix: "RC", contract_prefix: "CT" };
  it("ไม่เปลี่ยนรูป = ไม่ส่งรูป · ยังไม่ได้รัน 0043 = ไม่ส่ง show_header", async () => {
    await saveDocuments(null, form({ ...prefix, enabled: "1", image_changed: "0", opacity: "8", size: "60" }));
    expect(saved("doc_watermark")[0]).toMatchObject({ enabled: true, opacity: 8, size: 60 });
    expect(saved("doc_watermark")[0]).not.toHaveProperty("image");
    expect(saved("doc_watermark")[0]).not.toHaveProperty("show_header");
    expect(saved("settings")).toEqual([{ invoice_prefix: "INV", receipt_prefix: "RC", contract_prefix: "CT" }]);
  });
  it("ไฟล์ที่ไม่ใช่รูป หรือตัวอักษรซ้ำกัน ไม่บันทึกอะไรเลย", async () => {
    const bad = await saveDocuments(null, form({ ...prefix, enabled: "1", image_changed: "1", image: "data:text/html;base64,AAAA" }));
    const dup = await saveDocuments(null, form({ ...prefix, receipt_prefix: "INV", enabled: "1" }));
    expect(bad?.error).toBeTruthy();
    expect(dup?.error).toBeTruthy();
    expect(updates).toEqual([]);
  });
  it("ฐานข้อมูลยังไม่มีช่องโลโก้: บอกให้รัน 0043", async () => {
    failWith.doc_watermark = { code: "PGRST204", message: "Could not find the 'show_header' column" };
    const r = await saveDocuments(null, form({ ...prefix, enabled: "0", show_header: "1" }));
    expect(r?.error).toContain("0043_doc_logo.sql");
    expect(updates).toEqual([]);
  });
});

describe("การออกบิล และค่าน้ำค่าไฟ แยกกันบันทึก", () => {
  it("ออกบิลไม่แตะค่าน้ำค่าไฟ", async () => {
    await saveBilling(null, form({ bill_cycle_day: "1", due_mode: "day", rent_due_day: "5", late_fee_per_day: "50" }));
    expect(saved("settings")).toEqual([{ bill_cycle_day: 1, rent_due_day: 5, payment_due_days: null, late_fee_per_day: 50 }]);
  });
  it("ปิดค่าน้ำ = ไม่คิด", async () => {
    await saveUtilities(null, form({ water_rate: "", water_min: "", electric_rate: "8", electric_min: "" }));
    expect(saved("settings")).toEqual([{ water_rate: null, water_min: null, electric_rate: 8, electric_min: null }]);
  });
  it("พนักงานบันทึกไม่ได้", async () => {
    owner = false;
    expect((await saveUtilities(null, form({ water_rate: "1" })))?.error).toBeTruthy();
    expect(updates).toEqual([]);
  });
});
