"use client";

import { Droplets, Zap } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { money } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { saveUtilities } from "./actions";
import { SettingsForm, SwitchRow } from "./settings-form";
import { Panel } from "./settings-ui";

const n = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number(v)));

/** ค่าน้ำ ค่าไฟ (ต้องรัน 0028): บาทต่อหน่วย + ขั้นต่ำต่อเดือน · ปิด = ไม่คิด */
export function UtilitiesForm({ s }: { s: Settings }) {
  return (
    <SettingsForm action={saveUtilities}>
      <Utility kind="water" label="คิดค่าน้ำ" color="bg-sky-100 text-sky-700" icon={<Droplets className="size-[18px]" />} rate={s.water_rate} min={s.water_min} />
      <Utility kind="electric" label="คิดค่าไฟ" color="bg-amber-100 text-amber-700" icon={<Zap className="size-[18px]" />} rate={s.electric_rate} min={s.electric_min} />
      <p className="px-1 text-[13px] leading-relaxed text-muted">
        จดเลขมิเตอร์ที่{" "}
        <Link href="/invoices/meters" className="font-semibold text-ink underline underline-offset-2">
          หน้าจดมิเตอร์
        </Link>{" "}
        แล้วยอดเข้าบิลให้เอง · สาขาที่ราคาต่างกัน ตั้งได้ที่หน้าสาขา → แก้ไข
      </p>
    </SettingsForm>
  );
}

function Utility({
  kind,
  label,
  icon,
  color,
  rate,
  min,
}: {
  kind: "water" | "electric";
  label: string;
  icon: ReactNode;
  color: string;
  rate: number | null | undefined;
  min: number | null | undefined;
}) {
  const [on, setOn] = useState(rate !== null && rate !== undefined);
  const [r, setR] = useState(n(rate));
  const [m, setM] = useState(n(min));
  const used = 10;
  const sum = Math.max(used * (Number(r) || 0), Number(m) || 0);
  const what = kind === "water" ? "ค่าน้ำ" : "ค่าไฟ";
  return (
    <Panel>
      <SwitchRow
        label={label}
        note={on ? undefined : "ตอนนี้ไม่คิด"}
        on={on}
        onChange={setOn}
        icon={<span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${color}`}>{icon}</span>}
      />
      {on ? (
        <>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">บาทต่อหน่วย</span>
              <input
                name={`${kind}_rate`}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                required
                value={r}
                onChange={(e) => setR(e.target.value)}
                className="input tabular"
              />
            </label>
            <label className="block">
              <span className="label">ขั้นต่ำต่อเดือน</span>
              <input
                name={`${kind}_min`}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={m}
                onChange={(e) => setM(e.target.value)}
                placeholder="ไม่มี"
                className="input tabular"
              />
            </label>
          </div>
          {r !== "" && (
            <p className="mt-2 text-[13px] text-ink-2">
              ใช้ {used} หน่วย = {what} {money(sum)} บาท
            </p>
          )}
        </>
      ) : (
        <>
          <input type="hidden" name={`${kind}_rate`} value="" />
          <input type="hidden" name={`${kind}_min`} value="" />
        </>
      )}
    </Panel>
  );
}
