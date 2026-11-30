import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StaffApp } from "@/app/(app)/staff/staff-app";
import { Logo } from "@/components/shell/logo";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "พนักงาน (ทดลอง)", robots: { index: false } };

/**
 * ทดลองหน้าพนักงานโดยไม่ต้องเข้าสู่ระบบ: ใช้ข้อมูลสมมติที่เก็บในเครื่องเท่านั้น
 * มีเฉพาะตอนยังไม่ต่อฐานข้อมูล พอต่อแล้วหน้านี้หายไป (ใช้ /staff ที่ต้องเป็นเจ้าของแทน)
 */
export default function StaffDemoPage() {
  if (isSupabaseConfigured) notFound();
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b-[3px] border-brand bg-ink px-4 py-3">
        <Logo dark className="text-2xl" />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
        <StaffApp />
      </main>
    </div>
  );
}
