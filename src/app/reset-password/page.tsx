import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่" };

/** มาจากอีเมลลืมรหัสผ่าน (ระบบเข้าสู่ระบบให้ชั่วคราวแล้ว) · ยังไม่เข้าสู่ระบบ = proxy พาไปหน้าเข้าสู่ระบบ */
export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <span className="grid size-12 place-items-center rounded-2xl bg-brand text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0/0.45)]">
        <LockKeyhole className="size-6" />
      </span>
      <p className="hand mt-5 text-lg text-ink/60">อีกขั้นเดียว</p>
      <h1 className="mt-0.5 text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.4rem]">ตั้งรหัสผ่านใหม่</h1>
      <p className="mt-2 text-[15px] text-muted">ตั้งรหัสที่จำได้ แต่คนอื่นเดายาก</p>
      <div className="mt-7">
        <ResetForm />
      </div>
    </AuthShell>
  );
}
