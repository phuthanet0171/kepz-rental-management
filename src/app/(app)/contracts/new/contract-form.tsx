"use client";

import clsx from "clsx";
import { Banknote, CalendarDays, Package, PiggyBank, ReceiptText, SlidersHorizontal, UserPlus, UserRound } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { EditRow } from "@/components/edit-row";
import { HeroCard } from "@/components/hero-card";
import { TaxPicker } from "@/components/tax-picker";
import { Alert, Card, Field, FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { purposeFieldOf, type Category } from "@/lib/categories";
import { rentLine } from "@/lib/due-date";
import { ContractPeriod } from "@/components/contract-period";
import { PickChips } from "@/components/ui/pick-chips";
import { UnitPicker } from "@/components/unit-picker";
import { endAfterMonths, spanText } from "@/lib/date-span";
import { addDays, addMonths, baht, BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS, money, thDate } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { formatPhone } from "@/lib/thai-validate";
import { computeTax, VAT_RATE, WHT_RATE, type TaxChoice } from "@/lib/tax";
import type { BillingCycle } from "@/lib/types";
import { createContract } from "../actions";
import { DateInput } from "@/components/ui/date-input";
import { RentalDocField } from "@/components/rental-doc-field";
import { TenantPicker } from "@/components/tenant-picker";
import { docFor, docStatus, type DocKind, type TenantDocs } from "@/lib/rental-docs";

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

/** เรื่องละ 1 บรรทัด แตะแล้วกางออก */
type RowKey = "unit" | "tenant" | "period" | "rent" | "deposit" | "due" | "more";

/**
 * ทำสัญญาเช่า: การ์ดดำบอกยอดบิลแรก แล้วเรื่องละบรรทัดที่ระบบใส่ค่าให้ก่อน แตะเฉพาะเรื่องที่ต่างจากปกติ
 * ที่ต้องเลือกเองมีแค่ของที่เช่ากับผู้เช่า (พื้นเหลือง) ปุ่มล่างพาไปเลือกเรื่องที่ยังขาด ครบแล้วจึงเป็นปุ่มสร้างสัญญา
 */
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
  defaultTax,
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
  /** ภาษีตั้งต้นจากตั้งค่า → ข้อมูลกิจการ (แก้ได้ในฟอร์ม) */
  defaultTax: TaxChoice;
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
  // เงินประกันคิดเป็นกี่เดือนของค่าเช่า (แก้ค่าเช่าแล้วคิดใหม่ให้) · null = พิมพ์ยอดเอง ไม่คิดทับ
  const [depositCount, setDepositCount] = useState<number | null>(draft.deposit === undefined ? depositMonths : null);
  const [depositText, setDepositText] = useState(draft.deposit ?? "");
  const topRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<ReadonlySet<RowKey>>(() => new Set<RowKey>(defaultUnit ? [] : ["unit"]));
  // ครบกำหนดบิลแรก: ตั้งต้น = วันทำสัญญา หรือวันเริ่มสัญญาถ้าเริ่มทีหลัง · แก้เองแล้วไม่เปลี่ยนตามวันเริ่ม
  const [dueEdit, setDueEdit] = useState<string | null>(draft.due ?? null);
  const firstDue = dueEdit ?? (start > today ? start : today);

  const branchUnits = units.filter((u) => u.branch_id === branchId);
  const unit = units.find((u) => u.id === unitId);
  const tenant = tenants.find((t) => t.id === tenantId);
  // เช่าสิ่งของรายเดือน: รถ = ใบขับขี่ · ของอื่น = บัตรประชาชน · สถานที่ = ไม่แนบในสัญญา
  const doc = unit ? docFor(unit.category, unit.unit_type_name) : null;

  const rentNum = Number(rent) || 0;
  const deposit = depositCount === null ? depositText : String(roundMoney(rentNum * depositCount));
  const depositNum = Number(deposit) || 0;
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
  const [tax, setTax] = useState<TaxChoice>(defaultTax);
  const firstTax = computeTax(firstRent, tax, VAT_RATE, depositNum);
  // ช่องข้อความพิมพ์ลงสัญญา ตามหมวด (หอพักไม่มีช่องนี้ · ยังไม่เลือกห้อง = ยังไม่แสดง)
  const purposeField = unit ? purposeFieldOf(unit.category, unit.kind === "parking") : null;
  // ไปเพิ่มผู้เช่าใหม่แล้วกลับมา ค่าที่กรอกไว้ยังอยู่ (มีแต่ห้อง วันที่ และตัวเลข ไม่มีข้อมูลส่วนตัว)
  const returnTo = `/contracts/new?${new URLSearchParams(
    Object.entries({
      unit: unitId,
      start,
      end,
      rent,
      deposit: depositCount === depositMonths ? "" : deposit,
      cycle,
      cut: cutDay || "0",
      due: dueEdit ?? "",
    }).filter(([, v]) => v),
  )}`;

  const row = (key: RowKey) => ({
    id: `row-${key}`,
    open: open.has(key),
    onOpenChange: (on: boolean) =>
      setOpen((cur) => {
        if (cur.has(key) === on) return cur;
        const next = new Set(cur);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      }),
  });
  /** ปุ่มล่างตอนยังเลือกไม่ครบ: กางบรรทัดนั้นแล้วเลื่อนไปหา */
  const goTo = (key: RowKey) => {
    row(key).onOpenChange(true);
    setTimeout(() => document.getElementById(`row-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  /** เลือกแล้ว: พับรายการยาวๆ กลับ แล้วเลื่อนขึ้นให้เห็นยอดบนการ์ดดำ */
  const picked = (key: RowKey) => {
    row(key).onOpenChange(false);
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  const missing: RowKey | null = !unit ? "unit" : !tenant ? "tenant" : null;
  // บัตรที่ต้องแนบยังไม่มี = ช่องแนบขึ้นใต้ชื่อเลย · มีแล้วเก็บไว้ในบรรทัดผู้เช่า
  const docStat = tenant && doc ? docStatus(doc, tenant.docs, start) : null;
  const docShown = docStat && (open.has("tenant") || (ready[doc!] ? docStat === "missing" || docStat === "expired" : owner));
  const startDay = Number(start.slice(8, 10)) || "-";
  const taxText = [tax.vat && `VAT ${VAT_RATE}%`, tax.wht && `หัก ณ ที่จ่าย ${WHT_RATE}%`].filter(Boolean).join(" · ");

  return (
    <ActionForm action={createContract} className="soft-cards space-y-4">
      {/* ใคร เช่าอะไร บิลแรกเท่าไร: เปลี่ยนตามที่แก้ด้านล่างทันที */}
      <div ref={topRef} className="scroll-mt-20">
        <HeroCard
          title={tenant?.full_name ?? "ยังไม่ได้เลือกผู้เช่า"}
          sub={unit ? `${unit.code} · ${unit.unit_type_name} · ${unit.branch_name}` : "ยังไม่ได้เลือกของที่จะเช่า"}
          label="บิลแรกที่ออกให้พร้อมสัญญา"
          amount={money(unit ? firstTax.total : 0)}
        >
          {unit && rentNum > 0 && (
            <div className="mt-1 space-y-0.5 text-sm text-ink-2">
              <div className="tabular">
                ค่าเช่า {money(firstRent)}
                {depositNum > 0 && ` + เงินประกัน ${money(depositNum)}`}
              </div>
              {(firstTax.vat > 0 || firstTax.wht > 0) && (
                <div className="tabular">
                  {[
                    firstTax.vat > 0 && (tax.inclusive ? `รวม VAT ${VAT_RATE}% แล้ว (${money(firstTax.vat)})` : `+ VAT ${VAT_RATE}% ${money(firstTax.vat)}`),
                    firstTax.wht > 0 && `− หัก ณ ที่จ่าย ${WHT_RATE}% ${money(firstTax.wht)}`,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </div>
              )}
              {firstLine?.perDay && (
                <div>
                  รอบแรก {thDate(start)} – {thDate(firstBillEnd)} คิดค่าเช่า {firstLine.quantity} วัน
                </div>
              )}
            </div>
          )}
        </HeroCard>
      </div>

      <Card className="divide-y divide-line overflow-hidden">
        <EditRow
          {...row("unit")}
          icon={Package}
          label="ของที่เช่า"
          value={unit?.code ?? "ยังไม่ได้เลือก"}
          sub={unit && [unit.unit_type_name, branches.length > 1 && unit.branch_name].filter(Boolean).join(" · ")}
          need={!unit}
        >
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
          <UnitPicker
            inline
            name="unit_id"
            units={branchUnits}
            value={unitId}
            onChange={(id) => {
              const u = units.find((x) => x.id === id);
              // แตะชิ้นเดิม = แค่พับกลับ ราคาที่แก้ไว้ยังอยู่
              if (u && id !== unitId) {
                setUnitId(id);
                setRent(String(u.effective_price));
              }
              picked("unit");
            }}
          />
        </EditRow>

        <EditRow
          {...row("tenant")}
          icon={UserRound}
          label="ผู้เช่า"
          value={tenant?.full_name ?? "ยังไม่ได้เลือก"}
          sub={tenant && formatPhone(tenant.phone)}
          need={!tenant}
          after={
            tenant &&
            doc && (
              <div hidden={!docShown} className="px-4 pt-1 pb-4 sm:px-5">
                <RentalDocField key={`${tenant.id}:${doc}`} kind={doc} docs={tenant.docs} on={start} owner={owner} ready={ready[doc]} />
              </div>
            )
          }
        >
          <TenantPicker
            inline
            tenants={tenants}
            action={
              <Link href={`/tenants/new?return=${encodeURIComponent(returnTo)}`} className="btn btn-outline shrink-0">
                <UserPlus className="size-4" /> ผู้เช่าใหม่
              </Link>
            }
            value={tenantId}
            onChange={(id) => {
              setTenantId(id);
              picked("tenant");
            }}
          />
        </EditRow>

        <EditRow
          {...row("period")}
          icon={CalendarDays}
          label="ระยะสัญญา"
          value={spanText(start, end) || "ยังไม่ได้เลือกวัน"}
          sub={start && end && `${thDate(start)} – ${thDate(end)}`}
        >
          <ContractPeriod
            startName="start_date"
            endName="end_date"
            summary={false}
            today={today}
            start={start}
            end={end}
            onChange={(s, e) => {
              setStart(s);
              setEnd(e);
            }}
          />
        </EditRow>

        <EditRow
          {...row("rent")}
          icon={Banknote}
          label="ค่าเช่า"
          value={<span className="tabular">{rentNum > 0 ? `${money(rentNum)} บาท/เดือน` : "ยังไม่ได้ใส่"}</span>}
          sub={`จ่าย${BILLING_CYCLE_LABEL[cycle]}`}
        >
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
              onChange={(e) => setRent(e.target.value)}
            />
          </Field>
          <div>
            <span className="label">รอบการชำระ</span>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(BILLING_CYCLE_LABEL) as BillingCycle[]).map((c) => (
                <label
                  key={c}
                  className={clsx(
                    "cursor-pointer rounded-xl border-2 px-1.5 py-2.5 text-center transition",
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
                  {rentNum > 0 && <span className="tabular block text-xs text-muted">{money(rentNum * BILLING_CYCLE_MONTHS[c])}</span>}
                </label>
              ))}
            </div>
          </div>
        </EditRow>

        <EditRow
          {...row("deposit")}
          icon={PiggyBank}
          label="เงินประกัน"
          value={<span className="tabular">{deposit === "" ? "ยังไม่ได้ใส่" : depositCount && !rentNum ? `ค่าเช่า ${depositCount} เดือน` : depositNum > 0 ? `${money(depositNum)} บาท` : "ไม่เก็บ"}</span>}
          sub={depositNum > 0 && "คืนตอนย้ายออก"}
        >
          <div>
            <Field
              label="เงินประกัน (บาท)"
              required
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
                  setDepositText(e.target.value);
                  setDepositCount(null);
                }}
              />
            </Field>
            <PickChips
              label="ปุ่มลัดเงินประกัน"
              options={[...new Set([0, 1, 2, depositMonths])]
                .sort((a, b) => a - b)
                .map((n) => ({ key: String(n), label: n ? `${n} เดือน` : "ไม่เก็บ", on: depositCount === n, pick: () => setDepositCount(n) }))}
            />
          </div>
        </EditRow>

        <EditRow {...row("due")} icon={ReceiptText} label="บิลแรกจ่ายภายใน" value={firstDue ? `${thDate(firstDue)}${firstDue === today ? " (วันนี้)" : ""}` : "ยังไม่ได้เลือกวัน"}>
          <div>
            <Field label="บิลแรกครบกำหนดวันไหน" required hint="บิลรอบถัดไปครบกำหนดตามที่ตั้งไว้ในตั้งค่า">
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
        </EditRow>

        <EditRow
          {...row("more")}
          icon={SlidersHorizontal}
          label="อื่นๆ (ไม่ใส่ก็ได้)"
          value={[purposeField?.label, "ภาษี", "หมายเหตุ"].filter(Boolean).join(" · ")}
          sub={[cycle === "monthly" && `ออกบิลทุกวันที่ ${aligned ?? startDay}`, taxText || "ไม่มีภาษี"].filter(Boolean).join(" · ")}
        >
          {purposeField && (
            <Field label={purposeField.label} hint="พิมพ์ลงในสัญญา เว้นว่างได้ (จะเว้นจุดไว้ให้เขียนด้วยมือ)">
              <input name="purpose" maxLength={200} placeholder={purposeField.placeholder} className="input" />
            </Field>
          )}
          {cycleDay !== undefined && cycle === "monthly" && (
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
                <option value="">ตามวันเริ่มสัญญา (วันที่ {startDay})</option>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    ทุกวันที่ {n} ของเดือน
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div>
            <span className="label">ภาษีในบิล</span>
            <p className="mb-2 text-xs text-muted">ใช้กับบิลแรกและบิลทุกรอบของสัญญานี้ (ผู้เช่าเป็นบริษัทมักต้องหัก ณ ที่จ่าย) · แก้ทีหลังได้ที่หน้าบิล</p>
            <TaxPicker value={tax} onChange={setTax} />
          </div>
          <Field label="หมายเหตุ / เงื่อนไขเพิ่มเติม">
            <textarea name="note" rows={2} className="input min-h-0" />
          </Field>
        </EditRow>
      </Card>

      {tax.vat && !hasTaxId && (
        <Alert tone="warn">ยังไม่ได้กรอกเลขประจำตัวผู้เสียภาษีของกิจการ กรุณากรอกที่ ตั้งค่า → ข้อมูลกิจการ ก่อนออกบิลแบบมี VAT</Alert>
      )}

      <FormActions>
        {missing ? (
          <button key="next" type="button" onClick={() => goTo(missing)} className="btn btn-brand min-h-12 text-base sm:min-w-64">
            {missing === "unit" ? "เลือกของที่จะเช่า" : "เลือกผู้เช่า"}
          </button>
        ) : (
          <SubmitButton key="save" className="btn btn-brand min-h-12 text-base sm:min-w-64" pendingText="กำลังสร้างสัญญา…">
            สร้างสัญญาเช่า
          </SubmitButton>
        )}
      </FormActions>
    </ActionForm>
  );
}
