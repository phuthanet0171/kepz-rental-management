"use client";

import { ArrowRight, Mail, MailCheck, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { requestPasswordReset, verifyResetCode } from "./actions";

const WAIT = 60; // วินาทีก่อนขออีเมลใหม่ได้ (Supabase จำกัดความถี่)

/**
 * ลืมรหัสผ่าน 2 ขั้นในหน้าเดียว
 * 1) ใส่อีเมล → ส่งอีเมลที่มีลิงก์และรหัส
 * 2) ใส่รหัสจากอีเมลในหน้านี้เลย (หรือกดลิงก์ในอีเมลก็ได้) → ไปตั้งรหัสผ่านใหม่
 */
export function ForgotForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const sent = (email: string) => {
    setSentTo(email);
    setLeft(WAIT);
  };

  if (!sentTo) {
    return (
      <ActionForm action={requestPasswordReset} resetOnSuccess={false} onSuccess={() => sent(email.trim().toLowerCase())}>
        <div>
          <label htmlFor="forgot-email" className="label">
            อีเมลที่ใช้เข้าสู่ระบบ
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-[15px] left-3.5 size-[18px] text-muted" />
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
              onChange={(e) => setEmail(e.target.value)}
              className="input h-12 pl-11"
            />
          </div>
        </div>
        <div className="pt-2">
          <SubmitButton className="btn btn-primary group h-12 w-full text-base" pendingText="กำลังส่ง…">
            ส่งอีเมลตั้งรหัสผ่านใหม่
            <ArrowRight className="size-[18px] transition group-hover:translate-x-0.5" />
          </SubmitButton>
        </div>
      </ActionForm>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl bg-ok-soft p-4 text-ok">
        <MailCheck className="mt-0.5 size-6 shrink-0" />
        <p className="text-[15px]">
          ถ้าอีเมลนี้มีบัญชี Kepz เราส่งอีเมลไปที่
          <b className="block text-lg break-all text-ink">{sentTo}</b>
          แล้ว
        </p>
      </div>

      <ActionForm action={verifyResetCode} resetOnSuccess={false} className="space-y-3">
        <input type="hidden" name="email" value={sentTo} />
        <label className="block">
          <span className="label">ใส่รหัสจากอีเมล</span>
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
          <span className="mt-1.5 block text-sm text-muted">หรือกดปุ่มในอีเมลก็ได้ ระบบจะพาไปตั้งรหัสผ่านใหม่ทันที</span>
        </label>
        <SubmitButton className="btn btn-primary h-12 w-full text-base" pendingText="กำลังตรวจรหัส…">
          ยืนยันรหัส
        </SubmitButton>
      </ActionForm>

      <div className="rounded-2xl border border-line p-4 text-sm">
        <p>
          <b>ไม่ได้รับอีเมล?</b> <span className="text-muted">ดูในจดหมายขยะหรือ Promotions ก่อน และเช็กว่าพิมพ์อีเมลถูก</span>
        </p>
        <ActionForm action={requestPasswordReset} resetOnSuccess={false} onSuccess={() => setLeft(WAIT)} className="mt-3 space-y-2">
          <input type="hidden" name="email" value={sentTo} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton className="btn btn-outline btn-sm" pendingText="กำลังส่ง…" disabled={left > 0}>
              <RotateCw className="size-4" />
              <span className="tabular">{left > 0 ? `ส่งอีกครั้งได้ใน ${left} วิ` : "ส่งอีเมลอีกครั้ง"}</span>
            </SubmitButton>
            <button type="button" onClick={() => setSentTo(null)} className="btn btn-ghost btn-sm">
              ใช้อีเมลอื่น
            </button>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
