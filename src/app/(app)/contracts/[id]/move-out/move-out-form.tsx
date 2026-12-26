"use client";

import { ArtIcon } from "@/components/art-icon";
import clsx from "clsx";
import { CalendarDays, Droplets, LogOut, Plus, Trash2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Card, CardHeader, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { money, thDate } from "@/lib/format";
import { fmtMeter, METER_LABEL, type MeterKind, type Rates, utilityItem } from "@/lib/meter-calc";
import { computeTax, type TaxChoice } from "@/lib/tax";
import { moveOut } from "./actions";
import { MoveOutSteps } from "./move-out-steps";
import { DateInput } from "@/components/ui/date-input";
import { roundMoney } from "@/lib/money";
import { type OpenBill, settleOpenBills, splitRentCredit } from "@/lib/move-out";

export type MoveOutMeter = {
  kind: MeterKind;
  prev: { value: number; date: string } | null;
  /** ใส่เลขวันย้ายออกแล้ว คิดหน่วยตั้งแต่เลขนี้ (null = ยังไม่มีเลขตั้งต้นของผู้เช่าคนนี้) */
  base: { value: number; date: string } | null;
  /** เลขของวันย้ายออกที่จดไว้แล้ว */
  cur: { value: number; billed: boolean } | null;
  /** ค่าน้ำ/ไฟที่จดไว้แล้วแต่ยังไม่ได้เก็บ (ถ้าไม่ใส่เลขวันย้ายออก) */
  pending: { usage: number; amount: number; to: number } | null;
  /** ตั้งราคาไว้ */
  priced: boolean;
};

type Extra = { key: number; description: string; amount: string };

const ICON: Record<MeterKind, typeof Droplets> = { water: Droplets, electric: Zap };
const METER_WORD: Record<MeterKind, string> = { water: "มิเตอร์น้ำ", electric: "มิเตอร์ไฟ" };
const PRESETS = ["ค่าทำความสะอาด", "ค่าซ่อมแซม", "ค่าเสียหาย", "ค่ากุญแจ/คีย์การ์ด", "ค่าปรับผิดสัญญา"];
const r2 = roundMoney;
const toNum = (v: string) => {
  const t = v.replace(/,/g, "").trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

export function MoveOutForm({
  contract,
  date,
  maxDate,
  today,
  unpaid,
  rent,
  credit,
  late,
  meters,
  rates,
  tax,
  vatRate,
}: {
  contract: { id: string; unit_code: string; tenant_name: string; start_date: string; end_date: string; deposit_balance: number };
  date: string;
  maxDate: string;
  today: string;
  unpaid: OpenBill[];
  rent: { description: string; amount: number } | null;
  /** ออกบิลค่าเช่าเลยวันย้ายออกไปแล้ว: ค่าเช่าส่วนที่เกิน (คืนให้ผู้เช่า) */
  credit: { amount: number; billedUntil: string; months: number; days: number } | null;
  late: { invoice_no: string; days: number; rate: number; amount: number; agreed?: boolean }[];
  meters: MoveOutMeter[];
  rates: Rates;
  tax: TaxChoice;
  vatRate: number;
}) {
  const router = useRouter();
  const [navPending, startNav] = useTransition();
  const [rentOn, setRentOn] = useState(Boolean(rent));
  const [rentAmount, setRentAmount] = useState(rent ? rent.amount.toFixed(2) : "");
  const [lateOn, setLateOn] = useState(late.length > 0);
  const [creditOn, setCreditOn] = useState(Boolean(credit));
  const [creditAmount, setCreditAmount] = useState(credit ? credit.amount.toFixed(2) : "");
  const [meterVals, setMeterVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(meters.map((m) => [m.kind, m.cur ? String(m.cur.value) : ""])),
  );
  const [extras, setExtras] = useState<Extra[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const balance = contract.deposit_balance;
  const [useDeposit, setUseDeposit] = useState(balance > 0);
  const [refund, setRefund] = useState<"transfer" | "cash" | "">("transfer");

  // ---- ยอดบิลสุดท้าย (ประมาณจากที่กรอก · เซิร์ฟเวอร์คำนวณซ้ำตอนบันทึก) ----
  const rentValue = rentOn ? (toNum(rentAmount) ?? 0) : 0;
  const lateTotal = lateOn ? r2(late.reduce((a, f) => a + f.amount, 0)) : 0;
  const meterInfo = meters.map((m) => {
    const raw = meterVals[m.kind] ?? "";
    const v = toNum(raw);
    const bad = v !== null && (Number.isNaN(v) || v < 0);
    if (m.cur?.billed) return { m, v, bad: false, usage: null, amount: 0, note: "ออกบิลค่านี้ไปแล้ว" };
    if (v === null || bad) {
      // ไม่ใส่เลขวันย้ายออก: ยังเก็บเลขที่จดไว้แล้วแต่ยังไม่ได้คิด
      return { m, v, bad, usage: m.pending?.usage ?? null, amount: m.pending?.amount ?? 0, note: null };
    }
    if (!m.base) return { m, v, bad, usage: null, amount: 0, note: "ยังไม่มีเลขตั้งต้นของผู้เช่าคนนี้ คิดเงินไม่ได้ (ใส่เป็นรายการเพิ่มเองได้)" };
    const usage = r2(v - m.base.value);
    if (usage < 0) return { m, v, bad: true, usage, amount: 0, note: `น้อยกว่าเลขเดิม (${fmtMeter(m.base.value)}) ตรวจเลขอีกครั้ง` };
    const est = m.priced ? utilityItem(m.kind, usage, m.base.value, v, rates) : { amount: 0, item: null };
    return { m, v, bad, usage, amount: est.item ? est.amount : 0, note: null, min: est.item?.description.includes("ขั้นต่ำ") ?? false };
  });
  const meterTotal = r2(meterInfo.reduce((a, x) => a + x.amount, 0));
  const extraValues = extras.map((e) => ({ ...e, n: toNum(e.amount) }));
  const extraTotal = r2(extraValues.reduce((a, e) => a + (e.n && e.n > 0 ? e.n : 0), 0));
  const charges = r2(rentValue + lateTotal + meterTotal + extraTotal);
  // ค่าเช่าที่คืน: หักในบิลสุดท้ายได้ไม่เกินค่าใช้จ่าย ส่วนที่เกินลดบิลที่ยังค้างก่อน
  // เหลือจึงคืนเป็นเงินพร้อมเงินประกัน (เซิร์ฟเวอร์คิดซ้ำแบบเดียวกัน)
  const creditValue = creditOn ? (toNum(creditAmount) ?? 0) : 0;
  const creditBad = creditOn && credit !== null && (Number.isNaN(creditValue) || creditValue < 0 || creditValue > credit.amount);
  const split = splitRentCredit(creditBad ? 0 : creditValue, charges);
  const itemsSum = r2(charges - split.discount);
  const finalTotal = itemsSum > 0 ? computeTax(itemsSum, tax, vatRate).total : 0;
  const taxed = tax.vat || tax.wht;
  const open = settleOpenBills(unpaid, split.extra);
  const creditCash = open.cash > 0 ? (taxed ? computeTax(open.cash, tax, vatRate).total : open.cash) : 0;
  const creditOnBills = r2(open.bills.reduce((a, b) => a + b.creditTotal, 0));

  // ---- เงินประกัน ----
  const oldAll = r2(open.bills.reduce((a, u) => a + u.owed, 0));
  const settle = useDeposit ? Math.min(balance, r2(oldAll + finalTotal)) : 0;
  const leftover = r2(balance - settle);
  const owed = r2(oldAll + finalTotal - settle);
  const anyBadMeter = meterInfo.some((x) => x.bad);
  const blocked = anyBadMeter || creditBad;

  const go = (d: string) => startNav(() => router.push(`/contracts/${contract.id}/move-out${d === today ? "" : `?date=${d}`}`));

  function addExtra(description = "") {
    setExtras((xs) => [...xs, { key: nextKey, description, amount: "" }]);
    setNextKey((k) => k + 1);
  }

  return (
    <ActionForm action={moveOut} className={clsx("space-y-4", navPending && "opacity-60 transition-opacity")} resetOnSuccess={false}>
      <input type="hidden" name="contract_id" value={contract.id} />
      <input type="hidden" name="moved_out_on" value={date} />

      <MoveOutSteps
        ids={["mo-date", ...(unpaid.length > 0 ? ["mo-bills"] : []), "mo-costs", "mo-deposit", "mo-confirm"]}
        badId={blocked ? "mo-costs" : null}
      />

      {/* 1) วันที่และประเภท */}
      <Card id="mo-date" className="scroll-mt-40 lg:scroll-mt-28">
        <CardHeader title="1. วันย้ายออก" description="เปลี่ยนวันที่แล้ว ระบบคิดค่าเช่า ค่าปรับ และค่าน้ำไฟถึงวันนั้นให้ใหม่" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Field label="วันที่ย้ายออก" required hint={`สัญญา ${thDate(contract.start_date)} – ${thDate(contract.end_date)}`}>
            <span className="relative flex items-center">
              <CalendarDays className="pointer-events-none absolute left-3 size-4 text-ink-2" />
              <DateInput
               
                value={date}
                min={contract.start_date}
                max={maxDate}
                onChange={(e) => e.target.value && go(e.target.value)}
                className="input tabular pl-9"
              />
            </span>
          </Field>
          <fieldset>
            <legend className="label">ประเภท</legend>
            <div className="grid gap-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2 has-checked:border-ink has-checked:bg-brand-soft">
                <input type="radio" name="status" value="ended" defaultChecked className="size-4 accent-ink" />
                <span className="text-sm">
                  <b>ย้ายออกตามปกติ</b> <span className="text-muted">ครบสัญญา / แจ้งล่วงหน้าแล้ว</span>
                </span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2 has-checked:border-ink has-checked:bg-brand-soft">
                <input type="radio" name="status" value="cancelled" className="size-4 accent-ink" />
                <span className="text-sm">
                  <b>ยกเลิกสัญญาก่อนกำหนด</b> <span className="text-muted">บอกเลิก / ผิดเงื่อนไข</span>
                </span>
              </label>
            </div>
          </fieldset>
          <Field label="เหตุผล / หมายเหตุ" className="sm:col-span-2">
            <input name="note" className="input" maxLength={300} placeholder="เช่น ย้ายที่ทำงาน · คืนกุญแจครบ 2 ดอก" />
          </Field>
        </div>
      </Card>

      {/* 2) บิลที่ยังค้าง */}
      {unpaid.length > 0 && (
        <Card id="mo-bills" className="scroll-mt-40 lg:scroll-mt-28">
          <CardHeader title="2. บิลที่ยังค้างชำระ" description="ค้างอยู่ก่อนย้ายออก หักจากเงินประกันได้ในข้อ 4" />
          <ul className="divide-y divide-line text-sm">
            {open.bills.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                <span className="min-w-0">
                  <Link href={`/invoices/${u.id}`} className="font-medium underline underline-offset-2">
                    {u.invoice_no}
                  </Link>
                  <span className="block text-xs text-muted">
                    ครบกำหนด {thDate(u.due_date)}
                  </span>
                  {u.waived > 0 && <span className="block text-xs text-ok">ไม่เก็บเงินประกันที่ยังไม่จ่าย −{money(u.waived)}</span>}
                  {u.creditTotal > 0 && <span className="block text-xs text-ok">หักค่าเช่าหลังวันย้ายออก −{money(u.creditTotal)}</span>}
                </span>
                <span className="shrink-0 text-right">
                  {u.owed !== u.outstanding && <span className="tabular block text-xs text-muted line-through">{money(u.outstanding)}</span>}
                  <span className={clsx("tabular font-semibold", u.owed > 0 ? "text-bad" : "text-ok")}>{money(u.owed)}</span>
                </span>
              </li>
            ))}
            <li className="flex justify-between gap-3 bg-canvas/60 px-4 py-2.5 font-semibold sm:px-5">
              <span>รวมค้างชำระ</span>
              <span className="tabular">{money(oldAll)}</span>
            </li>
          </ul>
        </Card>
      )}

      {/* 3) ค่าใช้จ่ายตอนย้ายออก */}
      <Card id="mo-costs" className="scroll-mt-40 lg:scroll-mt-28">
        <CardHeader
          title={`${unpaid.length ? 3 : 2}. ค่าใช้จ่ายตอนย้ายออก`}
          description="ออกเป็นบิลสุดท้ายใบเดียว ติ๊กออกหรือแก้ยอดได้"
        />
        <div className="space-y-3 p-4 sm:p-5">
          {rent && (
            <div className="rounded-xl border border-line p-3">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  name="rent_on"
                  value="1"
                  checked={rentOn}
                  onChange={(e) => setRentOn(e.target.checked)}
                  className="mt-0.5 size-4 accent-ink"
                />
                <span className="min-w-0 flex-1 text-sm">
                  <b>ค่าเช่าถึงวันย้ายออก</b>
                  <span className="block text-xs text-muted">{rent.description} · ยังไม่ได้ออกบิล</span>
                </span>
              </label>
              {rentOn && (
                <div className="mt-2 flex items-center gap-2 pl-6.5">
                  <input
                    name="rent_amount"
                    value={rentAmount}
                    onChange={(e) => setRentAmount(e.target.value)}
                    inputMode="decimal"
                    className="input tabular h-10 max-w-40 text-right"
                    aria-label="ยอดค่าเช่าถึงวันย้ายออก"
                  />
                  <span className="text-sm text-muted">บาท</span>
                  {toNum(rentAmount) !== rent.amount && (
                    <button type="button" className="text-xs underline" onClick={() => setRentAmount(rent.amount.toFixed(2))}>
                      คืนค่าที่คำนวณ ({money(rent.amount)})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {credit && (
            <div className="rounded-xl border border-line p-3">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  name="credit_on"
                  value="1"
                  checked={creditOn}
                  onChange={(e) => setCreditOn(e.target.checked)}
                  className="mt-0.5 size-4 accent-ink"
                />
                <span className="min-w-0 flex-1 text-sm">
                  <b>คืนค่าเช่าหลังวันย้ายออก</b>
                  <span className="block text-xs text-muted">
                    ออกบิลค่าเช่าถึง {thDate(credit.billedUntil)} แล้ว · เกินวันย้ายออก{" "}
                    {[credit.months && `${credit.months} เดือน`, credit.days && `${credit.days} วัน`].filter(Boolean).join(" ")}
                  </span>
                </span>
              </label>
              {creditOn && (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-6.5">
                    <span className="text-sm text-muted">−</span>
                    <input
                      name="credit_amount"
                      value={creditAmount}
                      onChange={(e) => setCreditAmount(e.target.value)}
                      inputMode="decimal"
                      className={clsx("input tabular h-10 max-w-40 text-right", creditBad && "border-bad")}
                      aria-label="ยอดค่าเช่าที่คืน"
                      aria-invalid={creditBad || undefined}
                    />
                    <span className="text-sm text-muted">บาท</span>
                    {toNum(creditAmount) !== credit.amount && (
                      <button type="button" className="text-xs underline" onClick={() => setCreditAmount(credit.amount.toFixed(2))}>
                        คืนค่าที่คำนวณ ({money(credit.amount)})
                      </button>
                    )}
                  </div>
                  <p className={clsx("mt-1 pl-6.5 text-xs", creditBad ? "font-medium text-bad" : "text-muted")}>
                    {creditBad
                      ? `ใส่ 0 – ${money(credit.amount)} บาท`
                      : [
                          split.discount > 0 && `หักในบิลสุดท้าย ${money(split.discount)}`,
                          creditOnBills > 0 && `หักจากบิลที่ค้าง ${money(creditOnBills)}`,
                          creditCash > 0 && `คืนเป็นเงิน ${money(creditCash)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </>
              )}
            </div>
          )}

          {meters.map((m, i) => {
            const x = meterInfo[i];
            const Icon = ICON[m.kind];
            const locked = Boolean(m.cur?.billed);
            return (
              <div key={m.kind} className="rounded-xl border border-line p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Icon className="size-4 text-muted" /> {METER_LABEL[m.kind]}งวดสุดท้าย
                  </span>
                  <span className="tabular truncate text-xs text-muted">
                    {m.prev ? `ครั้งก่อน ${fmtMeter(m.prev.value)} · ${thDate(m.prev.date)}` : "ยังไม่เคยจด"}
                  </span>
                </div>
                <input
                  name={`meter_${m.kind}`}
                  value={meterVals[m.kind] ?? ""}
                  onChange={(e) => setMeterVals((s) => ({ ...s, [m.kind]: e.target.value }))}
                  disabled={locked}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={`เลข${METER_WORD[m.kind]}วันย้ายออก`}
                  aria-label={`เลข${METER_WORD[m.kind]}วันย้ายออก`}
                  aria-invalid={x.bad || undefined}
                  className={clsx("input tabular h-11 text-lg font-semibold", x.bad && "border-bad")}
                />
                <p className={clsx("mt-1 text-xs", x.bad ? "font-medium text-bad" : "text-muted")}>
                  {x.note ??
                    (x.bad && x.v !== null && Number.isNaN(x.v)
                      ? "ใส่เป็นตัวเลข"
                      : x.v === null
                        ? m.pending
                          ? `ยังไม่ได้เก็บ ${fmtMeter(m.pending.usage)} หน่วย (ถึงเลข ${fmtMeter(m.pending.to)})${m.pending.amount ? ` = ${money(m.pending.amount)} บาท` : ""} · ใส่เลขวันย้ายออกเพื่อคิดถึงวันนี้`
                          : "ไม่ใส่ = ไม่คิดค่านี้"
                        : x.usage !== null
                          ? `ใช้ ${fmtMeter(x.usage)} หน่วย (จาก ${fmtMeter(m.base!.value)} · ${thDate(m.base!.date)})${
                              m.priced ? ` = ${money(x.amount)} บาท${"min" in x && x.min ? " (ขั้นต่ำ)" : ""}` : " · ยังไม่ได้ตั้งราคา ไม่คิดเงิน"
                            }`
                          : "")}
                </p>
              </div>
            );
          })}

          {late.length > 0 && (
            <div className="rounded-xl border border-line p-3">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  name="late_on"
                  value="1"
                  checked={lateOn}
                  onChange={(e) => setLateOn(e.target.checked)}
                  className="mt-0.5 size-4 accent-ink"
                />
                <span className="min-w-0 flex-1 text-sm">
                  <b>ค่าปรับจ่ายช้า</b> <span className="tabular font-semibold">{money(late.reduce((a, f) => a + f.amount, 0))}</span>
                  {late.map((f) => (
                    <span key={f.invoice_no} className="block text-xs text-muted">
                      {f.invoice_no}: {f.agreed ? `ตกลงกันไว้ ${money(f.amount)} บาท` : `${f.days} วัน × ${money(f.rate)} บาท`}
                    </span>
                  ))}
                </span>
              </label>
            </div>
          )}

          {/* รายการเพิ่ม: ค่าทำความสะอาด ค่าซ่อม ฯลฯ */}
          {extraValues.map((e) => (
            <div key={e.key} className="flex items-start gap-2">
              <input
                name="extra_desc"
                value={e.description}
                onChange={(ev) => setExtras((xs) => xs.map((x) => (x.key === e.key ? { ...x, description: ev.target.value } : x)))}
                className="input h-11 min-w-0 flex-1"
                placeholder="รายการ เช่น ค่าทำความสะอาด"
                maxLength={120}
                required
                aria-label="รายการค่าใช้จ่าย"
              />
              <input
                name="extra_amount"
                value={e.amount}
                onChange={(ev) => setExtras((xs) => xs.map((x) => (x.key === e.key ? { ...x, amount: ev.target.value } : x)))}
                className={clsx("input tabular h-11 w-28 text-right", e.n !== null && !(e.n > 0) && "border-bad")}
                placeholder="บาท"
                inputMode="decimal"
                required
                aria-label={`ยอด ${e.description || "รายการ"}`}
              />
              <button
                type="button"
                onClick={() => setExtras((xs) => xs.filter((x) => x.key !== e.key))}
                className="grid size-11 shrink-0 place-items-center rounded-xl border border-line text-muted hover:text-bad"
                aria-label="ลบรายการ"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {PRESETS.filter((p) => !extras.some((e) => e.description === p)).map((p) => (
              <button key={p} type="button" onClick={() => addExtra(p)} className="min-h-9 rounded-full border border-line px-3 text-sm hover:border-ink/40">
                + {p}
              </button>
            ))}
            <button type="button" onClick={() => addExtra()} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-ink/40 px-3 text-sm font-medium">
              <Plus className="size-3.5" /> รายการอื่น
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
            <span className="font-semibold">รวมบิลสุดท้าย</span>
            <span className="tabular text-lg font-bold">{money(finalTotal)}</span>
          </div>
          {split.discount > 0 && (
            <p className="-mt-2 text-right text-xs text-muted">หักค่าเช่าที่คืนแล้ว {money(split.discount)}</p>
          )}
          {taxed && itemsSum > 0 && (
            <p className="-mt-2 text-right text-xs text-muted">
              รวมภาษีตามบิลก่อนหน้าของสัญญานี้ ({[tax.vat && `VAT ${vatRate}%${tax.inclusive ? " รวมในราคา" : ""}`, tax.wht && "หัก ณ ที่จ่าย 5%"].filter(Boolean).join(" · ")}) · รายการรวม {money(itemsSum)}
            </p>
          )}
        </div>
      </Card>

      {/* 4) เงินประกัน */}
      <Card id="mo-deposit" className="scroll-mt-40 lg:scroll-mt-28">
        <CardHeader title={`${unpaid.length ? 4 : 3}. เงินประกันและเงินคืน`} />
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-muted">เงินประกันที่ถือไว้</span>
            <span className="tabular font-semibold">{money(balance)}</span>
          </div>
          {balance > 0 ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line p-3 has-checked:border-ink has-checked:bg-brand-soft">
              <input
                type="checkbox"
                name="use_deposit"
                value="1"
                checked={useDeposit}
                onChange={(e) => setUseDeposit(e.target.checked)}
                className="mt-0.5 size-4 accent-ink"
              />
              <span className="text-sm">
                <b>หักเงินประกันชำระยอดค้างทั้งหมด</b>
                <span className="block text-xs text-muted">บิลค้างและบิลสุดท้าย ใบเก่าก่อน · บันทึกเป็นการรับชำระ “หักจากเงินประกัน” ให้อัตโนมัติ</span>
              </span>
            </label>
          ) : (
            <p className="text-sm text-muted">ไม่มีเงินประกันคงเหลือ</p>
          )}

          <dl className="space-y-1.5 rounded-xl bg-canvas px-3.5 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">ยอดที่ต้องชำระทั้งหมด</dt>
              <dd className="tabular font-medium">{money(r2(oldAll + finalTotal))}</dd>
            </div>
            {settle > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">หักจากเงินประกัน</dt>
                <dd className="tabular font-medium">−{money(settle)}</dd>
              </div>
            )}
            {creditCash > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">คืนค่าเช่าส่วนที่จ่ายเกิน</dt>
                <dd className="tabular font-medium">+{money(creditCash)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-line pt-1.5 text-base font-bold">
              {owed > 0 ? (
                <>
                  <dt className="text-bad">ผู้เช่าต้องจ่ายเพิ่ม</dt>
                  <dd className="tabular text-bad">{money(owed)}</dd>
                </>
              ) : (
                <>
                  <dt>{creditCash > 0 ? "คืนเงินให้ผู้เช่า" : "คืนเงินประกันให้ผู้เช่า"}</dt>
                  <dd className="tabular text-ok">{money(r2(leftover + creditCash))}</dd>
                </>
              )}
            </div>
          </dl>
          {owed > 0 && (
            <p className="text-xs text-muted">
              บิลที่ยังค้างจะอยู่ในระบบต่อ รับเงินได้ที่หน้าบิลตามปกติ
            </p>
          )}

          {leftover <= 0 && owed <= 0 && creditCash > 0 && (
            <p className="text-xs text-muted">คืนค่าเช่าส่วนที่จ่ายเกินให้ผู้เช่าเอง ระบบบันทึกไว้ในใบสรุปย้ายออก</p>
          )}
          {leftover > 0 && (
            <fieldset>
              <legend className="label">
                คืนเงิน {money(r2(leftover + creditCash))} บาท
                {creditCash > 0 && <span className="font-normal text-muted"> (เงินประกัน {money(leftover)} + ค่าเช่า {money(creditCash)})</span>}
              </legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["transfer", "โอนคืนแล้ว", "transfer"],
                    ["cash", "คืนเงินสดแล้ว", "cash"],
                    ["", "ยังไม่คืน (คืนทีหลัง)", "expiring"],
                  ] as const
                ).map(([v, label, art]) => (
                  <label
                    key={v || "later"}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm has-checked:border-ink has-checked:bg-brand-soft"
                  >
                    <input
                      type="radio"
                      name="refund_method"
                      value={v}
                      checked={refund === v}
                      onChange={() => setRefund(v)}
                      className="size-4 shrink-0 accent-ink"
                    />
                    <ArtIcon name={art} className="size-7 shrink-0" />
                    {label}
                  </label>
                ))}
              </div>
              {refund === "transfer" && (
                <input name="refund_reference" className="input mt-2" maxLength={100} placeholder="เลขอ้างอิงการโอน / บัญชีที่โอนคืน (ไม่บังคับ)" />
              )}
              {refund === "" && <p className="mt-1.5 text-xs text-muted">คืนทีหลังได้ที่หน้าสัญญา ปุ่ม “คืน / หักเงินประกัน”</p>}
            </fieldset>
          )}
        </div>
      </Card>

      {anyBadMeter && <Alert tone="bad">แก้เลขมิเตอร์ที่ขึ้นสีแดงก่อนยืนยัน</Alert>}
      {creditBad && <Alert tone="bad">แก้ยอดค่าเช่าที่คืนก่อนยืนยัน</Alert>}
      <Card id="mo-confirm" className="scroll-mt-40 lg:scroll-mt-28 space-y-3 p-4 sm:p-5">
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" name="confirm" value="1" required className="mt-0.5 size-4 accent-ink" />
          <span>
            ตรวจรายการแล้ว ยืนยันย้ายออก ห้อง <b>{contract.unit_code}</b> ({contract.tenant_name})
            <span className="block text-xs text-muted">
              ระบบจะ{itemsSum > 0 ? "ออกบิลสุดท้าย " : ""}
              {settle > 0 ? "หักเงินประกัน " : ""}
              {leftover > 0 && refund ? "บันทึกคืนเงิน " : ""}ปิดสัญญา และห้องกลับเป็นว่าง · ทำย้อนกลับไม่ได้
            </span>
          </span>
        </label>
        <SubmitButton className="btn btn-danger w-full sm:w-auto" pendingText="กำลังบันทึกการย้ายออก…" disabled={blocked}>
          <LogOut className="size-4" /> ยืนยันย้ายออก
        </SubmitButton>
      </Card>
    </ActionForm>
  );
}
