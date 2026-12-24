"use client";

import clsx from "clsx";

export type PickOption = { key: string; label: string; on: boolean; pick: () => void };

/** ปุ่มลัดใต้ช่อง (เช่น วันนี้ · 1 ปี · +7 วัน): กดแล้วเติมค่าในช่องให้ ช่องยังแก้เองได้เสมอ */
export function PickChips({ label, options, className }: { label: string; options: PickOption[]; className?: string }) {
  return (
    <div role="group" aria-label={label} className={clsx("mt-2 flex flex-wrap gap-1.5", className)}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.on}
          onClick={o.pick}
          className={clsx(
            "h-10 rounded-full border-2 px-2.5 text-[13px] font-semibold pointer-fine:h-9 pointer-fine:px-3 whitespace-nowrap transition",
            o.on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
