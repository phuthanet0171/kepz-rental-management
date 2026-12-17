import { ArrowLeft, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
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
    <AuthShell>
      <span className="grid size-12 place-items-center rounded-2xl bg-brand text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0/0.45)]">
        <KeyRound className="size-6" />
      </span>
      <p className="hand mt-5 text-lg text-ink/60">ไม่ต้องกังวล เกิดขึ้นได้</p>
      <h1 className="mt-0.5 text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.4rem]">ลืมรหัสผ่าน</h1>
      <p className="mt-2 text-[15px] text-muted">ใส่อีเมลของบัญชี เราจะส่งรหัสและปุ่มสำหรับตั้งรหัสผ่านใหม่ไปให้</p>

      <Suspense>
        <Expired searchParams={searchParams} />
      </Suspense>

      <div className="mt-7">
        <ForgotForm />
      </div>

      <p className="mt-8 text-center text-[15px] text-muted">
        นึกออกแล้ว?{" "}
        <Link href="/login" className="-my-2 inline-flex items-center gap-1 py-2 font-semibold text-ink underline decoration-2 underline-offset-4">
          <ArrowLeft className="size-4" /> กลับไปเข้าสู่ระบบ
        </Link>
      </p>
    </AuthShell>
  );
}
