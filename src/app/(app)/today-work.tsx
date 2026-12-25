import clsx from "clsx";
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RentalMode } from "@/lib/nav";
import { getBranchScope } from "@/lib/branch-scope";
import { getDailyToday } from "@/lib/daily-fees";
import { baht } from "@/lib/format";
import { getNavContext } from "@/lib/nav-context";
import { getOpenTasks } from "@/lib/tasks";
import { loadToday } from "./booking-overview";

type Tile = {
  key: string;
  label: string;
  n: number;
  href: string;
  /** คำบนปุ่ม: บอกสิ่งที่ต้องทำ */
  act: string;
  bad?: boolean;
  /** ช่องบอกยอด (ไม่ใช่งานค้าง): ไม่นับรวมในจำนวนเรื่อง */
  info?: boolean;
};

/**
 * "วันนี้ต้องทำ" บนสุดของหน้าแรกสาขา (เจ้าของเลือกแบบ "งานก่อน" 26 ธ.ค. 2569)
 * เรื่องแรก = เร่งสุด ขึ้นแถบเหลืองพร้อมปุ่ม · ที่เหลือเป็นแถว บอกว่ากดแล้วไปทำอะไร · ลำดับเร่งตามที่เรียงใน tiles
 * ตัวเลขมาจากชุดเดียวกับกระดิ่ง จึงตรงกันเสมอ
 */
export async function TodayWork({ mode, hasDaily }: { mode: RentalMode; hasDaily: boolean }) {
  const [{ id: branch }, nav] = await Promise.all([getBranchScope(), getNavContext()]);
  // สิ่งของที่จอง (ส่งของ/รับคืน) · สถานที่รายวัน (เก็บค่าเช่าวันนี้)
  const booking = nav.flows ? nav.flows.booking : mode !== "month";
  const [groups, day, fees] = await Promise.all([
    getOpenTasks(),
    booking ? loadToday(branch).catch(() => null) : Promise.resolve(null),
    hasDaily ? getDailyToday(branch) : Promise.resolve(null),
  ]);
  const paidStalls = fees ? new Set(fees.rows.map((f) => f.unit_id)).size : 0;
  const paidTotal = fees ? fees.rows.reduce((a, f) => a + f.amount, 0) : 0;
  const count = (key: string) => groups.find((g) => g.key === key)?.count ?? 0;

  const monthly = mode !== "short";
  const tiles: Tile[] = [
    ...(monthly ? [{ key: "overdue", label: "บิลเกินกำหนด", n: count("overdue"), href: "/invoices?tab=unpaid", act: "ตามเงิน", bad: true }] : []),
    ...(day ? [{ key: "late", label: "คืนช้า", n: day.overdue.length, href: "/bookings", act: "โทรตาม", bad: true }] : []),
    // สลิปที่ผู้เช่าแจ้งโอนจากลิงก์บิล
    { key: "notices", label: "สลิปรอตรวจ", n: count("notices"), href: groups.find((g) => g.key === "notices")?.href ?? "/invoices", act: "ตรวจสลิป" },
    ...(monthly ? [{ key: "due", label: "ถึงเวลาออกบิล", n: count("due"), href: "/invoices?tab=due", act: "ออกบิล" }] : []),
    ...(day
      ? [
          { key: "out", label: "ส่งของวันนี้", n: day.toHandOut.length, href: "/bookings", act: "ส่งของ" },
          { key: "back", label: "รับคืนวันนี้", n: day.toReturn.length, href: "/bookings", act: "รับคืน" },
        ]
      : []),
    ...(fees && !fees.missing ? [{ key: "daily", label: "ค่าที่รายวัน ยังไม่ได้เก็บวันนี้", n: paidStalls, href: "/daily", act: "เก็บเงิน", info: true }] : []),
    ...(monthly ? [{ key: "expiring", label: "ใกล้หมดสัญญา", n: count("expiring"), href: "/contracts?tab=expiring", act: "ต่อสัญญา" }] : []),
    // รายจ่ายถึงกำหนด: มีเฉพาะเจ้าของ (กลุ่มนี้ว่างสำหรับพนักงาน)
    { key: "expenses", label: "รายจ่ายถึงกำหนด", n: count("expenses"), href: "/expenses", act: "จ่าย" },
  ];
  const total = tiles.reduce((a, t) => a + (t.info ? 0 : t.n), 0);
  const [first, ...rest] = tiles.filter((t) => (t.info ? !paidTotal : t.n > 0));

  return (
    // is-short = งานน้อย: คอมจัดการ์ดเงินไว้ข้างๆ แทนการยืดการ์ดนี้ (overview.css)
    <section className={clsx("today-work card card-dark flex flex-col p-4 sm:p-5", rest.length < 4 && "is-short")} aria-label="งานวันนี้">
      <h2 className="mb-3 text-[15px] font-semibold">{total ? `วันนี้ต้องทำ ${total} เรื่อง` : "งานวันนี้"}</h2>
      {first ? (
        <Link href={first.href} className="flex items-center gap-3.5 rounded-[20px] bg-brand p-3.5 text-[#111] transition hover:brightness-105 active:scale-[0.985] max-[359px]:gap-2.5 max-[359px]:p-3">
          {!first.info && <span className="tabular text-[44px] leading-none font-bold tracking-tight">{first.n}</span>}
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-bold">{first.label}</span>
            {rest.length > 0 && <span className="block text-[13px] text-[#111]/75">เริ่มเรื่องนี้ก่อน</span>}
          </span>
          <span className="grid min-h-11 shrink-0 place-items-center rounded-xl bg-[#111] px-3.5 text-sm font-bold text-white">{first.act}</span>
        </Link>
      ) : (
        <p className="flex items-center gap-3 rounded-[20px] bg-white/6 p-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-[#111]">
            <Check className="size-5" strokeWidth={2.8} />
          </span>
          <span>
            <span className="block font-semibold">วันนี้ไม่มีงานค้าง</span>
            <span className="block text-[13px] text-muted">มีเรื่องต้องทำเมื่อไหร่ จะขึ้นตรงนี้และที่กระดิ่ง</span>
          </span>
        </p>
      )}
      {rest.length > 0 && (
        <ul className="mt-1.5 grid flex-1 divide-y divide-line">
          {rest.map((t) => (
            <li key={t.key} className="grid">
              <Link href={t.href} className="-mx-2 flex min-h-[54px] items-center gap-3 rounded-xl px-2 transition hover:bg-white/6">
                {t.info ? (
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-[11px] bg-white/12 font-bold">
                    ฿
                  </span>
                ) : (
                  <span className={clsx("tabular grid h-8 min-w-8 shrink-0 place-items-center rounded-[11px] px-1.5 font-bold", t.bad ? "bg-[#ff8a80] text-[#111]" : "bg-white/12")}>{t.n}</span>
                )}
                <span className="min-w-0 flex-1 text-[15px] leading-snug">{t.label}</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-brand">
                  {t.act} <ChevronRight className="size-4" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {paidTotal > 0 && (
        <Link href="/daily" className="mt-3 inline-flex min-h-10 items-center gap-1.5 self-start rounded-full bg-white/6 px-3.5 text-[13px] font-semibold text-ok hover:bg-white/12">
          <Check className="size-4" strokeWidth={2.8} /> เก็บรายวันแล้ว {paidStalls} แห่ง · {baht(paidTotal)}
        </Link>
      )}
    </section>
  );
}
