import clsx from "clsx";
import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RentalSwitch } from "@/components/money-switch";
import { Alert, Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { isoToLocal, toRatePeriod, type BookingView } from "@/lib/bookings";
import { pageBranch } from "@/lib/branch-scope";
import { flowOf } from "@/lib/categories";
import { fetchAll, getBranches, getTypeCategories } from "@/lib/data";
import { addDays, todayTH } from "@/lib/format";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import { BookingRow } from "./booking-parts";
import { RentalTypesButton, type RentalTypeRow } from "./rental-types";

export const metadata: Metadata = { title: "เช่าของรายวัน" };

const VIEWS = ["today", "upcoming", "out", "done", "calendar"] as const;
type View = (typeof VIEWS)[number];
const CAL_DAYS = 14;

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const sp = await searchParams;
  const view: View = VIEWS.includes(sp.view as View) ? (sp.view as View) : "today";
  const supabase = await createClient();
  // รอบแรก (พร้อมกัน): สิทธิ์ · ประเภท · สาขาที่เลือกด้านบน · เมนู · สาขาทั้งหมด (เดิมรอทีละอย่าง)
  const [owner, { data: typeRows, error: typeErr }, branch, nav, allBranches, cats] = await Promise.all([
    isOwner(),
    supabase.from("unit_types").select("code, name, rate_period, default_deposit, late_fee, sort_order").order("sort_order"),
    // สาขาที่เลือกด้านบน: แสดงเฉพาะการจองของสาขานั้น
    pageBranch(sp.branch),
    getNavContext(),
    getBranches({ activeOnly: true }),
    getTypeCategories(),
  ]);

  if (typeErr) {
    return (
      <>
        <PageHeader title="เช่าของรายวัน" />
        <Alert tone="warn">
          ฐานข้อมูลยังไม่รองรับการจองเช่ารายวัน กรุณารันไฟล์ 0020_short_rentals.sql ใน Supabase &gt; SQL Editor แล้วรีเฟรชหน้านี้
        </Alert>
      </>
    );
  }

  const types = ((typeRows ?? []) as RentalTypeRow[]).map((t) => ({
    ...t,
    default_deposit: Number(t.default_deposit),
    late_fee: Number(t.late_fee),
  }));
  // แผงตลาด/ที่รายวันเก็บเงินที่หน้า "เก็บค่าที่รายวัน": ไม่อยู่ในตารางว่างและค่ามัดจำของการจอง
  const bookable = new Set(cats.filter((t) => flowOf(t) === "booking").map((t) => t.code));
  const shortTypes = types.filter((t) => bookable.has(t.code));

  const [open, done] = await Promise.all([
    fetchAll<BookingView>((from, to) => {
      const q = supabase.from("v_bookings").select("*").in("status", ["reserved", "out"]);
      return (branch ? q.eq("branch_id", branch) : q).order("start_at").range(from, to);
    }),
    view === "done"
      ? (branch ? supabase.from("v_bookings").select("*").eq("branch_id", branch) : supabase.from("v_bookings").select("*"))
          .in("status", ["returned", "cancelled"])
          .order("updated_at", { ascending: false })
          .limit(100)
          .then(({ data }) => (data ?? []) as BookingView[])
      : Promise.resolve([] as BookingView[]),
  ]);
  const branches = branch ? allBranches.filter((b) => b.id === branch) : allBranches;
  const multiBranch = branches.length > 1;

  const today = todayTH();
  const dateOf = (iso: string) => isoToLocal(iso).slice(0, 10);
  const overdue = open.filter((b) => b.is_overdue);
  const toHandOut = open.filter((b) => b.status === "reserved" && dateOf(b.start_at) <= today);
  const toReturn = open.filter((b) => b.status === "out" && !b.is_overdue && dateOf(b.end_at) <= today);
  const upcoming = open.filter((b) => b.status === "reserved" && dateOf(b.start_at) > today);
  const out = open.filter((b) => b.status === "out");

  const tab = (v: View) => (v === "today" ? "/bookings" : `/bookings?view=${v}`);
  // มีหลายวิธีเช่า: หน้านี้เป็นแท็บ "สิ่งของ" ของเมนู "การเช่า"
  const flows = flowsOf(nav);
  const both = flows.month || flows.daily;
  const header = (
    <>
    <PageHeader
      title={both ? "การเช่า" : "เช่าของรายวัน"}
      subtitle={<span className="max-sm:hidden">เช่าสิ่งของ: จองไว้ → ส่งของ → รับคืน</span>}
      inlineActions
      actions={
        <>
          {owner && shortTypes.length > 0 && (
            <RentalTypesButton
              variant="fees"
              types={shortTypes.map((t) => ({ ...t, rate_period: toRatePeriod(t.rate_period) }))}
              triggerClassName="btn btn-outline max-sm:px-3"
            />
          )}
          {shortTypes.length > 0 && (
            <Link href="/bookings/new" className="btn btn-primary">
              <CalendarPlus className="size-4" /> จองใหม่
            </Link>
          )}
        </>
      }
    />
    <RentalSwitch active="booking" flows={flows} />
    </>
  );

  if (!shortTypes.length) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<CalendarPlus className="size-6" />}
            title="ยังไม่มีของให้เช่ารายวัน"
            description={
              owner
                ? "ไปที่ ตั้งค่า › สาขาและแบบเช่า แล้วเปลี่ยนของประเภทที่ให้เช่าสั้นๆ (เช่น ชุด กล้อง รถ) เป็นรายวัน"
                : "ให้เจ้าของกิจการตั้งของที่เช่ารายวันก่อน"
            }
            action={
              owner ? (
                <Link href="/settings?section=places#rental-period" className="btn btn-primary">
                  ไปตั้งค่า
                </Link>
              ) : undefined
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}

      {/* ไม่มีการ์ดตัวเลขซ้ำ: แท็บ "วันนี้" บอกจำนวนงานแล้ว และในแท็บแยกหัวข้อ คืนช้า / ส่งของ / รับคืน ให้อยู่แล้ว */}
      <Tabs
        items={[
          { href: tab("today"), label: "วันนี้", active: view === "today", count: overdue.length + toHandOut.length + toReturn.length },
          { href: tab("calendar"), label: "ตารางว่าง", active: view === "calendar" },
          { href: tab("upcoming"), label: "ล่วงหน้า", active: view === "upcoming", count: upcoming.length },
          { href: tab("out"), label: "กำลังเช่า", active: view === "out", count: out.length },
          { href: tab("done"), label: "เสร็จแล้ว", active: view === "done" },
        ]}
      />

      {view === "today" && (
        <div className="space-y-4">
          {overdue.length > 0 && <Section title="คืนช้า" tone="bad" description="เลยเวลาคืนแล้ว โทรตามผู้เช่า" list={overdue} multi={multiBranch} />}
          <Section title="ต้องส่งของวันนี้" list={toHandOut} multi={multiBranch} empty="วันนี้ไม่มีของที่ต้องส่ง" />
          <Section title="ต้องรับคืนวันนี้" list={toReturn} multi={multiBranch} empty="วันนี้ไม่มีของที่ต้องรับคืน" />
        </div>
      )}
      {view === "upcoming" && <Section title="จองล่วงหน้า" list={upcoming} multi={multiBranch} empty="ยังไม่มีการจองล่วงหน้า" />}
      {view === "out" && <Section title="กำลังเช่า" list={out} multi={multiBranch} empty="ไม่มีของที่อยู่กับผู้เช่า" />}
      {view === "done" && <Section title="เสร็จแล้ว (100 รายการล่าสุด)" list={done} multi={multiBranch} empty="ยังไม่มีรายการที่ปิดแล้ว" />}
      {view === "calendar" && (
        <Calendar
          from={typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : today}
          today={today}
          open={open}
          codes={shortTypes.map((t) => t.code)}
          typeNames={new Map(shortTypes.map((t) => [t.code, t.name]))}
          branchIds={branches.map((b) => b.id)}
        />
      )}
    </>
  );
}

function Section({
  title,
  description,
  list,
  multi,
  empty,
  tone,
}: {
  title: string;
  description?: string;
  list: BookingView[];
  multi: boolean;
  empty?: string;
  tone?: "bad";
}) {
  return (
    <Card className={clsx(tone === "bad" && "border-bad/40")}>
      {/* ไม่มีรายการ = การ์ดเตี้ยบรรทัดเดียว ไม่กินที่ */}
      <div className={clsx("flex items-center justify-between gap-3 px-4 py-3 sm:px-5", list.length > 0 && "border-b border-line")}>
        <div className="min-w-0">
          <h2 className={clsx("font-semibold", tone === "bad" && "text-bad")}>{title}</h2>
          {(description || list.length === 0) && <p className="mt-0.5 text-xs text-muted">{description ?? empty}</p>}
        </div>
        {list.length > 0 && (
          <Badge tone={tone ?? "neutral"} className="tabular">
            {list.length} รายการ
          </Badge>
        )}
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-line">
          {list.map((b) => (
            <BookingRow key={b.id} b={b} showBranch={multi} />
          ))}
        </ul>
      )}
    </Card>
  );
}

const dowFmt = new Intl.DateTimeFormat("th-TH", { weekday: "narrow", timeZone: "UTC" });

/** ตารางว่าง: แถว = ของแต่ละชิ้น · คอลัมน์ = วัน · ช่องสี = มีการจองในวันนั้น */
async function Calendar({
  from,
  today,
  open,
  codes,
  typeNames,
  branchIds,
}: {
  from: string;
  today: string;
  open: BookingView[];
  codes: string[];
  typeNames: Map<string, string>;
  branchIds: string[];
}) {
  const supabase = await createClient();
  const pieces = await fetchAll<{ id: string; code: string; unit_type_code: string; branch_id: string; branch_name: string }>((f, t) =>
    supabase
      .from("v_units")
      .select("id, code, unit_type_code, branch_id, branch_name")
      .in("unit_type_code", codes)
      .eq("is_active", true)
      .order("code")
      .range(f, t),
  );
  const collator = new Intl.Collator("th", { numeric: true });
  const rows = pieces
    .filter((p) => branchIds.includes(p.branch_id))
    .sort((a, b) => codes.indexOf(a.unit_type_code) - codes.indexOf(b.unit_type_code) || collator.compare(a.code, b.code));
  const days = Array.from({ length: CAL_DAYS }, (_, i) => addDays(from, i));
  const byUnit = new Map<string, BookingView[]>();
  for (const b of open) byUnit.set(b.unit_id, [...(byUnit.get(b.unit_id) ?? []), b]);

  /**
   * การจองที่คาบเกี่ยววันนั้น (เวลาไทย)
   * ของที่คืนช้า (ส่งแล้ว เลยเวลาคืน ยังไม่รับคืน) ไม่ว่างจนกว่าจะบันทึกรับคืน จึงกินทุกวันหลังจากนั้นด้วย
   * และแสดงก่อนการจองอื่นที่ทับวันเดียวกัน เพราะของยังไม่กลับมา
   */
  const covers = (b: BookingView, day: string) =>
    isoToLocal(b.start_at).slice(0, 10) <= day && (b.is_overdue || isoToLocal(b.end_at) > `${day}T00:00`);
  const onDay = (list: BookingView[] | undefined, day: string) =>
    list?.find((b) => b.is_overdue && covers(b, day)) ?? list?.find((b) => covers(b, day));

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <Link href={`/bookings?view=calendar&from=${addDays(from, -CAL_DAYS)}`} className="btn btn-outline btn-sm">
          ก่อนหน้า
        </Link>
        <Link href="/bookings?view=calendar" className="inline-flex min-h-11 items-center px-3 text-sm font-medium underline underline-offset-2">
          วันนี้
        </Link>
        <Link href={`/bookings?view=calendar&from=${addDays(from, CAL_DAYS)}`} className="btn btn-outline btn-sm">
          ถัดไป
        </Link>
      </div>
      {/* คำอธิบายสีอยู่บนตาราง: เห็นก่อนอ่านสี ไม่ต้องเลื่อนลงไปหา */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 text-xs text-muted sm:px-5">
        <Legend cls="bg-ok-soft" label="ว่าง" />
        <Legend cls="bg-info/70" label="จองไว้" />
        <Legend cls="bg-ink" label="กำลังเช่า" />
        <Legend cls="bg-bad" label="คืนช้า" />
        <Legend cls="bg-bad/35" label="ยังไม่คืน จองไม่ได้จนกว่าจะรับคืน" />
        <span>แตะชื่อชิ้นเพื่อจอง · แตะช่องสีเพื่อดูการจอง</span>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">ยังไม่มีของที่ให้เช่ารายวัน</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-2 text-left font-medium text-muted">ชิ้น</th>
                {days.map((d) => (
                  <th
                    key={d}
                    className={clsx(
                      "min-w-9 border-b border-line px-0.5 py-1.5 text-center font-medium",
                      d === today ? "bg-brand-soft text-ink" : "text-muted",
                    )}
                  >
                    <span className="block">{dowFmt.format(new Date(`${d}T00:00:00Z`))}</span>
                    <span className="tabular block text-[13px] text-ink">{Number(d.slice(8))}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <th className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-1.5 text-left font-semibold whitespace-nowrap">
                    <Link href={`/bookings/new?unit=${p.id}`} className="-mx-1 block rounded-md px-1 py-1 hover:bg-canvas hover:underline">
                      {p.code}
                      <span className="block text-xs font-normal text-muted">{typeNames.get(p.unit_type_code)}</span>
                    </Link>
                  </th>
                  {days.map((d) => {
                    const b = onDay(byUnit.get(p.id), d);
                    const stillOut = b?.is_overdue && d > today;
                    return (
                      <td key={d} className={clsx("border-b border-line p-0.5", d === today && "bg-brand-soft/40")}>
                        {b ? (
                          <Link
                            href={`/bookings/${b.id}`}
                            title={`${b.booking_no} · ${b.tenant_name}${b.is_overdue ? " · ยังไม่ได้รับคืน จองไม่ได้จนกว่าจะบันทึกรับคืน" : ""}`}
                            className={clsx(
                              "block h-8 rounded-md",
                              stillOut ? "bg-bad/35" : b.is_overdue ? "bg-bad" : b.status === "out" ? "bg-ink" : "bg-info/70",
                            )}
                          />
                        ) : (
                          <span className="block h-8 rounded-md bg-ok-soft" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={clsx("size-3 rounded", cls)} /> {label}
    </span>
  );
}
