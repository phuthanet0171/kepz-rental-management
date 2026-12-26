"use client";

import clsx from "clsx";
import { Minus, Plus, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Alert, Card, CardHeader, Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { DateInput, MonthInput } from "@/components/ui/date-input";
import { PickChips } from "@/components/ui/pick-chips";
import { toast } from "@/components/ui/toast";
import { baht, money, thDate, thMonth, thMonthLong, todayTH } from "@/lib/format";
import {
  ATTENDANCE_LABEL,
  attendanceCount,
  defaultOtRate,
  EVAL_CRITERIA,
  fullName,
  monthOf,
  payroll,
  SCORE_LABEL,
  uid,
  type AttendanceType,
  type Employee,
} from "@/lib/staff";
import type { ActionState } from "@/lib/types";

/** แก้ข้อมูลคนนี้จากค่าล่าสุดเสมอ (ปุ่มเลิกทำเรียกทีหลัง ต้องไม่ทับรายการที่เพิ่มระหว่างนั้น) */
export type Change = (fn: (e: Employee) => Employee) => Promise<ActionState>;
type PanelProps = {
  e: Employee;
  /** เดือนที่ดูอยู่ (เลือกที่การ์ดดำ) */
  month: string;
  onChange: Change;
  onMonth: (m: string) => void;
};
type ListKey = "ot" | "advances" | "attendance" | "evaluations";

const num = (v: FormDataEntryValue | string | null) => Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0;
const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** วันที่ตั้งต้นในฟอร์ม: ดูเดือนนี้ = วันนี้ · ดูเดือนอื่น = เว้นไว้ให้ระบุเอง (ไม่ลงผิดเดือน) */
const startDay = (month: string) => (month === todayTH().slice(0, 7) ? todayTH() : "");

/** ลบรายการ กดเลิกทำได้ */
async function removeItem<K extends ListKey>(onChange: Change, key: K, item: Employee[K][number]) {
  type Row = { id: string };
  const res = await onChange((x) => ({ ...x, [key]: (x[key] as Row[]).filter((r) => r.id !== item.id) }));
  if (res?.error) return toast(res.error, { tone: "bad", ms: 6000 });
  toast("ลบรายการแล้ว", {
    undo: () =>
      void onChange((x) => ((x[key] as Row[]).some((r) => r.id === item.id) ? x : { ...x, [key]: [item, ...x[key]] })).then(
        (back) => back?.error && toast(back.error, { tone: "bad", ms: 6000 }),
      ),
  });
}

/* ===== ค่าจ้าง: เงินเดือน + OT − เบิกล่วงหน้า ===== */

export function PayPanel({ e, month, unpaidBefore, onMonth }: Omit<PanelProps, "onChange"> & { /** เดือนก่อนยังไม่จ่าย */ unpaidBefore: string | null }) {
  const p = payroll(e, month);
  return (
    <>
      <dl className="space-y-1.5 text-[15px]">
        <Line label="เงินเดือน" value={money(p.base)} />
        <Line label={`OT ${p.otHours} ชม.`} value={`+${money(p.otPay)}`} dim={!p.otPay} />
        <Line label="หักเบิกล่วงหน้า" value={p.advances ? `−${money(p.advances)}` : money(0)} bad={p.advances > 0} dim={!p.advances} />
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
          <dt className="font-semibold">รับสุทธิ</dt>
          <dd className="tabular text-lg font-bold">{baht(p.net)}</dd>
        </div>
      </dl>
      {p.paid && (
        <Link
          href={`/expenses${month === todayTH().slice(0, 7) ? "" : `?month=${month}`}`}
          className="mt-3 flex min-h-10 items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 text-sm"
        >
          <span className="tabular">ลงรายจ่ายค่าจ้าง {money(p.cost)}</span>
          <span className="font-semibold">ดูรายจ่าย</span>
        </Link>
      )}
      {unpaidBefore && (
        <button type="button" onClick={() => onMonth(unpaidBefore)} className="btn btn-outline mt-3 w-full">
          ดู{thMonthLong(unpaidBefore)} ที่ยังไม่จ่าย
        </button>
      )}
    </>
  );
}

function Line({ label, value, bad, dim }: { label: string; value: string; bad?: boolean; dim?: boolean }) {
  return (
    <div className={clsx("flex items-baseline justify-between gap-3", dim && "text-muted")}>
      <dt>{label}</dt>
      <dd className={clsx("tabular font-medium", bad && "text-bad")}>{value}</dd>
    </div>
  );
}

/* ===== OT ===== */

export function OtPanel({ e, month, onChange, onMonth }: PanelProps) {
  const rows = e.ot.filter((o) => monthOf(o.date) === month).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Records
        rows={rows.map((o) => ({ id: o.id, main: `${o.hours} ชม.`, sub: [thDate(o.date), o.note].filter(Boolean).join(" · "), right: `+${money(o.hours * o.rate)}`, remove: () => removeItem(onChange, "ot", o) }))}
      />
      <AddSheet
        label="ลง OT"
        title={`OT ของ ${e.nickname || e.firstName}`}
        action={async (fd) => {
          const hours = num(fd.get("hours"));
          if (!hours) return { error: "กรุณาใส่จำนวนชั่วโมง" };
          const date = text(fd, "date");
          const res = await onChange((x) => ({ ...x, ot: [{ id: uid(), date, hours, rate: num(fd.get("rate")), note: text(fd, "note") }, ...x.ot] }));
          if (!res?.error) onMonth(monthOf(date));
          return res;
        }}
      >
        <OtFields month={month} rate0={defaultOtRate(e.salary)} />
      </AddSheet>
    </>
  );
}

function OtFields({ month, rate0 }: { month: string; rate0: number }) {
  const [hours, setHours] = useState("2");
  const [rate, setRate] = useState(String(rate0));
  const step = (d: number) => setHours((h) => String(Math.max(1, num(h) + d)));
  return (
    <>
      <Field label="วันไหน" required>
        <DateInput name="date" required className="input" defaultValue={startDay(month)} />
      </Field>
      {/* ไม่ใช้ Field (เป็น <label>) เพราะมีปุ่มอยู่ข้างใน */}
      <div>
        <label htmlFor="ot-hours" className="label">
          กี่ชั่วโมง
        </label>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => step(-1)} aria-label="ลด 1 ชั่วโมง" className="grid size-12 shrink-0 place-items-center rounded-full bg-brand">
            <Minus className="size-5" />
          </button>
          <input id="ot-hours" name="hours" required inputMode="decimal" className="input tabular w-20 text-center text-lg font-bold" value={hours} onChange={(x) => setHours(x.target.value)} />
          <button type="button" onClick={() => step(1)} aria-label="เพิ่ม 1 ชั่วโมง" className="grid size-12 shrink-0 place-items-center rounded-full bg-brand">
            <Plus className="size-5" />
          </button>
        </div>
      </div>
      <Field label="ชั่วโมงละ (บาท)" hint={num(rate) === rate0 ? "1.5 เท่าของค่าแรงปกติ" : undefined}>
        <input name="rate" required inputMode="decimal" className="input tabular" value={rate} onChange={(x) => setRate(x.target.value)} />
      </Field>
      <Field label="ทำอะไร">
        <input name="note" className="input" placeholder="เช่น ซ่อมท่อน้ำ" />
      </Field>
      <p className="tabular rounded-xl bg-brand-soft px-3.5 py-2.5 text-[15px]" aria-live="polite">
        ได้ OT <b>{baht(num(hours) * num(rate))}</b>
      </p>
    </>
  );
}

/* ===== เบิกเงินล่วงหน้า ===== */

export function AdvancePanel({ e, month, onChange, onMonth }: PanelProps) {
  // เบิกเดือนนี้แต่ให้หักเดือนอื่นก็แสดง (ไม่งั้นเพิ่งลงแล้วหาไม่เจอ)
  const rows = e.advances.filter((a) => a.deductMonth === month || monthOf(a.date) === month).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Records
        rows={rows.map((a) => ({
          id: a.id,
          main: a.deductMonth === month ? thDate(a.date) : `${thDate(a.date)} · หักเดือน ${thMonth(a.deductMonth)}`,
          sub: a.reason,
          right: `−${money(a.amount)}`,
          remove: () => removeItem(onChange, "advances", a),
        }))}
      />
      <AddSheet
        label="เบิกเงิน"
        title={`${e.nickname || e.firstName} เบิกเงิน`}
        action={async (fd) => {
          const amount = num(fd.get("amount"));
          if (!amount) return { error: "กรุณาใส่จำนวนเงิน" };
          const [date, deductMonth] = [text(fd, "date"), text(fd, "deductMonth")];
          const res = await onChange((x) => ({ ...x, advances: [{ id: uid(), date, amount, reason: text(fd, "reason"), deductMonth }, ...x.advances] }));
          if (!res?.error && monthOf(date) !== month && deductMonth !== month) onMonth(deductMonth);
          return res;
        }}
      >
        <AdvanceFields e={e} month={month} />
      </AddSheet>
    </>
  );
}

function AdvanceFields({ e, month }: { e: Employee; month: string }) {
  const [amount, setAmount] = useState("");
  const [deduct, setDeduct] = useState(month);
  const left = payroll(e, deduct).net - num(amount);
  return (
    <>
      <Field label="วันไหน" required>
        <DateInput name="date" required className="input" defaultValue={startDay(month)} />
      </Field>
      <Field label="เบิกเท่าไหร่ (บาท)" required>
        <input name="amount" required inputMode="decimal" className="input tabular" value={amount} onChange={(x) => setAmount(x.target.value)} />
      </Field>
      <Field label="หักจากค่าจ้างเดือน" required>
        <MonthInput name="deductMonth" required className="input" value={deduct} onChange={(x) => setDeduct(x.target.value)} />
      </Field>
      <Field label="เหตุผล">
        <input name="reason" className="input" />
      </Field>
      {num(amount) > 0 && deduct && (
        <p className={clsx("tabular rounded-xl px-3.5 py-2.5 text-[15px]", left < 0 ? "bg-bad-soft text-bad" : "bg-brand-soft")} aria-live="polite">
          {thMonth(deduct)} {left < 0 ? "เบิกเกินค่าจ้าง" : "เหลือรับ"} <b>{baht(Math.abs(left))}</b>
        </p>
      )}
    </>
  );
}

/* ===== ขาด ลา มาสาย ===== */

const TYPES = Object.keys(ATTENDANCE_LABEL) as AttendanceType[];
/** นับแยกเรื่อง เช่น "ลาป่วย 1 · มาสาย 2" */
export const attendanceText = (e: Employee, month?: string) => {
  const c = attendanceCount(e, month);
  return TYPES.filter((t) => c[t])
    .map((t) => `${ATTENDANCE_LABEL[t]} ${c[t]}`)
    .join(" · ");
};

export function AttendancePanel({ e, month, onChange, onMonth }: PanelProps) {
  const rows = e.attendance.filter((a) => monthOf(a.date) === month).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Records
        rows={rows.map((a) => ({
          id: a.id,
          main: `${ATTENDANCE_LABEL[a.type]}${a.type === "late" && a.minutes ? ` ${a.minutes} นาที` : ""}`,
          sub: [thDate(a.date), a.note].filter(Boolean).join(" · "),
          remove: () => removeItem(onChange, "attendance", a),
        }))}
      />
      {e.attendance.length > rows.length && <p className="mt-2 text-[13px] text-muted">รวมทุกเดือน {attendanceText(e)}</p>}
      <AddSheet
        label="ลงขาด ลา สาย"
        title={`${e.nickname || e.firstName} ขาด ลา สาย`}
        action={async (fd) => {
          const type = text(fd, "type") as AttendanceType;
          if (!TYPES.includes(type)) return { error: "กรุณาเลือกว่าขาด ลา หรือสาย" };
          const date = text(fd, "date");
          const res = await onChange((x) => ({
            ...x,
            attendance: [{ id: uid(), date, type, minutes: type === "late" ? num(fd.get("minutes")) : 0, note: text(fd, "note") }, ...x.attendance],
          }));
          if (!res?.error) onMonth(monthOf(date));
          return res;
        }}
      >
        <AttendanceFields month={month} />
      </AddSheet>
    </>
  );
}

function AttendanceFields({ month }: { month: string }) {
  const [type, setType] = useState<AttendanceType | "">("");
  return (
    <>
      <Field label="วันไหน" required>
        <DateInput name="date" required className="input" defaultValue={startDay(month)} />
      </Field>
      <div>
        <span className="label">เรื่องอะไร</span>
        <PickChips label="เรื่องอะไร" className="mt-0!" options={TYPES.map((t) => ({ key: t, label: ATTENDANCE_LABEL[t], on: type === t, pick: () => setType(t) }))} />
        <input type="hidden" name="type" value={type} />
      </div>
      {type === "late" && (
        <Field label="สายกี่นาที">
          <input name="minutes" className="input tabular" inputMode="numeric" />
        </Field>
      )}
      <Field label="หมายเหตุ">
        <input name="note" className="input" placeholder="เช่น มีใบรับรองแพทย์" />
      </Field>
    </>
  );
}

/* ===== แบบฟอร์มประเมินพนักงาน ===== */

export function EvaluationTab({ e, onChange }: Pick<PanelProps, "e" | "onChange">) {
  const blank = () => ({ period: "", scores: {} as Record<string, number>, comment: "" });
  const [f, setF] = useState(blank);
  const [err, setErr] = useState<string | null>(null);
  const done = EVAL_CRITERIA.every((c) => f.scores[c.key]);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.period.trim()) return setErr("กรุณาใส่รอบการประเมิน");
    if (!done) return setErr("กรุณาให้คะแนนให้ครบทุกหัวข้อ");
    setErr(null);
    setSaving(true);
    const res = await onChange((x) => ({ ...x, evaluations: [{ id: uid(), date: todayTH(), ...f }, ...x.evaluations] }));
    setSaving(false);
    if (res?.error) return setErr(res.error);
    setF(blank());
    toast("บันทึกผลประเมินแล้ว");
  };
  const avg = (s: Record<string, number>) => EVAL_CRITERIA.reduce((a, c) => a + (s[c.key] ?? 0), 0) / EVAL_CRITERIA.length;

  return (
    <div className="space-y-4">
      <Card className="print:border-0">
        <CardHeader
          title="แบบฟอร์มประเมินพนักงาน"
          description={`${fullName(e)} · ${e.position || "ไม่ระบุตำแหน่ง"}`}
          action={
            <button type="button" className="btn btn-outline btn-sm no-print" onClick={() => window.print()}>
              <Printer className="size-3.5" /> พิมพ์ฟอร์ม
            </button>
          }
        />
        <div className="space-y-4 p-4 sm:p-5">
          <Field label="รอบการประเมิน">
            <input
              className="input"
              placeholder="เช่น ครึ่งปีหลัง 2569 หรือ ผ่านทดลองงาน"
              value={f.period}
              onChange={(x) => setF({ ...f, period: x.target.value })}
            />
          </Field>
          <div className="divide-y divide-line rounded-xl border border-line">
            {EVAL_CRITERIA.map((c) => (
              <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
                <span className="text-sm font-medium">{c.label}</span>
                <div className="flex gap-1" role="radiogroup" aria-label={c.label}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={f.scores[c.key] === n}
                      title={SCORE_LABEL[n]}
                      onClick={() => setF({ ...f, scores: { ...f.scores, [c.key]: n } })}
                      className={clsx(
                        "tabular grid size-10 place-items-center rounded-lg border text-sm font-semibold transition",
                        f.scores[c.key] === n ? "border-ink bg-ink text-brand" : "border-line hover:border-ink/40",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">1 = ต้องปรับปรุง · 2 = พอใช้ · 3 = ดี · 4 = ดีมาก · 5 = ดีเยี่ยม</p>
          <Field label="ความเห็นของผู้ประเมิน">
            <textarea className="input min-h-0" rows={3} value={f.comment} onChange={(x) => setF({ ...f, comment: x.target.value })} />
          </Field>
          {err && <Alert tone="bad">{err}</Alert>}
          <button type="button" className="btn btn-primary no-print max-sm:w-full" disabled={saving} onClick={save}>
            บันทึกผลประเมิน
          </button>
        </div>
      </Card>

      <Card className="no-print overflow-hidden">
        <CardHeader title="ผลประเมินที่ผ่านมา" />
        {e.evaluations.length === 0 ? (
          <p className="p-5 text-sm text-muted">ยังไม่มีผลประเมิน</p>
        ) : (
          <ul className="divide-y divide-line">
            {e.evaluations.map((v) => {
              const a = avg(v.scores);
              return (
                <li key={v.id} className="px-4 py-3.5 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold">{v.period}</div>
                      <div className="text-xs text-muted">ประเมินเมื่อ {thDate(v.date)}</div>
                    </div>
                    <div className="text-right">
                      <div className="tabular text-xl font-bold">{a.toFixed(1)}</div>
                      <div className="text-xs text-muted">{SCORE_LABEL[Math.round(a)]}</div>
                    </div>
                    <button
                      type="button"
                      className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
                      aria-label="ลบผลประเมินนี้"
                      onClick={() => removeItem(onChange, "evaluations", v)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {EVAL_CRITERIA.map((c) => (
                      <span key={c.key} className="rounded-full bg-canvas px-2 py-0.5">
                        {c.label} <b>{v.scores[c.key]}</b>
                      </span>
                    ))}
                  </div>
                  {v.comment && <p className="mt-2 text-sm text-ink-2">{v.comment}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ===== ชิ้นส่วนร่วม ===== */

/** ปุ่มเพิ่มรายการในแถวที่กาง: เปิดหน้าต่างสั้นๆ บันทึกแล้วปิดเอง */
function AddSheet({ label, title, action, children }: { label: string; title: string; action: (fd: FormData) => Promise<ActionState>; children: ReactNode }) {
  return (
    <Sheet
      title={title}
      triggerClassName="btn btn-brand mt-2 w-full"
      trigger={
        <>
          <Plus className="size-4" aria-hidden /> {label}
        </>
      }
    >
      {(close) => (
        <ActionForm quiet resetOnSuccess={false} action={(_, fd) => action(fd)} onSuccess={() => (close(), toast("บันทึกแล้ว"))}>
          {children}
          <SubmitButton className="btn btn-primary w-full">บันทึก</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** ไม่มีรายการ = ไม่ต้องบอกซ้ำ (แถวที่กางอยู่บอกแล้ว) */
function Records({ rows }: { rows: { id: string; main: string; sub?: string; right?: string; remove: () => void }[] }) {
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex min-h-13 items-center gap-2 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium">{r.main}</div>
            {r.sub && <div className="text-[13px] text-muted">{r.sub}</div>}
          </div>
          {r.right && <span className="tabular shrink-0 text-[15px] font-semibold">{r.right}</span>}
          <button
            type="button"
            className="-mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
            aria-label={`ลบ ${r.main}`}
            onClick={r.remove}
          >
            <Trash2 className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
