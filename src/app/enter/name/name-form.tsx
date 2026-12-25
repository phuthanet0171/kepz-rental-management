"use client";

import { UserRound } from "lucide-react";
import { useActionState, useState } from "react";
import { FIELD_ICON, FieldDone } from "@/components/auth-fields";
import { PrivacyAccept } from "@/components/privacy-accept";
import { Alert } from "@/components/ui";
import { safeAction } from "@/lib/client-errors";
import { finishGoogle, leaveGoogle } from "../actions";

const safeFinish = safeAction(finishGoogle, "บันทึกไม่สำเร็จ");

/** ชื่อเติมจาก Google ให้แล้ว แก้ได้ */
export function NameForm({ name: initial, email }: { name: string; email: string }) {
  const [state, action, pending] = useActionState(safeFinish, null);
  const [name, setName] = useState(initial);
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const first = initial.split(/\s+/)[0];
  const nameOk = name.trim().length > 0;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight wrap-anywhere lg:text-3xl">{first ? `สวัสดีคุณ${first}` : "ให้เราเรียกคุณว่าอะไร"}</h1>
      <p className="mt-1 mb-5 text-muted">ตรวจชื่อของคุณ แล้วไปตั้งค่ากิจการต่อ</p>
      <form
        action={action}
        onSubmit={(e) => {
          setTried(true);
          if (!nameOk || !accepted) e.preventDefault();
        }}
        className="space-y-4"
      >
        {state?.error && <Alert tone="bad">{state.error}</Alert>}
        <div>
          <label htmlFor="gn-name" className="label">
            ชื่อของคุณ
          </label>
          <div className="relative">
            <UserRound className={FIELD_ICON} />
            <input
              id="gn-name"
              name="name"
              required
              maxLength={60}
              autoComplete="name"
              enterKeyHint="done"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={tried && !nameOk ? true : undefined}
              aria-describedby="gn-email"
              className="input h-12 pr-12 pl-11"
              placeholder="เช่น สมชาย ใจดี"
            />
            {nameOk && <FieldDone />}
          </div>
          <p id="gn-email" className="mt-1.5 text-sm wrap-anywhere text-muted">
            เข้าใช้งานด้วย {email}
          </p>
        </div>
        <PrivacyAccept accepted={accepted} onChange={setAccepted} missing={tried && !accepted} />
        <button type="submit" className="btn btn-primary h-13 w-full rounded-2xl text-lg disabled:opacity-100" disabled={pending}>
          {pending ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-white/25 border-t-brand" />
              กำลังบันทึก…
            </>
          ) : (
            "ไปตั้งค่ากิจการ"
          )}
        </button>
      </form>
      <form action={leaveGoogle} className="mt-1 text-center">
        <button type="submit" className="min-h-11 px-3 text-[15px] font-semibold underline decoration-brand decoration-[3px] underline-offset-4">
          ใช้บัญชี Google อื่น
        </button>
      </form>
    </>
  );
}
