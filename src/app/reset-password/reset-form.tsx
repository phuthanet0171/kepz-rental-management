"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { NewPasswordFields } from "@/components/ui/password-fields";
import { setNewPassword } from "./actions";

/** ตั้งรหัสผ่านใหม่ → สำเร็จแล้วเข้าใช้งานต่อได้เลย (เข้าสู่ระบบอยู่แล้ว) */
export function ResetForm() {
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <div className="space-y-5 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-ok-soft text-ok">
          <CircleCheck className="size-9" />
        </span>
        <div>
          <p className="text-lg font-semibold">ตั้งรหัสผ่านใหม่แล้ว</p>
          <p className="mt-1 text-[15px] text-muted">ครั้งหน้าเข้าสู่ระบบด้วยรหัสผ่านใหม่นี้</p>
        </div>
        <Link href="/" className="btn btn-primary group h-12 w-full text-base">
          เข้าใช้งาน Kepz
          <ArrowRight className="size-[18px] transition group-hover:translate-x-0.5" />
        </Link>
      </div>
    );
  }
  return (
    <ActionForm action={setNewPassword} resetOnSuccess={false} onSuccess={() => setDone(true)}>
      <div className="[&_.input]:h-12 sm:[&>div]:grid-cols-1">
        <NewPasswordFields />
      </div>
      <p className="text-sm text-muted">อย่างน้อย 8 ตัว และมีตัวเลขอย่างน้อย 1 ตัว</p>
      <div className="pt-1">
        <SubmitButton className="btn btn-primary h-12 w-full text-base" pendingText="กำลังบันทึก…">
          บันทึกรหัสผ่านใหม่
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
