import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getBranches } from "./data";
import type { Branch } from "./types";

/** สาขาที่เลือกทำงานอยู่ (เก็บใน cookie ของเครื่องนี้) · ไม่มี = ดูภาพรวมทุกสาขา */
export const BRANCH_COOKIE = "kepz_branch";

export type BranchScope = {
  /** สาขาที่ใช้กรองข้อมูล · null = ไม่กรอง (ภาพรวมทุกสาขา หรือกิจการสาขาเดียว) */
  id: string | null;
  branch: Branch | null;
  /** สาขาที่เปิดใช้งานทั้งหมด */
  branches: Branch[];
  /** มีมากกว่า 1 สาขา = มีตัวเลือกสาขาด้านบน */
  multi: boolean;
};

/**
 * เลือกสาขาก่อน แล้วทุกเมนูแสดงเฉพาะของสาขานั้น
 * - สาขาเดียว: ไม่มีตัวเลือก และไม่กรอง (ข้อมูลของสาขาที่ปิดไปแล้วยังเห็นเหมือนเดิม)
 * - หลายสาขา: ตาม cookie · ยังไม่เลือก/สาขาถูกปิด = ภาพรวมทุกสาขา
 * โหลดสาขาไม่ได้ = ภาพรวม (ทุกหน้ายังเปิดได้ แสดงทุกสาขาเหมือนเดิม)
 */
export const getBranchScope = cache(async (): Promise<BranchScope> => {
  const [all, store] = await Promise.all([getBranches({ activeOnly: true }).catch(() => [] as Branch[]), cookies()]);
  if (all.length <= 1) return { id: null, branch: all[0] ?? null, branches: all, multi: false };
  const picked = all.find((b) => b.id === store.get(BRANCH_COOKIE)?.value) ?? null;
  return { id: picked?.id ?? null, branch: picked, branches: all, multi: true };
});

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * สาขาที่หน้ารายการใช้กรอง: ลิงก์ที่ระบุ ?branch= มาก่อน (เช่น กดจากการ์ดสาขา) ไม่งั้นใช้สาขาที่เลือกไว้
 * null = ทุกสาขา
 */
export async function pageBranch(param: unknown): Promise<string | null> {
  return (await pageBranchInfo(param)).branch;
}

/** เหมือน pageBranch + pinned = ลิงก์ระบุสาขาอื่นที่ไม่ใช่สาขาที่เลือกไว้ (แสดงป้าย "สาขา: … ✕" ให้กดกลับ) */
export async function pageBranchInfo(param: unknown): Promise<{ branch: string | null; pinned: boolean }> {
  const scope = await getBranchScope();
  if (typeof param === "string" && UUID.test(param)) return { branch: param, pinned: param !== scope.id };
  return { branch: scope.id, pinned: false };
}
