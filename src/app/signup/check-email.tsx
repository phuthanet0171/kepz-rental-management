"use client";

import { MailCheck } from "lucide-react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { resendConfirmation } from "./actions";

/**
 * หลังสมัคร (ต้องยืนยันอีเมลก่อน): บอกว่าต้องทำอะไรต่อ และส่งลิงก์ใหม่ได้
 * email = null: เข้ามาจากหน้าเข้าสู่ระบบ ("ไม่ได้รับอีเมลยืนยัน?") ให้กรอกอีเมลเอง
 */
export function CheckEmail({ email, onChangeEmail }: { email: string | null; onChangeEmail?: () => void }) {
  return (
    <div className="space-y-5">
      {email && (
        <div className="rounded-2xl bg-ok-soft p-4 text-ok">
          <MailCheck className="mb-2 size-7" />
          <p className="font-semibold">ส่งลิงก์ยืนยันไปที่</p>
          <p className="text-lg font-bold break-all">{email}</p>
        </div>
      )}
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed">
        <li>เปิดอีเมล หาอีเมลจาก Kepz / Supabase (ถ้าไม่เจอ ดูในจดหมายขยะ หรือ Promotions)</li>
        <li>กดลิงก์ยืนยันในอีเมล ระบบจะเข้าสู่ระบบให้ และพาไปตั้งค่ากิจการต่อทันที</li>
      </ol>
      <ActionForm action={resendConfirmation} resetOnSuccess={false} className="space-y-3 rounded-2xl border border-line p-4">
        <p className="text-sm font-semibold">ไม่ได้รับอีเมล?</p>
        {email ? (
          <input type="hidden" name="email" value={email} />
        ) : (
          <Field label="อีเมลที่ใช้สมัคร" required>
            <input name="email" type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" className="input h-12" />
          </Field>
        )}
        <SubmitButton className="btn btn-outline w-full" pendingText="กำลังส่ง…">
          ส่งลิงก์ยืนยันอีกครั้ง
        </SubmitButton>
      </ActionForm>
      {onChangeEmail && (
        <button type="button" onClick={onChangeEmail} className="w-full text-center text-sm text-muted underline underline-offset-2">
          ใช้อีเมลอื่นสมัคร
        </button>
      )}
    </div>
  );
}
