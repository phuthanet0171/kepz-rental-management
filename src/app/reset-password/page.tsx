import type { Metadata } from "next";
import { LetterShell } from "@/components/letter-shell";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่" };

/** มาจากอีเมลลืมรหัสผ่าน (ระบบเข้าสู่ระบบให้ชั่วคราวแล้ว) · ยังไม่เข้าสู่ระบบ = proxy พาไปหน้าเข้าสู่ระบบ */
export default function ResetPasswordPage() {
  return (
    <LetterShell back="/forgot-password">
      <ResetForm />
    </LetterShell>
  );
}
