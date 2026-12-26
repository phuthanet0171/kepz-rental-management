"use client";

import clsx from "clsx";
import { Banknote, CalendarDays, Package, SlidersHorizontal, UserPlus, UserRound, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { DiscountField } from "@/components/discount-field";
import { EditRow, useEditRows } from "@/components/edit-row";
import { HeroCard } from "@/components/hero-card";
import { PayMethodField } from "@/components/pay-method-field";
import { Alert, Card, Field, FormActions } from "@/components/ui";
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
import { addDays, baht, money, todayTH } from "@/lib/format";
import { DocInputs, RentalDocField } from "@/components/rental-doc-field";
import { TenantPicker } from "@/components/tenant-picker";
import { docLabel, docStatus, type DocKind, type TenantDocs } from "@/lib/rental-docs";
import { formatPhone } from "@/lib/thai-validate";
import { Choice, IdNumberInput } from "../../tenants/tenant-fields";
import { createBooking } from "../actions";

export type RentalTypeOption = { code: string; name: string; rate_period: ShortPeriod; default_deposit: number; late_fee: number; doc: DocKind | null };
export type ItemOption = { id: string; code: string; branch_id: string; unit_type_code: string; effective_price: number; status: string; deposit: number; late_fee: number };
export type BusySlot = { unit_id: string; start_at: string; end_at: string; booking_no: string; tenant_name: string; status: string };
type TenantOption = { id: string; full_name: string; phone: string; docs: TenantDocs };

const QUICK: Record<ShortPeriod, number[]> = { day: [1, 3, 7] };

/** เรื่องละ 1 บรรทัด แตะแล้วกางออก */
type RowKey = "when" | "item" | "tenant" | "money" | "pay" | "note";

/**
 * จองของรายวัน: การ์ดดำบอกยอดรวม แล้วเรื่องละบรรทัดที่ระบบใส่ค่าให้ก่อน แตะเฉพาะเรื่องที่ต้องแก้ (แบบเดียวกับหน้าทำสัญญา)
 * ปุ่มล่างพาไปเลือกเรื่องที่ยังขาด ครบแล้วจึงเป็นปุ่มบันทึก พร้อมบอกยอดที่จะบันทึกว่ารับแล้ว
 */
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
  const [discount, setDiscount] = useState<Discount>(NO_DISCOUNT);
  const [payNow, setPayNow] = useState<"none" | "deposit" | "all" | "custom">("all");
  const [payCustom, setPayCustom] = useState("");
  const [newName, setNewName] = useState("");
  const [note, setNote] = useState("");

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
  const { open, topRef, row, goTo, picked } = useEditRows<RowKey>();
  const newDocReady = ready[newDoc];
  const whoMissing = newCustomer ? !newName.trim() : !tenant;
  const missing: RowKey | null = !validTime ? "when" : !chosen ? "item" : whoMissing ? "tenant" : null;
  const days = `${periods} ${PERIOD_UNIT[period]}`;
  const from = validTime ? { day: thDay(localToIso(start)), time: thTime(localToIso(start)) } : null;
  const to = validTime ? { day: thDay(localToIso(end)), time: thTime(localToIso(end)) } : null;
  // บัตรที่ต้องแนบยังไม่มี = ช่องแนบขึ้นใต้ชื่อเลย · มีแล้วเก็บไว้ในบรรทัดผู้เช่า
  const docStat = !newCustomer && tenant && type.doc ? docStatus(type.doc, tenant.docs, start) : null;
  const docShown = docStat && (open.has("tenant") || (ready[type.doc!] ? docStat === "missing" || docStat === "expired" : owner));
  const branchName = branches.length > 1 && branches.find((b) => b.id === branchId)?.name;

  return (
    <ActionForm action={createBooking} className="soft-cards space-y-4">
      {/* ใคร เช่าอะไร กี่วัน รวมเท่าไร: เปลี่ยนตามที่แก้ด้านล่างทันที */}
      <div ref={topRef} className="scroll-mt-20">
        <HeroCard
          title={(newCustomer ? newName.trim() : tenant?.full_name) || "ยังไม่ได้เลือกผู้เช่า"}
          sub={chosen ? [chosen.code, type.name, branchName].filter(Boolean).join(" · ") : "ยังไม่ได้เลือกของที่จะเช่า"}
          label="รวมค่าเช่าและมัดจำ"
          amount={money(total)}
        >
          {from && to && (
            <p className="mt-1 text-sm text-ink-2">
              {from.day} → {to.day} · {days}
            </p>
          )}
        </HeroCard>
      </div>

      <Card className="divide-y divide-line overflow-hidden">
        <EditRow
          {...row("when")}
          icon={CalendarDays}
          label="รับและคืนของ"
          value={from && to ? `${from.day} → ${to.day}` : "เวลาคืนของต้องหลังเวลารับของ"}
          sub={from && to && `${days} · รับ ${from.time} น. คืน ${to.time} น.`}
          need={!validTime}
        >
          <div>
            <Field label="ระบุวันรับของ" required>
              <DateTimeInput name="start_local" required aria-label="รับของ" value={start} onChange={(e) => changeStart(e.target.value)} />
            </Field>
            <PickChips
              label="ปุ่มลัดวันรับของ"
              options={[
                { key: "today", label: "วันนี้", n: 0 },
                { key: "tomorrow", label: "พรุ่งนี้", n: 1 },
              ].map((o) => {
                const day = addDays(today, o.n);
                return { key: o.key, label: o.label, on: start.slice(0, 10) === day, pick: () => changeStart(`${day}T${start.slice(11, 16) || "09:00"}`) };
              })}
            />
          </div>
          <div>
            <Field label="ระบุวันคืนของ" required>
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
        </EditRow>

        <EditRow
          {...row("item")}
          icon={Package}
          label="ของที่เช่า"
          value={chosen?.code ?? "ยังไม่ได้เลือก"}
          sub={validTime && `${type.name} · ว่าง ${freePieces.length} จาก ${pieces.length} ชิ้น`}
          need={!chosen}
          after={
            wanted &&
            chosen &&
            wanted.id !== chosen.id && (
              <div className="px-4 pb-4 sm:px-5">
                <Alert tone="warn">
                  <b>{wanted.code}</b> ไม่ว่างในช่วงนี้ เลือก <b>{chosen.code}</b> ให้แทน
                </Alert>
              </div>
            )
          }
        >
          <input type="hidden" name="unit_id" value={chosen?.id ?? ""} />
          {branches.length > 1 && (
            <Field label="สาขา">
              <select
                className="input"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setUnitId("");
                  resetMoney();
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
          {here.length === 0 && <p className="text-sm text-muted">สาขานี้ยังไม่มีของให้เช่ารายวัน</p>}
          {here.length > 1 && (
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="ประเภทของ">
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
                    "h-10 shrink-0 rounded-full border-2 px-3.5 text-sm font-semibold transition",
                    t.code === type.code ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {pieces.length > 0 && (
            <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-3">
              {pieces.map((p) => {
                const clash = clashes.get(p.id);
                const on = chosen?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!!clash}
                    onClick={() => {
                      // แตะชิ้นเดิม = แค่พับกลับ ราคาและมัดจำที่แก้ไว้ยังอยู่
                      if (!on) resetMoney();
                      setUnitId(p.id);
                      picked("item");
                    }}
                    aria-pressed={on}
                    className={clsx(
                      "min-w-0 rounded-2xl border-2 px-3 py-2.5 text-left transition",
                      clash
                        ? "cursor-not-allowed border-line bg-canvas text-muted"
                        : on
                          ? "border-ink bg-brand-soft"
                          : "border-line bg-surface hover:border-ink/30",
                    )}
                  >
                    <span className="block truncate font-semibold">{p.code}</span>
                    <span className="block text-xs">
                      {clash
                        ? isOverdueOut(clash)
                          ? `ยังไม่คืน · ${clash.tenant_name}`
                          : `ติดจองถึง ${thDay(clash.end_at)} ${thTime(clash.end_at)}`
                        : `${baht(p.effective_price)} ${RATE_PERIOD_LABEL[period]}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {pieces.length > 0 && freePieces.length === 0 && validTime && <p className="text-sm font-medium text-bad">ช่วงเวลานี้ไม่มีชิ้นว่าง ลองเปลี่ยนวัน</p>}
        </EditRow>

        <EditRow
          {...row("tenant")}
          icon={UserRound}
          label="ผู้เช่า"
          value={newCustomer ? newName.trim() || "ผู้เช่าใหม่" : (tenant?.full_name ?? "ยังไม่ได้เลือก")}
          sub={newCustomer ? newName.trim() && "ผู้เช่าใหม่" : tenant && formatPhone(tenant.phone)}
          need={whoMissing}
          after={
            !newCustomer &&
            tenant &&
            type.doc && (
              <div hidden={!docShown} className="px-4 pt-1 pb-4 sm:px-5">
                <RentalDocField key={`${tenant.id}:${type.doc}`} kind={type.doc} docs={tenant.docs} on={start} owner={owner} ready={ready[type.doc]} />
              </div>
            )
          }
        >
          {newCustomer ? (
            <>
              <input type="hidden" name="tenant_id" value="" />
              {tenants.length > 0 && (
                <button type="button" className="btn btn-outline w-full" onClick={() => setNewCustomer(false)}>
                  <UserRound className="size-4" /> เลือกผู้เช่าเดิม
                </button>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="ชื่อผู้เช่า" required>
                  <input name="new_name" data-first required maxLength={120} className="input" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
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
              {newDocReady ? (
                <DocInputs key={newDoc} kind={newDoc} label={docLabel(newDoc, { passport })} min={start.slice(0, 10) || undefined} />
              ) : (
                <RentalDocField kind={newDoc} docs={null} on={start} owner={owner} ready={false} />
              )}
            </>
          ) : (
            <TenantPicker
              inline
              tenants={tenants}
              value={tenantId}
              onChange={(id) => {
                setTenantId(id);
                picked("tenant");
              }}
              action={
                <button type="button" className="btn btn-outline shrink-0" onClick={() => setNewCustomer(true)}>
                  <UserPlus className="size-4" /> ผู้เช่าใหม่
                </button>
              }
            />
          )}
        </EditRow>

        <EditRow
          {...row("money")}
          icon={Banknote}
          label="ค่าเช่าและมัดจำ"
          value={<span className="tabular">{chosen ? `${money(rentNum)}${depositNum > 0 ? ` + มัดจำ ${money(depositNum)}` : ""}` : "ใส่ให้เมื่อเลือกของ"}</span>}
          sub={
            chosen &&
            periods > 0 && (
              <span className="tabular">{[rentEdit === null ? `${money(rate)} × ${days}` : "แก้ราคาเอง", off > 0 && `ลด ${money(off)}`].filter(Boolean).join(" · ")}</span>
            )
          }
        >
          <div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="ค่าเช่า" required>
                <input
                  name="rent_amount"
                  inputMode="decimal"
                  required
                  className="input tabular"
                  value={rent}
                  onChange={(e) => setRentEdit(e.target.value.replace(/[^\d.]/g, ""))}
                />
              </Field>
              <Field label="มัดจำ">
                <input
                  name="deposit_amount"
                  inputMode="decimal"
                  className="input tabular"
                  value={deposit}
                  onChange={(e) => setDepositEdit(e.target.value.replace(/[^\d.]/g, ""))}
                />
              </Field>
            </div>
            <p className="mt-1 text-xs text-muted">
              มัดจำคืนตอนรับของคืน{chosen && chosen.late_fee > 0 && ` · คืนช้า ปรับ ${baht(chosen.late_fee)} ต่อ${PERIOD_UNIT[period]}`}
            </p>
          </div>
          <input type="hidden" name="discount" value={String(off)} />
          <DiscountField optional base={fullRent} value={discount} onChange={setDiscount} />
        </EditRow>

        <EditRow
          {...row("pay")}
          icon={Wallet}
          label="รับเงินตอนนี้"
          value={<span className="tabular">{received > 0 ? `${money(received)} บาท` : "ยังไม่รับ"}</span>}
          sub={total > received && <span className="tabular">เก็บเพิ่มตอนส่งของ {money(total - received)}</span>}
        >
          <div role="group" aria-label="รับเงินตอนนี้" className="flex flex-wrap gap-2">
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
              className="input tabular sm:max-w-xs"
              value={payCustom}
              onChange={(e) => setPayCustom(e.target.value.replace(/[^\d.]/g, ""))}
            />
          )}
          <input type="hidden" name="received_amount" value={String(round2(received))} />
          {received > 0 && <PayMethodField />}
        </EditRow>

        <EditRow {...row("note")} icon={SlidersHorizontal} label="หมายเหตุ (ไม่ใส่ก็ได้)" value={<span className="line-clamp-1">{note.trim() || "ไม่มี"}</span>}>
          <textarea
            name="note"
            rows={2}
            maxLength={500}
            aria-label="หมายเหตุ"
            className="input min-h-0"
            placeholder="เช่น ไซซ์ที่ต้องการ ส่งของที่ไหน"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </EditRow>
      </Card>

      <FormActions>
        {missing ? (
          <button key="next" type="button" onClick={() => goTo(missing)} className="btn btn-brand min-h-12 text-base sm:min-w-64">
            {missing === "when" ? "เลือกวันคืนของ" : missing === "item" ? "เลือกของที่จะเช่า" : newCustomer ? "ใส่ชื่อผู้เช่า" : "เลือกผู้เช่า"}
          </button>
        ) : (
          // บอกยอดที่จะบันทึกว่ารับแล้วไว้บนปุ่ม: ตั้งต้นคือรับทั้งหมด ถ้ายังไม่ได้รับจะได้เห็นก่อนกด
          <SubmitButton key="save" className="btn btn-brand min-h-12 text-base sm:min-w-64" pendingText="กำลังบันทึกการจอง…">
            <span>
              บันทึกการจอง <span className="tabular whitespace-nowrap">· {received > 0 ? `รับ ${baht(received)}` : "ยังไม่รับเงิน"}</span>
            </span>
          </SubmitButton>
        )}
      </FormActions>
    </ActionForm>
  );
}
