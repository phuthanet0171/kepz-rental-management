"use client";

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { signIn } from "./actions";

const ICON = "pointer-events-none absolute top-[15px] left-3.5 size-[18px] text-muted";

export function LoginForm({ next }: { next: string }) {
  const [show, setShow] = useState(false);
  return (
    // บันทึกไม่ผ่าน (รหัสผิด): คงอีเมลที่พิมพ์ไว้ แก้แค่รหัสผ่าน
    <ActionForm action={signIn} resetOnSuccess={false}>
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="login-email" className="label">
          อีเมล
        </label>
        <div className="relative">
          <Mail className={ICON} />
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            inputMode="email"
            enterKeyHint="next"
            placeholder="name@example.com"
            className="input h-12 pl-11"
          />
        </div>
      </div>
      <div>
        <label htmlFor="login-password" className="label">
          รหัสผ่าน
        </label>
        <div className="relative">
          <LockKeyhole className={ICON} />
          <input
            id="login-password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            enterKeyHint="go"
            className="input h-12 pr-12 pl-11"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            aria-pressed={show}
            className="absolute top-1 right-1.5 grid size-10 place-items-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink"
          >
            {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </div>
      </div>
      <div className="pt-2">
        <SubmitButton className="btn btn-primary group h-12 w-full text-base" pendingText="กำลังเข้าสู่ระบบ…">
          เข้าสู่ระบบ
          <ArrowRight className="size-[18px] transition group-hover:translate-x-0.5" />
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
