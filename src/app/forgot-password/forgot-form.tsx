"use client";

import { Mail } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { FIELD_ICON, FieldDone } from "@/components/auth-fields";
import { AuthSwitch } from "@/components/auth-shell";
import { useBackStep } from "@/components/gate-back";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { requestPasswordReset, verifyResetCode } from "./actions";

const WAIT = 60; // วินาทีก่อนขออีเมลใหม่ได้ (Supabase จำกัดความถี่)
const FLY_MS = 600; // เวลาซองบินออก (letter-out ใน app/letter.css)
/** รูปแบบเดียวกับที่เซิร์ฟเวอร์ตรวจ (actions.ts) */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TITLE = "text-[1.6rem] leading-snug font-bold tracking-tight lg:text-3xl";

/**
 * ลืมรหัสผ่าน 2 ขั้นในหน้าเดียว
 * 1) write: ใส่อีเมล → ส่งอีเมลที่มีลิงก์และรหัส → fly: ซองบินออก
 * 2) code: ใส่รหัสจากอีเมลในหน้านี้เลย (หรือกดลิงก์ในอีเมลก็ได้) → ไปตั้งรหัสผ่านใหม่
 */
export function ForgotForm({ notice }: { notice?: ReactNode }) {
  const [phase, setPhase] = useState<"write" | "fly" | "code">("write");
  const [email, setEmail] = useState("");
  const [leftField, setLeftField] = useState(false);
  const [left, setLeft] = useState(0);
  const sentTo = email.trim().toLowerCase();

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  useEffect(() => {
    if (phase !== "fly") return;
    const t = setTimeout(() => setPhase("code"), FLY_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useBackStep(phase === "write" ? null : () => setPhase("write"));

  function sent() {
    setLeft(WAIT);
    setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "code" : "fly");
  }

  // key แยก 2 ขั้น: ไม่งั้น React ใช้ฟอร์มตัวเดิมต่อ ข้อความของขั้นก่อนค้างมา
  if (phase !== "code") {
    return (
      <div key="write" data-letter={phase}>
        <h1 className={TITLE}>ลืมรหัสผ่าน</h1>
        <p className="mt-1 text-[15px] text-muted">ใส่อีเมลที่ใช้เข้าสู่ระบบ เราจะส่งรหัสไปให้</p>
        {notice}
        <ActionForm action={requestPasswordReset} resetOnSuccess={false} quiet onSuccess={sent} className="mt-5 space-y-4">
          <div>
            <label htmlFor="forgot-email" className="label">
              อีเมล
            </label>
            <div className="relative">
              <Mail className={FIELD_ICON} />
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                inputMode="email"
                enterKeyHint="send"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  // เบราว์เซอร์เติมให้โดยไม่ได้อยู่ในช่อง = กรอกเสร็จแล้ว
                  if (document.activeElement !== e.target) setLeftField(true);
                }}
                onBlur={() => setLeftField(true)}
                className="input h-12 pr-12 pl-11"
              />
              {leftField && EMAIL.test(sentTo) && <FieldDone />}
            </div>
          </div>
          <SubmitButton className="btn btn-primary h-13 w-full rounded-2xl text-lg" pendingText="กำลังส่ง…">
            ส่งรหัสไปที่อีเมล
          </SubmitButton>
        </ActionForm>
        <div className="mt-2">
          <AuthSwitch text="นึกออกแล้ว?" href="/login">
            เข้าสู่ระบบ
          </AuthSwitch>
        </div>
      </div>
    );
  }

  return (
    <div key="code" data-letter={phase}>
      <h1 className={TITLE}>ใส่รหัสจากอีเมล</h1>
      <p className="mt-1 text-[15px] text-muted">
        ถ้าอีเมลนี้มีบัญชี Kepz รหัสจะไปถึง <b className="inline-block max-w-full [overflow-wrap:anywhere] text-ink">{sentTo}</b>
      </p>

      <ActionForm action={verifyResetCode} resetOnSuccess={false} quiet className="mt-4 space-y-4">
        <input type="hidden" name="email" value={sentTo} />
        <div>
          <input
            name="code"
            aria-label="รหัสจากอีเมล"
            aria-describedby="code-hint"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            maxLength={12}
            autoFocus
            placeholder="ตัวเลขในอีเมล"
            className="input tabular h-14 text-center text-2xl font-bold tracking-[0.3em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal"
          />
          <p id="code-hint" className="mt-1.5 text-sm text-muted">
            หรือกดปุ่มในอีเมลก็ได้
          </p>
        </div>
        <SubmitButton className="btn btn-primary h-13 w-full rounded-2xl text-lg" pendingText="กำลังตรวจรหัส…">
          ยืนยันรหัส
        </SubmitButton>
      </ActionForm>

      <ActionForm action={requestPasswordReset} resetOnSuccess={false} onSuccess={() => setLeft(WAIT)} className="mt-5 space-y-2 border-t border-line pt-4">
        <input type="hidden" name="email" value={sentTo} />
        <p className="text-sm text-muted">
          <b className="text-ink">ไม่ได้รับอีเมล?</b> ดูในจดหมายขยะหรือ Promotions ก่อน
        </p>
        <div className="flex flex-wrap gap-2">
          <SubmitButton className="btn btn-outline btn-sm" pendingText="กำลังส่ง…" disabled={left > 0}>
            <span className="tabular">{left > 0 ? `ส่งอีกครั้งได้ใน ${left} วิ` : "ส่งอีเมลอีกครั้ง"}</span>
          </SubmitButton>
          <button type="button" onClick={() => setPhase("write")} className="btn btn-ghost btn-sm">
            ใช้อีเมลอื่น
          </button>
        </div>
      </ActionForm>
    </div>
  );
}
