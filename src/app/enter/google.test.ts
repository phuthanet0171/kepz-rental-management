import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** เส้นทางเข้าด้วย Google: คนใหม่ → กรอกชื่อ → ตั้งค่ากิจการ · คนเดิม → หน้าที่ตั้งใจไป */
const h = vi.hoisted(() => ({
  claims: null as Record<string, unknown> | null,
  row: null as { user_id: string } | null,
  exchangeError: null as { message: string } | null,
  rpcError: null as { code: string; message: string } | null,
  calls: [] as string[],
  oauth: null as { options: { redirectTo: string } } | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/demo/mode", () => ({ isDemo: false, DEMO_SAVE_ERROR: "demo" }));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://db.test", supabaseKey: "k", isSupabaseConfigured: true }));
vi.mock("@/lib/site-url", () => ({ siteOrigin: async () => "https://app.test" }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`GO ${to}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: h.claims ? { claims: h.claims } : null }),
      exchangeCodeForSession: async () => ({ error: h.exchangeError }),
      signOut: async () => void h.calls.push("signOut"),
      updateUser: async () => (h.calls.push("consent"), { error: null }),
      signInWithOAuth: async (o: { options: { redirectTo: string } }) => ((h.oauth = o), { data: { url: "https://google.test/go" }, error: null }),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.row, error: null }) }) }) }),
    rpc: async (name: string) => (h.calls.push(name), { error: h.rpcError }),
  }),
}));

import { GET as confirm } from "../auth/confirm/route";
import { GET as signout } from "../auth/signout/route";
import { finishGoogle, startGoogle } from "./actions";

const google = { sub: "u1", email: "a@b.test", app_metadata: { providers: ["google"] }, user_metadata: { full_name: "สมชาย ใจดี" } };
const back = async (q: string) => (await confirm(new NextRequest(`https://app.test/auth/confirm?via=google&${q}`))).headers.get("location");
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  Object.entries(o).forEach(([k, v]) => fd.set(k, v));
  return fd;
};
const settings = (on: boolean) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ external: { google: on } })));

beforeEach(() => {
  Object.assign(h, { claims: google, row: null, exchangeError: null, rpcError: null, calls: [], oauth: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("กดปุ่ม Google", () => {
  it("ยังไม่เปิดใน Supabase: บอกให้ใช้อีเมล ไม่พาออกจากเว็บ", async () => {
    settings(false);
    expect((await startGoogle(null, form({})))?.error).toContain("ยังไม่เปิด");
    expect(h.oauth).toBeNull();
  });
  it("เปิดแล้ว: ไป Google และจำหน้าที่จะไปต่อ (เฉพาะในเว็บนี้)", async () => {
    settings(true);
    await expect(startGoogle(null, form({ next: "/invoices" }))).rejects.toThrow("GO https://google.test/go");
    expect(h.oauth?.options.redirectTo).toBe("https://app.test/auth/confirm?via=google&next=%2Finvoices");
    await expect(startGoogle(null, form({ next: "//evil.test" }))).rejects.toThrow();
    expect(h.oauth?.options.redirectTo).toBe("https://app.test/auth/confirm?via=google&next=%2F");
  });
});

describe("กลับมาจาก Google", () => {
  it("คนใหม่ไปกรอกชื่อ", async () => expect(await back("code=c&next=/invoices")).toBe("https://app.test/enter/name"));
  it("คนเดิมไปหน้าที่ตั้งใจ", async () => {
    h.row = { user_id: "u1" };
    expect(await back("code=c&next=/invoices")).toBe("https://app.test/invoices");
    expect(await back("code=c")).toBe("https://app.test/");
  });
  it("ยกเลิกหรือไม่สำเร็จ กลับหน้าเข้าใช้งาน", async () => {
    expect(await back("error=access_denied")).toBe("https://app.test/enter");
    h.exchangeError = { message: "x" };
    expect(await back("code=c")).toBe("https://app.test/enter?google=failed");
  });
  it("ปิดหน้ากรอกชื่อไปก่อน: กลับมากรอกต่อ ไม่ถูกบอกว่าบัญชีปิด", async () => {
    expect((await signout(new NextRequest("https://app.test/auth/signout"))).headers.get("location")).toBe("https://app.test/enter/name");
    h.claims = { ...google, app_metadata: { providers: ["email"] } };
    expect((await signout(new NextRequest("https://app.test/auth/signout"))).headers.get("location")).toBe("https://app.test/login?inactive=1");
    expect(h.calls).toEqual(["signOut"]);
  });
});

describe("กรอกชื่อ", () => {
  const ok = { name: "สมชาย", accept_privacy: "on" };
  it("ต้องมีชื่อและยอมรับนโยบาย", async () => {
    expect((await finishGoogle(null, form({ ...ok, name: " " })))?.error).toBeTruthy();
    expect((await finishGoogle(null, form({ name: "ก" })))?.error).toContain("นโยบาย");
    expect(h.calls).toEqual([]);
  });
  it("เก็บการยอมรับก่อน แล้วสร้างกิจการ และไปตั้งค่า", async () => {
    await expect(finishGoogle(null, form(ok))).rejects.toThrow("GO /start");
    expect(h.calls).toEqual(["consent", "kepz_google_signup"]);
  });
  it("มีกิจการแล้ว: ไม่สร้างซ้ำ", async () => {
    h.row = { user_id: "u1" };
    await expect(finishGoogle(null, form(ok))).rejects.toThrow("GO /");
    expect(h.calls).toEqual([]);
  });
  it("ยังไม่รัน 0044 หรือบัญชีถูกปิด: บอกเป็นภาษาไทย", async () => {
    h.rpcError = { code: "PGRST202", message: "not found" };
    expect((await finishGoogle(null, form(ok)))?.error).toContain("ยังไม่พร้อม");
    h.rpcError = { code: "P0001", message: "KEPZ_HAS_ACCOUNT" };
    expect((await finishGoogle(null, form(ok)))?.error).toContain("ถูกปิด");
  });
});
