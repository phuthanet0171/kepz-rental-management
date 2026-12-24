"use client";

import { ChevronRight, FilePen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui";
import { money } from "@/lib/format";
import { computeTax, VAT_RATE } from "@/lib/tax";
import type { Settings } from "@/lib/types";
import { saveAlerts, saveBusiness, saveContractSettings } from "./actions";
import { Choice, SettingsForm, StepRow, SwitchRow } from "./settings-form";
import { Panel } from "./settings-ui";

/** ข้อมูลกิจการ + ภาษี · bills = มีสัญญารายเดือน (VAT ใช้ในใบวางบิลเท่านั้น) */
export function BusinessForm({ s, bills }: { s: Settings; bills: boolean }) {
  const [taxId, setTaxId] = useState(s.tax_id ?? "");
  const [vat, setVat] = useState(s.vat_enabled);
  const [inclusive, setInclusive] = useState(s.vat_inclusive);
  const hasId = taxId.trim() !== "";
  const on = vat && hasId;
  const t = computeTax(1000, { vat: true, inclusive, wht: false });
  return (
    <SettingsForm action={saveBusiness}>
      <Panel>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="ชื่อกิจการ / บริษัท" required className="sm:col-span-2">
            <input name="business_name" required defaultValue={s.business_name} className="input" />
          </Field>
          <Field label="ที่อยู่" className="sm:col-span-2">
            <textarea name="business_address" rows={2} defaultValue={s.business_address ?? ""} className="input min-h-0" />
          </Field>
          <Field label="เบอร์โทร">
            <input name="business_phone" type="tel" defaultValue={s.business_phone ?? ""} className="input" />
          </Field>
          <Field label="อีเมล">
            <input
              name="business_email"
              type="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              defaultValue={s.business_email ?? ""}
              className="input"
            />
          </Field>
        </div>
      </Panel>

      <Panel title="ภาษี" note="ไม่ได้จดภาษีมูลค่าเพิ่ม (VAT) ข้ามส่วนนี้ได้">
        <Field label="เลขประจำตัวผู้เสียภาษี">
          <input
            name="tax_id"
            inputMode="numeric"
            maxLength={17}
            value={taxId}
            onChange={(e) => setTaxId(e.target.value)}
            placeholder="13 หลัก"
            className="input tabular sm:max-w-xs"
          />
        </Field>
        {bills && (
          <div className="mt-3 border-t border-line pt-2">
            <input type="hidden" name="vat_enabled" value={on ? "1" : "0"} />
            <input type="hidden" name="vat_inclusive" value={inclusive ? "1" : "0"} />
            <SwitchRow
              label={`ใส่ VAT ${VAT_RATE}% ในบิลให้เลย`}
              note={hasId ? "สัญญาที่มีบิลแล้ว ใช้ภาษีตามบิลก่อนหน้า" : "กรอกเลขผู้เสียภาษีก่อน จึงเปิดได้"}
              on={on}
              onChange={setVat}
              disabled={!hasId}
            />
            {on && (
              <div className="mt-2">
                <Choice
                  label="ค่าเช่ารวม VAT หรือยัง"
                  value={inclusive ? "in" : "out"}
                  onChange={(v) => setInclusive(v === "in")}
                  options={[
                    { value: "in", label: "ค่าเช่ารวม VAT แล้ว" },
                    { value: "out", label: "บวก VAT เพิ่ม" },
                  ]}
                />
                <p className="mt-2 text-[13px] text-ink-2">
                  ค่าเช่า 1,000 บาท ผู้เช่าจ่าย {money(t.total)} บาท (VAT {money(t.vat)})
                </p>
              </div>
            )}
          </div>
        )}
      </Panel>
    </SettingsForm>
  );
}

export function AlertsForm({ s }: { s: Settings }) {
  const [due, setDue] = useState(String(s.due_soon_days));
  const [exp, setExp] = useState(String(s.expiring_soon_days));
  return (
    <SettingsForm action={saveAlerts}>
      <Panel title="เตือนล่วงหน้ากี่วัน" note="ขึ้นที่รูปกระดิ่งและหน้าภาพรวม">
        <StepRow
          label="ก่อนถึงวันออกบิล"
          note={Number(due) > 0 && Number(due) < 28 ? `ออกบิลวันที่ 28 เริ่มเตือนวันที่ ${28 - Number(due)}` : due === "0" ? "เตือนในวันออกบิล" : undefined}
          name="due_soon_days"
          value={due}
          onChange={setDue}
          min={0}
          max={90}
        />
        <div className="border-t border-line">
          <StepRow
            label="ก่อนสัญญาหมด"
            note="มีเวลาคุยต่อสัญญา หรือหาผู้เช่าใหม่"
            name="expiring_soon_days"
            value={exp}
            onChange={setExp}
            min={1}
            max={180}
            step={5}
          />
        </div>
      </Panel>
    </SettingsForm>
  );
}

/** สัญญาเช่า: ผู้ให้เช่า เงินประกัน ค่าปรับ และทางไปแก้ข้อความในสัญญา · monthly = มีสัญญารายเดือน */
export function ContractSettingsForm({ s, monthly }: { s: Settings; monthly: boolean }) {
  const [deposit, setDeposit] = useState(String(s.deposit_months ?? 1));
  const [reclaim, setReclaim] = useState(String(s.reclaim_day));
  const [over, setOver] = useState(String(Number(s.overstay_fee_per_day)));
  return (
    <>
      <Link
        href="/settings/contract-template"
        className="card group mb-3 flex min-h-16 items-center gap-3 p-3.5 transition hover:border-ink/30 active:bg-canvas sm:px-5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
          <FilePen className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">ข้อความในสัญญา</span>
          <span className="block text-[13px] text-muted">เลือกข้อตกลง แก้ข้อความ และดูตัวอย่าง</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
      </Link>

      <SettingsForm action={saveContractSettings}>
        <Panel>
          <Field label="ชื่อผู้ให้เช่า" hint="ชื่อที่ลงนามในสัญญา">
            <input name="lessor_name" defaultValue={s.lessor_name ?? ""} placeholder="เช่น สมชาย ใจดี" className="input" />
          </Field>
        </Panel>
        {monthly && (
          <Panel title="สัญญารายเดือน" note="เติมลงในสัญญาใหม่ให้เอง สาขาที่ต่างไปตั้งได้ที่หน้าสาขา">
            <div className="divide-y divide-line">
              {s.deposit_months !== undefined && (
                <StepRow
                  label="เก็บเงินประกัน (เดือน)"
                  note={
                    Number(deposit) > 0 ? `ค่าเช่า 3,000 เก็บ ${money(3000 * Number(deposit))} บาท` : "ไม่เก็บเงินประกัน"
                  }
                  name="deposit_months"
                  value={deposit}
                  onChange={setDeposit}
                  min={0}
                  max={12}
                />
              )}
              <StepRow
                label="อยู่เกินสัญญา ปรับวันละ (บาท)"
                note="สัญญาหมดแล้วแต่ยังไม่ย้ายออก"
                name="overstay_fee_per_day"
                value={over}
                onChange={setOver}
                min={0}
                max={99999}
                step={50}
                decimal
              />
              <StepRow
                label="ค้างจ่ายถึงวันที่"
                note="เลยวันนี้แล้ว ให้คนอื่นเช่าแทนได้"
                name="reclaim_day"
                value={reclaim}
                onChange={setReclaim}
                min={1}
                max={31}
              />
            </div>
          </Panel>
        )}
      </SettingsForm>
    </>
  );
}
