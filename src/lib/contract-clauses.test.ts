import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  clauseLibrary,
  clauseNumbers,
  composeContract,
  defaultDoc,
  isDefaultDoc,
  parseDoc,
  serializeDoc,
  withLibrary,
} from "./contract-clauses";
import { contractText, defaultTemplateFor, templateFor, unknownFields } from "./contract-template";
import { isRetiredDefault, sha256Hex } from "./contract-retired";
import { CATEGORIES } from "./categories";
import type { Settings } from "./types";

const ALL = CATEGORIES.map((c) => c.key);

describe("sha256Hex", () => {
  it("ตรงกับ node:crypto (รวมภาษาไทย)", () => {
    for (const s of ["", "abc", "สัญญาเช่า {ชื่อผู้เช่า}\nข้อ 1", "x".repeat(1000)]) {
      expect(sha256Hex(s)).toBe(createHash("sha256").update(s, "utf8").digest("hex"));
    }
  });
});

describe("สัญญาตั้งต้นแบบเลือกข้อ", () => {
  it("ทุกหมวดใช้แต่ช่องข้อมูลที่ระบบรู้จัก", () => {
    for (const c of ALL) for (const p of ["month", "short"] as const) {
      expect(unknownFields(defaultTemplateFor(c, p))).toEqual([]);
    }
  });
  it("ไม่มีสัญญาตั้งต้นใดตรงกับรุ่นเก่า", () => {
    for (const c of ALL) for (const p of ["month", "short"] as const) {
      expect(isRetiredDefault(defaultTemplateFor(c, p))).toBe(false);
    }
  });
  it("เลขข้อเรียงต่อจากส่วนหลัก ข้อที่ไม่ติ๊กไม่พิมพ์", () => {
    const doc = defaultDoc("dorm", "month");
    const text = composeContract(doc, "dorm", "month");
    const on = doc.clauses.filter((c) => c.on);
    expect(text).toContain(`## ข้อ 4 ${on[0].title}`);
    expect(text).toContain(`## ข้อ ${3 + on.length} ${on[on.length - 1].title}`);
    for (const c of doc.clauses.filter((x) => !x.on)) expect(text).not.toMatch(new RegExp(`^## ข้อ \\d+ ${c.title}$`, "m"));
    expect(clauseNumbers(doc).filter(Boolean)).toHaveLength(on.length);
  });
  it("ข้อเฉพาะหมวด", () => {
    expect(clauseLibrary("parking", "month").some((c) => c.id === "parking-use")).toBe(true);
    expect(clauseLibrary("dorm", "month").some((c) => c.id === "parking-use")).toBe(false);
    expect(clauseLibrary("vehicle", "short").some((c) => c.id === "s-driver")).toBe(true);
  });
});

describe("บันทึก / อ่านกลับ", () => {
  it("serialize → parse ได้ชุดเดิม และรู้ว่ายังไม่ได้แก้", () => {
    const doc = defaultDoc("storage", "month");
    const back = parseDoc(serializeDoc(doc));
    expect(back).toEqual(doc);
    expect(isDefaultDoc(back!, "storage", "month")).toBe(true);
  });
  it("แก้ข้อความหรือเพิ่มข้อ = แก้แล้ว และพิมพ์ตามที่แก้", () => {
    const doc = defaultDoc("storage", "month");
    doc.clauses.push({ id: "c-1", on: true, title: "ที่จอดรถลูกค้า", text: "จอดได้ 1 คัน\n# ไม่ใช่หัวเรื่อง" });
    expect(isDefaultDoc(doc, "storage", "month")).toBe(false);
    const text = contractText(serializeDoc(doc), "storage", "month");
    expect(text).toContain("ที่จอดรถลูกค้า");
    expect(text).toContain("\nไม่ใช่หัวเรื่อง");
  });
  it("ข้อความที่เขียนเองทั้งฉบับ (แบบเดิม) ใช้ตามเดิม", () => {
    expect(contractText("# สัญญาของฉัน\nข้อความ", "storage", "month")).toBe("# สัญญาของฉัน\nข้อความ");
    expect(parseDoc("# สัญญาของฉัน")).toBeNull();
    expect(parseDoc("{ไม่ใช่ json")).toBeNull();
  });
  it("ข้อมาตรฐานที่เพิ่มทีหลังต่อท้ายแบบไม่ติ๊ก", () => {
    const doc = { v: 1 as const, clauses: defaultDoc("dorm", "month").clauses.slice(0, 2) };
    const full = withLibrary(doc, "dorm", "month");
    expect(full.clauses.length).toBe(clauseLibrary("dorm", "month").length);
    expect(full.clauses.slice(2).every((c) => !c.on)).toBe(true);
  });
  it("สัญญาตั้งต้นรุ่นเก่าที่บันทึกไว้ ใช้ฉบับใหม่แทน", () => {
    const old = "x";
    const saved = new Map([["storage:month", old]]);
    const s = { contract_template_storage: null, contract_template_parking: null } as unknown as Settings;
    expect(templateFor(saved, s, "storage")).toBe(old);
    expect(templateFor(new Map(), s, "storage")).toBe(defaultTemplateFor("storage", "month"));
  });
});
