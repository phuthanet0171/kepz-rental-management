"use client";

import clsx from "clsx";
import { Check, Plus, Printer, Trash2, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Alert, Badge, Card, CardHeader, Field } from "@/components/ui";
import { baht, money, thDate, thMonth, thMonthLong, todayTH } from "@/lib/format";
import {
  ATTENDANCE_LABEL,
  attendanceCount,
  defaultOtRate,
  employedIn,
  EVAL_CRITERIA,
  fullName,
  monthOf,
  payroll,
  SCORE_LABEL,
  uid,
  type AttendanceType,
  type Employee,
} from "@/lib/staff";
import { DateInput, MonthInput } from "@/components/ui/date-input";
import { shiftMonth } from "@/lib/expenses";

type TabProps = { e: Employee; onChange: (e: Employee) => void };

// วันนี้ตามเวลาไทย (เวลา UTC จะได้วันก่อนหน้าช่วงเที่ยงคืนถึง 7 โมงเช้า)
const today = () => todayTH();
const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;

/** เดือนที่มีรายการ (OT/เบิก/จ่ายแล้ว) + เดือนนี้และเดือนก่อน (มักจ่ายต้นเดือนถัดไป) เรียงใหม่ไปเก่า */
function monthsOf(e: Employee) {
  const now = today().slice(0, 7);
  const s = new Set([
    now,
    shiftMonth(now, -1),
    ...e.ot.map((o) => monthOf(o.date)),
    ...e.advances.map((a) => a.deductMonth),
    ...e.paidMonths,
  ]);
  return [...s].sort().reverse();
}

/* ===== ค่าจ้าง: สรุปทุกเดือนอัตโนมัติ เงินเดือน + OT − เบิกล่วงหน้า ===== */

export function SalaryTab({
  e,
  onPaid,
  branchName,
}: TabProps & {
  /** บันทึก/ยกเลิกว่าจ่ายแล้ว (มีปุ่มเลิกทำ) */
  onPaid: (month: string, paid: boolean) => void;
  branchName?: string | null;
}) {
  const months = monthsOf(e).filter((m) => employedIn(e, m));
  return (
    <div className="space-y-3">
      <p className={clsx("rounded-xl px-3.5 py-2.5 text-sm", branchName === null ? "bg-warn-soft text-warn" : "bg-canvas text-ink-2")}>
        {branchName === null
          ? "ยังไม่ระบุสาขา: ระบุที่แท็บข้อมูลส่วนตัว ค่าจ้างที่จ่ายจึงจะลงเป็นรายจ่ายของสาขา"
          : `คำนวณจาก OT และเงินเบิกให้อัตโนมัติ · กดจ่ายแล้ว ระบบลงรายจ่าย "ค่าจ้าง"${branchName ? ` ของ${branchName}` : ""} ให้`}
      </p>
      {months.map((m) => {
        const p = payroll(e, m);
        return (
          <Card key={m} className={clsx("p-4 sm:p-5", p.paid && "border-ok/30")}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">{thMonthLong(m)}</h3>
              {p.paid ? (
                <Badge tone="ok">
                  <Check className="size-3.5" strokeWidth={3} /> จ่ายแล้ว
                </Badge>
              ) : (
                <Badge tone="warn">ยังไม่จ่าย</Badge>
              )}
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Line label="เงินเดือน" value={money(p.base)} />
              <Line label={`OT ${p.otHours} ชม.`} value={`+${money(p.otPay)}`} dim={!p.otPay} />
              <Line label="หักเบิกล่วงหน้า" value={p.advances ? `−${money(p.advances)}` : money(0)} bad={p.advances > 0} dim={!p.advances} />
              <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
                <dt className="font-semibold">รับสุทธิ</dt>
                <dd className="tabular text-xl font-bold">{baht(p.net)}</dd>
              </div>
            </dl>
            {p.paid ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">
                <span className="tabular">ลงรายจ่ายค่าจ้าง {money(p.cost)} บาทแล้ว</span>
                <button type="button" onClick={() => onPaid(m, false)} className="shrink-0 text-xs font-semibold underline underline-offset-2">
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => onPaid(m, true)} className="btn btn-brand mt-3 w-full">
                <Wallet className="size-4" /> จ่ายแล้ว {baht(p.net)}
              </button>
            )}
          </Card>
        );
      })}
    </div>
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

export function OtTab({ e, onChange }: TabProps) {
  const rate0 = defaultOtRate(e.salary);
  const [f, setF] = useState({ date: today(), hours: "", rate: String(rate0), note: "" });
  const [err, setErr] = useState<string | null>(null);
  const add = () => {
    const hours = num(f.hours);
    if (!hours) return setErr("กรุณาใส่จำนวนชั่วโมง");
    setErr(null);
    onChange({ ...e, ot: [{ id: uid(), date: f.date, hours, rate: num(f.rate), note: f.note }, ...e.ot] });
    setF({ ...f, hours: "", note: "" });
  };
  const sorted = [...e.ot].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <AddCard title="บันทึก OT" onAdd={add} err={err}>
        <Field label="วันที่">
          <DateInput className="input" value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} />
        </Field>
        <Field label="จำนวนชั่วโมง">
          <input className="input tabular" inputMode="decimal" value={f.hours} onChange={(x) => setF({ ...f, hours: x.target.value })} />
        </Field>
        <Field label="ค่าแรงต่อชั่วโมง (บาท)" hint={`ตั้งต้น 1.5 เท่า = ${money(rate0)}`}>
          <input className="input tabular" inputMode="decimal" value={f.rate} onChange={(x) => setF({ ...f, rate: x.target.value })} />
        </Field>
        <Field label="ทำอะไร">
          <input className="input" placeholder="เช่น ซ่อมท่อน้ำ" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} />
        </Field>
      </AddCard>
      <Records
        empty="ยังไม่มี OT"
        rows={sorted.map((o) => ({
          id: o.id,
          main: `${thDate(o.date)} · ${o.hours} ชม.`,
          sub: o.note,
          right: baht(o.hours * o.rate),
        }))}
        onDelete={(id) => onChange({ ...e, ot: e.ot.filter((o) => o.id !== id) })}
      />
    </div>
  );
}

/* ===== เบิกเงินล่วงหน้า ===== */

export function AdvanceTab({ e, onChange }: TabProps) {
  const [f, setF] = useState({ date: today(), amount: "", reason: "", deductMonth: today().slice(0, 7) });
  const [err, setErr] = useState<string | null>(null);
  const add = () => {
    const amount = num(f.amount);
    if (!amount) return setErr("กรุณาใส่จำนวนเงิน");
    setErr(null);
    onChange({ ...e, advances: [{ id: uid(), date: f.date, amount, reason: f.reason, deductMonth: f.deductMonth }, ...e.advances] });
    setF({ ...f, amount: "", reason: "" });
  };
  const sorted = [...e.advances].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <AddCard title="บันทึกการเบิกเงิน" onAdd={add} err={err}>
        <Field label="วันที่เบิก">
          <DateInput className="input" value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} />
        </Field>
        <Field label="จำนวนเงิน (บาท)">
          <input className="input tabular" inputMode="decimal" value={f.amount} onChange={(x) => setF({ ...f, amount: x.target.value })} />
        </Field>
        <Field label="หักจากเงินเดือนเดือน">
          <MonthInput className="input" value={f.deductMonth} onChange={(x) => setF({ ...f, deductMonth: x.target.value })} />
        </Field>
        <Field label="เหตุผล">
          <input className="input" value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} />
        </Field>
      </AddCard>
      <Records
        empty="ยังไม่มีการเบิกเงิน"
        rows={sorted.map((a) => ({
          id: a.id,
          main: `${thDate(a.date)} · หักเดือน ${thMonth(a.deductMonth)}`,
          sub: a.reason,
          right: baht(a.amount),
        }))}
        onDelete={(id) => onChange({ ...e, advances: e.advances.filter((a) => a.id !== id) })}
      />
    </div>
  );
}

/* ===== ขาด ลา มาสาย ===== */

export function AttendanceTab({ e, onChange }: TabProps) {
  const [f, setF] = useState({ date: today(), type: "late" as AttendanceType, minutes: "", note: "" });
  const add = () => {
    onChange({
      ...e,
      attendance: [{ id: uid(), date: f.date, type: f.type, minutes: f.type === "late" ? num(f.minutes) : 0, note: f.note }, ...e.attendance],
    });
    setF({ ...f, minutes: "", note: "" });
  };
  const c = attendanceCount(e);
  const sorted = [...e.attendance].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {(Object.keys(ATTENDANCE_LABEL) as AttendanceType[]).map((t) => (
          <div key={t} className="card px-3 py-2.5">
            <div className="text-xs text-muted">{ATTENDANCE_LABEL[t]}</div>
            <div className="tabular text-xl font-bold">
              {c[t]} <span className="text-xs font-medium text-muted">ครั้ง</span>
            </div>
          </div>
        ))}
      </div>
      <AddCard title="บันทึกขาด ลา หรือมาสาย" onAdd={add}>
        <Field label="วันที่">
          <DateInput className="input" value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} />
        </Field>
        {/* ไม่ใช้ Field (เป็น <label>) เพราะข้างในเป็นปุ่มหลายปุ่ม */}
        <div className="sm:col-span-2 lg:col-span-4">
          <span className="label">ประเภท</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="ประเภท">
            {(Object.keys(ATTENDANCE_LABEL) as AttendanceType[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={f.type === t}
                onClick={() => setF({ ...f, type: t })}
                className={clsx(
                  "min-h-10 rounded-full border px-3.5 text-sm font-medium transition",
                  f.type === t ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                )}
              >
                {ATTENDANCE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
        {f.type === "late" && (
          <Field label="สายกี่นาที">
            <input className="input tabular" inputMode="numeric" value={f.minutes} onChange={(x) => setF({ ...f, minutes: x.target.value })} />
          </Field>
        )}
        <Field label="หมายเหตุ">
          <input className="input" placeholder="เช่น มีใบรับรองแพทย์" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} />
        </Field>
      </AddCard>
      <Records
        empty="ยังไม่มีประวัติขาด ลา สาย"
        rows={sorted.map((a) => ({
          id: a.id,
          main: `${thDate(a.date)} · ${ATTENDANCE_LABEL[a.type]}${a.type === "late" && a.minutes ? ` ${a.minutes} นาที` : ""}`,
          sub: a.note,
          tone: a.type === "absent" || a.type === "late" ? "warn" : undefined,
        }))}
        onDelete={(id) => onChange({ ...e, attendance: e.attendance.filter((a) => a.id !== id) })}
      />
    </div>
  );
}

/* ===== แบบฟอร์มประเมินพนักงาน ===== */

export function EvaluationTab({ e, onChange }: TabProps) {
  const blank = () => ({ period: "", scores: {} as Record<string, number>, comment: "" });
  const [f, setF] = useState(blank);
  const [err, setErr] = useState<string | null>(null);
  const done = EVAL_CRITERIA.every((c) => f.scores[c.key]);
  const save = () => {
    if (!f.period.trim()) return setErr("กรุณาใส่รอบการประเมิน");
    if (!done) return setErr("กรุณาให้คะแนนให้ครบทุกหัวข้อ");
    setErr(null);
    onChange({ ...e, evaluations: [{ id: uid(), date: today(), ...f }, ...e.evaluations] });
    setF(blank());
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
                        "tabular grid size-9 place-items-center rounded-lg border text-sm font-semibold transition",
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
          <button type="button" className="btn btn-primary no-print" onClick={save}>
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
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
                      aria-label="ลบผลประเมินนี้"
                      onClick={() => onChange({ ...e, evaluations: e.evaluations.filter((x) => x.id !== v.id) })}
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

function AddCard({ title, children, onAdd, err }: { title: string; children: ReactNode; onAdd: () => void; err?: string | null }) {
  return (
    <Card>
      <CardHeader title={title} />
      <form
        className="space-y-3 p-4 sm:p-5"
        onSubmit={(ev) => {
          ev.preventDefault();
          onAdd();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
        {err && <Alert tone="bad">{err}</Alert>}
        <button type="submit" className="btn btn-primary max-sm:w-full">
          <Plus className="size-4" /> เพิ่มรายการ
        </button>
      </form>
    </Card>
  );
}

function Records({
  rows,
  empty,
  onDelete,
}: {
  rows: { id: string; main: string; sub?: string; right?: string; tone?: "warn" }[];
  empty: string;
  onDelete: (id: string) => void;
}) {
  return (
    <Card className="overflow-hidden">
      {rows.length === 0 ? (
        <p className="p-5 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className={clsx("size-2 shrink-0 rounded-full", r.tone === "warn" ? "bg-warn" : "bg-ink/25")} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{r.main}</div>
                {r.sub && <div className="truncate text-xs text-muted">{r.sub}</div>}
              </div>
              {r.right && <span className="tabular text-sm font-semibold">{r.right}</span>}
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
                aria-label="ลบรายการนี้"
                onClick={() => onDelete(r.id)}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
