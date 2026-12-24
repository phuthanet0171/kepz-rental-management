"use client";

import clsx from "clsx";
import { Droplets, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { dueDateFor } from "@/lib/due-date";
import { thDate, todayTH } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { saveBilling } from "./actions";
import { SAVE_CLASS, SaveBar } from "./settings-ui";

const n = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number(v)));

/**
 * การออกบิล (ต้องรัน 0028): วันตัดรอบ กำหนดชำระ ค่าปรับจ่ายช้า และอัตราค่าน้ำค่าไฟ
 * ใช้ตอนออกบิลทุกห้อง และเติมลงในสัญญา
 */
export function BillingForm({ s }: { s: Settings }) {
  const saved = s.bill_cycle_day ?? null;
  const [cycle, setCycle] = useState(saved === null ? "" : String(saved));
  const [mode, setMode] = useState<"day" | "days">(s.payment_due_days !== null && s.payment_due_days !== undefined ? "days" : "day");
  const [day, setDay] = useState(String(s.rent_due_day ?? 5));
  const [days, setDays] = useState(String(s.payment_due_days ?? 5));

  // ตัวอย่างวันครบกำหนด: รอบบิลถัดไปเริ่มวันตัดรอบ (หรือวันที่ 1 ถ้าตัดรอบตามวันเริ่มสัญญา)
  const today = todayTH();
  const startDay = Number(cycle || 1);
  const [y, m] = today.split("-").map(Number);
  const nextStart = (() => {
    const mm = Number(today.slice(8, 10)) < startDay ? m : m + 1;
    const yy = mm > 12 ? y + 1 : y;
    return `${yy}-${String(((mm - 1) % 12) + 1).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`;
  })();
  const rule =
    mode === "days"
      ? Number.isInteger(Number(days)) && days !== ""
        ? ({ kind: "days", days: Number(days) } as const)
        : null
      : Number.isInteger(Number(day)) && Number(day) >= 1 && Number(day) <= 31
        ? ({ kind: "day", day: Number(day) } as const)
        : null;
  const sampleDue = rule ? dueDateFor(rule, nextStart, nextStart) : null;

  return (
    <ActionForm action={saveBilling} resetOnSuccess={false}>
      <Field
        label="ออกบิลวันไหน"
        help="เลือกวันเดียวกันทุกห้อง จะออกบิลพร้อมกันได้ทีเดียว · เดือนแรกที่ไม่เต็มเดือน Kepz คิดค่าเช่าตามจำนวนวันให้"
        example="เลือกวันที่ 1 คนที่เข้าวันที่ 20 เดือนแรกจ่ายแค่ 20–31 แล้วเดือนต่อไปออกบิลวันที่ 1 พร้อมห้องอื่น"
      >
        <select name="bill_cycle_day" value={cycle} onChange={(e) => setCycle(e.target.value)} className="input sm:max-w-xs">
          <option value="">ทุกเดือน ตรงกับวันที่เริ่มเช่าของแต่ละคน</option>
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              ทุกวันที่ {d}
            </option>
          ))}
        </select>
      </Field>
      {cycle !== (saved === null ? "" : String(saved)) && (
        <label className="-mt-1 flex items-start gap-3 rounded-xl border border-line bg-canvas/60 p-3">
          <input type="checkbox" name="apply_existing" className="mt-0.5 size-5 shrink-0 accent-ink" />
          <span>
            <span className="block text-sm font-medium">เปลี่ยนสัญญาที่เช่าอยู่ตอนนี้ด้วย</span>
            <span className="block text-xs text-muted">
              {cycle
                ? `บิลถัดไปของแต่ละห้องคิดค่าเช่าตามจำนวนวันจนถึงก่อนวันที่ ${cycle} แล้วเริ่มรอบเต็มเดือน`
                : "กลับไปออกบิลทุกเดือน ตรงกับวันที่เริ่มเช่าของแต่ละคน"}
              {" · "}ไม่เลือก = ใช้กับสัญญาใหม่เท่านั้น
            </span>
          </span>
        </label>
      )}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">กำหนดชำระ</legend>
        <input type="hidden" name="due_mode" value={mode} />
        <div className="grid grid-cols-2 gap-2 sm:max-w-md" role="radiogroup" aria-label="กำหนดชำระ">
          {(
            [
              ["day", "ภายในวันที่ … ของเดือน"],
              ["days", "ภายใน … วันหลังออกบิล"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={mode === k}
              onClick={() => setMode(k)}
              className={clsx(
                "min-h-11 rounded-xl border px-3 py-2 text-sm font-medium transition",
                mode === k ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink/40",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm">
          {mode === "day" ? (
            <>
              ชำระภายในวันที่
              <input
                name="rent_due_day"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="input tabular w-20 text-center"
                aria-label="ชำระภายในวันที่"
              />
              ของเดือน
            </>
          ) : (
            <>
              ชำระภายใน
              <input
                name="payment_due_days"
                type="number"
                inputMode="numeric"
                min={0}
                max={60}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="input tabular w-20 text-center"
                aria-label="ชำระภายในกี่วัน"
              />
              วัน นับจากวันออกบิล
            </>
          )}
        </div>
        {sampleDue && (
          <p className="mt-1.5 text-xs text-muted">
            ตัวอย่าง: รอบบิลเริ่ม {thDate(nextStart)} → ครบกำหนดชำระ {thDate(sampleDue)}
          </p>
        )}
      </fieldset>

      <Field
        label="ค่าปรับชำระล่าช้า (บาท/วัน)"
        hint="ไม่คิดใส่ 0"
        help="เลยกำหนดแล้วยังไม่จ่าย Kepz ใส่ค่าปรับในบิลเดือนถัดไปให้ (ลบออกได้ก่อนออกบิล)"
        example="วันละ 50 บาท จ่ายช้า 3 วัน = บิลเดือนหน้ามีค่าปรับ 150 บาท"
      >
        <input
          name="late_fee_per_day"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          required
          defaultValue={n(s.late_fee_per_day)}
          className="input tabular sm:max-w-xs"
        />
      </Field>

      <div className="overflow-hidden rounded-xl border border-line">
        <div className="border-b border-line bg-canvas/60 px-4 py-2.5">
          <div className="text-sm font-semibold">ค่าน้ำ ค่าไฟ</div>
          <div className="text-xs text-muted">
            คิดจากเลขมิเตอร์ที่จดในเมนู การเงิน → ถึงเวลาออกบิล → จดมิเตอร์ · เว้นว่าง = ไม่คิด · สาขาที่ราคาต่างกัน ตั้งได้ที่หน้าสาขา → แก้ไข
          </div>
        </div>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <RateFields icon={<Droplets className="size-4" />} label="ค่าน้ำ" kind="water" s={s} />
          <RateFields icon={<Zap className="size-4" />} label="ค่าไฟ" kind="electric" s={s} />
        </div>
      </div>

      <SaveBar>
        <SubmitButton className={SAVE_CLASS}>บันทึกการออกบิล</SubmitButton>
      </SaveBar>
    </ActionForm>
  );
}

/** อัตราต่อหน่วย + ขั้นต่ำต่อเดือน (ใช้ในตั้งค่ากลาง และค่าเฉพาะสาขา) */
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
