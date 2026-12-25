import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { GateScene } from "@/components/gate-scene";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่" };

/** มาจากอีเมลลืมรหัสผ่าน (ระบบเข้าสู่ระบบให้ชั่วคราวแล้ว) · ยังไม่เข้าสู่ระบบ = proxy พาไปหน้าเข้าสู่ระบบ */
export default function ResetPasswordPage() {
  return (
    <AuthShell title="อีกขั้นเดียว" art={<GateScene open />}>
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">ตั้งรหัสผ่านใหม่</h1>
      <p className="mt-2 text-[15px] text-muted">ตั้งรหัสที่จำได้ แต่คนอื่นเดายาก</p>
      <div className="mt-5">
        <ResetForm />
      </div>
    </AuthShell>
  );
}
