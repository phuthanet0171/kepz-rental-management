"use client";

import clsx from "clsx";
import { CalendarX, Camera, Check, ChevronLeft, ChevronRight, Clock, Eye, EyeOff, HandCoins, IdCard, Star, Trash2, UserRound, Wallet } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TeamSwitch } from "@/components/money-switch";
import { Alert, Card, CardHeader, Field, FormActions, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { DateInput } from "@/components/ui/date-input";
import { FoldRow, OpenRow } from "@/components/ui/fold-row";
import { deleteWithUndo, toast, useHiddenRows } from "@/components/ui/toast";
import { safeAction } from "@/lib/client-errors";
import { isDemo } from "@/lib/demo/mode";
import { shiftMonth } from "@/lib/expenses";
import { baht, money, thDate, thMonth, thMonthLong, todayTH } from "@/lib/format";
import {
  attendanceCount,
  clearLegacyStaff,
  employedIn,
  fullName,
  initials,
  loadStaff,
  NATIONALITIES,
  payroll,
  readLegacyStaff,
  saveStaff,
  shrinkImage,
  teamPayroll,
  withPaid,
  type Employee,
} from "@/lib/staff";
import type { ActionState } from "@/lib/types";
import { deleteStaffMember, importStaff, saveStaffMember } from "./actions";
import { AddStaffButton } from "./add-staff";
import { AdvancePanel, AttendancePanel, attendanceText, EvaluationTab, OtPanel, PayPanel, type Change } from "./staff-records";

const saveRemote = safeAction(saveStaffMember, "บันทึกข้อมูลพนักงานไม่สำเร็จ");
const deleteRemote = safeAction(deleteStaffMember, "ลบพนักงานไม่สำเร็จ");
const importRemote = safeAction(importStaff, "นำเข้าข้อมูลพนักงานไม่สำเร็จ");

// เดือนตามเวลาไทย (เวลา UTC จะได้เดือนก่อนหน้าช่วงเที่ยงคืนถึง 7 โมงเช้าวันที่ 1)
const thisMonth = () => todayTH().slice(0, 7);

type Branch = { id: string; name: string };

/**
 * หน้าพนักงาน (แบบ ข · 26 ธ.ค. 2569): เลือกคนด้านบน → การ์ดดำ = รับสุทธิของเดือนกับปุ่มจ่าย → เรื่องละแถว แตะแล้วกาง
 * ประเมินและข้อมูลส่วนตัวเปิดเป็นอีกหน้า (ฟอร์มยาว) · เปลี่ยนคนแล้วแถวที่กางไว้ยังกางอยู่ (ลง OT หลายคนต่อกันได้)
 * ใช้งานจริง: ข้อมูลอยู่ในฐานข้อมูลของกิจการ (initial มาจากเซิร์ฟเวอร์) ทุกการแก้บันทึกทันที
 * โหมดทดลอง (initial = null): ข้อมูลตัวอย่างในเครื่อง
 */
export function StaffApp({
  initial,
  branches = [],
  initialBranch = null,
  initialWho = null,
  locked = false,
}: {
  initial: Employee[] | null;
  /** สาขาของกิจการ (ให้เลือกว่าพนักงานประจำสาขาไหน) */
  branches?: Branch[];
  /** เปิดหน้ามาพร้อมกรองสาขา (จากหน้าสาขา) */
  initialBranch?: string | null;
  /** เปิดมาที่คนนี้เลย (แตะชื่อจากหน้าสาขา) */
  initialWho?: string | null;
  /** เลือกสาขาไว้ด้านบนแล้ว: แสดงเฉพาะพนักงานของสาขานั้น ไม่มีปุ่มสาขาอื่น */
  locked?: boolean;
}) {
  const local = initial === null;
  const [list, setList] = useState<Employee[] | null>(initial);
  const [branchFilter, setBranchFilter] = useState<string | null>(initialBranch);
  const [notice, setNotice] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(initialWho);
  const [view, setView] = useState<"main" | "resume" | "evaluation">("main");
  const [month, setMonth] = useState(thisMonth);
  const [full, setFull] = useState(false);
  const hiddenRows = useHiddenRows();
  const [legacy, setLegacy] = useState<Employee[]>([]);
  const [legacyMsg, setLegacyMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านข้อมูลในเครื่องได้หลัง mount เท่านั้น
    if (local) setList(loadStaff({ demo: isDemo }));
    // ข้อมูลที่เคยเก็บในเครื่องนี้ก่อนย้ายเข้าฐานข้อมูล: ให้เจ้าของเลือกนำเข้าหรือลบ (ไม่นำเข้าเอง เพราะอาจเป็นของบัญชีอื่นในเครื่องเดียวกัน)
    else setLegacy(readLegacyStaff());
  }, [local]);

  // รายชื่อล่าสุด (ปุ่มเลิกทำใน toast เรียกทีหลัง ต้องแก้จากรายชื่อปัจจุบัน ไม่ใช่ตอนกด)
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  }, [list]);

  /** แสดงผลทันที แล้วบันทึกลงฐานข้อมูล · ไม่สำเร็จ = ย้อนกลับ และคืนเหตุผลให้ฟอร์มที่เรียกแสดง */
  const persist = async (next: Employee[], save: () => Promise<ActionState>): Promise<ActionState> => {
    const prev = latest.current;
    latest.current = next;
    setList(next);
    setNotice(null);
    if (local) {
      setFull(!saveStaff(next));
      return { ok: true };
    }
    const res = await save();
    if (res?.error) {
      latest.current = prev;
      setList(prev);
      return res;
    }
    if (res?.message) setNotice(res.message);
    return res;
  };
  /** ลบพนักงาน: ซ่อนทันที กด "เลิกทำ" ได้ 5 วินาที แล้วจึงลบจริง (แทนกล่อง confirm ของเบราว์เซอร์) */
  const remove = (e: Employee) => {
    setView("main");
    setWho(null);
    deleteWithUndo({
      key: `staff:${e.id}`,
      message: `ลบ ${fullName(e) || "พนักงาน"} แล้ว`,
      commit: async () => {
        if (local) {
          setList((l) => {
            const next = (l ?? []).filter((x) => x.id !== e.id);
            setFull(!saveStaff(next));
            return next;
          });
          return;
        }
        const res = await deleteRemote(e.id);
        if (!res?.error) setList((l) => l && l.filter((x) => x.id !== e.id));
        return res;
      },
    });
  };
  const change = async (id: string, fn: (e: Employee) => Employee): Promise<ActionState> => {
    const cur = (latest.current ?? []).find((x) => x.id === id);
    if (!cur) return { error: "ไม่พบพนักงานคนนี้แล้ว ลองโหลดหน้านี้ใหม่" };
    const next = fn(cur);
    return persist((latest.current ?? []).map((x) => (x.id === id ? next : x)), () => saveRemote(next));
  };
  /** บันทึก/ยกเลิกว่าจ่ายค่าจ้างเดือนนั้น พร้อมปุ่มเลิกทำ */
  const setPaid = async (e: Employee, m: string, paid: boolean) => {
    const save = async (on: boolean) => {
      const res = await change(e.id, (x) => withPaid(x, m, on));
      if (res?.error) toast(res.error, { tone: "bad", ms: 6000 });
      return !res?.error;
    };
    if (!(await save(paid))) return;
    const name = fullName(e) || "พนักงาน";
    toast(paid ? `จ่ายค่าจ้าง ${name} รอบ ${thMonth(m)} แล้ว` : `ยกเลิกการจ่ายของ ${name} แล้ว`, { undo: () => void save(!paid) });
  };
  const branchName = (id: string | null | undefined) => (id ? (branches.find((b) => b.id === id)?.name ?? null) : null);

  if (!list) return <div className="h-40" />;

  const shown = list.filter(
    (e) => !hiddenRows.has(`staff:${e.id}`) && (branchFilter === null || (branchFilter === "none" ? !branchName(e.branchId) : e.branchId === branchFilter)),
  );
  const open = shown.find((e) => e.id === who) ?? shown[0];

  if (open && view !== "main") {
    return (
      <>
        <BackButton onClick={() => setView("main")}>{open.nickname || open.firstName || "พนักงาน"}</BackButton>
        <PageHeader title={view === "resume" ? "ข้อมูลส่วนตัว" : "ประเมิน"} subtitle={fullName(open)} />
        {full && <StorageFull />}
        {view === "resume" ? (
          <ResumeForm
            key={open.id}
            initial={open}
            branches={branches}
            // แก้เฉพาะช่องในฟอร์มนี้ (OT เบิกเงิน การจ่าย ใช้ค่าล่าสุดเสมอ)
            onSave={(f) => change(open.id, (x) => ({ ...f, ot: x.ot, advances: x.advances, attendance: x.attendance, evaluations: x.evaluations, paidMonths: x.paidMonths }))}
            onDone={() => setView("main")}
            onDelete={() => remove(open)}
          />
        ) : (
          <EvaluationTab key={open.id} e={open} onChange={(fn) => change(open.id, fn)} />
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="พนักงาน"
        inlineActions
        actions={
          <AddStaffButton
            branches={branches}
            branchId={branchFilter && branchFilter !== "none" ? branchFilter : branches.length === 1 ? branches[0].id : null}
            onSave={async (e) => {
              const res = await persist([...(latest.current ?? []), e], () => saveRemote(e));
              if (res?.error) return res;
              setWho(e.id);
              // เลือกสาขาอื่นในฟอร์ม: ย้ายไปดูสาขานั้น ไม่งั้นคนที่เพิ่งเพิ่มหายไปจากหน้า
              setBranchFilter((b) => (b === null ? b : (e.branchId ?? "none")));
              return res;
            }}
          />
        }
      />
      <TeamSwitch active="staff" />
      {local && (
        <Alert tone="warn" className="mb-4">
          โหมดทดลอง: ข้อมูลตัวอย่าง เก็บไว้ในเครื่องนี้เท่านั้น
        </Alert>
      )}
      {notice && (
        <Alert tone="warn" className="mb-4">
          {notice}
        </Alert>
      )}
      {legacy.length > 0 && (
        <Alert tone="info" className="mb-4">
          <p>
            เครื่องนี้มีข้อมูลพนักงาน {legacy.length} คน ที่บันทึกไว้ในเบราว์เซอร์ก่อนย้ายเข้าระบบ ถ้าเป็นของกิจการนี้ กดนำเข้า
            ถ้าไม่ใช่ (เช่น ของบัญชีอื่นที่เคยใช้เครื่องนี้) กดลบออกจากเครื่อง
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={async () => {
                const res = await importRemote(legacy);
                if (res?.error) return setLegacyMsg({ ok: false, text: res.error });
                clearLegacyStaff();
                setList((l) => [...(l ?? []), ...legacy.filter((x) => !(l ?? []).some((y) => y.id === x.id))]);
                setLegacy([]);
                setLegacyMsg({ ok: true, text: res?.message ?? "นำเข้าแล้ว" });
              }}
            >
              นำเข้ากิจการนี้
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                // ซ่อนทันที กดเลิกทำได้ · ลบจากเครื่องจริงเมื่อหมดเวลา
                const kept = legacy;
                setLegacy([]);
                deleteWithUndo({
                  message: `ลบข้อมูลพนักงาน ${kept.length} คน ออกจากเครื่องนี้แล้ว`,
                  commit: async () => clearLegacyStaff(),
                  restore: () => setLegacy(kept),
                });
              }}
            >
              ลบออกจากเครื่อง
            </button>
          </div>
        </Alert>
      )}
      {legacyMsg && (
        <Alert tone={legacyMsg.ok ? "ok" : "bad"} className="mb-4">
          {legacyMsg.text}
        </Alert>
      )}
      {full && <StorageFull />}
      {/* กรองตามสาขา (ไม่ระบุ = ยังไม่ได้เลือกสาขาให้พนักงาน) */}
      {branches.length > 1 && list.length > 0 && !locked && (
        <nav className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
          {[
            { id: null as string | null, name: "ทุกสาขา", n: list.length },
            ...branches.map((b) => ({ id: b.id as string | null, name: b.name, n: list.filter((e) => e.branchId === b.id).length })),
            ...(list.some((e) => !branchName(e.branchId)) ? [{ id: "none" as string | null, name: "ยังไม่ระบุสาขา", n: list.filter((e) => !branchName(e.branchId)).length }] : []),
          ].map((b) => (
            <button
              key={b.id ?? "all"}
              type="button"
              onClick={() => setBranchFilter(b.id)}
              className={clsx(
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                branchFilter === b.id ? "border-ink bg-ink font-semibold text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {b.name}
              <span className={clsx("tabular text-xs", branchFilter === b.id ? "text-white/70" : "text-muted")}>{b.n}</span>
            </button>
          ))}
        </nav>
      )}
      {open && (
        <>
          {shown.length > 1 && <People list={shown} who={open.id} month={month} onPick={setWho} />}
          <Person
            e={open}
            month={month}
            onMonth={setMonth}
            branch={branches.length > 1 ? branchName(open.branchId) : undefined}
            alone={shown.length === 1}
            onChange={(fn) => change(open.id, fn)}
            onPaid={(paid) => void setPaid(open, month, paid)}
            onOpen={(v) => {
              setView(v);
              window.scrollTo({ top: 0 });
            }}
          />
        </>
      )}
      {!open && (
        <Card className="p-8 text-center text-sm text-muted">
          {list.length === 0 ? <>ยังไม่มีพนักงาน กด &quot;เพิ่มพนักงาน&quot; เพื่อเริ่ม</> : "ยังไม่มีพนักงานในสาขานี้"}
        </Card>
      )}
    </>
  );
}

/** เลือกคน: เหลือง = ยังไม่จ่าย · เทามีเครื่องหมายถูก = จ่ายแล้ว · บรรทัดล่างคือยอดของทั้งทีม */
function People({ list, who, month, onPick }: { list: Employee[]; who: string; month: string; onPick: (id: string) => void }) {
  const t = teamPayroll(list, month);
  return (
    <section aria-label="เลือกพนักงาน" className="mb-3">
      <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {list.map((e) => {
          const paid = e.paidMonths.includes(month);
          return (
            <li key={e.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={e.id === who}
                onClick={() => onPick(e.id)}
                className={clsx("flex w-19 flex-col items-center gap-1 rounded-2xl border-2 px-1 py-2 text-[13px] font-semibold", e.id === who ? "border-ink bg-surface" : "border-transparent")}
              >
                <span className="relative">
                  <Avatar e={e} className={clsx("size-12", paid && "grayscale")} />
                  {paid && (
                    <span aria-hidden className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-ok text-white ring-2 ring-canvas">
                      <Check className="size-3" strokeWidth={3.5} />
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-center">{e.nickname || e.firstName || "ไม่มีชื่อ"}</span>
                {paid && <span className="sr-only"> จ่ายแล้ว</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {t.n > 0 && (
        <p className="tabular mt-1.5 px-1 text-[13px] text-ink-2">
          {t.paidN === t.n ? (
            "จ่ายครบทุกคนแล้ว"
          ) : (
            <>
              จ่ายแล้ว {t.paidN} จาก {t.n} คน · เหลือจ่ายอีก <b>{baht(t.dueNet)}</b>
            </>
          )}
        </p>
      )}
    </section>
  );
}

function Person({
  e,
  month,
  onMonth,
  branch,
  alone,
  onChange,
  onPaid,
  onOpen,
}: {
  e: Employee;
  month: string;
  onMonth: (m: string) => void;
  /** null = มีหลายสาขาแต่ยังไม่ระบุ · undefined = สาขาเดียว ไม่ต้องบอก */
  branch?: string | null;
  /** มีคนเดียว: ไม่มีแถวเลือกคน รูปจึงอยู่ในการ์ดแทน */
  alone: boolean;
  onChange: Change;
  onPaid: (paid: boolean) => void;
  onOpen: (v: "resume" | "evaluation") => void;
}) {
  const p = payroll(e, month);
  const started = employedIn(e, month);
  const away = attendanceCount(e, month);
  const awayN = Object.values(away).reduce((a, n) => a + n, 0);
  const before = shiftMonth(month, -1);
  const unpaidBefore = started && employedIn(e, before) && !e.paidMonths.includes(before) ? before : null;
  const worked = tenure(e.startDate, todayTH());
  const last = e.evaluations[0];
  const panel = { e, month, onChange, onMonth };

  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[23rem_minmax(0,1fr)] lg:gap-4">
      <section className="card card-dark p-4 sm:p-5" aria-label="ค่าจ้าง">
        <div className="flex items-center justify-between gap-2">
          <MonthButton label="เดือนก่อน" onClick={() => onMonth(before)}>
            <ChevronLeft className="size-5" />
          </MonthButton>
          <div className="text-center">
            <div className="font-semibold">{thMonthLong(month)}</div>
            {month !== thisMonth() && (
              <button type="button" onClick={() => onMonth(thisMonth())} className="-my-1.5 min-h-10 px-2 text-[13px] text-brand underline underline-offset-2">
                กลับเดือนนี้
              </button>
            )}
          </div>
          <MonthButton label="เดือนถัดไป" onClick={() => onMonth(shiftMonth(month, 1))}>
            <ChevronRight className="size-5" />
          </MonthButton>
        </div>
        <div className="mt-3 flex items-center gap-3">
          {alone && <Avatar e={e} className="size-12" />}
          <div className="min-w-0">
            <h2 className="text-xl leading-tight font-bold [overflow-wrap:anywhere]">
              {fullName(e) || "ยังไม่ใส่ชื่อ"}
              {alone && e.nickname && <span className="text-base font-normal text-muted"> ({e.nickname})</span>}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">{[e.position || "ยังไม่ระบุตำแหน่ง", branch].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {started ? (
          <>
            <div className="mt-3 text-[13px] text-muted">รับสุทธิ</div>
            <div className="tabular text-3xl leading-tight font-bold tracking-tight">{baht(p.net)}</div>
            {p.paid ? (
              <div className="mt-3 flex min-h-12 items-center justify-between gap-3 rounded-xl bg-white/10 pr-1 pl-4">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Check className="size-5 text-brand" strokeWidth={3} aria-hidden /> จ่ายแล้ว
                </span>
                <button type="button" onClick={() => onPaid(false)} className="min-h-10 px-3 text-[13px] underline underline-offset-2">
                  ยกเลิกการจ่าย
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => onPaid(true)} className="btn btn-brand mt-3 min-h-12 w-full text-[#111]!">
                จ่าย {baht(p.net)}
              </button>
            )}
          </>
        ) : (
          <p className="mt-3 text-[15px]">เริ่มงาน {thDate(e.startDate)}</p>
        )}
      </section>

      <div className="grid gap-3">
        {branch === null && (
          <Alert tone="warn">
            ยังไม่ระบุสาขา ค่าจ้างที่จ่ายจะยังไม่ลงเป็นรายจ่าย{" "}
            <button type="button" onClick={() => onOpen("resume")} className="min-h-10 font-semibold underline underline-offset-2">
              ระบุสาขา
            </button>
          </Alert>
        )}
        <Card className="divide-y divide-line overflow-hidden">
          {started && (
            <FoldRow
              icon={<Wallet />}
              title="ค่าจ้าง"
              bad={!!unpaidBefore}
              sub={unpaidBefore ? `${thMonth(unpaidBefore)} ยังไม่จ่าย` : `เงินเดือน ${money(p.base)}`}
              value={money(p.net)}
            >
              <PayPanel e={e} month={month} unpaidBefore={unpaidBefore} onMonth={onMonth} />
            </FoldRow>
          )}
          <FoldRow icon={<Clock />} title="OT" sub={p.otHours ? `${p.otHours} ชม.` : "ยังไม่มี"} value={p.otPay ? `+${money(p.otPay)}` : undefined}>
            <OtPanel {...panel} />
          </FoldRow>
          <FoldRow icon={<HandCoins />} title="เบิกเงิน" sub={p.advances ? "หักเดือนนี้" : "ยังไม่มี"} value={p.advances ? `−${money(p.advances)}` : undefined}>
            <AdvancePanel {...panel} />
          </FoldRow>
          <FoldRow icon={<CalendarX />} title="ขาด ลา สาย" sub={attendanceText(e, month) || "ไม่มี"} value={awayN ? `${awayN} ครั้ง` : undefined}>
            <AttendancePanel {...panel} />
          </FoldRow>
          <OpenRow icon={<Star />} title="ประเมิน" sub={last?.period} onOpen={() => onOpen("evaluation")} />
          <OpenRow icon={<UserRound />} title="ข้อมูลส่วนตัว" sub={worked ? `ทำงานมา ${worked}` : undefined} onOpen={() => onOpen("resume")} />
        </Card>
      </div>
    </div>
  );
}

function MonthButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
      {children}
    </button>
  );
}

/** ย้อนกลับในหน้าเดียวกัน (ไม่เปลี่ยนที่อยู่เว็บ ใช้ได้ทั้ง /staff และหน้าทดลอง) */
function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="no-print -ml-1 mb-1 inline-flex min-h-10 items-center gap-0.5 rounded-lg px-1 text-sm text-muted hover:text-ink"
    >
      <ChevronLeft className="size-4" /> {children}
    </button>
  );
}

function StorageFull() {
  return (
    <Alert tone="bad" className="mb-4">
      บันทึกไม่ได้ พื้นที่ในเครื่องเต็ม ลองใช้รูปที่เล็กลง หรือลบรูปที่ไม่จำเป็น
    </Alert>
  );
}

function Avatar({ e, className }: { e: Pick<Employee, "photo" | "firstName" | "nickname">; className?: string }) {
  return e.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={e.photo} alt="" className={clsx("shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span aria-hidden className={clsx("grid shrink-0 place-items-center rounded-full bg-brand text-[15px] font-bold text-[#111]", className)}>
      {initials(e.nickname || e.firstName) || <UserRound className="size-6" />}
    </span>
  );
}

/** ทำงานมานานเท่าไหร่ เช่น "2 ปี 9 เดือน" */
function tenure(start: string, today: string) {
  if (!start || start > today) return null;
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months < 1) return "ไม่ถึงเดือน";
  const y = Math.floor(months / 12);
  const mo = months % 12;
  return [y ? `${y} ปี` : "", mo ? `${mo} เดือน` : ""].filter(Boolean).join(" ");
}

/* ===== ประวัติย่อ (เจ้าของเป็นคนกรอก) ===== */

function ResumeForm({
  initial,
  branches,
  onSave,
  onDone,
  onDelete,
}: {
  initial: Employee;
  branches: Branch[];
  onSave: (e: Employee) => Promise<ActionState>;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [f, setF] = useState(initial);
  // ActionForm จำ action ตัวแรกไว้ จึงอ่านค่าที่กรอกล่าสุดผ่าน ref
  const now = useRef(f);
  useEffect(() => {
    now.current = f;
  }, [f]);
  const set = (patch: Partial<Employee>) => setF((x) => ({ ...x, ...patch }));
  const badPhoto = (m: string) => toast(m, { tone: "bad", ms: 6000 });
  const otherNationality = !NATIONALITIES.includes(f.nationality);

  return (
    <ActionForm
      quiet
      resetOnSuccess={false}
      action={async () => {
        const e = now.current;
        if (!e.firstName.trim() || !e.lastName.trim()) return { error: "กรุณาใส่ชื่อและนามสกุล" };
        if (!(e.salary > 0)) return { error: "กรุณาใส่เงินเดือนตามสัญญา" };
        return onSave(e);
      }}
      onSuccess={() => {
        toast("บันทึกข้อมูลส่วนตัวแล้ว");
        onDone();
      }}
    >
      <Card>
        <CardHeader title="ข้อมูลส่วนตัว" />
        <div className="grid gap-4 p-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:p-5">
          <PhotoInput label="รูปพนักงาน" value={f.photo} onChange={(photo) => set({ photo })} onError={badPhoto} square />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="ชื่อ" required>
              <input className="input" required value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} />
            </Field>
            <Field label="นามสกุล" required>
              <input className="input" required value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} />
            </Field>
            <Field label="ชื่อเล่น">
              <input className="input" value={f.nickname} onChange={(e) => set({ nickname: e.target.value })} />
            </Field>
            <Field label="สัญชาติ">
              <select
                className="input"
                value={otherNationality ? "other" : f.nationality}
                onChange={(e) => set({ nationality: e.target.value === "other" ? "" : e.target.value })}
              >
                {NATIONALITIES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
                <option value="other">อื่นๆ</option>
              </select>
              {otherNationality && (
                <input
                  className="input mt-2"
                  placeholder="ระบุสัญชาติ"
                  value={f.nationality}
                  onChange={(e) => set({ nationality: e.target.value })}
                />
              )}
            </Field>
            <Field label="อายุ (ปี)">
              <input
                className="input tabular"
                inputMode="numeric"
                value={f.age ?? ""}
                onChange={(e) => set({ age: e.target.value ? Math.min(99, Number(e.target.value.replace(/\D/g, ""))) : null })}
              />
            </Field>
            <Field label="ตำแหน่ง">
              <input className="input" placeholder="เช่น ผู้ดูแลหอพัก" value={f.position} onChange={(e) => set({ position: e.target.value })} />
            </Field>
            <Field label="ที่อยู่ปัจจุบัน (ที่อยู่จริง)" className="sm:col-span-3">
              <textarea className="input min-h-0" rows={2} value={f.address} onChange={(e) => set({ address: e.target.value })} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="รูปบัตรประชาชน" description="ข้อมูลสำคัญ แสดงแบบเบลอไว้ก่อน กดเพื่อดู" />
        <div className="p-4 sm:p-5">
          <PhotoInput label="รูปถ่ายบัตรประชาชน" value={f.idCardPhoto} onChange={(idCardPhoto) => set({ idCardPhoto })} onError={badPhoto} secret />
        </div>
      </Card>

      <Card>
        <CardHeader title="ประวัติการทำงาน" description="ที่ทำงานเดิม 3 แห่งล่าสุด" />
        <div className="space-y-3 p-4 sm:p-5">
          {f.history.map((h, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9rem]">
              <input
                className="input"
                placeholder={`${i + 1}. สถานที่ทำงาน`}
                value={h.place}
                onChange={(e) => set({ history: f.history.map((x, j) => (j === i ? { ...x, place: e.target.value } : x)) })}
              />
              <input
                className="input"
                placeholder="ตำแหน่ง"
                value={h.role}
                onChange={(e) => set({ history: f.history.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })}
              />
              <input
                className="input"
                placeholder="ปี เช่น 2560–2564"
                value={h.period}
                onChange={(e) => set({ history: f.history.map((x, j) => (j === i ? { ...x, period: e.target.value } : x)) })}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="การจ้างงาน" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          {/* สาขาเดียว: ผูกให้เอง ไม่ต้องเลือก */}
          {branches.length > 1 && (
            <Field label="ประจำสาขา" hint="เงินเดือนที่กดจ่ายแล้ว จะนับเป็นรายจ่ายของสาขานี้" className="sm:col-span-2">
              <select className="input" value={f.branchId ?? ""} onChange={(e) => set({ branchId: e.target.value || null })}>
                <option value="">ยังไม่ระบุ</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="วันเริ่มงาน">
            <DateInput className="input" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field label="เงินเดือนตามสัญญา (บาท)" required>
            <input
              className="input tabular"
              inputMode="decimal"
              required
              value={f.salary || ""}
              onChange={(e) => set({ salary: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
            />
          </Field>
        </div>
      </Card>

      <FormActions>
        <SubmitButton className="btn btn-primary">บันทึก</SubmitButton>
      </FormActions>
      <div className="flex justify-center">
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          <Trash2 className="size-4" /> ลบพนักงาน
        </button>
      </div>
    </ActionForm>
  );
}

/** แนบรูป: ย่อขนาดก่อนเก็บ · secret = เบลอไว้จนกว่าจะกดดู (รูปบัตรประชาชน) */
function PhotoInput({
  label,
  value,
  onChange,
  onError,
  square,
  secret,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  onError: (m: string) => void;
  square?: boolean;
  secret?: boolean;
}) {
  const [show, setShow] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      onChange(await shrinkImage(file));
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <div>
      <span className="label">{label}</span>
      <div
        className={clsx(
          "relative overflow-hidden rounded-2xl border-2 border-dashed border-line bg-canvas",
          square ? "aspect-square w-36" : "aspect-[1.59] w-full max-w-sm",
        )}
      >
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className={clsx("size-full object-cover transition", secret && !show && "blur-lg")} />
            <div className="absolute inset-x-2 bottom-2 flex gap-1.5">
              {secret && (
                <button type="button" className="btn btn-sm bg-white/90" onClick={() => setShow((s) => !s)}>
                  {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {show ? "ซ่อน" : "ดูรูป"}
                </button>
              )}
              <button type="button" className="btn btn-sm bg-white/90 text-bad" onClick={() => onChange(null)}>
                <Trash2 className="size-3.5" /> ลบรูป
              </button>
            </div>
          </>
        ) : (
          <label className="flex size-full cursor-pointer flex-col items-center justify-center gap-1.5 text-center text-sm text-muted hover:text-ink">
            {secret ? <IdCard className="size-7" /> : <Camera className="size-7" />}
            แนบรูป
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        )}
      </div>
    </div>
  );
}
