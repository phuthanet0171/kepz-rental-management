"use client";

import clsx from "clsx";
import { Check, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useActionState, useState } from "react";
import { FIELD_ICON, FieldDone, PasswordRule, ShowPassword } from "@/components/auth-fields";
import { useBackStep } from "@/components/gate-back";
import { PrivacyAccept } from "@/components/privacy-accept";
import { Alert } from "@/components/ui";
import { passwordScore } from "@/components/ui/password-fields";
import { safeAction } from "@/lib/client-errors";
import { emptyDraft, loadDraft, saveDraft } from "@/lib/onboarding";
import { signUp } from "./actions";
import { CheckEmail } from "./check-email";

const safeSignUp = safeAction(signUp, "สมัครไม่สำเร็จ");
const STRENGTH = ["", "พอใช้", "ปลอดภัยดี", "ปลอดภัยมาก"];
/** รูปแบบเดียวกับที่เซิร์ฟเวอร์ตรวจ (actions.ts) */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** สมัครใช้งาน: สร้างบัญชีและกิจการใหม่จริง แล้วพาไปตั้งค่ากิจการ (เก็บชื่อไว้ในร่างให้ขั้นตั้งค่าใช้ต่อ ไม่เก็บรหัสผ่าน) */
export function SignupForm({ name, onName }: { name: string; onName: (name: string) => void }) {
  const [state, action, pending] = useActionState(safeSignUp, null);
  // กด "ใช้อีเมลอื่นสมัคร": ข้ามผลของครั้งนั้น (สมัครใหม่สำเร็จ = ผลใหม่ ขึ้นหน้าใส่รหัสตามปกติ)
  const [skipped, setSkipped] = useState<typeof state>(null);
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState("");
  // คุมค่าเองเพื่อไม่ให้ช่องว่างลงเมื่อสมัครไม่สำเร็จ
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  // ติ๊กถูกในช่องขึ้นเมื่อกรอกเสร็จ (ออกจากช่องแล้ว หรือเบราว์เซอร์เติมให้) ไม่ขึ้นตั้งแต่ตัวอักษรแรก
  const [left, setLeft] = useState({ name: false, email: false });
  const leave = (field: "name" | "email", el: HTMLInputElement, blur = false) => {
    if (blur ? el.value : document.activeElement !== el) setLeft((l) => (l[field] ? l : { ...l, [field]: true }));
  };

  const longEnough = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const nameOk = name.trim().length > 0;
  const emailOk = EMAIL.test(email.trim());
  const emailBad = (tried || (left.email && email.trim().length > 0)) && !emailOk;
  const matched = confirm.length > 0 && confirm === password;
  const score = longEnough && hasNumber ? passwordScore(password) : 0;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    setTried(true);
    if (!nameOk || !emailOk || !longEnough || !hasNumber || confirm !== password || !accepted) {
      e.preventDefault();
      return;
    }
    const draft = loadDraft() ?? emptyDraft();
    saveDraft({ ...draft, owner: { name: name.trim(), email: email.trim() } });
  }

  const pwBad = tried && (!longEnough || !hasNumber);
  const checking = Boolean(state?.ok && state.message && state !== skipped);
  useBackStep(checking ? () => setSkipped(state) : null);

  return (
    <>
      <h1 className="mb-5 text-2xl font-bold tracking-tight lg:text-3xl">{checking ? "ยืนยันอีเมล" : "สมัครใช้งานฟรี"}</h1>
      {/* สมัครสำเร็จแต่ต้องยืนยันอีเมลก่อน (message = อีเมลที่ส่งลิงก์ไป) */}
      {checking ? (
        <>
          <Steps at={1} />
          <CheckEmail email={state!.message!} onChangeEmail={() => setSkipped(state)} />
        </>
      ) : (
        <form action={action} onSubmit={submit} className="space-y-4">
          {state?.error && <Alert tone="bad">{state.error}</Alert>}
          <div>
            <label htmlFor="su-name" className="label">
              ชื่อของคุณ
            </label>
            <div className="relative">
              <UserRound className={FIELD_ICON} />
              <input
                id="su-name"
                name="name"
                required
                autoComplete="name"
                enterKeyHint="next"
                value={name}
                onChange={(e) => {
                  onName(e.target.value);
                  leave("name", e.target);
                }}
                onBlur={(e) => leave("name", e.target, true)}
                aria-invalid={tried && !nameOk ? true : undefined}
                className="input h-12 pr-12 pl-11"
                placeholder="เช่น สมชาย ใจดี"
              />
              {left.name && nameOk && <FieldDone />}
            </div>
          </div>
          <div>
            <label htmlFor="su-email" className="label">
              อีเมล
            </label>
            <div className="relative">
              <Mail className={FIELD_ICON} />
              <input
                id="su-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  leave("email", e.target);
                }}
                onBlur={(e) => leave("email", e.target, true)}
                inputMode="email"
                enterKeyHint="next"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={emailBad || undefined}
                aria-describedby="su-email-hint"
                className="input h-12 pr-12 pl-11"
                placeholder="name@example.com"
              />
              {left.email && emailOk && <FieldDone />}
            </div>
            <p id="su-email-hint" className={clsx("mt-1.5 text-sm", emailBad ? "text-bad" : "text-muted")}>
              {emailBad ? "อีเมลยังไม่ครบ เช่น name@example.com" : "ใช้เข้าสู่ระบบ และรับรหัสยืนยัน"}
            </p>
          </div>
          <div>
            <label htmlFor="password" className="label">
              ตั้งรหัสผ่าน
            </label>
            <div className="relative">
              <LockKeyhole className={FIELD_ICON} />
              <input
                id="password"
                name="password"
                type={show ? "text" : "password"}
                required
                autoComplete="new-password"
                enterKeyHint="next"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={pwBad || undefined}
                aria-describedby="pw-rules"
                className="input h-12 pr-12 pl-11"
              />
              <ShowPassword show={show} onToggle={() => setShow((s) => !s)} />
            </div>
            <ul id="pw-rules" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <PasswordRule ok={longEnough} bad={tried}>
                อย่างน้อย 8 ตัว
              </PasswordRule>
              <PasswordRule ok={hasNumber} bad={tried}>
                มีตัวเลข
              </PasswordRule>
              {score > 0 && <li className="ml-auto text-xs font-semibold text-ok">{STRENGTH[score]}</li>}
            </ul>
          </div>
          <div>
            <label htmlFor="su-confirm" className="label">
              ยืนยันรหัสผ่าน
            </label>
            <div className="relative">
              <LockKeyhole className={FIELD_ICON} />
              <input
                id="su-confirm"
                name="confirm_password"
                type={show ? "text" : "password"}
                required
                autoComplete="new-password"
                enterKeyHint="done"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={(tried || confirm.length >= password.length) && confirm.length > 0 && confirm !== password ? true : undefined}
                className="input h-12 pr-12 pl-11"
              />
              {matched && longEnough && hasNumber && <FieldDone />}
            </div>
            {confirm.length > 0 && (
              <span role="status" className={clsx("mt-1.5 block text-sm", matched ? "text-ok" : "text-bad")}>
                {matched ? "รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
              </span>
            )}
            {tried && confirm.length === 0 && <span className="mt-1.5 block text-sm text-bad">กรุณาพิมพ์รหัสผ่านอีกครั้ง</span>}
          </div>

          <PrivacyAccept accepted={accepted} onChange={setAccepted} missing={tried && !accepted} />

          <button type="submit" className="btn btn-primary h-13 w-full rounded-2xl text-lg disabled:opacity-100" disabled={pending}>
            {pending ? (
              <>
                <span className="size-4 animate-spin rounded-full border-2 border-white/25 border-t-brand" />
                กำลังสร้างบัญชี…
              </>
            ) : (
              "สมัครฟรี"
            )}
          </button>
        </form>
      )}
    </>
  );
}

/** 3 ขั้นของการเริ่มใช้งาน ให้รู้ว่าอยู่ตรงไหน เหลืออีกเท่าไร */
function Steps({ at }: { at: number }) {
  const steps = ["สร้างบัญชี", "ยืนยันอีเมล", "ตั้งค่ากิจการ"];
  return (
    <ol className="mb-7 grid grid-cols-3 gap-2" aria-label={`ขั้นที่ ${at + 1} จาก 3`}>
      {steps.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined}>
          <span className={clsx("block h-1.5 rounded-full transition-colors", i < at ? "bg-ok" : i === at ? "bg-brand" : "bg-line")} />
          <span className={clsx("mt-1.5 flex items-center gap-1 text-xs", i === at ? "font-semibold text-ink" : "text-muted")}>
            {i < at ? <Check className="size-3.5 text-ok" strokeWidth={3} /> : <span className="tabular">{i + 1}.</span>}
            {s}
          </span>
        </li>
      ))}
    </ol>
  );
}
