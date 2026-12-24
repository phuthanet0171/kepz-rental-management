"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect } from "react";
import { visit, type Trail } from "@/lib/nav-trail";

const KEY = "kepz-trail";
const EVENT = "kepz:trail";
/** เลขช่องที่ติดไว้ใน history.state: ย้อนกลับมาแล้วรู้ว่าอยู่ช่องไหน */
const TAG = "kepzTrail";

export function readTrail(): Trail | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Trail | null;
  } catch {
    return null;
  }
}

export function onTrail(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export const hereUrl = () => window.location.pathname + window.location.search;

/** จดทุกหน้าที่เปิด ให้ลิงก์ "ย้อนกลับ" บนหัวหน้ากลับไปหน้าที่เพิ่งมาจริงๆ (ไม่แสดงอะไร) */
export function NavTrail() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  // layout effect: ป้ายของลิงก์ย้อนกลับถูกต้องตั้งแต่เฟรมแรกที่เห็นหน้าใหม่
  useLayoutEffect(() => {
    try {
      const state = window.history.state as Record<string, unknown> | null;
      const tag = typeof state?.[TAG] === "number" ? (state[TAG] as number) : undefined;
      const trail = visit(readTrail(), hereUrl(), tag, window.history.length);
      sessionStorage.setItem(KEY, JSON.stringify(trail));
      // คงค่าของ Next ใน state ไว้ครบ แค่เพิ่มเลขช่อง
      if (tag === undefined) window.history.replaceState({ ...state, [TAG]: trail.cur }, "");
      window.dispatchEvent(new Event(EVENT));
    } catch {
      // เบราว์เซอร์ไม่ให้เก็บข้อมูล (โหมดส่วนตัวบางตัว): ลิงก์ย้อนกลับใช้ปลายทางปกติ
    }
  }, [pathname, search]);

  return null;
}
