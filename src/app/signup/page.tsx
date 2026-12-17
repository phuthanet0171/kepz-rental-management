import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "สมัครใช้งาน" };

export default function SignupPage() {
  return (
    <AuthShell>
      <p className="hand text-lg text-ink/60">เริ่มจัดการการเช่าแบบเป็นระบบ</p>
      <h1 className="mt-0.5 text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.4rem]">สมัครใช้งาน Kepz</h1>
      <p className="mt-2 mb-6 text-[15px] text-muted">ใช้เวลาไม่กี่นาที แล้วตั้งค่ากิจการต่อได้เลย</p>
      <SignupForm />
      <p className="mt-8 text-center text-[15px] text-muted">
        มีบัญชีอยู่แล้ว?{" "}
        <Link href="/login" className="-my-2 inline-block py-2 font-semibold text-ink underline decoration-2 underline-offset-4">
          เข้าสู่ระบบ
        </Link>
      </p>
    </AuthShell>
  );
}
