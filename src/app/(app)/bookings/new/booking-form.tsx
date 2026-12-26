"use client";

import clsx from "clsx";
import { Check, ChevronDown, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { DiscountField } from "@/components/discount-field";
import { PayMethodField } from "@/components/pay-method-field";
import { Alert, Card, CardHeader, Field, FormActions } from "@/components/ui";
import { PickChips } from "@/components/ui/pick-chips";
import { DateTimeInput } from "@/components/ui/date-input";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import {
  addLocal,
  billablePeriods,
  busyUntil,
  isLocalDateTime,
  isOverdueOut,
  isoToLocal,
  localToIso,
  PERIOD_UNIT,
  RATE_PERIOD_LABEL,
  round2,
  thDay,
  thTime,
  type ShortPeriod,
} from "@/lib/bookings";
import { discountAmount, NO_DISCOUNT, type Discount } from "@/lib/discount";
import { addDays, baht, todayTH } from "@/lib/format";
import { DocInputs, RentalDocField } from "@/components/rental-doc-field";
import { TenantPicker } from "@/components/tenant-picker";
import { docLabel, type DocKind, type TenantDocs } from "@/lib/rental-docs";
import { Choice, IdNumberInput } from "../../tenants/tenant-fields";
import { createBooking } from "../actions";

export type RentalTypeOption = { code: string; name: string; rate_period: ShortPeriod; default_deposit: number; late_fee: number; doc: DocKind | null };
export type ItemOption = { id: string; code: string; branch_id: string; unit_type_code: string; effective_price: number; status: string; deposit: number; late_fee: number };
export type BusySlot = { unit_id: string; start_at: string; end_at: string; booking_no: string; tenant_name: string; status: string };
type TenantOption = { id: string; full_name: string; phone: string; docs: TenantDocs };

const QUICK: Record<ShortPeriod, number[]> = { day: [1, 2, 3, 5, 7, 14] };

export function BookingForm({
  types,
  items,
  busy,
  tenants,
  branches,
  defaultUnitId,
  defaultTenantId,
  defaultStart,
  owner,
  ready,
}: {
  types: RentalTypeOption[];
  items: ItemOption[];
  busy: BusySlot[];
  tenants: TenantOption[];
  branches: { id: string; name: string }[];
  defaultUnitId: string | null;
  defaultTenantId: string | null;
  defaultStart: string;
  owner: boolean;
  /** รัน SQL ของบัตรแต่ละชนิดแล้วหรือยัง */
  ready: Record<DocKind, boolean>;
}) {
  const preset = items.find((i) => i.id === defaultUnitId);
  const [branchId, setBranchId] = useState(preset?.branch_id ?? branches[0]?.id ?? "");
  const [typeCode, setTypeCode] = useState(preset?.unit_type_code ?? types[0].code);
  // แสดงเฉพาะประเภทที่สาขานี้มีของ
  const here = types.filter((t) => items.some((i) => i.branch_id === branchId && i.unit_type_code === t.code));
  const type = here.find((t) => t.code === typeCode) ?? here[0] ?? types[0];
  const period = type.rate_period;

  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(addLocal(defaultStart, period, 1));
  // เลือกวันคืนเองแล้ว = เปลี่ยนวันรับทีหลัง วันคืนคงเดิม (ยกเว้นตกก่อนวันรับ)
  const [endPicked, setEndPicked] = useState(false);
  const today = todayTH();
  const validTime = isLocalDateTime(start) && isLocalDateTime(end) && end > start;

  /** เปลี่ยนเวลารับของ: ระยะเช่าเท่าเดิม เวลาคืนเลื่อนตาม */
  const changeStart = (v: string) => {
    setStart(v);
    setRentEdit(null);
    if (!isLocalDateTime(v) || !isLocalDateTime(end) || (endPicked && end > v)) return;
    const length = isLocalDateTime(start) ? Date.parse(localToIso(end)) - Date.parse(localToIso(start)) : 0;
    setEnd(length > 0 ? isoToLocal(new Date(Date.parse(localToIso(v)) + length)) : addLocal(v, period, 1));
  };

  const [unitId, setUnitId] = useState(preset?.id ?? "");
  const [tenantId, setTenantId] = useState(defaultTenantId ?? "");
  const [passport, setPassport] = useState(false);
  const [newCustomer, setNewCustomer] = useState(!defaultTenantId && tenants.length === 0);

  const [rentEdit, setRentEdit] = useState<string | null>(null);
  const [depositEdit, setDepositEdit] = useState<string | null>(null);
  // ส่วนลด (โปร): null = ยังไม่ได้กด
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [payNow, setPayNow] = useState<"none" | "deposit" | "all" | "custom">("all");
  const [payCustom, setPayCustom] = useState("");

  const tenant = tenants.find((t) => t.id === tenantId);
  // ผู้เช่าใหม่ต้องมีรูปบัตรเสมอ แม้ของที่เช่าไม่ต้องแนบท้ายสัญญา
  const newDoc: DocKind = type.doc ?? "id";

  const pieces = items.filter((i) => i.branch_id === branchId && i.unit_type_code === type.code);

  /** การจองที่ชนกับช่วงเวลาที่เลือก แยกตามชิ้น */
  const clashes = useMemo(() => {
    const map = new Map<string, BusySlot>();
    if (!validTime) return map;
    const s = Date.parse(localToIso(start));
    const e = Date.parse(localToIso(end));
    for (const b of busy) {
      if (Date.parse(b.start_at) < e && busyUntil(b) > s && !map.has(b.unit_id)) map.set(b.unit_id, b);
    }
    return map;
  }, [busy, start, end, validTime]);

  const freePieces = pieces.filter((p) => !clashes.has(p.id));
  const wanted = pieces.find((p) => p.id === unitId);
  // ชิ้นที่เลือกไว้ไม่ว่างแล้ว (เปลี่ยนเวลา/ประเภท): เลือกชิ้นว่างชิ้นแรกให้แทน
  const chosen = pieces.find((p) => p.id === unitId && !clashes.has(p.id)) ?? freePieces[0];
  const rate = chosen ? Number(chosen.effective_price) : 0;
  const periods = validTime ? billablePeriods(localToIso(start), localToIso(end), period) : 0;
  const autoRent = round2(rate * periods);
  const rent = rentEdit ?? String(autoRent);
  const deposit = depositEdit ?? String(chosen?.deposit ?? type.default_deposit);
  // ยังไม่มีชิ้นที่เลือกได้ = ยังไม่ขึ้นยอดเงิน
  const fullRent = chosen ? Number(rent) || 0 : 0;
  const off = discountAmount(discount, fullRent);
  const rentNum = Math.max(round2(fullRent - off), 0);
  const depositNum = chosen ? Number(deposit) || 0 : 0;
  const total = round2(rentNum + depositNum);
  const received = payNow === "all" ? total : payNow === "deposit" ? depositNum : payNow === "custom" ? Number(payCustom) || 0 : 0;


  const resetMoney = () => {
    setRentEdit(null);
    setDepositEdit(null);
  };

  return (
    <ActionForm action={createBooking} className="space-y-5">
      {/* 1. เช่าอะไร */}
      <Card>
        <CardHeader title="1. เช่าอะไร" />
        <div className="space-y-4 p-4 sm:p-5">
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
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="ประเภทของ">
            {here.length === 0 && <p className="text-sm text-muted">สาขานี้ยังไม่มีของให้เช่ารายวัน</p>}
            {here.map((t) => (
              <button
                key={t.code}
                type="button"
                role="radio"
                aria-checked={t.code === type.code}
                onClick={() => {
                  setTypeCode(t.code);
                  setUnitId("");
                  resetMoney();
                }}
                className={clsx(
                  "rounded-full border-2 px-4 py-2 text-sm font-semibold transition",
                  t.code === type.code ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                )}
              >
                {t.name}
                <span className="ml-1.5 font-normal opacity-70">{RATE_PERIOD_LABEL[t.rate_period]}</span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* 2. เมื่อไร */}
      <Card>
        <CardHeader title="2. รับของและคืนของเมื่อไร" />
        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <Field label="รับของ" required hint={isLocalDateTime(start) ? `${thDay(localToIso(start))} ${thTime(localToIso(start))}` : undefined}>
              <DateTimeInput name="start_local" required aria-label="รับของ" value={start} onChange={(e) => changeStart(e.target.value)} />
            </Field>
            <PickChips
              label="ปุ่มลัดวันรับของ"
              options={[
                { key: "today", label: "วันนี้", n: 0 },
                { key: "tomorrow", label: "พรุ่งนี้", n: 1 },
                { key: "after", label: "มะรืน", n: 2 },
              ].map((o) => {
                const day = addDays(today, o.n);
                return { key: o.key, label: o.label, on: start.slice(0, 10) === day, pick: () => changeStart(`${day}T${start.slice(11, 16) || "09:00"}`) };
              })}
            />
          </div>
          <div>
            <Field
              label="คืนของ"
              required
              hint={validTime ? `${thDay(localToIso(end))} ${thTime(localToIso(end))} · เช่า ${periods} ${PERIOD_UNIT[period]}` : undefined}
            >
              <DateTimeInput
                name="end_local"
                required
                min={start}
                aria-label="คืนของ"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setEndPicked(true);
                  setRentEdit(null);
                }}
              />
            </Field>
            {isLocalDateTime(start) && (
              <PickChips
                label="ปุ่มลัดจำนวนวันเช่า"
                options={QUICK[period].map((n) => {
                  const v = addLocal(start, period, n);
                  return {
                    key: String(n),
                    label: `${n} ${PERIOD_UNIT[period]}`,
                    on: end === v,
                    pick: () => {
                      setEnd(v);
                      setEndPicked(false);
                      setRentEdit(null);
                    },
                  };
                })}
              />
            )}
          </div>
          {!validTime && <p className="text-sm font-medium text-bad">เวลาคืนของต้องหลังเวลารับของ</p>}
        </div>
      </Card>

      {/* 3. ชิ้นไหน */}
      <Card>
        <CardHeader
          title="3. เลือกชิ้น"
          description={validTime ? `ว่าง ${freePieces.length} จาก ${pieces.length} ชิ้น ในช่วงเวลานี้` : undefined}
        />
        <div className="p-4 sm:p-5">
          <input type="hidden" name="unit_id" value={chosen?.id ?? ""} />
          {wanted && chosen && wanted.id !== chosen.id && (
            <Alert tone="warn" className="mb-3">
              <b>{wanted.code}</b> ไม่ว่างในช่วงนี้ เลือก <b>{chosen.code}</b> ให้แทน · เปลี่ยนชิ้นหรือเปลี่ยนวันได้
            </Alert>
          )}
          {pieces.length === 0 ? (
            <p className="text-sm text-muted">สาขานี้ยังไม่มี{type.name}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {pieces.map((p) => {
                const clash = clashes.get(p.id);
                const on = chosen?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!!clash}
                    onClick={() => {
                      setUnitId(p.id);
                      setRentEdit(null);
                    }}
                    aria-pressed={on}
                    className={clsx(
                      "relative rounded-2xl border-2 px-3 py-2.5 text-left transition",
                      clash
                        ? "cursor-not-allowed border-line bg-canvas text-muted"
                        : on
                          ? "border-ink bg-brand-soft shadow-[3px_3px_0_0_var(--color-ink)]"
                          : "border-line bg-surface hover:border-ink/30",
                    )}
                  >
                    <span className="block font-semibold">{p.code}</span>
                    <span className="block text-xs">
                      {clash ? (isOverdueOut(clash) ? `ยังไม่คืน · ${clash.tenant_name}` : `ติดจองถึง ${thDay(clash.end_at)} ${thTime(clash.end_at)}`) : `${baht(p.effective_price)} ${RATE_PERIOD_LABEL[period]}`}
                    </span>
                    {on && <Check className="absolute top-2.5 right-2.5 size-4" />}
                  </button>
                );
              })}
            </div>
          )}
          {pieces.length > 0 && freePieces.length === 0 && validTime && (
            <p className="mt-3 text-sm font-medium text-bad">ช่วงเวลานี้ไม่มีชิ้นว่าง ลองเปลี่ยนเวลา</p>
          )}
        </div>
      </Card>

      {/* 4. ผู้เช่า */}
      <Card>
        <CardHeader
          title="4. ผู้เช่า"
          action={
            tenants.length > 0 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setNewCustomer((v) => !v)}>
                {newCustomer ? "เลือกผู้เช่าเดิม" : "ผู้เช่าใหม่"}
              </button>
            )
          }
        />
        <div className="space-y-3 p-4 sm:p-5">
          {newCustomer ? (
            <>
              <input type="hidden" name="tenant_id" value="" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="ชื่อผู้เช่า" required>
                  <input name="new_name" required maxLength={120} className="input" autoComplete="off" />
                </Field>
                <Field label="เบอร์โทร" required>
                  <input name="new_phone" required maxLength={30} inputMode="tel" className="input" autoComplete="off" />
                </Field>
              </div>
              <Choice
                name="new_id_doc"
                value={passport ? "passport" : "thai"}
                onChange={(v) => setPassport(v === "passport")}
                options={[
                  ["thai", "บัตรประชาชน"],
                  ["passport", "พาสปอร์ต"],
                ]}
              />
              <IdNumberInput key={passport ? "passport" : "thai"} name="new_id_number" kind={passport ? "passport" : "thai"} required />
              {/* รูปเดียวพอ: รถ = ใบขับขี่ (มีเลขบัตรอยู่แล้ว) · ของอื่น = บัตรประชาชน/พาสปอร์ต */}
              {ready[newDoc] ? (
                <DocInputs key={newDoc} kind={newDoc} label={docLabel(newDoc, { passport })} min={start.slice(0, 10) || undefined} />
              ) : (
                <RentalDocField kind={newDoc} docs={null} on={start} owner={owner} ready={false} />
              )}
            </>
          ) : (
            <>
              <Field label="ผู้เช่า" required>
                <TenantPicker tenants={tenants} value={tenantId} onChange={setTenantId} />
              </Field>
              {tenant && type.doc && (
                <RentalDocField key={`${tenant.id}:${type.doc}`} kind={type.doc} docs={tenant.docs} on={start} owner={owner} ready={ready[type.doc]} />
              )}
            </>
          )}
        </div>
      </Card>

      {/* 5. เงิน */}
      <Card>
        <CardHeader title="5. ค่าเช่าและมัดจำ" />
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="ค่าเช่า"
              required
              hint={chosen && periods > 0 ? `${baht(rate)} × ${periods} ${PERIOD_UNIT[period]}${rentEdit !== null ? " (แก้เอง)" : ""}` : undefined}
            >
              <input
                name="rent_amount"
                inputMode="decimal"
                required
                className="input tabular"
                value={rent}
                onChange={(e) => setRentEdit(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </Field>
            <Field label="มัดจำ" hint="คืนตอนรับของคืน หลังหักค่าปรับหรือค่าเสียหาย (ถ้ามี)">
              <input
                name="deposit_amount"
                inputMode="decimal"
                className="input tabular"
                value={deposit}
                onChange={(e) => setDepositEdit(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </Field>
          </div>

          <input type="hidden" name="discount" value={String(off)} />
          {discount ? (
            <div className="rounded-2xl border border-line p-3.5">
              <DiscountField base={fullRent} value={discount} onChange={setDiscount} autoFocus />
              <button type="button" onClick={() => setDiscount(null)} className="btn btn-ghost btn-sm mt-1 min-h-10 text-bad">
                ไม่ลดแล้ว
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setDiscount(NO_DISCOUNT)} className="btn btn-outline btn-sm min-h-10">
              <Tag className="size-4" /> ส่วนลด
            </button>
          )}

          <fieldset id="booking-pay-now" className="scroll-mt-24">
            <legend className="label">รับเงินตอนนี้</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", `ทั้งหมด ${baht(total)}`],
                  ...(depositNum > 0 ? [["deposit", `เฉพาะมัดจำ ${baht(depositNum)}`]] : []),
                  ["custom", "จำนวนอื่น"],
                  ["none", "ยังไม่รับ"],
                ] as [typeof payNow, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPayNow(k)}
                  aria-pressed={payNow === k}
                  className={clsx(
                    "h-10 rounded-full border-2 px-3 text-sm font-semibold transition",
                    payNow === k ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {payNow === "custom" && (
              <input
                inputMode="decimal"
                aria-label="จำนวนเงินที่รับ"
                placeholder="0"
                className="input tabular mt-3 sm:max-w-xs"
                value={payCustom}
                onChange={(e) => setPayCustom(e.target.value.replace(/[^\d.]/g, ""))}
              />
            )}
            <input type="hidden" name="received_amount" value={String(round2(received))} />
          </fieldset>
          {received > 0 && <PayMethodField />}

          <div className="rounded-2xl bg-canvas p-4 text-sm">
            {off > 0 && (
              <div className="mb-1 flex justify-between">
                <span className="text-muted">ส่วนลด</span>
                <span className="tabular text-bad">− {baht(off)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted">รวมค่าเช่าและมัดจำ</span>
              <b className="tabular">{baht(total)}</b>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted">รับแล้ว</span>
              <span className="tabular">{baht(received)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-line pt-2 text-base">
              <span>เก็บเพิ่มตอนส่งของ</span>
              <b className="tabular">{baht(Math.max(total - received, 0))}</b>
            </div>
            {chosen && chosen.late_fee > 0 && (
              <p className="mt-2 text-xs text-muted">
                คืนช้า ปรับ {baht(chosen.late_fee)} ต่อ{PERIOD_UNIT[period]}
              </p>
            )}
          </div>

          <Field label="หมายเหตุ">
            <textarea name="note" rows={2} maxLength={500} className="input" placeholder="เช่น ไซซ์ที่ผู้เช่าต้องการ ส่งของที่ไหน" />
          </Field>
        </div>
      </Card>

      <FormActions
        summary={
          // มือถือ: ช่อง "รับเงินตอนนี้" อยู่ท้ายฟอร์ม (ตั้งไว้ "ทั้งหมด") แต่ปุ่มบันทึกติดล่างจอตั้งแต่แรก
          // จึงบอกยอดที่จะบันทึกว่ารับแล้วไว้ตรงนี้ แตะเพื่อเลื่อนไปแก้
          chosen && (
            <button
              type="button"
              onClick={() => document.getElementById("booking-pay-now")?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="-my-1 flex min-h-9 w-full items-center justify-between gap-3 text-left"
            >
              <span className="min-w-0 text-muted">
                รับเงินตอนนี้ <span className="text-xs">(รวม {baht(total)})</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <b className={clsx("tabular", received === 0 && "text-muted")}>{received > 0 ? baht(received) : "ยังไม่รับ"}</b>
                <ChevronDown className="size-4 text-muted" aria-hidden />
              </span>
            </button>
          )
        }
      >
        <SubmitButton className="btn btn-primary sm:min-w-48" pendingText="กำลังบันทึกการจอง…" disabled={!chosen || !validTime}>
          {chosen ? "บันทึกการจอง" : "เลือกของที่จะเช่าก่อน"}
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
