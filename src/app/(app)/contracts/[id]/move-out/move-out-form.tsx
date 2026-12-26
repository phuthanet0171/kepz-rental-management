"use client";

import clsx from "clsx";
import { Banknote, CalendarDays, ChevronLeft, Droplets, Gauge, LogOut, Plus, Trash2, Wrench, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Card, Field, FormActions } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { DateInput } from "@/components/ui/date-input";
import { IconSteps } from "@/components/ui/icon-steps";
import { PickChips } from "@/components/ui/pick-chips";
import { money, thDate } from "@/lib/format";
import { fmtMeter, METER_LABEL, type MeterKind, type Rates, utilityItem } from "@/lib/meter-calc";
import { roundMoney } from "@/lib/money";
import { type OpenBill, settleOpenBills, splitRentCredit } from "@/lib/move-out";
import { computeTax, type TaxChoice } from "@/lib/tax";
import type { ActionState } from "@/lib/types";
import { moveOut } from "./actions";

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

/** fixed = มาจากปุ่มลัด (ชื่อรายการไม่ต้องพิมพ์) */
type Extra = { key: number; description: string; amount: string; fixed: boolean };
type StepKey = "date" | "meter" | "extra" | "money";

const FORM_ID = "move-out-form";
const STEP: Record<StepKey, { icon: LucideIcon; label: string }> = {
  date: { icon: CalendarDays, label: "วันย้าย" },
  meter: { icon: Gauge, label: "มิเตอร์" },
  extra: { icon: Wrench, label: "ค่าเสียหาย" },
  money: { icon: Banknote, label: "คืนเงิน" },
};
const ICON: Record<MeterKind, LucideIcon> = { water: Droplets, electric: Zap };
const METER_WORD: Record<MeterKind, string> = { water: "มิเตอร์น้ำ", electric: "มิเตอร์ไฟ" };
const PRESETS = ["ค่าทำความสะอาด", "ค่าซ่อมแซม", "ค่าเสียหาย", "ค่ากุญแจ/คีย์การ์ด", "ค่าปรับผิดสัญญา"];
const REFUND = [
  ["transfer", "โอนคืนแล้ว"],
  ["cash", "คืนเงินสดแล้ว"],
  ["", "คืนทีหลัง"],
] as const;
const r2 = roundMoney;
const toNum = (v: string) => {
  const t = v.replace(/,/g, "").trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const seedMeters = (meters: MoveOutMeter[]): Record<string, string> =>
  Object.fromEntries(meters.map((m) => [m.kind, m.cur ? String(m.cur.value) : ""]));

/** หนึ่งบรรทัดของรายการหักเงิน */
function Line({ label, sub, children }: { label: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-h-13 items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-[15px]">{label}</div>
        {sub && <div className="text-[13px] text-muted">{sub}</div>}
      </div>
      <div className="tabular shrink-0 text-right font-semibold">{children}</div>
    </li>
  );
}

/** สวิตช์ในฟอร์ม: เปิด = ส่ง name=1 */
function FormSwitch({ name, on, set, label, sub }: { name: string; on: boolean; set: (v: boolean) => void; label: ReactNode; sub?: ReactNode }) {
  return (
    <>
      {on && <input type="hidden" name={name} value="1" />}
      <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex min-h-13 w-full items-center justify-between gap-3 py-2 text-left">
        <span className="min-w-0">
          <span className="block text-[15px]">{label}</span>
          {sub && <span className="block text-[13px] text-muted">{sub}</span>}
        </span>
        <span className={clsx("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-ink" : "bg-line")}>
          <span className={clsx("absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
        </span>
      </button>
    </>
  );
}

/** ปุ่มแดงในหน้าต่างยืนยัน · บันทึกไม่สำเร็จ (ended เปลี่ยน) = ปิดหน้าต่าง ให้เห็นข้อความบนฟอร์ม */
function ConfirmButton({ ended, close }: { ended: number; close: () => void }) {
  const first = useRef(ended);
  useEffect(() => {
    if (ended !== first.current) close();
  }, [ended, close]);
  return (
    <SubmitButton form={FORM_ID} name="confirm" value="1" className="btn min-h-12 w-full bg-bad text-base text-white hover:bg-bad/90" pendingText="กำลังบันทึกการย้ายออก…">
      <LogOut className="size-4.5" /> ยืนยันย้ายออก
    </SubmitButton>
  );
}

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
  const [step, setStep] = useState<StepKey>("date");
  const [status, setStatus] = useState<"ended" | "cancelled">("ended");
  const [rentAmount, setRentAmount] = useState(rent ? money(rent.amount) : "");
  const [lateOn, setLateOn] = useState(true);
  const [creditAmount, setCreditAmount] = useState(credit ? money(credit.amount) : "");
  const [seed, setSeed] = useState(() => seedMeters(meters));
  const [meterVals, setMeterVals] = useState(seed);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [nextKey, setNextKey] = useState(1);
  /** กดต่อไปทั้งที่ยังใส่ค่าเสียหายไม่ครบ: เริ่มเตือนช่องที่ว่าง */
  const [tried, setTried] = useState(false);
  const balance = contract.deposit_balance;
  const [useDeposit, setUseDeposit] = useState(balance > 0);
  const [refund, setRefund] = useState<"transfer" | "cash" | "">("transfer");
  /** จำนวนครั้งที่ส่งบันทึกแล้วได้คำตอบกลับมา */
  const [ended, setEnded] = useState(0);

  // เปลี่ยนวันย้ายออก: ยอดที่คิดจากวันที่เริ่มใหม่ ส่วนที่กรอกเอง (ค่าเสียหาย หมายเหตุ เลขมิเตอร์) ยังอยู่
  const [forDate, setForDate] = useState(date);
  if (forDate !== date) {
    const fresh = seedMeters(meters);
    setForDate(date);
    setRentAmount(rent ? money(rent.amount) : "");
    setCreditAmount(credit ? money(credit.amount) : "");
    setMeterVals((v) =>
      Object.fromEntries(meters.map((m) => [m.kind, m.cur || (v[m.kind] ?? "") === (seed[m.kind] ?? "") ? fresh[m.kind] : v[m.kind]])),
    );
    setSeed(fresh);
  }

  // ---- ยอดบิลสุดท้าย (ประมาณจากที่กรอก · เซิร์ฟเวอร์คำนวณซ้ำตอนบันทึก) ----
  const rentNum = rent ? (toNum(rentAmount) ?? 0) : 0;
  const rentBad = Number.isNaN(rentNum) || rentNum < 0;
  const rentValue = rentBad ? 0 : r2(rentNum);
  const lateAll = r2(late.reduce((a, f) => a + f.amount, 0));
  const lateTotal = lateOn ? lateAll : 0;
  const meterInfo = meters.map((m) => {
    const v = toNum(meterVals[m.kind] ?? "");
    const bad = v !== null && (Number.isNaN(v) || v < 0);
    if (m.cur?.billed) return { m, v, bad: false, usage: null, amount: 0, note: "ออกบิลค่านี้ไปแล้ว" };
    if (v === null || bad) {
      // ไม่ใส่เลขวันย้ายออก: ยังเก็บเลขที่จดไว้แล้วแต่ยังไม่ได้คิด
      return { m, v, bad, usage: m.pending?.usage ?? null, amount: m.pending?.amount ?? 0, note: null };
    }
    if (!m.base) return { m, v, bad, usage: null, amount: 0, note: "ไม่มีเลขตั้งต้นของผู้เช่าคนนี้ คิดเงินไม่ได้ เพิ่มเป็นรายการเองได้ในขั้นถัดไป" };
    const usage = r2(v - m.base.value);
    if (usage < 0) return { m, v, bad: true, usage, amount: 0, note: `น้อยกว่าเลขเดิม (${fmtMeter(m.base.value)}) ตรวจเลขอีกครั้ง` };
    const est = m.priced ? utilityItem(m.kind, usage, m.base.value, v, rates) : { amount: 0, item: null };
    return { m, v, bad, usage, amount: est.item ? est.amount : 0, note: null, min: est.item?.description.includes("ขั้นต่ำ") ?? false };
  });
  const meterTotal = r2(meterInfo.reduce((a, x) => a + x.amount, 0));
  const extraValues = extras.map((e) => ({ ...e, n: toNum(e.amount) }));
  const extraBad = extraValues.some((e) => !e.description.trim() || !(e.n && e.n > 0));
  const extraTotal = r2(extraValues.reduce((a, e) => a + (e.n && e.n > 0 ? e.n : 0), 0));
  const charges = r2(rentValue + lateTotal + meterTotal + extraTotal);
  // ค่าเช่าที่คืน: หักในบิลสุดท้ายได้ไม่เกินค่าใช้จ่าย ส่วนที่เกินลดบิลที่ยังค้างก่อน
  // เหลือจึงคืนเป็นเงินพร้อมเงินประกัน (เซิร์ฟเวอร์คิดซ้ำแบบเดียวกัน)
  const creditValue = credit ? (toNum(creditAmount) ?? 0) : 0;
  const creditBad = credit !== null && (Number.isNaN(creditValue) || creditValue < 0 || creditValue > credit.amount);
  const split = splitRentCredit(creditBad ? 0 : creditValue, charges);
  const itemsSum = r2(charges - split.discount);
  const finalTotal = itemsSum > 0 ? computeTax(itemsSum, tax, vatRate).total : 0;
  const taxed = tax.vat || tax.wht;
  const taxDiff = r2(finalTotal - itemsSum);
  const open = settleOpenBills(unpaid, split.extra);
  const creditCash = open.cash > 0 ? (taxed ? computeTax(open.cash, tax, vatRate).total : open.cash) : 0;
  const creditOnBills = r2(open.bills.reduce((a, b) => a + b.creditTotal, 0));

  // ---- เงินประกัน ----
  const oldAll = r2(open.bills.reduce((a, u) => a + u.owed, 0));
  const due = r2(oldAll + finalTotal);
  const settle = useDeposit ? Math.min(balance, due) : 0;
  const leftover = r2(balance - settle);
  const owed = r2(due - settle);
  const back = r2(leftover + creditCash);
  const netLabel = owed > 0 ? "ผู้เช่าต้องจ่ายเพิ่ม" : "คืนเงินให้ผู้เช่า";
  const net = money(owed > 0 ? owed : back);

  // ---- ขั้นตอน ----
  const steps: StepKey[] = ["date", ...(meters.length ? (["meter"] as const) : []), "extra", "money"];
  // เปลี่ยนวันแล้วขั้นมิเตอร์หายไป: ไปขั้นถัดไปแทน
  const now: StepKey = steps.includes(step) ? step : "extra";
  const at = steps.indexOf(now);
  const meterBad = meterInfo.some((x) => x.bad);
  const badStep: StepKey | null = meterBad ? "meter" : extraBad ? "extra" : rentBad || creditBad ? "money" : null;

  const goTo = (k: StepKey) => {
    setStep(k);
    // ขั้นใหม่เริ่มอ่านจากบนสุดเสมอ
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      document.getElementById("mo-head")?.focus({ preventScroll: true });
    });
  };
  const next = () => {
    // ขั้นนี้ยังกรอกไม่ครบ/ไม่ถูก: ช่องที่ผิดขึ้นแดงพร้อมบอกเหตุ ยังไม่ไปต่อ
    if (badStep === now) {
      setTried(true);
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`#mo-${now} [aria-invalid="true"]`)?.focus());
      return;
    }
    if (at < steps.length - 1) goTo(steps[at + 1]);
  };
  const pickDate = (d: string) =>
    startNav(() => router.replace(`/contracts/${contract.id}/move-out${d === today ? "" : `?date=${d}`}`, { scroll: false }));

  function addExtra(description = "") {
    setExtras((xs) => [...xs, { key: nextKey, description, amount: "", fixed: Boolean(description) }]);
    setNextKey((k) => k + 1);
  }
  const editExtra = (key: number, patch: Partial<Extra>) => setExtras((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  // บันทึกเสร็จหรือไม่สำเร็จ: ปิดหน้าต่างยืนยัน (ข้อความผิดพลาดอยู่บนสุดของฟอร์ม)
  const [save] = useState(() => async (prev: ActionState, fd: FormData) => {
    try {
      return await moveOut(prev, fd);
    } finally {
      setEnded((n) => n + 1);
    }
  });

  const amountBox = "input tabular h-11 w-32 px-3 text-right font-semibold";
  const nextWord =
    now === "meter" && meters.every((m) => !(meterVals[m.kind] ?? "").trim() && !m.pending) ? "ข้าม" : now === "extra" && !extras.length ? "ไม่มี" : "ต่อไป";

  return (
    <ActionForm id={FORM_ID} action={save} className={clsx("max-w-2xl", navPending && "opacity-60 transition-opacity")} resetOnSuccess={false}>
      <input type="hidden" name="contract_id" value={contract.id} />
      <input type="hidden" name="moved_out_on" value={date} />
      <input type="hidden" name="status" value={status} />

      <div
        // มือถือ: ขั้นที่เนื้อหาสั้นก็สูงเต็มจอ แถบปุ่มล่างจึงอยู่ที่เดิมทุกขั้น
        className="space-y-4 max-lg:min-h-[calc(100dvh-22.5rem)]"
        // Enter ในช่อง = ไปขั้นถัดไป ไม่ใช่บันทึก (บันทึกได้จากปุ่มแดงในหน้าต่างยืนยันเท่านั้น)
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
          e.preventDefault();
          next();
        }}
      >
        <IconSteps
          compact
          steps={steps.map((k, i) => ({
            key: k,
            ...STEP[k],
            state: k === badStep && k !== now ? "late" : i < at ? "done" : i > at ? "later" : badStep && badStep !== now ? "here" : "now",
            onClick: () => goTo(k),
          }))}
        />
        <div id="mo-head" tabIndex={-1} className="sr-only">
          ขั้นที่ {at + 1} จาก {steps.length} {STEP[now].label}
        </div>

        {/* ทุกขั้นอยู่ในฟอร์มตลอด (ซ่อนขั้นที่ไม่ได้ดู) ค่าที่กรอกจึงส่งครบตอนบันทึก */}
        <Card id="mo-date" hidden={now !== "date"} className="space-y-4 p-4 sm:p-5">
          <h2 className="text-xl font-bold">ย้ายออกวันไหน</h2>
          <DateInput
            required
            value={date}
            min={contract.start_date}
            max={maxDate}
            aria-label="วันที่ย้ายออก"
            onChange={(e) => e.target.value && e.target.value !== date && pickDate(e.target.value)}
            className="input tabular"
          />
          <div>
            <span className="label">ย้ายออกแบบไหน</span>
            <PickChips
              label="ย้ายออกแบบไหน"
              options={[
                { key: "ended", label: "ตามปกติ", on: status === "ended", pick: () => setStatus("ended") },
                { key: "cancelled", label: "ก่อนครบสัญญา", on: status === "cancelled", pick: () => setStatus("cancelled") },
              ]}
            />
            <p className="mt-2 text-[13px] text-muted">สัญญาถึง {thDate(contract.end_date)}</p>
          </div>
          <Field label="หมายเหตุ (ไม่บังคับ)">
            <input name="note" className="input" maxLength={300} placeholder="เช่น คืนกุญแจครบ 2 ดอก" />
          </Field>
        </Card>

        {meters.length > 0 && (
          <Card id="mo-meter" hidden={now !== "meter"} className="space-y-5 p-4 sm:p-5">
            <h2 className="text-xl font-bold">เลขมิเตอร์วันย้ายออก</h2>
            {meterInfo.map((x) => {
              const m = x.m;
              const Icon = ICON[m.kind];
              return (
                <div key={m.kind}>
                  <label htmlFor={`mo-${m.kind}`} className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 text-[15px] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-4.5 text-muted" /> เลข{METER_WORD[m.kind]}
                    </span>
                    <span className="tabular text-[13px] font-normal text-muted">
                      {m.prev ? `ครั้งก่อน ${fmtMeter(m.prev.value)} · ${thDate(m.prev.date)}` : "ยังไม่เคยจด"}
                    </span>
                  </label>
                  <input
                    id={`mo-${m.kind}`}
                    name={`meter_${m.kind}`}
                    value={meterVals[m.kind] ?? ""}
                    onChange={(e) => setMeterVals((s) => ({ ...s, [m.kind]: e.target.value }))}
                    disabled={Boolean(m.cur?.billed)}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="เลขวันย้ายออก"
                    aria-invalid={x.bad || undefined}
                    aria-describedby={`mo-${m.kind}-note`}
                    className="input tabular h-12 text-lg font-semibold"
                  />
                  <p id={`mo-${m.kind}-note`} className={clsx("mt-1 text-[13px]", x.bad ? "font-medium text-bad" : "text-muted")}>
                    {x.note ??
                      (x.bad
                        ? "ใส่เป็นตัวเลข"
                        : x.v === null
                          ? m.pending
                            ? `จดไว้ถึง ${fmtMeter(m.pending.to)} ยังไม่ได้เก็บ ${fmtMeter(m.pending.usage)} หน่วย${m.pending.amount ? ` ${money(m.pending.amount)} บาท` : ""}`
                            : "ไม่ใส่ = ไม่คิดค่านี้"
                          : `ใช้ ${fmtMeter(x.usage ?? 0)} หน่วย ${
                              m.priced ? `${money(x.amount)} บาท${"min" in x && x.min ? " (ขั้นต่ำ)" : ""}` : "ยังไม่ได้ตั้งราคา ไม่คิดเงิน"
                            }`)}
                  </p>
                </div>
              );
            })}
          </Card>
        )}

        <Card id="mo-extra" hidden={now !== "extra"} className="space-y-3 p-4 sm:p-5">
          <h2 className="text-xl font-bold">มีค่าเสียหายไหม</h2>
          {extraValues.map((e) => {
            const noName = tried && !e.description.trim();
            const bad = e.n === null ? tried : !(e.n > 0);
            return (
              <div key={e.key}>
                <div className="flex items-center gap-2">
                  {e.fixed ? (
                    <span className="min-w-0 flex-1 text-[15px] font-semibold">
                      {e.description}
                      <input type="hidden" name="extra_desc" value={e.description} />
                    </span>
                  ) : (
                    <input
                      name="extra_desc"
                      value={e.description}
                      onChange={(ev) => editExtra(e.key, { description: ev.target.value })}
                      className="input h-11 min-w-0 flex-1"
                      placeholder="ชื่อรายการ"
                      maxLength={120}
                      autoFocus
                      aria-invalid={noName || undefined}
                      aria-label="ชื่อรายการค่าเสียหาย"
                    />
                  )}
                  <input
                    name="extra_amount"
                    value={e.amount}
                    onChange={(ev) => editExtra(e.key, { amount: ev.target.value })}
                    className="input tabular h-11 w-28 shrink-0 px-3 text-right font-semibold"
                    placeholder="บาท"
                    inputMode="decimal"
                    autoComplete="off"
                    autoFocus={e.fixed}
                    aria-invalid={bad || undefined}
                    aria-label={`ยอด ${e.description || "รายการ"}`}
                  />
                  <button
                    type="button"
                    onClick={() => setExtras((xs) => xs.filter((x) => x.key !== e.key))}
                    className="-mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:text-bad"
                    aria-label={`ลบ ${e.description || "รายการ"}`}
                  >
                    <Trash2 className="size-4.5" />
                  </button>
                </div>
                {(noName || bad) && (
                  <p className="mt-1 text-[13px] font-medium text-bad">{noName ? "ใส่ชื่อรายการ" : `ใส่ยอด${e.fixed ? e.description : ""} หรือกดถังขยะเพื่อลบ`}</p>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            {[...PRESETS.filter((p) => !extras.some((e) => e.description === p)), ""].map((p) => (
              <button
                key={p || "other"}
                type="button"
                onClick={() => addExtra(p)}
                className="inline-flex h-11 items-center gap-1 rounded-full border-2 border-line px-3 text-sm font-semibold text-ink-2 transition hover:border-ink/30"
              >
                <Plus className="size-4" /> {p || "อื่นๆ"}
              </button>
            ))}
          </div>
        </Card>

        <div id="mo-money" hidden={now !== "money"} className="space-y-4">
          <Card className="card-dark p-4 sm:p-5">
            <div className="text-[13px] text-muted">{netLabel}</div>
            <div className={clsx("tabular flex flex-wrap items-baseline gap-x-2 text-[2rem] leading-tight font-bold", owed > 0 && "text-bad")}>
              {net} <span className="text-base font-medium">บาท</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                ["เงินประกัน", money(balance)],
                ["หักทั้งหมด", due > 0 ? `−${money(due)}` : money(0)],
              ].map(([label, n]) => (
                <div key={label} className="min-w-0 rounded-xl bg-white/10 px-3 py-2.5">
                  <div className="text-[13px] text-muted">{label}</div>
                  <div className="tabular font-bold [overflow-wrap:anywhere] sm:text-lg">{n}</div>
                </div>
              ))}
            </div>
            {creditCash > 0 && <p className="mt-2.5 text-[13px] text-muted">รวมค่าเช่าที่จ่ายเกิน {money(creditCash)}</p>}
          </Card>

          {(leftover > 0 || owed > 0 || creditCash > 0) && (
            <Card className="p-4 sm:p-5">
              {owed > 0 && <p className="text-[15px]">ยอด {money(owed)} บาท อยู่ในบิล รับเงินได้ที่หน้าบิล</p>}
              {leftover > 0 ? (
                <div className={clsx(owed > 0 && "mt-4")}>
                  <h2 className="font-bold">คืนเงิน {money(back)} บาท ทางไหน</h2>
                  <input type="hidden" name="refund_method" value={refund} />
                  <PickChips
                    label="คืนเงินทางไหน"
                    options={REFUND.map(([v, label]) => ({ key: v || "later", label, on: refund === v, pick: () => setRefund(v) }))}
                  />
                  {refund === "transfer" && (
                    <input name="refund_reference" className="input mt-3" maxLength={100} placeholder="เลขอ้างอิงการโอน (ไม่บังคับ)" aria-label="เลขอ้างอิงการโอน" />
                  )}
                  {refund === "" && <p className="mt-2 text-[13px] text-muted">คืนได้ที่หน้าสัญญา ปุ่ม “คืน / หักเงินประกัน”</p>}
                </div>
              ) : (
                creditCash > 0 && <p className="text-[15px]">คืนค่าเช่าส่วนที่จ่ายเกินให้ผู้เช่าเอง ระบบบันทึกไว้ในใบย้ายออก</p>
              )}
            </Card>
          )}

          <Card className="p-4 sm:p-5">
            <h2 className="font-bold">หักอะไรบ้าง</h2>
            <ul className="mt-1 divide-y divide-line">
              {open.bills.map((u) => (
                <Line
                  key={u.id}
                  label={
                    <>
                      บิลที่ค้าง{" "}
                      <Link href={`/invoices/${u.id}`} className="underline underline-offset-2">
                        {u.invoice_no}
                      </Link>
                    </>
                  }
                  sub={
                    <>
                      ครบกำหนด {thDate(u.due_date)}
                      {u.waived > 0 && <span className="block">ไม่เก็บเงินประกันที่ยังไม่จ่าย −{money(u.waived)}</span>}
                      {u.creditTotal > 0 && <span className="block">หักค่าเช่าหลังวันย้ายออก −{money(u.creditTotal)}</span>}
                    </>
                  }
                >
                  {u.owed !== u.outstanding && <span className="block text-[13px] font-normal text-muted line-through">{money(u.outstanding)}</span>}
                  {money(u.owed)}
                </Line>
              ))}
              {late.length > 0 && (
                <li>
                  <FormSwitch
                    name="late_on"
                    on={lateOn}
                    set={setLateOn}
                    label={
                      <>
                        ค่าปรับจ่ายช้า <b className="tabular font-semibold">{money(lateAll)}</b>
                      </>
                    }
                    sub={late.map((f) => (
                      <span key={f.invoice_no} className="block">
                        {late.length > 1 && `${f.invoice_no} `}
                        {f.agreed ? `ตกลงกันไว้ ${money(f.amount)} บาท` : `${f.days} วัน × ${money(f.rate)} บาท`}
                      </span>
                    ))}
                  />
                </li>
              )}
              {rent && (
                <Line
                  label="ค่าเช่าถึงวันย้ายออก"
                  sub={
                    rentBad ? (
                      <span className="font-medium text-bad">ใส่เป็นตัวเลข</span>
                    ) : toNum(rentAmount) !== rent.amount ? (
                      <button type="button" className="min-h-10 underline underline-offset-2" onClick={() => setRentAmount(money(rent.amount))}>
                        ใช้ยอดที่คำนวณ {money(rent.amount)}
                      </button>
                    ) : (
                      rent.description.match(/\(([^()]*)\)$/)?.[1]
                    )
                  }
                >
                  <input type="hidden" name="rent_on" value="1" />
                  <input
                    name="rent_amount"
                    value={rentAmount}
                    onChange={(e) => setRentAmount(e.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    className={amountBox}
                    aria-label="ยอดค่าเช่าถึงวันย้ายออก"
                    aria-invalid={rentBad || undefined}
                  />
                </Line>
              )}
              {meterInfo
                .filter((x) => x.amount > 0)
                .map((x) => (
                  <Line key={x.m.kind} label={METER_LABEL[x.m.kind]} sub={`${fmtMeter(x.usage ?? 0)} หน่วย`}>
                    {money(x.amount)}
                  </Line>
                ))}
              {extraValues
                .filter((e) => e.n && e.n > 0)
                .map((e) => (
                  <Line key={e.key} label={e.description || "รายการอื่น"}>
                    {money(e.n ?? 0)}
                  </Line>
                ))}
              {credit && (
                <Line
                  label="คืนค่าเช่าหลังวันย้ายออก"
                  sub={
                    creditBad ? (
                      <span className="font-medium text-bad">ใส่ 0 – {money(credit.amount)}</span>
                    ) : (
                      <>
                        {[credit.months && `${credit.months} เดือน`, credit.days && `${credit.days} วัน`].filter(Boolean).join(" ")}
                        {creditOnBills > 0 && <span className="block">ลดในบิลที่ค้าง {money(creditOnBills)}</span>}
                        {creditCash > 0 && <span className="block">คืนเป็นเงิน {money(creditCash)}</span>}
                        {toNum(creditAmount) !== credit.amount && (
                          <button type="button" className="block min-h-10 underline underline-offset-2" onClick={() => setCreditAmount(money(credit.amount))}>
                            ใช้ยอดที่คำนวณ {money(credit.amount)}
                          </button>
                        )}
                      </>
                    )
                  }
                >
                  <input type="hidden" name="credit_on" value="1" />
                  <div className="flex items-center gap-1.5">
                    <span aria-hidden>−</span>
                  <input
                    name="credit_amount"
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(e.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    className={amountBox}
                    aria-label="ยอดค่าเช่าที่คืน"
                    aria-invalid={creditBad || undefined}
                  />
                  </div>
                </Line>
              )}
              {taxed && itemsSum > 0 && (
                <Line
                  label="ภาษีของบิลสุดท้าย"
                  sub={[tax.vat && `VAT ${vatRate}%${tax.inclusive ? " รวมในราคาแล้ว" : ""}`, tax.wht && "หัก ณ ที่จ่าย 5%"].filter(Boolean).join(" · ")}
                >
                  {taxDiff < 0 ? `−${money(-taxDiff)}` : money(taxDiff)}
                </Line>
              )}
              <li className="flex items-baseline justify-between gap-3 py-3 font-bold">
                <span>รวม</span>
                <span className="tabular text-lg">{money(due)}</span>
              </li>
              {balance > 0 && (
                <li>
                  <FormSwitch name="use_deposit" on={useDeposit} set={setUseDeposit} label="หักจากเงินประกัน" sub={useDeposit ? undefined : "คืนเงินประกันเต็ม ผู้เช่าจ่ายบิลเอง"} />
                </li>
              )}
            </ul>
          </Card>
        </div>
      </div>

      <FormActions>
        {at > 0 && (
          <button type="button" onClick={() => goTo(steps[at - 1])} className="btn btn-outline size-12 flex-none! p-0" aria-label="ย้อนกลับ">
            <ChevronLeft className="size-5" />
          </button>
        )}
        <div className="min-w-0 lg:mr-auto" aria-live="polite">
          <div className="text-[13px] text-muted">{netLabel}</div>
          <div className={clsx("tabular text-lg leading-tight font-bold", owed > 0 && "text-bad")}>{net}</div>
        </div>
        {now !== "money" ? (
          <button key="next" type="button" onClick={next} disabled={navPending} className="btn btn-brand min-h-12 flex-none! px-7 text-base">
            {nextWord}
          </button>
        ) : badStep ? (
          <button key="fix" type="button" onClick={() => (badStep === "money" ? next() : goTo(badStep))} className="btn btn-brand min-h-12 flex-none! px-5 text-base">
            {badStep === "meter" ? "แก้เลขมิเตอร์" : badStep === "extra" ? "ใส่ค่าเสียหายให้ครบ" : "แก้ยอดเงิน"}
          </button>
        ) : (
          <Sheet
            key="confirm"
            title={`ยืนยันย้ายออก ${contract.unit_code}`}
            description={contract.tenant_name}
            triggerClassName="btn btn-brand min-h-12 flex-none! px-5 text-base"
            trigger={
              <>
                <LogOut className="size-4.5" /> ย้ายออก
              </>
            }
          >
            {(close) => (
              <div className="space-y-4">
                <ul className="divide-y divide-line">
                  <Line label="วันย้ายออก">{thDate(date)}</Line>
                  {owed > 0 && (
                    <Line label="ผู้เช่าต้องจ่ายเพิ่ม" sub="อยู่ในบิล">
                      {money(owed)}
                    </Line>
                  )}
                  {(owed <= 0 || leftover > 0) && (
                    <Line label="คืนเงินให้ผู้เช่า" sub={leftover > 0 ? REFUND.find(([v]) => v === refund)?.[1] : undefined}>
                      {money(back)}
                    </Line>
                  )}
                </ul>
                <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm">ปิดสัญญาแล้วย้อนกลับไม่ได้</p>
                <ConfirmButton ended={ended} close={close} />
              </div>
            )}
          </Sheet>
        )}
      </FormActions>
    </ActionForm>
  );
}
