"use client";

import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/types";

/** ค่าทุกช่องในฟอร์มตอนนี้ (ช่อง *_changed เป็นแค่ตัวบอกเซิร์ฟเวอร์ ไม่นับ) */
function snapshot(form: HTMLFormElement): string {
  return JSON.stringify([...new FormData(form)].filter(([k, v]) => typeof v === "string" && !k.endsWith("_changed")));
}

/**
 * ฟอร์มตั้งค่า: แถบ "บันทึก" ลอยล่างจอเมื่อมีค่าที่แก้แล้วเท่านั้น (แก้กลับเป็นค่าเดิม = แถบหาย)
 * บันทึกสำเร็จแจ้งด้วยข้อความเด้ง
 */
export function SettingsForm({
  action,
  children,
  onSaved,
  busy,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: ReactNode;
  onSaved?: () => void;
  /** กำลังเตรียมข้อมูล (เช่น ย่อรูป) ยังกดบันทึกไม่ได้ */
  busy?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const base = useRef<string | null>(null);
  const sent = useRef<string | null>(null);
  const settling = useRef(false);
  const [dirty, setDirty] = useState(false);

  const check = useCallback(() => {
    const form = box.current?.closest("form");
    if (!form || settling.current) return;
    const now = snapshot(form);
    base.current ??= now;
    setDirty(now !== base.current);
  }, []);

  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    check();
    const later = () => setTimeout(check, 0);
    const submit = () => (sent.current = snapshot(form));
    // ปุ่ม +/− และปุ่มเลือก เปลี่ยนค่าผ่าน React (ไม่มี event input) จึงเช็กหลังแตะ และเมื่อค่าในช่องซ่อนเปลี่ยน
    const seen = new MutationObserver(check);
    seen.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ["value"] });
    form.addEventListener("input", later);
    form.addEventListener("change", later);
    form.addEventListener("click", later);
    form.addEventListener("submit", submit, true);
    return () => {
      seen.disconnect();
      form.removeEventListener("input", later);
      form.removeEventListener("change", later);
      form.removeEventListener("click", later);
      form.removeEventListener("submit", submit, true);
    };
  }, [check]);

  // แก้ค้างไว้แล้วกดไปหน้าอื่น: ถามก่อน จะได้ไม่หาย
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute("target") === "_blank") return;
      if (window.confirm("ยังไม่ได้บันทึกที่แก้ไว้ ออกจากหน้านี้เลยไหม")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const close = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("click", leave, true);
    window.addEventListener("beforeunload", close);
    return () => {
      document.removeEventListener("click", leave, true);
      window.removeEventListener("beforeunload", close);
    };
  }, [dirty]);

  function saved(state: NonNullable<ActionState>) {
    toast(state.message ?? "บันทึกแล้ว");
    onSaved?.();
    const form = box.current?.closest("form");
    if (!form) return;
    // แก้ต่อระหว่างรอบันทึก = ยังมีของที่ไม่ได้บันทึก
    if (snapshot(form) !== sent.current) {
      base.current = sent.current;
      return check();
    }
    // รอให้ช่องที่ส่งเฉพาะตอนเปลี่ยน (รูป) ถูกถอดออกก่อน แล้วค่อยจำค่าชุดใหม่
    settling.current = true;
    setDirty(false);
    setTimeout(() => {
      settling.current = false;
      base.current = null;
      check();
    }, 60);
  }

  return (
    <ActionForm action={action} resetOnSuccess={false} quiet onSuccess={saved} className="space-y-3">
      <div ref={box} className="space-y-3">
        {children}
      </div>
      {dirty && (
        <div className="sticky bottom-[calc(3.875rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-2.5 sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-card lg:border lg:px-4 lg:shadow-lg">
          <span className="text-[13px] text-ink-2">แก้แล้ว ยังไม่ได้บันทึก</span>
          <SubmitButton disabled={busy} className="btn btn-brand min-w-28 px-6 text-[15px]">
            บันทึก
          </SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}

/** แถวตัวเลข: ชื่อซ้าย ปุ่ม − ตัวเลข + ขวา (พิมพ์เลขเองได้) */
export function StepRow({
  label,
  note,
  name,
  value,
  onChange,
  min,
  max,
  step = 1,
  decimal,
}: {
  label: string;
  note?: ReactNode;
  name: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  /** + และ − ครั้งละเท่านี้ */
  step?: number;
  /** ใส่ทศนิยมได้ (จำนวนเงิน) */
  decimal?: boolean;
}) {
  const id = `s-${name}`;
  const now = Number(value);
  const move = (d: number) => onChange(String(Math.min(max, Math.max(min, Math.round((now + d) * 100) / 100))));
  const btn = "grid size-11 shrink-0 place-items-center rounded-xl text-ink transition active:bg-canvas disabled:text-ink/25";
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[15px] leading-snug font-medium">
          {label}
        </label>
        {note && <p className="mt-0.5 text-[13px] leading-snug text-muted">{note}</p>}
      </div>
      <div className="flex shrink-0 items-center rounded-xl border border-line bg-surface focus-within:border-ink focus-within:ring-2 focus-within:ring-brand/60">
        <button type="button" className={btn} onClick={() => move(-step)} disabled={value !== "" && now <= min} aria-label={`ลด${label}`}>
          <Minus className="size-4" />
        </button>
        <input
          id={id}
          name={name}
          type="number"
          inputMode={decimal ? "decimal" : "numeric"}
          min={min}
          max={max}
          step={decimal ? "0.01" : 1}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="tabular h-11 w-14 [appearance:textfield] bg-transparent text-center text-[17px] font-bold outline-none aria-invalid:text-bad [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button type="button" className={btn} onClick={() => move(step)} disabled={now >= max} aria-label={`เพิ่ม${label}`}>
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** เลือก 1 จาก 2–3 แบบ */
export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-canvas p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "min-h-11 rounded-[10px] px-2 py-1 text-sm leading-tight font-semibold transition",
            value === o.value ? "bg-ink text-white" : "text-ink-2 hover:bg-surface",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** สวิตช์เปิด/ปิด ทั้งแถวกดได้ */
export function SwitchRow({
  label,
  note,
  on,
  onChange,
  disabled,
  icon,
}: {
  label: string;
  note?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-12 w-full items-center justify-between gap-3 text-left disabled:opacity-55"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {icon}
        <span className="min-w-0">
          <span className="block text-[15px] leading-snug font-medium">{label}</span>
          {note && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{note}</span>}
        </span>
      </span>
      <span className={clsx("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-ink" : "bg-ink/25")}>
        <span
          className={clsx(
            "absolute top-1 left-1 size-5 rounded-full transition-transform",
            on ? "translate-x-5 bg-brand" : "bg-white",
          )}
        />
      </span>
    </button>
  );
}
