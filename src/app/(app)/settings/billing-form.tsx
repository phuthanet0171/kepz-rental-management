"use client";

import clsx from "clsx";
import { useState } from "react";
import { billCalendar } from "@/lib/bill-calendar";
import type { DueRule } from "@/lib/due-date";
import { money, thDate, todayTH } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { saveBilling } from "./actions";
import { Choice, SettingsForm, StepRow } from "./settings-form";
import { Panel } from "./settings-ui";

const inRange = (v: string, min: number, max: number) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;

/**
 * การออกบิล (ต้องรัน 0028): วันออกบิล กำหนดจ่าย ค่าปรับจ่ายช้า · ใช้ตอนออกบิลทุกห้อง และเติมลงในสัญญา
 * ค่าน้ำค่าไฟอยู่ในหัวข้อของตัวเอง (utilities-form.tsx)
 */
export function BillingForm({ s }: { s: Settings }) {
  const [saved, setSaved] = useState(s.bill_cycle_day ?? null);
  const [same, setSame] = useState<"all" | "each">(saved === null ? "each" : "all");
  const [cycle, setCycle] = useState(String(saved ?? 1));
  const [mode, setMode] = useState<"day" | "days">(s.payment_due_days !== null && s.payment_due_days !== undefined ? "days" : "day");
  const [day, setDay] = useState(String(s.rent_due_day ?? 5));
  const [days, setDays] = useState(String(s.payment_due_days ?? 5));
  const [fee, setFee] = useState(String(Number(s.late_fee_per_day)));

  const cycleNow = same === "all" ? cycle : "";
  const changed = cycleNow !== (saved === null ? "" : String(saved));

  return (
    <SettingsForm action={saveBilling} onSaved={() => setSaved(cycleNow === "" ? null : Number(cycleNow))}>
      <Panel title="ออกบิลวันไหน">
        <Choice
          label="ออกบิลวันไหน"
          value={same}
          onChange={setSame}
          options={[
            { value: "all", label: "วันเดียวกันทุกห้อง" },
            { value: "each", label: "ตามวันเริ่มเช่า" },
          ]}
        />
        {same === "all" ? (
          <div className="mt-2">
            <StepRow label="ออกบิลทุกวันที่" name="bill_cycle_day" value={cycle} onChange={setCycle} min={1} max={28} />
          </div>
        ) : (
          <>
            <input type="hidden" name="bill_cycle_day" value="" />
            <p className="mt-2.5 text-sm text-ink-2">เริ่มเช่าวันที่ 20 ออกบิลทุกวันที่ 20 ของเดือน</p>
          </>
        )}
        {changed && (
          <label className="mt-2 flex items-start gap-3 rounded-xl border border-line bg-canvas/60 p-3">
            <input type="checkbox" name="apply_existing" className="mt-0.5 size-5 shrink-0 accent-ink" />
            <span>
              <span className="block text-sm font-medium">เปลี่ยนสัญญาที่เช่าอยู่ตอนนี้ด้วย</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted">
                {same === "all"
                  ? `บิลถัดไปคิดค่าเช่าตามจำนวนวันจนถึงก่อนวันที่ ${cycle} แล้วเริ่มรอบเต็มเดือน`
                  : "กลับไปออกบิลตามวันที่เริ่มเช่าของแต่ละคน"}
                {" · "}ไม่เลือก = ใช้กับสัญญาใหม่เท่านั้น
              </span>
            </span>
          </label>
        )}
      </Panel>

      <Panel title="ให้จ่ายภายในเมื่อไหร่">
        <input type="hidden" name="due_mode" value={mode} />
        <Choice
          label="ให้จ่ายภายในเมื่อไหร่"
          value={mode}
          onChange={setMode}
          options={[
            { value: "day", label: "วันที่ของเดือน" },
            { value: "days", label: "นับจากวันออกบิล" },
          ]}
        />
        <div className="mt-2">
          {mode === "day" ? (
            <StepRow label="จ่ายภายในวันที่" name="rent_due_day" value={day} onChange={setDay} min={1} max={31} />
          ) : (
            <StepRow label="จ่ายภายในกี่วัน" name="payment_due_days" value={days} onChange={setDays} min={0} max={60} />
          )}
          <div className="border-t border-line">
            <StepRow
              label="จ่ายช้าปรับวันละ (บาท)"
              note={Number(fee) > 0 ? `ช้า 3 วัน = ${money(Number(fee) * 3)} บาท` : "0 = ไม่คิดค่าปรับ"}
              name="late_fee_per_day"
              value={fee}
              onChange={setFee}
              min={0}
              max={99999}
              step={10}
              decimal
            />
          </div>
        </div>
      </Panel>

      <BillPreview
        billDay={same === "each" ? 1 : inRange(cycle, 1, 28) ? Number(cycle) : null}
        each={same === "each"}
        rule={
          mode === "days"
            ? inRange(days, 0, 60)
              ? { kind: "days", days: Number(days) }
              : null
            : inRange(day, 1, 31)
              ? { kind: "day", day: Number(day) }
              : null
        }
        fee={Number(fee) || 0}
      />
    </SettingsForm>
  );
}

/** 1 รอบบิลเป็นปฏิทิน: เหลือง = ออกบิล · ดำ = วันสุดท้ายที่ต้องจ่าย · แดง = เริ่มปรับ */
function BillPreview({ billDay, each, rule, fee }: { billDay: number | null; each: boolean; rule: DueRule; fee: number }) {
  if (billDay === null || !rule) return null;
  const c = billCalendar(billDay, rule, todayTH());
  const sameDay = c.due === c.start;
  const dot = "size-3.5 shrink-0 rounded-[5px]";
  return (
    <Panel title="รอบบิลถัดไปจะเป็นแบบนี้" note={each ? "ตัวอย่างคนที่เริ่มเช่าวันที่ 1" : undefined}>
      <div className="grid grid-cols-7 gap-1" aria-hidden>
        {c.days.map((d) => (
          <span
            key={d.date}
            className={clsx(
              "tabular grid h-8 place-items-center rounded-lg text-[13px]",
              d.kind === "bill" && "bg-brand font-bold",
              d.kind === "due" && "bg-ink font-bold text-white",
              d.kind === "wait" && "bg-brand-soft",
              d.kind === "late" && (fee > 0 ? "bg-bad-soft text-bad" : "bg-canvas text-muted"),
            )}
          >
            {Number(d.date.slice(8))}
          </span>
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm" aria-live="polite">
        {!sameDay && (
          <li className="flex items-center gap-2">
            <i className={clsx(dot, "bg-brand")} /> {thDate(c.start)} ออกบิล
          </li>
        )}
        <li className="flex items-center gap-2">
          <i className={clsx(dot, "bg-ink")} /> {thDate(c.due)} {sameDay ? "ออกบิล และต้องจ่ายในวันเดียวกัน" : "วันสุดท้ายที่ต้องจ่าย"}
        </li>
        <li className="flex items-center gap-2">
          <i className={clsx(dot, fee > 0 ? "bg-bad-soft ring-1 ring-bad/30" : "bg-canvas ring-1 ring-line")} />
          {fee > 0 ? `หลังจากนั้นปรับวันละ ${money(fee)} บาท` : "จ่ายช้าไม่คิดค่าปรับ"}
        </li>
      </ul>
    </Panel>
  );
}
