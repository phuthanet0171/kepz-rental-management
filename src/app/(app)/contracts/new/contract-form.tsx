"use client";

import clsx from "clsx";
import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TaxPicker } from "@/components/tax-picker";
import { Alert, Card, CardHeader, Field, FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { purposeFieldOf, type Category } from "@/lib/categories";
import { rentLine } from "@/lib/due-date";
import { ContractPeriod } from "@/components/contract-period";
import { PickChips } from "@/components/ui/pick-chips";
import { UnitPicker } from "@/components/unit-picker";
import { endAfterMonths } from "@/lib/date-span";
import { addDays, addMonths, baht, BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS, money, thDate } from "@/lib/format";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import type { BillingCycle } from "@/lib/types";
import { createContract } from "../actions";
import { DateInput } from "@/components/ui/date-input";
import { RentalDocField } from "@/components/rental-doc-field";
import { TenantPicker } from "@/components/tenant-picker";
import { docFor, type DocKind, type TenantDocs } from "@/lib/rental-docs";

export type UnitOption = {
  id: string;
  code: string;
  branch_id: string;
  branch_name: string;
  unit_type_name: string;
  kind: "storage" | "parking";
  effective_price: number;
  category?: Category;
};
export type TenantOption = { id: string; full_name: string; phone: string; docs: TenantDocs };

/** ค่าที่กรอกไว้ก่อนไปเพิ่มผู้เช่าใหม่ (กลับมาแล้วไม่ต้องกรอกซ้ำ) */
export type ContractDraft = { start?: string; end?: string; rent?: string; deposit?: string; cycle?: BillingCycle; cut?: string; due?: string };

export function ContractForm({
  units,
  tenants,
  branches,
  defaultUnitId,
  defaultTenantId,
  today,
  depositMonths = 0,
  cycleDay,
  hasTaxId = false,
  vatInclusive = true,
  draft = {},
  owner,
  ready,
}: {
  units: UnitOption[];
  tenants: TenantOption[];
  branches: { id: string; name: string }[];
  defaultUnitId: string | null;
  defaultTenantId: string | null;
  today: string;
  /** เงินประกันตั้งต้น = ค่าเช่า × จำนวนเดือนนี้ (จากตั้งค่า) */
  depositMonths?: number;
  /** ตัดรอบบิลทุกวันที่ (ตั้งค่า) · null = ตามวันเริ่มสัญญา · undefined = ยังไม่ได้รัน 0028 */
  cycleDay?: number | null;
  /** กิจการกรอกเลขผู้เสียภาษีแล้ว (ไม่มี = เตือนเมื่อเลือก VAT) */
  hasTaxId?: boolean;
  /** ค่าตั้งต้น "ราคารวม VAT แล้ว" จากตั้งค่า */
  vatInclusive?: boolean;
  draft?: ContractDraft;
  owner: boolean;
  /** รัน SQL ของบัตรแต่ละชนิดแล้วหรือยัง */
  ready: Record<DocKind, boolean>;
}) {
  const defaultUnit = units.find((u) => u.id === defaultUnitId);
  const [branchId, setBranchId] = useState(defaultUnit?.branch_id ?? branches[0]?.id ?? "");
  const [unitId, setUnitId] = useState(defaultUnit?.id ?? "");
  const [tenantId, setTenantId] = useState(defaultTenantId ?? "");
  const [start, setStart] = useState(draft.start ?? today);
  const [end, setEnd] = useState(draft.end ?? endAfterMonths(draft.start ?? today, 12));
  const [cycle, setCycle] = useState<BillingCycle>(draft.cycle ?? "monthly");
  const [cutDay, setCutDay] = useState(draft.cut ?? (cycleDay ? String(cycleDay) : ""));
  const [rent, setRent] = useState(draft.rent ?? (defaultUnit ? String(defaultUnit.effective_price) : ""));
  const depositFor = (price: number) => (depositMonths > 0 && price > 0 ? String(price * depositMonths) : "");
  const [deposit, setDeposit] = useState(draft.deposit ?? (defaultUnit ? depositFor(defaultUnit.effective_price) : ""));
  // แก้เงินประกันเองแล้ว = ไม่คำนวณทับ
  const [depositTouched, setDepositTouched] = useState(draft.deposit !== undefined);
  // ครบกำหนดบิลแรก: ตั้งต้น = วันทำสัญญา หรือวันเริ่มสัญญาถ้าเริ่มทีหลัง · แก้เองแล้วไม่เปลี่ยนตามวันเริ่ม
  const [dueEdit, setDueEdit] = useState<string | null>(draft.due ?? null);
  const firstDue = dueEdit ?? (start > today ? start : today);

  const branchUnits = units.filter((u) => u.branch_id === branchId);
  const unit = units.find((u) => u.id === unitId);
  const tenant = tenants.find((t) => t.id === tenantId);
  // เช่าสิ่งของรายเดือน: รถ = ใบขับขี่ · ของอื่น = บัตรประชาชน · สถานที่ = ไม่แนบในสัญญา
  const doc = unit ? docFor(unit.category, unit.unit_type_name) : null;


  const rentNum = Number(rent) || 0;
  // ตัดรอบวันเดียวกันทุกห้อง: รอบแรก = วันเริ่มสัญญา ถึงก่อนวันตัดรอบถัดไป (คิดค่าเช่าตามจำนวนวัน)
  const aligned = cycle === "monthly" && cutDay ? Number(cutDay) : null;
  const nextCut = (() => {
    if (!aligned || !start) return "";
    const sameMonth = `${start.slice(0, 8)}${String(aligned).padStart(2, "0")}`;
    return sameMonth > start ? sameMonth : addMonths(sameMonth, 1);
  })();
  const firstPeriodEnd = !start ? "" : aligned ? addDays(nextCut, -1) : addDays(addMonths(start, BILLING_CYCLE_MONTHS[cycle]), -1);
  const firstBillEnd = end && firstPeriodEnd > end ? end : firstPeriodEnd;
  const firstLine =
    start && firstBillEnd && rentNum > 0
      ? rentLine({
          unit_code: unit?.code ?? "",
          period_start: start,
          period_end: firstBillEnd,
          months: BILLING_CYCLE_MONTHS[cycle],
          is_partial: Boolean(aligned) && (start.slice(8, 10) !== String(aligned).padStart(2, "0") || firstBillEnd !== firstPeriodEnd),
          billing_cycle: cycle,
          monthly_rent: rentNum,
          cycle_day: aligned,
          start_date: start,
        })
      : null;
  const firstRent = firstLine?.amount ?? rentNum * BILLING_CYCLE_MONTHS[cycle];
  // ภาษีของสัญญา: ใส่ในบิลแรก แล้วบิลถัดๆ ไป (รวมออกบิลทั้งเดือน) ใช้ตามใบก่อนหน้าเอง
  const [tax, setTax] = useState<TaxChoice>({ vat: false, inclusive: vatInclusive, wht: false });
  const firstTax = computeTax(firstRent, tax, VAT_RATE, Number(deposit) || 0);
  // ช่องข้อความพิมพ์ลงสัญญา ตามหมวด (หอพักไม่มีช่องนี้ · ยังไม่เลือกห้อง = ยังไม่แสดง)
  const purposeField = unit ? purposeFieldOf(unit.category, unit.kind === "parking") : null;
  // ไปเพิ่มผู้เช่าใหม่แล้วกลับมา ค่าที่กรอกไว้ยังอยู่ (มีแต่ห้อง วันที่ และตัวเลข ไม่มีข้อมูลส่วนตัว)
  const returnTo = `/contracts/new?${new URLSearchParams(
    Object.entries({
      unit: unitId,
      start,
      end,
      rent,
      deposit: depositTouched ? deposit : "",
      cycle,
      cut: cutDay || "0",
      due: dueEdit ?? "",
    }).filter(([, v]) => v),
  )}`;

  return (
    <ActionForm action={createContract} className="space-y-5">
      <Card>
        <CardHeader title="1. เช่าที่ไหน" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          {branches.length > 1 && (
            <Field label="สาขา">
              <select
                className="input"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setUnitId("");
                }}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="sm:col-span-2">
            <UnitPicker
              name="unit_id"
              units={branchUnits}
              value={unitId}
              onChange={(id) => {
                setUnitId(id);
                const u = units.find((x) => x.id === id);
                if (u) {
                  setRent(String(u.effective_price));
                  if (!depositTouched) setDeposit(depositFor(u.effective_price));
                }
              }}
            />
          </div>
          {purposeField && (
            <Field label={purposeField.label} className="sm:col-span-2" hint="พิมพ์ลงในสัญญา เว้นว่างได้ (จะเว้นจุดไว้ให้เขียนด้วยมือ)">
              <input name="purpose" maxLength={200} placeholder={purposeField.placeholder} className="input" />
            </Field>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="2. ผู้เช่า"
          action={
            <Link href={`/tenants/new?return=${encodeURIComponent(returnTo)}`} className="btn btn-outline btn-sm">
              <UserPlus className="size-3.5" /> ผู้เช่าใหม่
            </Link>
          }
        />
        <div className="space-y-3 p-4 sm:p-5">
          <Field label="ผู้เช่า" required>
            <TenantPicker tenants={tenants} value={tenantId} onChange={setTenantId} />
          </Field>
          {tenant && doc && <RentalDocField key={`${tenant.id}:${doc}`} kind={doc} docs={tenant.docs} on={start} owner={owner} ready={ready[doc]} />}
        </div>
      </Card>

      <Card>
        <CardHeader title="3. ระยะสัญญาและรอบชำระ" />
        <div className="space-y-4 p-4 sm:p-5">
          <ContractPeriod
            startName="start_date"
            endName="end_date"
            today={today}
            start={start}
            end={end}
            onChange={(s, e) => {
              setStart(s);
              setEnd(e);
            }}
          />
          <div>
            <span className="label">รอบการชำระ</span>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(BILLING_CYCLE_LABEL) as BillingCycle[]).map((c) => (
                <label
                  key={c}
                  className={clsx(
                    "cursor-pointer rounded-xl border-2 px-2 py-2.5 text-center transition",
                    cycle === c ? "border-ink bg-brand-soft" : "border-line hover:border-ink/30",
                  )}
                >
                  <input
                    type="radio"
                    name="billing_cycle"
                    value={c}
                    checked={cycle === c}
                    onChange={() => setCycle(c)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-semibold">{BILLING_CYCLE_LABEL[c]}</span>
                  {rentNum > 0 && (
                    <span className="tabular block text-xs text-muted">{money(rentNum * BILLING_CYCLE_MONTHS[c])} บาท/รอบ</span>
                  )}
                </label>
              ))}
            </div>
          </div>
          {/* วันตัดรอบใช้ค่าจากหน้าตั้งค่าอยู่แล้ว: ซ่อนไว้ กดเปิดเมื่ออยากเปลี่ยนเฉพาะสัญญานี้ */}
          {cycleDay !== undefined && cycle === "monthly" && (
            <details className="group rounded-xl border border-line px-3.5 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm select-none">
                <span>
                  <span className="text-muted">ออกบิล: </span>
                  <b>{aligned ? `ทุกวันที่ ${aligned}` : `ตามวันเริ่มสัญญา (วันที่ ${Number(start.slice(8, 10)) || "-"})`}</b>
                </span>
                <span className="text-xs font-medium underline underline-offset-2 group-open:hidden">เปลี่ยน</span>
              </summary>
              <div className="pt-3">
            <Field
              label="ออกบิลวันไหน"
              help="เลือกวันเดียวกับสัญญาอื่น จะออกบิลพร้อมกันได้ทีเดียว · เดือนแรกที่ไม่เต็มเดือน คิดค่าเช่าตามจำนวนวันให้"
              hint={
                aligned
                  ? `ออกบิลทุกวันที่ ${aligned} พร้อมสัญญาอื่น · รอบแรก ${thDate(start)} – ${thDate(firstBillEnd)} คิดค่าเช่าตามจำนวนวัน`
                  : "ออกบิลทุกเดือนตรงกับวันเริ่มสัญญา"
              }
            >
              <select name="cycle_day" value={cutDay} onChange={(e) => setCutDay(e.target.value)} className="input sm:max-w-xs">
                <option value="">ตามวันเริ่มสัญญา (วันที่ {Number(start.slice(8, 10)) || "-"})</option>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    ทุกวันที่ {n} ของเดือน
                  </option>
                ))}
              </select>
            </Field>
              </div>
            </details>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="4. ค่าเช่าและเงินประกัน" />
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="ค่าเช่าต่อเดือน (บาท)"
              required
              hint={unit ? `ราคาตั้งต้นของ ${unit.code} ${baht(unit.effective_price)} ปรับเฉพาะสัญญานี้ได้` : undefined}
            >
              <input
                name="monthly_rent"
                type="number"
                inputMode="decimal"
                min={0.01}
                step="0.01"
                required
                className="input tabular"
                value={rent}
                onChange={(e) => {
                  setRent(e.target.value);
                  if (!depositTouched) setDeposit(depositFor(Number(e.target.value) || 0));
                }}
              />
            </Field>
            <Field
              label="เงินประกัน (บาท)"
              required
              hint={depositMonths > 0 && !depositTouched ? `คิดให้ ${depositMonths} เดือนตามที่ตั้งไว้ แก้ได้` : "ไม่เก็บใส่ 0"}
              help="เงินที่เก็บไว้ก่อน คืนตอนย้ายออก (หักค่าเสียหายหรือค่าค้างได้) · Kepz ใส่ไว้ในบิลแรกให้เอง"
              example="ค่าเช่า 3,000 เก็บ 2 เดือน = 6,000 บิลแรกจะมีค่าเช่า 3,000 + เงินประกัน 6,000"
            >
              <input
                name="deposit_amount"
                required
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0"
                className="input tabular"
                value={deposit}
                onChange={(e) => {
                  setDeposit(e.target.value);
                  setDepositTouched(true);
                }}
              />
            </Field>
          </div>

          {/* ส่วนใหญ่ไม่มีภาษี: ย่อไว้ กดเปิดเมื่อต้องใช้ (ค่าที่เลือกยังส่งไปกับฟอร์ม) */}
          <details className="group rounded-xl border border-line px-3.5 py-2.5">
            <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-2 text-sm select-none">
              <span>
                <span className="text-muted">ภาษีในบิล: </span>
                <b>{[tax.vat && `VAT ${VAT_RATE}%`, tax.wht && `หัก ณ ที่จ่าย ${WHT_RATE}%`].filter(Boolean).join(" · ") || "ไม่มี"}</b>
              </span>
              <span className="text-xs font-medium underline underline-offset-2 group-open:hidden">เปลี่ยน</span>
            </summary>
            <div className="pt-3 pb-1">
              <p className="mb-2 text-xs text-muted">ใช้กับบิลแรกและบิลทุกรอบของสัญญานี้ (ผู้เช่าเป็นบริษัทมักต้องหัก ณ ที่จ่าย) · แก้ทีหลังได้ที่หน้าบิล</p>
              <TaxPicker value={tax} onChange={setTax} />
            </div>
          </details>
          {tax.vat && !hasTaxId && (
            <Alert tone="warn">ยังไม่ได้กรอกเลขประจำตัวผู้เสียภาษีของกิจการ กรุณากรอกที่ ตั้งค่า → ข้อมูลกิจการ ก่อนออกบิลแบบมี VAT</Alert>
          )}

          <div>
            <Field label="บิลแรกครบกำหนดวันไหน" required hint="ค่าเช่างวดแรกและเงินประกัน · บิลรอบถัดไปครบกำหนดตามที่ตั้งไว้ในตั้งค่า">
              <DateInput name="first_due" required min={today} className="input" aria-label="บิลแรกครบกำหนดวันไหน" value={firstDue} onChange={(e) => setDueEdit(e.target.value)} />
            </Field>
            <PickChips
              label="ปุ่มลัดวันครบกำหนดบิลแรก"
              options={[
                { key: "today", label: "วันนี้", iso: today },
                ...(start > today ? [{ key: "start", label: "วันเริ่มสัญญา", iso: start }] : []),
                { key: "3", label: "อีก 3 วัน", iso: addDays(today, 3) },
                { key: "7", label: "อีก 7 วัน", iso: addDays(today, 7) },
              ]
                .filter((o, i, all) => all.findIndex((x) => x.iso === o.iso) === i)
                .map((o) => ({ key: o.key, label: o.label, on: firstDue === o.iso, pick: () => setDueEdit(o.iso) }))}
            />
          </div>

          <Field label="หมายเหตุ / เงื่อนไขเพิ่มเติม">
            <textarea name="note" rows={2} className="input min-h-0" />
          </Field>
        </div>
      </Card>

      {unit && end && rentNum > 0 && (
        <Card className="border-ink bg-ink p-4 text-white sm:p-5">
          <div className="text-sm text-white/60">สรุปสัญญา</div>
          <div className="mt-1 text-lg font-semibold">
            {unit.code} · {unit.branch_name}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <div className="text-white/60">ระยะสัญญา</div>
              <div>
                {thDate(start)} – {thDate(end)}
              </div>
            </div>
            <div>
              <div className="text-white/60">ค่าเช่า</div>
              <div className="tabular">{money(rentNum)} บาท/เดือน</div>
            </div>
            <div>
              <div className="text-white/60">เงินประกัน</div>
              <div className="tabular">{money(Number(deposit) || 0)} บาท</div>
            </div>
          </div>
          {/* ใบวางบิลแรกที่ระบบออกให้พร้อมสัญญา */}
          <div className="mt-4 rounded-xl bg-white/10 p-3 text-sm">
            <div className="mb-1.5 font-semibold text-brand">ใบวางบิลแรก (ออกให้อัตโนมัติ)</div>
            <div className="flex justify-between gap-3">
              <span className="text-white/80">
                ค่าเช่า {thDate(start)} – {thDate(firstBillEnd)}
                {firstLine?.perDay && ` (${firstLine.quantity} วัน)`}
              </span>
              <span className="tabular">{money(firstRent)}</span>
            </div>
            {Number(deposit) > 0 && (
              <div className="flex justify-between gap-3">
                <span className="text-white/80">เงินประกัน</span>
                <span className="tabular">{money(Number(deposit))}</span>
              </div>
            )}
            {firstTax.vat > 0 && (
              <div className="flex justify-between gap-3">
                <span className="text-white/80">
                  ภาษีมูลค่าเพิ่ม {VAT_RATE}%{tax.inclusive ? " (รวมในค่าเช่าแล้ว)" : ""}
                </span>
                <span className="tabular">{tax.inclusive ? `(${money(firstTax.vat)})` : money(firstTax.vat)}</span>
              </div>
            )}
            {firstTax.wht > 0 && (
              <div className="flex justify-between gap-3">
                <span className="text-white/80">หัก ณ ที่จ่าย {WHT_RATE}%</span>
                <span className="tabular">−{money(firstTax.wht)}</span>
              </div>
            )}
            <div className="mt-1.5 flex justify-between gap-3 border-t border-white/20 pt-1.5 font-semibold">
              <span>
                รวมที่ต้องชำระ <span className="font-normal text-white/80">ภายใน {thDate(firstDue)}</span>
              </span>
              <span className="tabular text-brand">{money(firstTax.total)} บาท</span>
            </div>
          </div>
        </Card>
      )}

      <FormActions
        summary={
          rentNum > 0 && (
            <>
              <span className="text-muted">
                ชำระแรกเข้ารวม
                {(tax.vat || tax.wht) && (
                  <span className="text-xs"> ({[tax.vat && `VAT ${VAT_RATE}%`, tax.wht && `หัก ${WHT_RATE}%`].filter(Boolean).join(" · ")})</span>
                )}
              </span>
              <b className="tabular">{money(firstTax.total)} บาท</b>
            </>
          )
        }
      >
        <SubmitButton className="btn btn-primary sm:min-w-48" pendingText="กำลังสร้างสัญญา…">
          สร้างสัญญาเช่า
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
