import clsx from "clsx";
import { Phone, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Chips, SearchBox } from "@/components/money-path";
import { RentalSwitch } from "@/components/money-switch";
import { BAR, TimeList, TimeRow } from "@/components/timeline";
import { Alert, EmptyState, PageHeader } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { isoToLocal, latePeriods, PERIOD_UNIT, thTime, toRatePeriod, type BookingView } from "@/lib/bookings";
import { pageBranch } from "@/lib/branch-scope";
import { flowOf } from "@/lib/categories";
import { fetchAll, getBranches, getTypeCategories } from "@/lib/data";
import { addDays, bahtTrim, daysBetween, shortDay, todayTH } from "@/lib/format";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import { dayTicks, span } from "@/lib/timeline";
import { BookingRow } from "./booking-parts";
import { RentalTypesButton, type RentalTypeRow } from "./rental-types";

export const metadata: Metadata = { title: "เช่าของรายวัน" };

/** งานเร่งก่อน: สีของแถบและลำดับในรายการ */
const GROUPS = [
  { key: "late", label: "คืนช้า", color: BAR.late },
  { key: "back", label: "รับคืนวันนี้", color: BAR.soon },
  { key: "send", label: "ส่งของวันนี้", color: BAR.pick },
  { key: "out", label: "กำลังเช่า", color: BAR.ok },
  { key: "upcoming", label: "จองล่วงหน้า", color: BAR.next },
] as const;
type Group = (typeof GROUPS)[number]["key"];
type View = Group | "all" | "done" | "calendar";
const VIEWS: View[] = [...GROUPS.map((g) => g.key), "done", "calendar"];
const CAL_DAYS = 14;

const dateOf = (iso: string) => isoToLocal(iso).slice(0, 10);

function groupOf(b: BookingView, today: string): Group {
  if (b.is_overdue) return "late";
  if (b.status === "out") return dateOf(b.end_at) <= today ? "back" : "out";
  return dateOf(b.start_at) <= today ? "send" : "upcoming";
}

/** การเช่า › สิ่งของ (เจ้าของเลือกแบบ "เส้นทาง" 26 ธ.ค. 2569): แถบ = ช่วงที่ของอยู่กับผู้เช่า เส้นแดง = วันนี้ */
export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const sp = await searchParams;
  const view: View = VIEWS.includes(sp.view as View) ? (sp.view as View) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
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
  const needle = q.toLowerCase();
  const hit = (b: BookingView) => !needle || [b.booking_no, b.unit_code, b.tenant_name].some((t) => t.toLowerCase().includes(needle));
  const rows = open.filter(hit).map((b) => ({ b, g: groupOf(b, today) }));
  const rank = (g: Group) => GROUPS.findIndex((x) => x.key === g);
  // ในกลุ่มเดียวกัน: กำลังเช่า/ต้องคืน เรียงตามวันคืน · ยังไม่ส่ง เรียงตามวันรับ
  const when = ({ b }: { b: BookingView }) => (b.status === "out" ? b.end_at : b.start_at);
  const list = rows.filter((r) => view === "all" || r.g === view).sort((x, y) => rank(x.g) - rank(y.g) || when(x).localeCompare(when(y)));

  // ช่วงของแถบเวลา: กว้างพอดีกับรายการที่แสดง แต่ไม่เกิน 2 สัปดาห์ก่อน ถึง 3 สัปดาห์หลังวันนี้
  const early = list.map((r) => dateOf(r.b.start_at)).reduce((a, d) => (d < a ? d : a), addDays(today, -3));
  const later = list.map((r) => dateOf(r.b.end_at)).reduce((a, d) => (d > a ? d : a), addDays(today, 6));
  const from = early < addDays(today, -14) ? addDays(today, -14) : early;
  const days = daysBetween(from, later > addDays(today, 21) ? addDays(today, 21) : later) + 1;
  const now = ((daysBetween(from, today) + 0.5) / days) * 100;

  const href = (v: View, keepQ = true) => {
    const u = new URLSearchParams();
    if (v !== "all") u.set("view", v);
    if (keepQ && q) u.set("q", q);
    const x = u.toString();
    return x ? `/bookings?${x}` : "/bookings";
  };
  // มีหลายวิธีเช่า: หน้านี้เป็นแท็บ "สิ่งของ" ของเมนู "การเช่า"
  const flows = flowsOf(nav);
  const both = flows.month || flows.daily;
  const header = (
    <>
      <header className="mb-3 flex items-center justify-between gap-3 lg:mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{both ? "การเช่า" : "เช่าของรายวัน"}</h1>
        {shortTypes.length > 0 && (
          <Link href="/bookings/new" className="btn btn-brand shrink-0">
            <Plus className="size-4" /> จองใหม่
          </Link>
        )}
      </header>
      <RentalSwitch active="booking" flows={flows} />
    </>
  );

  if (!shortTypes.length) {
    return (
      <div className="overview">
        {header}
        <section className="card">
          <EmptyState
            scene="box"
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
        </section>
      </div>
    );
  }

  const main = view !== "calendar" && view !== "done";
  return (
    <div className="overview">
      {header}
      <section className="card overflow-clip p-4 lg:p-5" aria-label="เช่าของรายวัน">
        {main ? (
          <>
            <div className="mb-2 grid gap-2.5">
              {(open.length > 0 || q) && <SearchBox action="/bookings" q={q} placeholder="ค้นหาของ ชื่อ หรือเลขจอง" keep={{ view: view === "all" ? null : view }} />}
              <Chips
                label="กรองการจอง"
                items={[
                  { href: href("all"), label: "ทั้งหมด", n: rows.length, active: view === "all" },
                  ...GROUPS.map((g) => ({ href: href(g.key), label: g.label, n: rows.filter((r) => r.g === g.key).length, active: view === g.key, dot: g.color })),
                ]}
              />
            </div>
            {list.length === 0 ? (
              <EmptyState
                scene={q ? "find" : "calendar"}
                title={q ? "ไม่พบการจองที่ค้นหา" : view === "all" ? "ตอนนี้ไม่มีของที่ปล่อยเช่าอยู่" : "ไม่มีรายการในกลุ่มนี้"}
                description={!q && view === "all" ? "กด “จองใหม่” เมื่อมีคนมาเช่า ของชิ้นนั้นจะถูกกันไว้ให้" : undefined}
              />
            ) : (
              <TimeList ticks={dayTicks(from, days)} now={now}>
                {list.map(({ b, g }, k) => (
                  <TimeRow
                    key={b.id}
                    k={k}
                    color={GROUPS[rank(g)].color}
                    // คืนช้า = ของยังไม่กลับมา แถบจึงยาวถึงวันนี้
                    bar={span(from, days, dateOf(b.start_at), g === "late" ? today : dateOf(b.end_at), 6)}
                    title={
                      <>
                        <Link href={`/bookings/${b.id}`} className="line-clamp-2 after:absolute after:inset-0 hover:underline">
                          <b>{b.unit_code}</b> {b.tenant_name}
                        </Link>
                        {multiBranch && <span className="block text-[13px] text-muted">{b.branch_name}</span>}
                      </>
                    }
                    side={
                      <>
                        <span className={clsx("block", (g === "late" || b.is_late_pickup) && "text-bad")}>{whenText(b, g)}</span>
                        {b.status === "reserved" && Number(b.due_amount) > 0 && <span className="tabular block text-warn">ค้างรับ {bahtTrim(b.due_amount)}</span>}
                      </>
                    }
                    // มือถือ: ปุ่มโทรเฉพาะที่ต้องตาม (ที่เหลือโทรได้จากหน้าการจอง)
                    wideAction={g !== "late" && !b.is_late_pickup}
                    action={
                      b.tenant_phone && (
                        <a
                          href={`tel:${b.tenant_phone}`}
                          className="grid size-10 place-items-center rounded-full bg-canvas hover:bg-line/60"
                          aria-label={`โทรหา ${b.tenant_name}`}
                          title={`โทร ${b.tenant_phone}`}
                        >
                          <Phone className="size-4" />
                        </a>
                      )
                    }
                  />
                ))}
              </TimeList>
            )}
            <div className="card-foot">
              <Link href={href("calendar", false)} className="btn btn-primary">
                ตารางว่าง
              </Link>
              <Link href={href("done", false)} className="btn btn-outline">
                เสร็จแล้ว
              </Link>
              {owner && <RentalTypesButton variant="fees" types={shortTypes.map((t) => ({ ...t, rate_period: toRatePeriod(t.rate_period) }))} triggerClassName="btn btn-outline" />}
            </div>
          </>
        ) : (
          <>
            <Chips
              label="สลับรายการ"
              items={[
                { href: href("all", false), label: "รายการจอง", active: false },
                { href: href("calendar", false), label: "ตารางว่าง", active: view === "calendar" },
                { href: href("done", false), label: "เสร็จแล้ว", active: view === "done" },
              ]}
            />
            <div className="-mx-4 mt-2 -mb-4 lg:-mx-5 lg:-mb-5">
              {view === "calendar" ? (
                <Calendar
                  from={typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : today}
                  today={today}
                  open={open}
                  codes={shortTypes.map((t) => t.code)}
                  typeNames={new Map(shortTypes.map((t) => [t.code, t.name]))}
                  branchIds={branches.map((b) => b.id)}
                />
              ) : done.length === 0 ? (
                <EmptyState scene="calendar" title="ยังไม่มีรายการที่ปิดแล้ว" />
              ) : (
                <ul className="divide-y divide-line">
                  {done.map((b) => (
                    <BookingRow key={b.id} b={b} showBranch={multiBranch} />
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** สิ่งที่ต้องรู้ของแต่ละกลุ่ม: ช้ากี่วัน · กี่โมงวันนี้ · วันที่ต้องคืน/รับ */
function whenText(b: BookingView, g: Group) {
  const day = (iso: string) => shortDay(dateOf(iso)).join(" ");
  if (g === "late") {
    const n = latePeriods(b.end_at, new Date().toISOString(), b.rate_period);
    return n > 0 ? `ช้า ${n} ${PERIOD_UNIT[b.rate_period]}` : "เลยเวลาคืน";
  }
  if (g === "back") return `คืน ${thTime(b.end_at)}`;
  if (g === "send") return b.is_late_pickup ? "ยังไม่มารับ" : `รับ ${thTime(b.start_at)}`;
  return g === "out" ? `คืน ${day(b.end_at)}` : `รับ ${day(b.start_at)}`;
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
    <div>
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
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={clsx("size-3 rounded", cls)} /> {label}
    </span>
  );
}
