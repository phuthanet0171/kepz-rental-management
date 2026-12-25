"use client";

import clsx from "clsx";
import { Check, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FIELD_ICON, FieldDone, PasswordRule, ShowPassword } from "@/components/auth-fields";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { setNewPassword } from "./actions";

const TITLE = "text-[1.6rem] leading-snug font-bold tracking-tight lg:text-3xl";

/** ตั้งรหัสผ่านใหม่ → สำเร็จแล้วเข้าใช้งานต่อได้เลย (เข้าสู่ระบบอยู่แล้ว) */
export function ResetForm() {
  const [done, setDone] = useState(false);
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");

  if (done) {
    return (
      <div className="text-center" role="status">
        <span className="field-done mx-auto grid size-16 place-items-center rounded-full bg-ok text-white">
          <Check className="size-9" strokeWidth={3.5} />
        </span>
        <h1 className={clsx(TITLE, "mt-4")}>ตั้งรหัสใหม่แล้ว</h1>
        <p className="mt-1 text-[15px] text-muted">ครั้งหน้าใช้รหัสผ่านใหม่นี้เข้าสู่ระบบ</p>
        <Link href="/" className="btn btn-primary mt-5 h-13 w-full rounded-2xl text-lg">
          เข้าใช้งาน Kepz
        </Link>
      </div>
    );
  }

  const longEnough = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const matched = again.length > 0 && again === password;
  const field = {
    type: show ? "text" : "password",
    minLength: 8,
    required: true,
    autoComplete: "new-password",
    autoCapitalize: "none",
    autoCorrect: "off",
    spellCheck: false,
    className: "input h-12 pr-12 pl-11",
  } as const;

  return (
    <>
      <h1 className={TITLE}>ตั้งรหัสผ่านใหม่</h1>
      <ActionForm action={setNewPassword} resetOnSuccess={false} quiet onSuccess={() => setDone(true)} className="mt-4 space-y-4">
        <div>
          <label htmlFor="new-password" className="label">
            รหัสผ่านใหม่
          </label>
          <div className="relative">
            <LockKeyhole className={FIELD_ICON} />
            <input {...field} id="new-password" name="password" enterKeyHint="next" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="new-rules" />
            <ShowPassword show={show} onToggle={() => setShow((s) => !s)} />
          </div>
          <ul id="new-rules" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <PasswordRule ok={longEnough}>อย่างน้อย 8 ตัว</PasswordRule>
            <PasswordRule ok={hasNumber}>มีตัวเลข</PasswordRule>
          </ul>
        </div>
        <div>
          <label htmlFor="new-confirm" className="label">
            ยืนยันรหัสผ่าน
          </label>
          <div className="relative">
            <LockKeyhole className={FIELD_ICON} />
            <input
              {...field}
              id="new-confirm"
              name="confirm"
              enterKeyHint="done"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
              aria-invalid={again.length >= password.length && again.length > 0 && !matched ? true : undefined}
            />
            {matched && longEnough && hasNumber && <FieldDone />}
          </div>
          {again.length > 0 && (
            <span role="status" className={clsx("mt-1.5 block text-sm", matched ? "text-ok" : "text-bad")}>
              {matched ? "รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
            </span>
          )}
        </div>
        <SubmitButton className="btn btn-primary h-13 w-full rounded-2xl text-lg" pendingText="กำลังบันทึก…">
          บันทึกรหัสผ่านใหม่
        </SubmitButton>
      </ActionForm>
    </>
  );
}
