"use client";

import clsx from "clsx";
import { Check, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useActionState, useState } from "react";
import { PrivacyContent } from "@/components/privacy-content";
import { Alert } from "@/components/ui";
import { Sheet } from "@/components/ui/client";
import { passwordScore } from "@/components/ui/password-fields";
import { safeAction } from "@/lib/client-errors";
import { emptyDraft, loadDraft, saveDraft } from "@/lib/onboarding";
import { signUp } from "./actions";
import { CheckEmail } from "./check-email";

const safeSignUp = safeAction(signUp, "สมัครไม่สำเร็จ");
const ICON = "pointer-events-none absolute top-[15px] left-3.5 size-[18px] text-muted";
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
              <UserRound className={ICON} />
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
              {left.name && nameOk && <Done />}
            </div>
          </div>
          <div>
            <label htmlFor="su-email" className="label">
              อีเมล
            </label>
            <div className="relative">
              <Mail className={ICON} />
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
              {left.email && emailOk && <Done />}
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
              <LockKeyhole className={ICON} />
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
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute top-1 right-1.5 grid size-10 place-items-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink"
                aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                aria-pressed={show}
              >
                {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
              </button>
            </div>
            <ul id="pw-rules" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <Rule ok={longEnough} bad={tried}>
                อย่างน้อย 8 ตัว
              </Rule>
              <Rule ok={hasNumber} bad={tried}>
                มีตัวเลข
              </Rule>
              {score > 0 && <li className="ml-auto text-xs font-semibold text-ok">{STRENGTH[score]}</li>}
            </ul>
          </div>
          <div>
            <label htmlFor="su-confirm" className="label">
              ยืนยันรหัสผ่าน
            </label>
            <div className="relative">
              <LockKeyhole className={ICON} />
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
              {matched && longEnough && hasNumber && <Done />}
            </div>
            {confirm.length > 0 && (
              <span role="status" className={clsx("mt-1.5 block text-sm", matched ? "text-ok" : "text-bad")}>
                {matched ? "รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
              </span>
            )}
            {tried && confirm.length === 0 && <span className="mt-1.5 block text-sm text-bad">กรุณาพิมพ์รหัสผ่านอีกครั้ง</span>}
          </div>

          {/* ยอมรับนโยบาย: อ่านได้ในหน้าต่าง ไม่ต้องออกจากหน้าสมัคร (ที่กรอกไว้ไม่หาย) */}
          <div
            className={clsx(
              "flex items-start gap-3 rounded-2xl py-2 transition",
              tried && !accepted && "bg-bad-soft px-3.5 ring-1 ring-bad/40",
            )}
          >
            {/* พื้นที่แตะรอบช่องติ๊ก 44px */}
            <label className="-m-3 grid size-11 shrink-0 cursor-pointer place-items-center">
            <input
              id="su-accept"
              name="accept_privacy"
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              aria-label="ยอมรับนโยบายความเป็นส่วนตัว"
              className="size-5.5 shrink-0 accent-ink"
            />
            </label>
            <p className="text-sm leading-relaxed">
              <label htmlFor="su-accept" className="cursor-pointer">
                ฉันอ่านและยอมรับ
              </label>{" "}
              <Sheet
                trigger="นโยบายความเป็นส่วนตัว"
                triggerClassName="-my-1 inline py-1 font-semibold text-ink underline decoration-brand decoration-2 underline-offset-4"
                title="นโยบายความเป็นส่วนตัว"
                description="Kepz เก็บและดูแลข้อมูลของคุณอย่างไร"
              >
                {(close) => (
                  <>
                    <PrivacyContent compact />
                    <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-surface px-5 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAccepted(true);
                          close();
                        }}
                        className="btn btn-primary h-12 w-full text-base"
                      >
                        <Check className="size-5" /> อ่านแล้ว ยอมรับ
                      </button>
                    </div>
                  </>
                )}
              </Sheet>
              {tried && !accepted && <span className="mt-1 block text-bad">ติ๊กยอมรับก่อนสมัคร</span>}
            </p>
          </div>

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

/** ติ๊กถูกท้ายช่องที่กรอกเสร็จแล้ว */
function Done() {
  return (
    <span aria-hidden className="field-done pointer-events-none absolute top-3 right-3.5 grid size-6 place-items-center rounded-full bg-ok text-white">
      <Check className="size-3.5" strokeWidth={4} />
    </span>
  );
}

function Rule({ ok, bad, children }: { ok: boolean; bad: boolean; children: React.ReactNode }) {
  return (
    <li className={clsx("flex items-center gap-1.5 transition-colors", ok ? "text-ok" : bad ? "text-bad" : "text-muted")}>
      <span className={clsx("grid size-4 place-items-center rounded-full border-2 transition", ok ? "border-ok bg-ok text-white" : "border-current")}>
        {ok && <Check className="size-2.5" strokeWidth={4} />}
      </span>
      {children}
    </li>
  );
}
