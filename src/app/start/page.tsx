import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SIGNUP_OPEN } from "@/lib/features";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { sriracha } from "@/lib/hand-font";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { Wizard } from "./wizard";

export const metadata: Metadata = { title: "ตั้งค่ากิจการ" };

/** ตั้งค่ากิจการครั้งแรก: ต้องสมัคร/เข้าสู่ระบบก่อน · ตั้งค่าแล้ว (มีสาขา) ไปหน้าภาพรวม */
export default function StartPage() {
  return (
    <div className={sriracha.variable}>
      {/* ตรวจบัญชีตอนมีคำขอจริง (อยู่ใน Suspense ตามกติกาของ Next ไม่งั้น build ไม่ผ่าน) */}
      <Suspense fallback={<div className="min-h-dvh bg-white" />}>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  // ยังไม่ต่อฐานข้อมูล: เปิดดูหน้าตาได้อย่างเดียว (กดบันทึกขั้นสุดท้ายแล้วจะแจ้งให้สมัครก่อน)
  if (!isSupabaseConfigured) return <Wizard />;
  const me = await getCurrentUser();
  if (!me) redirect(SIGNUP_OPEN ? "/signup" : "/login");
  const supabase = await createClient();
  const { count } = await supabase
    .from("branches")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) redirect("/");
  // ชื่อกิจการที่ตั้งไว้แล้ว (เช่น ผู้ดูแลระบบเปิดบัญชีให้) · ชื่อตั้งต้นตอนสมัครเองไม่นับ
  const { data: org } = await supabase.from("orgs").select("name").limit(1).maybeSingle();
  const orgName = (org as { name?: string } | null)?.name?.trim();
  return (
    <Wizard
      ownerId={me.id}
      ownerName={me.display_name ?? undefined}
      orgName={orgName && orgName !== "กิจการของฉัน" ? orgName : undefined}
    />
  );
}
