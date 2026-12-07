import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "สมัครใช้งาน" };

export default function SignupPage() {
  return (
    <AuthShell>
      <h1 className="text-3xl font-bold tracking-tight">สมัครใช้งาน Kepz</h1>
      <div className="mb-6" />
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
