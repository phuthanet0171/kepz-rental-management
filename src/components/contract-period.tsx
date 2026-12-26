"use client";

import { Field } from "@/components/ui";
import { DateInput } from "@/components/ui/date-input";
import { PickChips } from "@/components/ui/pick-chips";
import { endAfterMonths, shiftEnd, spanText } from "@/lib/date-span";
import { addDays, addMonths, thDate } from "@/lib/format";

const DURATIONS = [1, 3, 6, 12, 24];
const monthsLabel = (m: number) => (m % 12 ? `${m} เดือน` : `${m / 12} ปี`);

/** วันเริ่มและวันสิ้นสุดสัญญา: เลือกวันเองได้ทั้งสองช่อง ปุ่มลัดใต้ช่องช่วยเติมให้ */
export function ContractPeriod({
  start,
  end,
  onChange,
  today,
  startName,
  endName,
  summary = true,
}: {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  today: string;
  startName?: string;
  endName?: string;
  /** บรรทัดสรุประยะใต้ช่อง (ปิดเมื่อหน้านั้นบอกไว้ที่อื่นแล้ว) */
  summary?: boolean;
}) {
  const setStart = (s: string) => onChange(s, shiftEnd(start, end, s));
  const first = addMonths(`${today.slice(0, 8)}01`, 1);
  const span = spanText(start, end);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <Field label="วันเริ่มสัญญา" required>
          <DateInput name={startName} required className="input" aria-label="วันเริ่มสัญญา" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <PickChips
          label="ปุ่มลัดวันเริ่มสัญญา"
          options={[
            { key: "today", label: "วันนี้", iso: today },
            { key: "tomorrow", label: "พรุ่งนี้", iso: addDays(today, 1) },
            { key: "first", label: thDate(first).replace(/ \d{4}$/, ""), iso: first },
          ]
            .filter((o, i, all) => all.findIndex((x) => x.iso === o.iso) === i)
            .map((o) => ({ key: o.key, label: o.label, on: start === o.iso, pick: () => setStart(o.iso) }))}
        />
      </div>
      <div>
        <Field label="วันสิ้นสุดสัญญา" required>
          <DateInput
            name={endName}
            required
            min={start}
            className="input"
            aria-label="วันสิ้นสุดสัญญา"
            value={end}
            onChange={(e) => onChange(start, e.target.value)}
          />
        </Field>
        {start && (
          <PickChips
            label="ปุ่มลัดระยะสัญญา"
            options={DURATIONS.map((m) => {
              const iso = endAfterMonths(start, m);
              return { key: String(m), label: monthsLabel(m), on: end === iso, pick: () => onChange(start, iso) };
            })}
          />
        )}
      </div>
      {summary && span && (
        <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-sm sm:col-span-2" aria-live="polite">
          <span className="text-muted">ระยะสัญญา </span>
          <b>{span}</b>
          <span className="text-muted">
            {" "}
            · {thDate(start)} – {thDate(end)}
          </span>
        </p>
      )}
    </div>
  );
}
