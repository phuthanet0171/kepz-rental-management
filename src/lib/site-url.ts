import { headers } from "next/headers";

/** ที่อยู่เว็บตามโดเมนที่ผู้ใช้เปิดอยู่ (Vercel / localhost) · ใช้ทำลิงก์ในอีเมล */
export async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** ลิงก์ในอีเมล → /auth/confirm (เข้าสู่ระบบให้) → ไปหน้า next */
export async function confirmUrl(next: string) {
  return `${await siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`;
}
