"use client";

import clsx from "clsx";
import { Check, Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui";
import { emptyDraft, loadDraft, saveDraft } from "@/lib/onboarding";
import { safeAction } from "@/lib/client-errors";
import { signUp } from "./actions";
import { CheckEmail } from "./check-email";

const safeSignUp = safeAction(signUp, "สมัครไม่สำเร็จ");

/** สมัครใช้งาน: สร้างบัญชีและกิจการใหม่จริง แล้วพาไปตั้งค่ากิจการ (เก็บชื่อไว้ในร่างให้ขั้นตั้งค่าใช้ต่อ ไม่เก็บรหัสผ่าน) */
export function SignupForm() {
  const [state, action, pending] = useActionState(safeSignUp, null);
  const [changing, setChanging] = useState(false);
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState("");
  // คุมค่าเองเพื่อไม่ให้ช่องว่างลงเมื่อสมัครไม่สำเร็จ
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [tried, setTried] = useState(false);

  const longEnough = password.length >= 8;
  const hasNumber = /\d/.test(password);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    setTried(true);
    if (!name.trim() || !email.trim() || !longEnough || !hasNumber || confirm !== password) {
      e.preventDefault();
      return;
    }
    const draft = loadDraft() ?? emptyDraft();
    saveDraft({ ...draft, owner: { name: name.trim(), email: email.trim() } });
  }

  const pwBad = tried && (!longEnough || !hasNumber);

  // สมัครสำเร็จแต่ต้องยืนยันอีเมลก่อน (message = อีเมลที่ส่งลิงก์ไป)
  if (state?.ok && state.message && !changing) {
    return <CheckEmail email={state.message} onChangeEmail={() => setChanging(true)} />;
  }

  return (
    <form action={action} onSubmit={submit} noValidate={false} className="space-y-5">
      {state?.error && <Alert tone="bad">{state.error}</Alert>}
      <label className="block">
        <span className="label">ชื่อของคุณ</span>
        <input
          name="name"
          required
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input h-12"
          placeholder="เช่น สมชาย ใจดี"
        />
      </label>
      <label className="block">
        <span className="label">อีเมล</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          className="input h-12"
          placeholder="you@example.com"
        />
      </label>
      <div>
        <label htmlFor="password" className="label">
          ตั้งรหัสผ่าน
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={pwBad || undefined}
            aria-describedby="pw-rules"
            className="input h-12 pr-12"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-ink"
            aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
        <ul id="pw-rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Rule ok={longEnough} bad={tried}>
            อย่างน้อย 8 ตัว
          </Rule>
          <Rule ok={hasNumber} bad={tried}>
            มีตัวเลขอย่างน้อย 1 ตัว
          </Rule>
        </ul>
      </div>
      <label className="block">
        <span className="label">ยืนยันรหัสผ่าน</span>
        <input
          name="confirm_password"
          type={show ? "text" : "password"}
          required
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={(tried || confirm.length >= password.length) && confirm.length > 0 && confirm !== password ? true : undefined}
          className="input h-12"
        />
        {confirm.length > 0 && (
          <span className={clsx("mt-1.5 flex items-center gap-1.5 text-sm", confirm === password ? "text-ok" : "text-bad")}>
            {confirm === password ? "รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
          </span>
        )}
        {tried && confirm.length === 0 && <span className="mt-1.5 block text-sm text-bad">กรุณาพิมพ์รหัสผ่านอีกครั้ง</span>}
      </label>
      <button type="submit" className="btn btn-primary h-13 w-full text-base" disabled={pending}>
        {pending ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-white/25 border-t-brand" />
            กำลังสร้างบัญชี…
          </>
        ) : (
          "สร้างบัญชีและเริ่มตั้งค่า"
        )}
      </button>
    </form>
  );
}

function Rule({ ok, bad, children }: { ok: boolean; bad: boolean; children: React.ReactNode }) {
  return (
    <li className={clsx("flex items-center gap-1.5 transition-colors", ok ? "text-ok" : bad ? "text-bad" : "text-muted")}>
      <span
        className={clsx(
          "grid size-4 place-items-center rounded-full border-2 transition",
          ok ? "border-ok bg-ok text-white" : "border-current",
        )}
      >
        {ok && <Check className="size-2.5" strokeWidth={4} />}
      </span>
      {children}
    </li>
  );
}
