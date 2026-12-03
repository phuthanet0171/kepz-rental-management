"use client";

import { MailCheck } from "lucide-react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { resendConfirmation, verifySignupCode } from "./actions";

/**
 * หลังสมัคร (ต้องยืนยันอีเมลก่อน): ใส่รหัสจากอีเมลในหน้านี้ได้เลย หรือกดลิงก์ในอีเมลก็ได้
 * email = null: เข้ามาจากหน้าเข้าสู่ระบบ ("ไม่ได้รับอีเมลยืนยัน?") ให้กรอกอีเมลเพื่อส่งใหม่
 */
export function CheckEmail({ email, onChangeEmail }: { email: string | null; onChangeEmail?: () => void }) {
  return (
    <div className="space-y-5">
      {email && (
        <>
          <div className="flex items-start gap-3 rounded-2xl bg-ok-soft p-4 text-ok">
            <MailCheck className="mt-0.5 size-6 shrink-0" />
            <p>
              ส่งอีเมลยืนยันไปที่
              <b className="block text-lg break-all">{email}</b>
            </p>
          </div>

          <ActionForm action={verifySignupCode} resetOnSuccess={false} className="space-y-3">
            <input type="hidden" name="email" value={email} />
            <Field label="ใส่รหัสจากอีเมล" hint="หรือกดลิงก์ในอีเมลก็ได้ ระบบจะพาไปตั้งค่ากิจการต่อทันที">
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]{6,12}"
                maxLength={12}
                autoFocus
                placeholder="ตัวเลขในอีเมล"
                className="input tabular h-14 text-center text-2xl font-bold tracking-[0.3em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal"
              />
            </Field>
            <SubmitButton className="btn btn-primary h-12 w-full text-base" pendingText="กำลังยืนยัน…">
              ยืนยันและเริ่มตั้งค่า
            </SubmitButton>
          </ActionForm>
        </>
      )}

      <ActionForm action={resendConfirmation} resetOnSuccess={false} className="space-y-3 rounded-2xl border border-line p-4">
        <p className="text-sm">
          <b>ไม่ได้รับอีเมล?</b> <span className="text-muted">ดูในจดหมายขยะหรือ Promotions ก่อน</span>
        </p>
        {email ? (
          <input type="hidden" name="email" value={email} />
        ) : (
          <Field label="อีเมลที่ใช้สมัคร" required>
            <input name="email" type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" className="input h-12" />
          </Field>
        )}
        <SubmitButton className="btn btn-outline w-full" pendingText="กำลังส่ง…">
          ส่งอีเมลยืนยันใหม่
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
