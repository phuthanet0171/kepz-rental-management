"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { PayMethodField } from "@/components/pay-method-field";
import { Card, CardHeader, Field, FormActions } from "@/components/ui";
import { DateTimeInput } from "@/components/ui/date-input";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import {
  addLocal,
  billablePeriods,
  busyUntil,
  isLocalDateTime,
  isOverdueOut,
  localToIso,
  PERIOD_UNIT,
  RATE_PERIOD_LABEL,
  round2,
  thDay,
  thRange,
  thTime,
  type ShortPeriod,
} from "@/lib/bookings";
import { baht } from "@/lib/format";
import { createBooking } from "../actions";
import { formatPhone } from "@/lib/thai-validate";

export type RentalTypeOption = { code: string; name: string; rate_period: ShortPeriod; default_deposit: number; late_fee: number };
export type ItemOption = { id: string; code: string; branch_id: string; unit_type_code: string; effective_price: number; status: string };
export type BusySlot = { unit_id: string; start_at: string; end_at: string; booking_no: string; tenant_name: string; status: string };
type TenantOption = { id: string; full_name: string; phone: string };

const QUICK: Record<ShortPeriod, number[]> = { day: [1, 2, 3, 5, 7] };

export function BookingForm({
  types,
  items,
  busy,
  tenants,
  branches,
  defaultUnitId,
  defaultTenantId,
  defaultStart,
}: {
  types: RentalTypeOption[];
  items: ItemOption[];
  busy: BusySlot[];
  tenants: TenantOption[];
  branches: { id: string; name: string }[];
  defaultUnitId: string | null;
  defaultTenantId: string | null;
  defaultStart: string;
}) {
  const preset = items.find((i) => i.id === defaultUnitId);
  const [branchId, setBranchId] = useState(preset?.branch_id ?? branches[0]?.id ?? "");
  const [typeCode, setTypeCode] = useState(preset?.unit_type_code ?? types[0].code);
  const type = types.find((t) => t.code === typeCode) ?? types[0];
  const period = type.rate_period;

  const [start, setStart] = useState(defaultStart);
  const [length, setLength] = useState<number | "custom">(1);
  const [customEnd, setCustomEnd] = useState(addLocal(defaultStart, period, 1));
  const end = length === "custom" ? customEnd : isLocalDateTime(start) ? addLocal(start, period, length) : "";
  const validTime = isLocalDateTime(start) && isLocalDateTime(end) && end > start;

  const [unitId, setUnitId] = useState(preset?.id ?? "");
  const [tenantId, setTenantId] = useState(defaultTenantId ?? "");
  const [newCustomer, setNewCustomer] = useState(!defaultTenantId && tenants.length === 0);
  const [tenantFilter, setTenantFilter] = useState("");

  const [rentEdit, setRentEdit] = useState<string | null>(null);
  const [depositEdit, setDepositEdit] = useState<string | null>(null);
  const [payNow, setPayNow] = useState<"none" | "deposit" | "all" | "custom">("all");
  const [payCustom, setPayCustom] = useState("");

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
  // ชิ้นที่เลือกไว้ไม่ว่างแล้ว (เปลี่ยนเวลา/ประเภท): เลือกชิ้นว่างชิ้นแรกให้แทน
  const chosen = pieces.find((p) => p.id === unitId && !clashes.has(p.id)) ?? freePieces[0];
  const rate = chosen ? Number(chosen.effective_price) : 0;
  const periods = validTime ? billablePeriods(localToIso(start), localToIso(end), period) : 0;
  const autoRent = round2(rate * periods);
  const rent = rentEdit ?? String(autoRent);
  const deposit = depositEdit ?? String(type.default_deposit);
  const rentNum = Number(rent) || 0;
  const depositNum = Number(deposit) || 0;
  const total = round2(rentNum + depositNum);
  const received = payNow === "all" ? total : payNow === "deposit" ? depositNum : payNow === "custom" ? Number(payCustom) || 0 : 0;

  const filteredTenants = useMemo(() => {
    const q = tenantFilter.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter((t) => t.full_name.toLowerCase().includes(q) || t.phone.includes(q) || t.id === tenantId);
  }, [tenants, tenantFilter, tenantId]);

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
            {types.map((t) => (
              <button
                key={t.code}
                type="button"
                role="radio"
                aria-checked={t.code === type.code}
                onClick={() => {
                  setTypeCode(t.code);
                  setUnitId("");
                  setLength(1);
                  if (t.rate_period !== period) setCustomEnd(addLocal(start, t.rate_period, 1));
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
          <Field label="รับของ" required hint={isLocalDateTime(start) ? `${thDay(localToIso(start))} ${thTime(localToIso(start))}` : undefined}>
            <DateTimeInput
              name="start_local"
              required
              aria-label="รับของ"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setRentEdit(null);
              }}
            />
          </Field>
          <div>
            <span className="label">เช่านาน</span>
            <div className="flex flex-wrap gap-2">
              {QUICK[period].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setLength(n);
                    setRentEdit(null);
                  }}
                  className={clsx(
                    "h-10 min-w-[4.5rem] rounded-full border-2 px-3 text-sm font-semibold transition",
                    length === n ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                  )}
                >
                  {n} {PERIOD_UNIT[period]}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setLength("custom");
                  if (isLocalDateTime(end)) setCustomEnd(end);
                  setRentEdit(null);
                }}
                className={clsx(
                  "h-10 rounded-full border-2 px-3 text-sm font-semibold transition",
                  length === "custom" ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                )}
              >
                กำหนดเอง
              </button>
            </div>
          </div>
          <Field label="คืนของ" required>
            {length === "custom" ? (
              <DateTimeInput
                name="end_local"
                required
                min={start}
                aria-label="คืนของ"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  setRentEdit(null);
                }}
              />
            ) : (
              <>
                <input type="hidden" name="end_local" value={end} />
                <div className="input bg-canvas">{validTime ? thRange(localToIso(start), localToIso(end)) : "-"}</div>
              </>
            )}
          </Field>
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
                      {clash ? `${isOverdueOut(clash) ? "ยังไม่คืน" : "ไม่ว่าง"} · ${clash.tenant_name}` : `${baht(p.effective_price)} ${RATE_PERIOD_LABEL[period]}`}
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
              <Field label="เลขบัตรประชาชน" hint="ไม่บังคับ ใช้ยืนยันตัวตนเวลามีปัญหาเรื่องของเสียหาย">
                <input name="new_id_number" maxLength={20} inputMode="numeric" className="input" autoComplete="off" />
              </Field>
            </>
          ) : (
            <>
              {tenants.length > 8 && (
                <input
                  type="search"
                aria-label="พิมพ์ชื่อหรือเบอร์โทรเพื่อค้นหา"
                  placeholder="พิมพ์ชื่อหรือเบอร์โทรเพื่อค้นหา"
                  className="input"
                  value={tenantFilter}
                  onChange={(e) => setTenantFilter(e.target.value)}
                />
              )}
              <Field label="เลือกผู้เช่า" required>
                <select name="tenant_id" required className="input" value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
                  <option value="" disabled>
                    เลือกผู้เช่า
                  </option>
                  {filteredTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} · {formatPhone(t.phone)}
                    </option>
                  ))}
                </select>
              </Field>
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

          <fieldset>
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
            {type.late_fee > 0 && (
              <p className="mt-2 text-xs text-muted">
                คืนช้า ปรับ {baht(type.late_fee)} ต่อ{PERIOD_UNIT[period]}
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
          chosen && (
            <>
              <span className="text-muted">รวมค่าเช่าและมัดจำ</span>
              <b className="tabular">{baht(total)}</b>
            </>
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
