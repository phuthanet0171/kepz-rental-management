import type { Metadata } from "next";
import { AuthShell, AuthSwitch } from "@/components/auth-shell";
import { GateBack } from "@/components/gate-back";
import { GateScene } from "@/components/gate-scene";
import { CheckEmail } from "../check-email";

export const metadata: Metadata = { title: "ส่งอีเมลยืนยันอีกครั้ง" };

/** สมัครแล้วแต่ไม่ได้รับ/ทำอีเมลยืนยันหาย: ส่งลิงก์ใหม่ */
export default function ResendPage() {
  return (
    <AuthShell title="อีกนิดเดียว" art={<GateScene />} back={<GateBack href="/login" />}>
      <h1 className="mb-5 text-2xl font-bold tracking-tight lg:text-3xl">ส่งลิงก์ยืนยันอีกครั้ง</h1>
      <CheckEmail email={null} />
      <div className="mt-4">
        <AuthSwitch text="ยืนยันแล้ว?" href="/login">
          เข้าสู่ระบบ
        </AuthSwitch>
      </div>
    </AuthShell>
  );
}
