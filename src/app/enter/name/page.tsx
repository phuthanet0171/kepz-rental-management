import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { GateBack } from "@/components/gate-back";
import { GateScene } from "@/components/gate-scene";
import { getCurrentUser } from "@/lib/auth";
import { isDemo } from "@/lib/demo/mode";
import { pendingGoogleUser } from "@/lib/google-login";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { leaveGoogle } from "../actions";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "ชื่อของคุณ" };

/** เข้าด้วย Google ครั้งแรก: ตรวจชื่อ ยอมรับนโยบาย แล้วไปตั้งค่ากิจการ */
export default function GoogleNamePage() {
  return (
    <AuthShell title="อีกนิดเดียว" art={<GateScene />} back={<GateBack href="/enter" action={leaveGoogle} />}>
      <Suspense>
        <Gate />
      </Suspense>
    </AuthShell>
  );
}

async function Gate() {
  if (isDemo) return <NameForm name="สมชาย ใจดี" email="name@example.com" />;
  if (!isSupabaseConfigured) redirect("/enter");
  const pending = await pendingGoogleUser(await createClient());
  // มีกิจการแล้ว หรือไม่ได้มาจาก Google
  if (!pending) redirect((await getCurrentUser()) ? "/" : "/enter");
  return <NameForm name={pending.name} email={pending.email} />;
}
