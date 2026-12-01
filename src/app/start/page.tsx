import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { sriracha } from "@/lib/hand-font";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { Wizard } from "./wizard";

export const metadata: Metadata = { title: "ตั้งค่ากิจการ" };

/** ตั้งค่ากิจการครั้งแรก: ต้องสมัคร/เข้าสู่ระบบก่อน · ตั้งค่าแล้ว (มีสาขา) ไปหน้าภาพรวม */
export default async function StartPage() {
  // ยังไม่ต่อฐานข้อมูล: เปิดดูหน้าตาได้อย่างเดียว (กดบันทึกขั้นสุดท้ายแล้วจะแจ้งให้สมัครก่อน)
  if (!isSupabaseConfigured) return <Wizard />;
  const me = await getCurrentUser();
  if (!me) redirect("/signup");
  const supabase = await createClient();
  const { count } = await supabase.from("branches").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) redirect("/");
  return (
    <div className={sriracha.variable}>
      <Wizard />
    </div>
  );
}
