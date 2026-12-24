import type { ReactNode } from "react";

const n = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number(v)));

/** อัตราต่อหน่วย + ขั้นต่ำต่อเดือน เฉพาะสาขา */
export function RateFields({
  icon,
  label,
  kind,
  s,
  placeholder,
}: {
  icon: ReactNode;
  label: string;
  kind: "water" | "electric";
  s: { water_rate?: number | null; water_min?: number | null; electric_rate?: number | null; electric_min?: number | null };
  placeholder?: string;
}) {
  const rate = kind === "water" ? s.water_rate : s.electric_rate;
  const min = kind === "water" ? s.water_min : s.electric_min;
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
        <span className="grid size-6 place-items-center rounded-md bg-ink text-brand">{icon}</span>
        {label}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-xs text-muted">บาท/หน่วย</span>
          <input
            name={`${kind}_rate`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            defaultValue={n(rate)}
            placeholder={placeholder ?? "ไม่คิด"}
            className="input tabular"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-muted">ขั้นต่ำ/เดือน</span>
          <input
            name={`${kind}_min`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            defaultValue={n(min)}
            placeholder={placeholder ?? "ไม่มี"}
            className="input tabular"
          />
        </label>
      </div>
    </div>
  );
}
