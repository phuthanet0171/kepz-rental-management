import clsx from "clsx";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarDays, PackageCheck, PackageOpen, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MonthPicker } from "@/components/dashboard-overview";
import { Card, CardHeader } from "@/components/ui";
import { isoToLocal, type BookingView } from "@/lib/bookings";
import { fetchAll, getBranches } from "@/lib/data";
import { addMonths, baht, thMonth, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { BookingRow } from "./bookings/booking-parts";
import { GettingStarted } from "./getting-started";

const OPEN = ["reserved", "out"];
const monthStartIso = (m: string) => `${m}-01T00:00:00+07:00`;

/** การจองที่ยังไม่ปิด + งานวันนี้ (ส่งของ / รับคืน / คืนช้า) */
async function loadToday() {
  const supabase = await createClient();
  const open = await fetchAll<BookingView>((a, b) =>
    supabase.from("v_bookings").select("*").in("status", OPEN).order("start_at").range(a, b),
  );
  const today = todayTH();
  const dateOf = (iso: string) => isoToLocal(iso).slice(0, 10);
  return {
    open,
    overdue: open.filter((b) => b.is_overdue),
    toHandOut: open.filter((b) => b.status === "reserved" && dateOf(b.start_at) <= today),
    toReturn: open.filter((b) => b.status === "out" && !b.is_overdue && dateOf(b.end_at) <= today),
    upcoming: open.filter((b) => b.status === "reserved" && dateOf(b.start_at) > today),
    out: open.filter((b) => b.status === "out"),
  };
}

/** รายได้ของการจองที่เริ่มในเดือนนั้น: ค่าเช่า + ค่าปรับ + ค่าเสียหาย · ยกเลิกแล้ว = เงินที่ร้านเก็บไว้ */
function revenue(list: BookingView[]) {
  return list.reduce((sum, b) => {
    if (b.status === "cancelled") return sum + Math.max(Number(b.received_amount) - Number(b.refund_amount), 0);
    return sum + Number(b.rent_amount) + Number(b.late_fee) + Number(b.damage_fee);
  }, 0);
}

/** งานวันนี้ 3 ช่อง กดไปหน้าการจอง */
function TodayTasks({ t }: { t: Awaited<ReturnType<typeof loadToday>> }) {
  return (
    <section className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="งานวันนี้">
      <Task href="/bookings" label="ต้องส่งของ" n={t.toHandOut.length} icon={<PackageOpen className="size-4" />} />
      <Task href="/bookings" label="ต้องรับคืน" n={t.toReturn.length} icon={<PackageCheck className="size-4" />} />
      <Task href="/bookings" label="คืนช้า" n={t.overdue.length} icon={<AlertTriangle className="size-4" />} bad={t.overdue.length > 0} />
    </section>
  );
}

function Task({ href, label, n, icon, bad }: { href: string; label: string; n: number; icon: ReactNode; bad?: boolean }) {
  return (
    <Link href={href} className={clsx("card block p-3.5 transition hover:border-ink/25 sm:p-4", bad && "border-bad/40")}>
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted sm:text-sm">
        {label}
        <span className={clsx("grid size-7 place-items-center rounded-lg", bad ? "bg-bad-soft text-bad" : "bg-canvas text-ink-2")}>{icon}</span>
      </span>
      <span className={clsx("tabular mt-1.5 block text-2xl font-bold", bad && "text-bad")}>{n}</span>
    </Link>
  );
}

/** กิจการที่มีทั้งรายเดือนและรายวัน: แถบงานวันนี้ของการจอง บนภาพรวมรายเดือน */
export async function BookingTodayStrip() {
  const t = await loadToday();
  if (!t.open.length) return null;
  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted">การจองวันนี้</h2>
        <Link href="/bookings" className="text-sm font-medium underline underline-offset-2">
          ดูการจอง
        </Link>
      </div>
      <TodayTasks t={t} />
    </div>
  );
}

/** ภาพรวมของกิจการเช่ารายวัน/ชั่วโมง */
export async function BookingDashboard({ month, monthOptions, owner }: { month: string; monthOptions: string[]; owner: boolean }) {
  const supabase = await createClient();
  const prev = addMonths(`${month}-01`, -1).slice(0, 7);
  const next = addMonths(`${month}-01`, 1).slice(0, 7);

  const [t, inRange, units, branches] = await Promise.all([
    loadToday(),
    fetchAll<BookingView>((a, b) =>
      supabase
        .from("v_bookings")
        .select("*")
        .gte("start_at", monthStartIso(prev))
        .lt("start_at", monthStartIso(next))
        .order("start_at")
        .range(a, b),
    ),
    fetchAll<{ id: string }>((a, b) => supabase.from("v_units").select("id").eq("is_active", true).order("id").range(a, b)),
    getBranches({ activeOnly: true }),
  ]);

  const cut = Date.parse(monthStartIso(month));
  const thisMonth = inRange.filter((b) => Date.parse(b.start_at) >= cut);
  const lastMonth = inRange.filter((b) => Date.parse(b.start_at) < cut);
  const income = revenue(thisMonth);
  const prevIncome = revenue(lastMonth);
  const pct = prevIncome > 0 ? ((income - prevIncome) / prevIncome) * 100 : null;
  const bookings = thisMonth.filter((b) => b.status !== "cancelled").length;
  // มัดจำที่ยังถืออยู่ (ต้องคืนผู้เช่าตอนรับของคืน): รับมาแล้วเกินค่าเช่า แต่ไม่เกินมัดจำ
  const depositHeld = t.open.reduce(
    (s, b) => s + Math.min(Math.max(Number(b.received_amount) - Number(b.rent_amount), 0), Number(b.deposit_amount)),
    0,
  );
  const scope = branches.length > 1 ? "ทุกสาขา" : (branches[0]?.name ?? "");

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          ภาพรวมธุรกิจ {scope && <span className="font-medium text-muted">({scope})</span>}
        </h1>
        {owner && <MonthPicker value={month} options={monthOptions} />}
      </header>
      {owner && <GettingStarted mode="short" />}

      {owner && (
        <section className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]" aria-label="รายได้">
          <div className="col-span-2 rounded-card border-2 border-brand-strong bg-brand px-4 py-3.5 lg:col-span-1">
            <div className="text-xs font-semibold text-ink/75 sm:text-sm">รายได้ {thMonth(month)}</div>
            <div className="tabular mt-0.5 text-3xl font-bold tracking-tight sm:text-[2rem]">{baht(income)}</div>
            {pct !== null && (
              <span className={clsx("inline-flex items-center gap-0.5 text-sm font-semibold", pct >= 0 ? "text-ok" : "text-bad")}>
                {pct >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
                {pct >= 0 ? "+" : ""}
                {pct.toFixed(1)}% จากเดือนก่อน
              </span>
            )}
          </div>
          <Dark icon={<CalendarDays className="size-4" />} label="การจองเดือนนี้" value={`${bookings} รายการ`} />
          <Dark icon={<Wallet className="size-4" />} label="มัดจำที่ถือไว้" value={baht(depositHeld)} />
        </section>
      )}

      <div className="mb-3">
        <TodayTasks t={t} />
      </div>

      <section className="mb-4 grid grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="text-xs font-medium text-muted sm:text-sm">ของที่อยู่กับผู้เช่าตอนนี้</div>
          <div className="tabular mt-1 text-2xl font-bold">
            {t.out.length} <span className="text-base font-medium text-muted">/ {units.length} ชิ้น</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-ink" style={{ width: `${units.length ? (t.out.length / units.length) * 100 : 0}%` }} />
          </div>
        </Card>
        <Link href="/bookings?view=upcoming" className="card block p-4 transition hover:border-ink/25">
          <div className="text-xs font-medium text-muted sm:text-sm">จองล่วงหน้า</div>
          <div className="tabular mt-1 text-2xl font-bold">
            {t.upcoming.length} <span className="text-base font-medium text-muted">รายการ</span>
          </div>
        </Link>
      </section>

      <Card>
        <CardHeader
          title="การจองที่จะถึง"
          action={
            <Link href="/bookings?view=calendar" className="btn btn-outline btn-sm">
              ตารางว่าง
            </Link>
          }
        />
        {t.upcoming.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการจองล่วงหน้า</p>
        ) : (
          <ul className="divide-y divide-line">
            {t.upcoming.slice(0, 5).map((b) => (
              <BookingRow key={b.id} b={b} showBranch={branches.length > 1} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Dark({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col justify-center rounded-card bg-ink px-4 py-3.5 text-white">
      <div className="flex items-center gap-2 text-sm text-white/65">
        <span className="grid size-7 place-items-center rounded-lg bg-brand text-ink">{icon}</span>
        {label}
      </div>
      <div className="tabular mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">{value}</div>
    </div>
  );
}
