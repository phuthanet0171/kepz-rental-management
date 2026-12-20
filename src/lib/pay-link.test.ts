import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./site-url", () => ({ siteOrigin: async () => "https://kepz.test" }));

let mod: typeof import("./pay-link");
beforeAll(async () => {
  process.env.KEPZ_LINK_SECRET = "test-secret";
  mod = await import("./pay-link");
});

const ID = "3f2b8c1e-9a4d-4b7e-8c21-5d6f7a8b9c0d";
const OTHER = "3f2b8c1e-9a4d-4b7e-8c21-5d6f7a8b9c0e";

describe("ลิงก์บิลของผู้เช่า", () => {
  it("ลิงก์ที่ระบบสร้าง เปิดได้และได้เลขบิลเดิม", () => {
    expect(mod.invoiceIdFromToken(mod.payToken(ID))).toBe(ID);
  });

  it("แก้เลขบิลในลิงก์ (ใช้ลายเซ็นของบิลอื่น) เปิดไม่ได้", () => {
    const sig = mod.payToken(ID).split(".")[1];
    expect(mod.invoiceIdFromToken(`${OTHER}.${sig}`)).toBeNull();
  });

  it("ลายเซ็นมั่ว / ไม่มีลายเซ็น / ไม่ใช่เลขบิล เปิดไม่ได้", () => {
    expect(mod.invoiceIdFromToken(`${ID}.AAAAAAAAAAAAAAAAAAAAAAAA`)).toBeNull();
    expect(mod.invoiceIdFromToken(ID)).toBeNull();
    expect(mod.invoiceIdFromToken("hello.world")).toBeNull();
    expect(mod.invoiceIdFromToken("")).toBeNull();
  });

  it("ที่อยู่ลิงก์เต็ม", async () => {
    expect(await mod.payUrl(ID)).toBe(`https://kepz.test/pay/${mod.payToken(ID)}`);
  });
});
