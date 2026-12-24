import { describe, expect, it } from "vitest";
import { docFor, docStatus, type TenantDocs } from "./rental-docs";

const d = (x: Partial<TenantDocs> = {}): TenantDocs => ({ company: false, passport: false, id: false, license: false, expires: null, ...x });

describe("บัตรที่ต้องใช้เมื่อเช่า", () => {
  it("รถใช้ใบขับขี่ · ของอื่นใช้บัตรประชาชน · สถานที่ไม่แนบ", () => {
    expect(docFor("vehicle", "รถเก๋ง")).toBe("license");
    expect(docFor("vehicle", "จักรยานยนต์ 125")).toBe("license");
    expect(docFor("vehicle", "จักรยานเสือภูเขา")).toBe("id");
    for (const c of ["clothing", "jewelry", "equipment", "misc"] as const) expect(docFor(c)).toBe("id");
    for (const c of ["storage", "dorm", "parking", "market"] as const) expect(docFor(c)).toBeNull();
    expect(docFor(null)).toBeNull();
  });
  it("มีบัตรอีกชนิดใช้แทนกันไม่ได้", () => {
    expect(docStatus("license", d({ id: true }), "2026-12-24")).toBe("missing");
    expect(docStatus("id", d({ license: true }), "2026-12-24")).toBe("missing");
  });
  it("ใบขับขี่หมดอายุก่อนวันรับรถ", () => {
    const t = d({ license: true, expires: "2026-12-24" });
    expect(docStatus("license", t, "2026-12-24T10:00")).toBe("ok");
    expect(docStatus("license", t, "2026-12-25T10:00")).toBe("expired");
    expect(docStatus("license", d({ license: true }), "2030-01-01")).toBe("ok");
  });
  it("นิติบุคคลไม่บังคับบัตรประชาชน แต่เช่ารถต้องมีใบขับขี่", () => {
    expect(docStatus("id", d({ company: true }), "2026-12-24")).toBe("optional");
    expect(docStatus("license", d({ company: true }), "2026-12-24")).toBe("missing");
  });
});
