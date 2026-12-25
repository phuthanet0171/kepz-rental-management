import type { useRouter } from "next/navigation";
import { hereUrl } from "./nav-trail";

/**
 * ย้อนในประวัติจริง ไม่ใช่เปิดหน้าใหม่ทับ: ตำแหน่งที่เลื่อนไว้ยังอยู่ และปุ่มย้อนของเครื่องไม่วนไปมา
 * ย้อนไม่ได้หรือไปผิดหน้า = เปิดหน้าปลายทางให้แทน
 */
export function goBackTo(router: ReturnType<typeof useRouter>, target: { url: string; delta: number }) {
  let moved = false;
  const landed = () => {
    moved = true;
    if (hereUrl() !== target.url) router.replace(target.url);
  };
  window.addEventListener("popstate", landed, { once: true });
  window.history.go(target.delta);
  setTimeout(() => {
    window.removeEventListener("popstate", landed);
    if (!moved) router.push(target.url);
  }, 600);
}
