"use client";

import clsx from "clsx";
import { useRef, useState } from "react";
import { baht } from "@/lib/format";

export type PickerUnit = { id: string; code: string; unit_type_name: string; effective_price: number };

/** เลือกที่ว่างจากปุ่ม (แยกตามประเภท) แทนรายการเลือกยาวๆ · เลือกแล้วย่อเหลือการ์ดเดียว กด "เปลี่ยน" เพื่อเลือกใหม่ */
export function UnitPicker({
  units,
  value,
  onChange,
  name,
  inline = false,
}: {
  units: PickerUnit[];
  value: string;
  onChange: (id: string) => void;
  name?: string;
  /** แสดงรายการไว้ตลอด ชิ้นที่เลือกมีกรอบเข้ม (ใช้ในบรรทัดที่พับได้ ซึ่งบอกชิ้นที่เลือกอยู่แล้ว) */
  inline?: boolean;
}) {
  const [type, setType] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const chosen = units.find((u) => u.id === value);
  const types = [...new Set(units.map((u) => u.unit_type_name))];
  const active = types.includes(type) ? type : "";
  const shown = active ? units.filter((u) => u.unit_type_name === active) : units;

  return (
    <div ref={boxRef} className="relative">
      <span className="label">
        เลือกที่ว่าง<span className="ml-0.5 text-bad">*</span>
      </span>
      {chosen && !inline ? (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-brand-soft px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg leading-tight font-bold">{chosen.code}</div>
            <div className="text-sm text-ink-2">
              {chosen.unit_type_name} · {baht(chosen.effective_price)}/เดือน
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange("")}>
            เปลี่ยน
          </button>
        </div>
      ) : units.length === 0 ? (
        <p className="rounded-xl bg-canvas px-3.5 py-3 text-sm text-muted">สาขานี้ไม่มีที่ว่าง</p>
      ) : (
        <>
          {types.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-2.5 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="ประเภท">
              {["", ...types].map((t) => (
                <button
                  key={t || "all"}
                  type="button"
                  aria-pressed={active === t}
                  onClick={() => setType(t)}
                  className={clsx(
                    "h-10 shrink-0 rounded-full border-2 px-3.5 text-sm font-semibold transition",
                    active === t ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                  )}
                >
                  {t || "ทั้งหมด"} <span className="font-normal opacity-70">{t ? units.filter((u) => u.unit_type_name === t).length : units.length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-3">
            {shown.map((u) => (
              <button
                key={u.id}
                type="button"
                aria-pressed={u.id === value}
                onClick={() => onChange(u.id)}
                className={clsx(
                  "min-w-0 rounded-2xl border-2 px-3 py-2.5 text-left transition",
                  u.id === value ? "border-ink bg-brand-soft" : "border-line bg-surface hover:border-ink/30",
                )}
              >
                <span className="block truncate font-semibold">{u.code}</span>
                {!active && types.length > 1 && <span className="block truncate text-xs text-muted">{u.unit_type_name}</span>}
                <span className="block text-xs">{baht(u.effective_price)}/เดือน</span>
              </button>
            ))}
          </div>
        </>
      )}
      {/* ช่องจริงของฟอร์ม (ซ่อน): ตรวจว่าเลือกแล้ว และส่งค่าไปกับฟอร์ม */}
      <input
        name={name}
        value={chosen?.id ?? ""}
        required
        onChange={() => {}}
        onFocus={() => boxRef.current?.querySelector("button")?.focus()}
        tabIndex={-1}
        aria-label="เลือกที่ว่าง"
        className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
      />
    </div>
  );
}
