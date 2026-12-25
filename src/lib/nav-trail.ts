/**
 * เส้นทางที่ผู้ใช้เดินในเว็บ (ในแท็บนี้) ใช้กับลิงก์ "ย้อนกลับ" บนหัวหน้า ให้กลับไปหน้าที่เพิ่งมาจริงๆ
 * urls[i] = ที่อยู่ของประวัติเบราว์เซอร์ช่องที่ i · cur = ช่องที่อยู่ตอนนี้ · len = history.length ตอนบันทึกล่าสุด
 * ไฟล์นี้เป็นการคำนวณล้วน (ทดสอบได้) · ส่วนที่คุยกับเบราว์เซอร์อยู่ที่ components/shell/nav-trail.tsx
 */
export type Trail = { cur: number; urls: Record<number, string>; len: number };

export const pathOf = (url: string) => url.split(/[?#]/)[0];

/** เก็บย้อนหลังเท่านี้พอ */
const KEEP = 50;

/**
 * บันทึกหน้าที่เพิ่งเปิด
 * tag = เลขช่องที่เคยติดไว้กับประวัติช่องนี้ (มี = ย้อน/เดินหน้า/รีเฟรช มาช่องเดิม) · ไม่มี = ช่องใหม่
 */
export function visit(trail: Trail | null, url: string, tag: number | undefined, len: number): Trail {
  if (tag !== undefined) return { cur: tag, urls: { ...trail?.urls, [tag]: url }, len };
  // แท็บใหม่ (มีหน้าเดียวในประวัติ) อาจได้ข้อมูลของแท็บเดิมติดมาด้วย: เริ่มใหม่
  if (!trail || len <= 1) return { cur: 0, urls: { 0: url }, len };
  // เปลี่ยนที่อยู่ในช่องเดิม (router.replace) เช่น เอา ?created=1 ออก
  const replaced = len === trail.len && pathOf(trail.urls[trail.cur] ?? "") === pathOf(url);
  const cur = replaced ? trail.cur : trail.cur + 1;
  const urls: Record<number, string> = {};
  for (let i = Math.max(0, cur - KEEP); i < cur; i++) if (trail.urls[i]) urls[i] = trail.urls[i];
  urls[cur] = url;
  return { cur, urls, len };
}

/** ฟอร์มที่บันทึกแล้วพาไปหน้าใหม่: ย้อนกลับแล้วต้องไม่เจอฟอร์มที่บันทึกไปแล้ว */
const FORM = /\/(new|add|move-out)$/;
/** หน้านอกระบบจัดการ (เข้าระบบ พิมพ์เอกสาร ฯลฯ) */
const OUTSIDE = /^\/(print|enter|login|signup|start|welcome|setup|auth|forgot-password|reset-password|pay|privacy|branch)(\/|$)/;

/**
 * หน้าที่ลิงก์ย้อนกลับควรพาไป (null = เปิดหน้านี้ตรงๆ ไม่มีหน้าก่อนหน้า ให้ใช้ปลายทางปกติ)
 * ข้ามหน้าเดียวกันที่เปลี่ยนแค่แท็บ/ตัวกรอง · ข้ามฟอร์ม เว้นแต่ปลายทางปกติก็คือฟอร์มนั้น (เพิ่มผู้เช่าระหว่างทำสัญญา)
 */
export function backTarget(trail: Trail | null, fallback: string): { url: string; delta: number } | null {
  if (!trail) return null;
  const here = pathOf(trail.urls[trail.cur] ?? "");
  const home = pathOf(fallback);
  // ปลายทางเป็นหน้าเดียวกัน (หมวดย่อยของหน้ารายการ): เป็นการขึ้นไปหน้ารวม ไม่ใช่ย้อนกลับ
  if (here === home) return null;
  for (let i = trail.cur - 1; i >= 0; i--) {
    const url = trail.urls[i];
    if (!url) return null;
    const path = pathOf(url);
    if (path === here || OUTSIDE.test(path) || (FORM.test(path) && path !== home)) continue;
    return { url, delta: i - trail.cur };
  }
  return null;
}

/**
 * ปุ่มย้อนกลับของหน้าก่อนเข้าสู่ระบบ: ช่องล่าสุดในประวัติที่เป็นหน้า parent
 * parent = null: หน้าที่เพิ่งมา (หน้าไหนก็ได้ที่ไม่ใช่หน้านี้) · ไม่เคยผ่าน = null ให้ใช้ลิงก์ปกติ
 */
export function gateTarget(trail: Trail | null, parent: string | null): { url: string; delta: number } | null {
  if (!trail) return null;
  const here = pathOf(trail.urls[trail.cur] ?? "");
  for (let i = trail.cur - 1; i >= 0; i--) {
    const url = trail.urls[i];
    if (!url) return null;
    if (parent === null ? pathOf(url) !== here : pathOf(url) === pathOf(parent)) return { url, delta: i - trail.cur };
  }
  return null;
}
