import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { CheckEmail } from "../check-email";

export const metadata: Metadata = { title: "ส่งอีเมลยืนยันอีกครั้ง" };

/** สมัครแล้วแต่ไม่ได้รับ/ทำอีเมลยืนยันหาย: ส่งลิงก์ใหม่ */
export default function ResendPage() {
  return (
    <AuthShell tag={<p className="text-3xl leading-snug font-bold">ยืนยันอีเมล แล้วเริ่มตั้งค่ากิจการต่อได้เลย</p>}>
      <h1 className="mb-6 text-3xl font-bold tracking-tight">ส่งลิงก์ยืนยันอีกครั้ง</h1>
      <CheckEmail email={null} />
      <p className="mt-8 text-center text-[15px] text-muted">
        ยืนยันแล้ว?{" "}
        <Link href="/login" className="-my-2 inline-block py-2 font-semibold text-ink underline decoration-2 underline-offset-4">
          เข้าสู่ระบบ
        </Link>
      </p>
    </AuthShell>
  );
}
