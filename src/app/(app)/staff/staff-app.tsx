"use client";

import clsx from "clsx";
import {
  CalendarX,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  HandCoins,
  IdCard,
  Plus,
  Star,
  Trash2,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TeamSwitch } from "@/components/money-switch";
import { Alert, Card, CardHeader, Field, PageHeader } from "@/components/ui";
import { isDemo } from "@/lib/demo/mode";
import { baht, money, thDate, thMonth, thMonthLong, todayTH } from "@/lib/format";
import { shiftMonth } from "@/lib/expenses";
import { safeAction } from "@/lib/client-errors";
import {
  attendanceCount,
  clearLegacyStaff,
  employedIn,
  emptyEmployee,
  fullName,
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
import { deleteStaffMember, importStaff, saveStaffMember } from "./actions";
import { AdvanceTab, AttendanceTab, EvaluationTab, OtTab, SalaryTab } from "./staff-records";
import { DateInput } from "@/components/ui/date-input";
import { deleteWithUndo, HideIfDeleting, toast } from "@/components/ui/toast";

const saveRemote = safeAction(saveStaffMember, "บันทึกข้อมูลพนักงานไม่สำเร็จ");
const deleteRemote = safeAction(deleteStaffMember, "ลบพนักงานไม่สำเร็จ");
const importRemote = safeAction(importStaff, "นำเข้าข้อมูลพนักงานไม่สำเร็จ");

type Tab = "resume" | "salary" | "ot" | "advance" | "attendance" | "evaluation";
/** เรียงตามที่ใช้บ่อย: ค่าจ้างก่อน ข้อมูลส่วนตัว (กรอกครั้งเดียว) ไว้ท้าย */
const TABS: { key: Tab; label: string; icon: LucideIcon }[] = [
  { key: "salary", label: "ค่าจ้าง", icon: Wallet },
  { key: "ot", label: "OT", icon: Clock },
  { key: "advance", label: "เบิกเงิน", icon: HandCoins },
  { key: "attendance", label: "ขาด ลา สาย", icon: CalendarX },
  { key: "evaluation", label: "ประเมิน", icon: Star },
  { key: "resume", label: "ข้อมูลส่วนตัว", icon: UserRound },
];

// เดือนตามเวลาไทย (เวลา UTC จะได้เดือนก่อนหน้าช่วงเที่ยงคืนถึง 7 โมงเช้าวันที่ 1)
const thisMonth = () => todayTH().slice(0, 7);

type Branch = { id: string; name: string };

/**
 * หน้าพนักงาน: รายชื่อ → เปิดดูทีละคน (แท็บ ประวัติ เงินเดือน OT เบิกล่วงหน้า ขาดลาสาย ประเมิน)
 * ใช้งานจริง: ข้อมูลอยู่ในฐานข้อมูลของกิจการ (initial มาจากเซิร์ฟเวอร์) ทุกการแก้บันทึกทันที
 * โหมดทดลอง (initial = null): ข้อมูลตัวอย่างในเครื่อง
 */
export function StaffApp({
  initial,
  branches = [],
  initialBranch = null,
  locked = false,
}: {
  initial: Employee[] | null;
  /** สาขาของกิจการ (ให้เลือกว่าพนักงานประจำสาขาไหน) */
  branches?: Branch[];
  /** เปิดหน้ามาพร้อมกรองสาขา (จากหน้าสาขา) */
  initialBranch?: string | null;
  /** เลือกสาขาไว้ด้านบนแล้ว: แสดงเฉพาะพนักงานของสาขานั้น ไม่มีปุ่มสาขาอื่น */
  locked?: boolean;
}) {
  const local = initial === null;
  const [list, setList] = useState<Employee[] | null>(initial);
  const [branchFilter, setBranchFilter] = useState<string | null>(initialBranch);
  const [notice, setNotice] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<Tab>("salary");
  const [month, setMonth] = useState(thisMonth);
  const [full, setFull] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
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

  /** แสดงผลทันที แล้วบันทึกลงฐานข้อมูล ถ้าไม่สำเร็จ ย้อนกลับและแจ้งเหตุผล · คืน true เมื่อบันทึกได้ */
  const persist = async (next: Employee[], save: () => Promise<{ error?: string; message?: string } | null>) => {
    const prev = latest.current;
    latest.current = next;
    setList(next);
    setSaveErr(null);
    setNotice(null);
    if (local) {
      setFull(!saveStaff(next));
      return true;
    }
    const res = await save();
    if (res?.error) {
      latest.current = prev;
      setList(prev);
      setSaveErr(res.error);
      return false;
    }
    if (res?.message) setNotice(res.message);
    return true;
  };
  /** ลบพนักงาน: ซ่อนทันที กด "เลิกทำ" ได้ 5 วินาที แล้วจึงลบจริง (แทนกล่อง confirm ของเบราว์เซอร์) */
  const remove = (e: Employee) => {
    setOpenId(null);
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
  const commitOne = (e: Employee, next: Employee[]) => persist(next, () => saveRemote(e));
  const update = (e: Employee) => commitOne(e, (latest.current ?? []).map((x) => (x.id === e.id ? e : x)));
  /** บันทึก/ยกเลิกว่าจ่ายค่าจ้างเดือนนั้น พร้อมปุ่มเลิกทำ */
  const setPaid = async (e: Employee, m: string, paid: boolean) => {
    const cur = (latest.current ?? []).find((x) => x.id === e.id) ?? e;
    const ok = await update(withPaid(cur, m, paid));
    if (!ok) return;
    const name = fullName(e) || "พนักงาน";
    toast(paid ? `จ่ายค่าจ้าง ${name} รอบ ${thMonth(m)} แล้ว` : `ยกเลิกการจ่ายของ ${name} แล้ว`, {
      undo: () => {
        const now = (latest.current ?? []).find((x) => x.id === e.id);
        if (now) void update(withPaid(now, m, !paid));
      },
    });
  };
  const errBox = (saveErr || notice) && (
    <Alert tone={saveErr ? "bad" : "warn"} className="mb-4">
      {saveErr ?? notice}
    </Alert>
  );
  const branchName = (id: string | null | undefined) => (id ? (branches.find((b) => b.id === id)?.name ?? null) : null);

  if (!list) return <div className="h-40" />;

  const open = list.find((e) => e.id === openId);

  if (adding) {
    return (
      <>
        <BackButton onClick={() => setAdding(false)}>พนักงานทั้งหมด</BackButton>
        <PageHeader title="เพิ่มพนักงาน" />
        <ResumeForm
          initial={{ ...emptyEmployee(), branchId: branchFilter && branchFilter !== "none" ? branchFilter : branches.length === 1 ? branches[0].id : null }}
          branches={branches}
          submitLabel="บันทึกพนักงาน"
          onCancel={() => setAdding(false)}
          onSave={(e) => {
            void commitOne(e, [...list, e]);
            setAdding(false);
            setOpenId(e.id);
            setTab("resume");
          }}
        />
      </>
    );
  }

  if (open) {
    return (
      <>
        <BackButton onClick={() => setOpenId(null)}>พนักงานทั้งหมด</BackButton>
        <ProfileHead e={open} month={thisMonth()} branch={branches.length > 1 ? branchName(open.branchId) : undefined} />
        {full && <StorageFull />}
        {errBox}
        {/* แท็บเป็นตาราง 3 ช่อง เห็นครบบนมือถือ ไม่ต้องเลื่อนข้าง */}
        <nav className="my-4 grid grid-cols-3 gap-2 sm:grid-cols-6" role="tablist" aria-label="ข้อมูลพนักงาน">
          {TABS.map((t) => {
            const n = tabCount(open, t.key, thisMonth());
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={clsx(
                  "relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border px-1.5 py-2 text-xs font-semibold transition sm:text-sm",
                  tab === t.key ? "border-ink bg-ink text-white shadow-sm" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                )}
              >
                <t.icon className={clsx("size-5", tab === t.key ? "text-brand" : "text-muted")} />
                {t.label}
                {n && (
                  <span
                    className={clsx(
                      "tabular absolute top-1.5 right-1.5 rounded-full px-1.5 text-[11px] leading-5 font-bold",
                      tab === t.key ? "bg-brand text-ink" : "bg-canvas text-ink-2",
                    )}
                  >
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        {tab === "resume" && (
          <ResumeForm
            key={open.id}
            initial={open}
            branches={branches}
            submitLabel="บันทึกการแก้ไข"
            onSave={update}
            onDelete={() => remove(open)}
          />
        )}
        {tab === "salary" && (
          <SalaryTab
            e={open}
            onChange={update}
            onPaid={(m, paid) => setPaid(open, m, paid)}
            branchName={branches.length ? branchName(open.branchId) : undefined}
          />
        )}
        {tab === "ot" && <OtTab e={open} onChange={update} />}
        {tab === "advance" && <AdvanceTab e={open} onChange={update} />}
        {tab === "attendance" && <AttendanceTab e={open} onChange={update} />}
        {tab === "evaluation" && <EvaluationTab e={open} onChange={update} />}
      </>
    );
  }

  const m = month;
  const shown =
    branchFilter === null
      ? list
      : branchFilter === "none"
        ? list.filter((e) => !branchName(e.branchId))
        : list.filter((e) => e.branchId === branchFilter);
  return (
    <>
      <PageHeader
        title="พนักงาน"
        subtitle="ค่าจ้าง OT เบิกเงิน ขาด ลา สาย และประวัติพนักงาน"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus className="size-4" /> เพิ่มพนักงาน
          </button>
        }
      />
      <TeamSwitch active="staff" />
      {local && (
        <Alert tone="warn" className="mb-4">
          โหมดทดลอง: ข้อมูลตัวอย่าง เก็บไว้ในเครื่องนี้เท่านั้น
        </Alert>
      )}
      {errBox}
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
                "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                branchFilter === b.id ? "border-ink bg-ink font-semibold text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {b.name}
              <span className={clsx("tabular text-xs", branchFilter === b.id ? "text-white/70" : "text-muted")}>{b.n}</span>
            </button>
          ))}
        </nav>
      )}
      {shown.length > 0 && <PayrollHero list={shown} month={m} onMonth={setMonth} />}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((e) => {
          const p = payroll(e, m);
          const c = attendanceCount(e, m);
          const started = employedIn(e, m);
          const branch = branchName(e.branchId);
          return (
            <HideIfDeleting key={e.id} id={`staff:${e.id}`}>
              <li className="card relative flex items-center gap-3 p-3.5 transition hover:border-ink/25 hover:shadow-sm">
                <Avatar e={e} className="size-12" />
                <div className="min-w-0 flex-1">
                  {/* ทั้งการ์ดกดเปิดได้ (ยกเว้นปุ่มจ่าย) */}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenId(e.id);
                      setTab("salary");
                    }}
                    className="block w-full truncate text-left font-semibold after:absolute after:inset-0 after:rounded-[inherit]"
                  >
                    {fullName(e) || "ยังไม่ใส่ชื่อ"}
                    {e.nickname && <span className="font-normal text-muted"> ({e.nickname})</span>}
                  </button>
                  <span className="block truncate text-xs text-muted">
                    {e.position || "ยังไม่ระบุตำแหน่ง"}
                    {branches.length > 1 && branch && ` · ${branch}`}
                  </span>
                  {(p.otHours > 0 || c.absent + c.late > 0 || (branches.length > 1 && !branch)) && (
                    <span className="mt-1 flex flex-wrap gap-1 text-xs font-semibold">
                      {branches.length > 1 && !branch && <Pill tone="warn">ยังไม่ระบุสาขา</Pill>}
                      {p.otHours > 0 && <Pill>OT {p.otHours} ชม.</Pill>}
                      {c.absent + c.late > 0 && <Pill tone="warn">ขาด/สาย {c.absent + c.late}</Pill>}
                    </span>
                  )}
                </div>
                <div className="relative z-10 shrink-0 text-right">
                  {started ? (
                    <>
                      <div className="tabular font-bold">{money(p.net)}</div>
                      {p.paid ? (
                        <button
                          type="button"
                          onClick={() => setPaid(e, m, false)}
                          title="กดเพื่อยกเลิกการจ่าย"
                          className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-semibold text-ok"
                        >
                          <Check className="size-3.5" strokeWidth={3} /> จ่ายแล้ว
                        </button>
                      ) : (
                        <button type="button" onClick={() => setPaid(e, m, true)} className="btn btn-brand btn-sm mt-1 min-h-8 px-3">
                          จ่าย
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-muted">เริ่มงาน {thDate(e.startDate)}</span>
                  )}
                </div>
              </li>
            </HideIfDeleting>
          );
        })}
      </ul>
      {list.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted">ยังไม่มีพนักงาน กด &quot;เพิ่มพนักงาน&quot; เพื่อเริ่ม</Card>
      )}
      {list.length > 0 && shown.length === 0 && <Card className="p-8 text-center text-sm text-muted">ยังไม่มีพนักงานในสาขานี้</Card>}
    </>
  );
}

/** สรุปค่าจ้างทั้งทีมของเดือน: รวมเท่าไหร่ จ่ายแล้วกี่คน ยังต้องจ่ายเท่าไหร่ */
function PayrollHero({ list, month, onMonth }: { list: Employee[]; month: string; onMonth: (m: string) => void }) {
  const t = teamPayroll(list, month);
  const now = thisMonth();
  return (
    <section className="mb-4 rounded-3xl bg-ink p-4 text-white sm:p-5" aria-label="สรุปค่าจ้าง">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => onMonth(shiftMonth(month, -1))} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="เดือนก่อน">
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-center">
          <div className="text-xs text-white/60">ค่าจ้างเดือน</div>
          <div className="font-semibold">{thMonthLong(month)}</div>
          {month !== now && (
            <button type="button" onClick={() => onMonth(now)} className="text-xs text-brand underline underline-offset-2">
              กลับเดือนนี้
            </button>
          )}
        </div>
        <button type="button" onClick={() => onMonth(shiftMonth(month, 1))} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="เดือนถัดไป">
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="mt-3 text-center">
        <div className="tabular text-3xl font-bold tracking-tight">{baht(t.cost)}</div>
        <div className="text-xs text-white/60">เงินเดือน + OT ของ {t.n} คน</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white/10 p-3">
          <div className="text-xs text-white/60">จ่ายแล้ว</div>
          <div className="tabular text-lg font-bold">
            {t.paidN}/{t.n} <span className="text-sm font-medium">คน</span>
          </div>
          <div className="tabular text-xs text-white/60">{baht(t.paidCost)}</div>
        </div>
        <div className={clsx("rounded-2xl p-3", t.paidN === t.n ? "bg-ok text-white" : "bg-brand text-ink")}>
          <div className="text-xs opacity-70">{t.paidN === t.n ? "เดือนนี้" : "ยังต้องจ่าย"}</div>
          <div className="tabular text-lg font-bold">{t.paidN === t.n ? "จ่ายครบแล้ว" : baht(t.dueNet)}</div>
          <div className="text-xs opacity-70">{t.paidN === t.n ? "ทุกคน" : "หักเบิกล่วงหน้าแล้ว"}</div>
        </div>
      </div>
      <Link href={`/expenses${month !== now ? `?month=${month}` : ""}`} className="mt-3 flex items-center justify-center gap-0.5 text-xs text-white/70 hover:text-white">
        จ่ายแล้ว = ลงรายจ่าย &quot;ค่าจ้าง&quot; ให้อัตโนมัติ · ดูรายจ่าย <ChevronRight className="size-3.5" />
      </Link>
    </section>
  );
}

/** ตัวเลขบนแท็บ: OT ชั่วโมงเดือนนี้ · ขาด/ลา/สายเดือนนี้ · เบิกที่หักเดือนนี้ */
function tabCount(e: Employee, t: Tab, m: string): string | null {
  if (t === "ot") {
    const h = payroll(e, m).otHours;
    return h ? `${h}` : null;
  }
  if (t === "attendance") {
    const c = attendanceCount(e, m);
    const n = c.absent + c.sick + c.personal + c.vacation + c.late;
    return n ? `${n}` : null;
  }
  if (t === "advance") return e.advances.some((a) => a.deductMonth === m) ? "•" : null;
  return null;
}

/** ย้อนกลับในหน้าเดียวกัน (ไม่เปลี่ยนที่อยู่เว็บ ใช้ได้ทั้ง /staff และหน้าทดลอง) */
function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-1 mb-2 inline-flex items-center gap-0.5 rounded-lg px-1 py-0.5 text-sm text-muted hover:text-ink"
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

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warn" }) {
  return (
    <span className={clsx("rounded-full px-2 py-0.5", tone === "warn" ? "bg-warn-soft text-warn" : "bg-canvas text-ink-2")}>
      {children}
    </span>
  );
}

function Avatar({ e, className }: { e: Pick<Employee, "photo" | "firstName">; className?: string }) {
  return e.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={e.photo} alt="" className={clsx("shrink-0 rounded-2xl object-cover", className)} />
  ) : (
    <span className={clsx("grid shrink-0 place-items-center rounded-2xl bg-brand text-xl font-bold text-ink", className)}>
      {e.firstName.charAt(0) || <UserRound className="size-6" />}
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

function ProfileHead({ e, month, branch }: { e: Employee; month: string; branch?: string | null }) {
  const p = payroll(e, month);
  const worked = tenure(e.startDate, todayTH());
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <Avatar e={e} className="size-16 sm:size-20" />
        <div className="min-w-0">
          <h1 className="text-xl leading-tight font-bold tracking-tight sm:text-2xl">
            {fullName(e)}
            {e.nickname && <span className="text-base font-normal text-muted"> ({e.nickname})</span>}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {e.position || "ยังไม่ระบุตำแหน่ง"}
            {branch && ` · ${branch}`}
          </p>
          {e.startDate && (
            <p className="text-xs text-muted">
              เริ่มงาน {thDate(e.startDate)}
              {worked && ` · ทำงานมา ${worked}`}
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-canvas px-3 py-2.5">
          <div className="text-xs text-muted">เงินเดือนตามสัญญา</div>
          <div className="tabular font-bold">{baht(e.salary)}</div>
        </div>
        <div className={clsx("rounded-xl px-3 py-2.5", p.paid ? "bg-ok-soft" : "bg-brand-soft")}>
          <div className="text-xs text-muted">
            รับสุทธิ {thMonth(month)} ·{" "}
            <span className={clsx("font-semibold", p.paid ? "text-ok" : "text-warn")}>{p.paid ? "จ่ายแล้ว" : "ยังไม่จ่าย"}</span>
          </div>
          <div className="tabular font-bold">{baht(p.net)}</div>
        </div>
      </div>
    </Card>
  );
}

/* ===== ประวัติย่อ (เจ้าของเป็นคนกรอก) ===== */

function ResumeForm({
  initial,
  branches,
  submitLabel,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Employee;
  branches: Branch[];
  submitLabel: string;
  onSave: (e: Employee) => void;
  onCancel?: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<Employee>) => {
    setF((x) => ({ ...x, ...patch }));
    setSaved(false);
  };
  const otherNationality = !NATIONALITIES.includes(f.nationality);

  const submit = () => {
    if (!f.firstName.trim() || !f.lastName.trim()) return setErr("กรุณาใส่ชื่อและนามสกุล");
    if (!(f.salary > 0)) return setErr("กรุณาใส่เงินเดือนตามสัญญา");
    setErr(null);
    onSave(f);
    setSaved(true);
  };

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
      className="space-y-4"
    >
      <Card>
        <CardHeader title="ข้อมูลส่วนตัว" />
        <div className="grid gap-4 p-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:p-5">
          <PhotoInput label="รูปพนักงาน" value={f.photo} onChange={(photo) => set({ photo })} onError={setErr} square />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="ชื่อ" required>
              <input className="input" value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} />
            </Field>
            <Field label="นามสกุล" required>
              <input className="input" value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} />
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
          <PhotoInput label="รูปถ่ายบัตรประชาชน" value={f.idCardPhoto} onChange={(idCardPhoto) => set({ idCardPhoto })} onError={setErr} secret />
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
              value={f.salary || ""}
              onChange={(e) => set({ salary: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
            />
          </Field>
        </div>
      </Card>

      {err && <Alert tone="bad">{err}</Alert>}
      {saved && !err && <Alert tone="ok">บันทึกแล้ว</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn btn-primary max-sm:flex-1">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-outline max-sm:flex-1" onClick={onCancel}>
            ยกเลิก
          </button>
        )}
        {onDelete && (
          <button type="button" className="btn btn-danger ml-auto" onClick={onDelete}>
            <Trash2 className="size-4" /> ลบพนักงาน
          </button>
        )}
      </div>
    </form>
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
