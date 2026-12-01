/**
 * error ที่เกิดฝั่งเบราว์เซอร์ตอนเรียก Server Action (เช่น สัญญาณหลุดระหว่างกดบันทึก)
 * เดิมหลุดไปถึงหน้า error ทั้งหน้า ตอนนี้แปลงเป็นข้อความภาษาไทยแสดงในฟอร์มแทน ข้อมูลที่กรอกยังอยู่
 */
import { unstable_rethrow } from "next/navigation";
import { classify, EXPLAIN } from "./app-errors";
import type { ActionState } from "./types";

/** ข้อความภาษาไทยของ error ที่จับได้ตอนเรียก Server Action */
export function actionErrorText(e: unknown, doing = "บันทึกไม่สำเร็จ"): string {
  const code = classify(e);
  if (code === "NETWORK") {
    return `${doing}: เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (สัญญาณอินเทอร์เน็ตสะดุด) ข้อมูลที่กรอกยังอยู่ ตรวจสอบอินเทอร์เน็ตแล้วกดอีกครั้ง ถ้าไม่แน่ใจว่าบันทึกไปแล้วหรือยัง รีเฟรชหน้าเพื่อเช็กก่อน`;
  }
  if (code !== "UNKNOWN") return `${doing}: ${EXPLAIN[code].title} — ${EXPLAIN[code].action}`;
  const digest = e && typeof e === "object" && "digest" in e ? String((e as { digest?: unknown }).digest ?? "") : "";
  return `${doing}: เซิร์ฟเวอร์ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง ถ้ายังไม่ได้ ส่งรหัสนี้ให้ผู้ดูแลระบบ${digest ? ` (รหัส ${digest})` : ""}`;
}

/**
 * ห่อ Server Action: ถ้าเรียกไม่สำเร็จ (โยน error) คืนเป็น { error } แทน
 * สัญญาณภายในของ Next (redirect / notFound) ส่งต่อตามปกติ
 */
export function safeAction<A extends unknown[]>(
  action: (...args: A) => Promise<ActionState>,
  doing?: string,
): (...args: A) => Promise<ActionState> {
  return async (...args: A) => {
    try {
      return await action(...args);
    } catch (e) {
      unstable_rethrow(e);
      console.error(e);
      return { error: actionErrorText(e, doing) };
    }
  };
}
