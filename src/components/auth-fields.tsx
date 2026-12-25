import clsx from "clsx";
import { Check, Eye, EyeOff } from "lucide-react";
import type { ReactNode } from "react";

/** ส่วนย่อยของช่องกรอกในหน้าบัญชี (สมัคร ลืมรหัสผ่าน ตั้งรหัสผ่านใหม่) · ช่องสูง 48px */

/** ไอคอนหน้าช่องกรอก */
export const FIELD_ICON = "pointer-events-none absolute top-[15px] left-3.5 size-[18px] text-muted";

/** ติ๊กถูกท้ายช่องที่กรอกเสร็จแล้ว */
export function FieldDone() {
  return (
    <span aria-hidden className="field-done pointer-events-none absolute top-3 right-3.5 grid size-6 place-items-center rounded-full bg-ok text-white">
      <Check className="size-3.5" strokeWidth={4} />
    </span>
  );
}

/** ปุ่มตาท้ายช่องรหัสผ่าน */
export function ShowPassword({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute top-1 right-1.5 grid size-10 place-items-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink"
      aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
      aria-pressed={show}
    >
      {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </button>
  );
}

/** เงื่อนไขรหัสผ่าน 1 ข้อ ติ๊กเขียวเมื่อครบ */
export function PasswordRule({ ok, bad = false, children }: { ok: boolean; bad?: boolean; children: ReactNode }) {
  return (
    <li className={clsx("flex items-center gap-1.5 transition-colors", ok ? "text-ok" : bad ? "text-bad" : "text-muted")}>
      <span className={clsx("grid size-4 place-items-center rounded-full border-2 transition", ok ? "border-ok bg-ok text-white" : "border-current")}>
        {ok && <Check className="size-2.5" strokeWidth={4} />}
      </span>
      {children}
    </li>
  );
}
