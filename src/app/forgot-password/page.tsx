import type { Metadata } from "next";
import { Suspense } from "react";
import { LetterShell } from "@/components/letter-shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน" };

/** ลิงก์ในอีเมลหมดอายุ (/auth/confirm พากลับมาพร้อม ?link=expired) */
async function Expired({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.link !== "expired") return null;
  return (
    <p className="mt-4 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
      ลิงก์ในอีเมลหมดอายุหรือใช้ไปแล้ว ขออีเมลใหม่ได้เลย (ลิงก์ใช้ได้ครั้งเดียว ภายในเวลาที่กำหนด)
    </p>
  );
}

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <LetterShell back="/login">
      <ForgotForm
        notice={
          <Suspense>
            <Expired searchParams={searchParams} />
          </Suspense>
        }
      />
    </LetterShell>
  );
}
