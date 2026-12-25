"use client";

import clsx from "clsx";
import { useActionState } from "react";
import { Alert } from "@/components/ui";
import { safeAction } from "@/lib/client-errors";
import { startGoogle } from "./actions";

const safeStart = safeAction(startGoogle, "เปิดหน้า Google ไม่สำเร็จ");

/** "หรือ" + ปุ่มเข้าด้วย Google (หน้าเข้าใช้งานและหน้าเข้าสู่ระบบ) · next = หน้าที่จะไปต่อหลังเข้าสำเร็จ */
export function GoogleButton({ next, className }: { next?: string; className?: string }) {
  const [state, action, pending] = useActionState(safeStart, null);
  return (
    <form action={action} className={clsx("grid w-full gap-2.5 sm:gap-3", className)}>
      {next && <input type="hidden" name="next" value={next} />}
      <div aria-hidden className="flex items-center gap-3 py-0.5 text-xs font-medium text-muted">
        <span className="h-px flex-1 bg-line" />
        <span>หรือ</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      {state?.error && <Alert tone="bad">{state.error}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className="flex min-h-13 w-full items-center justify-center gap-2.5 rounded-full bg-white px-5 text-[16px] font-semibold whitespace-nowrap text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-[#dadce0] transition hover:bg-[#f8f9fa] hover:ring-[#c6c9ce] active:scale-[0.98] sm:min-h-14"
      >
        {pending ? <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-ink/20 border-t-ink" /> : <GoogleMark className="size-5 shrink-0" />}
        <span>{pending ? "กำลังเปิด Google…" : "ดำเนินการต่อด้วย Google"}</span>
      </button>
    </form>
  );
}

/** ไอคอนตัว G 4 สีมาตรฐานของ Google */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}
