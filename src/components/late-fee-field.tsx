"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

/** auto = ตามที่ระบบคิด · edit = แก้ยอดเอง · none = ไม่คิด */
export type LateChoice = { mode: "auto" | "edit" | "none"; text: string };
export const LATE_AUTO: LateChoice = { mode: "auto", text: "" };

/** ยอดค่าปรับที่จะใช้จริง */
export const lateAmount = (c: LateChoice, auto: number) => (c.mode === "auto" ? auto : c.mode === "none" ? 0 : Number(c.text) || 0);

const MODES = [
  ["auto", "คิดตามนี้"],
  ["edit", "แก้ยอด"],
  ["none", "ไม่คิด"],
] as const;

/** ค่าปรับที่ระบบคิดให้ + เลือกคิดตามนั้น แก้ยอด หรือไม่คิด (ตอนรับของคืน และตอนรับเงินค่าเช่าที่จ่ายช้า) */
export function LateFeeField({
  title,
  how,
  auto,
  money,
  value,
  onChange,
  note,
}: {
  title: string;
  /** ระบบคิดมายังไง เช่น ช้า 2 วัน × 300 */
  how: ReactNode;
  auto: number;
  money: (v: number) => string;
  value: LateChoice;
  onChange: (c: LateChoice) => void;
  note?: ReactNode;
}) {
  const now = lateAmount(value, auto);
  return (
    <fieldset className="min-w-0 rounded-2xl border border-line p-3.5">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold whitespace-nowrap">{title}</span>
        <span className="tabular ml-auto text-lg font-bold whitespace-nowrap" aria-live="polite">
          {now !== auto && <s className="mr-1.5 text-sm font-normal text-muted">{money(auto)}</s>}
          {money(now)}
        </span>
      </div>
      <p className="text-[13px] text-muted">ระบบคิดให้: {how}</p>
      <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-line/60 p-1">
        {MODES.map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value.mode === mode}
            onClick={() => onChange({ mode, text: mode === "edit" ? value.text || String(auto) : value.text })}
            className={clsx("min-h-10 rounded-lg px-1 text-sm font-medium transition", value.mode === mode ? "bg-surface font-semibold shadow-sm" : "text-ink-2")}
          >
            {label}
          </button>
        ))}
      </div>
      {value.mode === "edit" && (
        <input
          inputMode="decimal"
          required
          autoFocus
          onFocus={(e) => e.target.select()}
          aria-label={`ยอด${title}ที่จะเก็บ`}
          className="input tabular mt-2.5 text-lg font-semibold"
          value={value.text}
          onChange={(e) => onChange({ mode: "edit", text: e.target.value.replace(/[^\d.]/g, "") })}
        />
      )}
      {note && <p className="mt-2 text-[13px] text-ink-2">{note}</p>}
    </fieldset>
  );
}
