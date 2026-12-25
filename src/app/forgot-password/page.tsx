import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, AuthSwitch } from "@/components/auth-shell";
import { GateScene } from "@/components/gate-scene";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน" };

/** ลิงก์ในอีเมลหมดอายุ (/auth/confirm พากลับมาพร้อม ?link=expired) */
async function Expired({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.link !== "expired") return null;
  return (
    <p className="mt-5 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
      ลิงก์ในอีเมลหมดอายุหรือใช้ไปแล้ว ขออีเมลใหม่ได้เลย (ลิงก์ใช้ได้ครั้งเดียว ภายในเวลาที่กำหนด)
    </p>
  );
}

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthShell title="ไม่ต้องกังวล เกิดขึ้นได้" art={<GateScene />}>
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">ลืมรหัสผ่าน</h1>
      <p className="mt-2 text-[15px] text-muted">ใส่อีเมลของบัญชี เราจะส่งรหัสและปุ่มสำหรับตั้งรหัสผ่านใหม่ไปให้</p>

      <Suspense>
        <Expired searchParams={searchParams} />
      </Suspense>

      <div className="mt-5">
        <ForgotForm />
      </div>

      <div className="mt-4">
        <AuthSwitch text="นึกออกแล้ว?" href="/login">
          เข้าสู่ระบบ
        </AuthSwitch>
      </div>
    </AuthShell>
  );
}
