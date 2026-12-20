import clsx from "clsx";
import { AlertTriangle, CalendarClock, Check, FilePlus2, HandCoins, PackageCheck, PackageOpen, ReceiptText, Store, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { RentalMode } from "@/lib/nav";
import { getBranchScope } from "@/lib/branch-scope";
import { getDailyFees } from "@/lib/daily-fees";
import { addDays, baht, todayTH } from "@/lib/format";
import { getNavContext } from "@/lib/nav-context";
import { getOpenTasks } from "@/lib/tasks";
import { loadToday } from "./booking-overview";

type Tile = {
  key: string;
  label: string;
  n: number;
  href: string;
  icon: LucideIcon;
  tone: "bad" | "warn" | "brand";
  /** ช่องบอกยอด (ไม่ใช่งานค้าง): ไม่นับรวมใน "เรื่องรอทำ" และไม่จางเมื่อเป็น 0 */
  info?: boolean;
};

/**
 * "งานวันนี้" บนสุดของภาพรวม: ทุกงานที่ต้องทำรวมไว้ก้อนเดียว (รายเดือน + รายวัน)
 * ตัวเลขมาจากชุดเดียวกับกระดิ่ง จึงตรงกันเสมอ · ช่องที่เป็น 0 แสดงจางๆ ให้รู้ว่าเรื่องนั้นเรียบร้อย
 */
export async function TodayWork({ mode }: { mode: RentalMode }) {
  const [{ id: branch }, nav] = await Promise.all([getBranchScope(), getNavContext()]);
  // สิ่งของที่จอง (ส่งของ/รับคืน) · สถานที่รายวัน (เก็บค่าเช่าวันนี้)
  const booking = nav.flows ? nav.flows.booking : mode !== "month";
  const today = todayTH();
  const [groups, day, fees] = await Promise.all([
    getOpenTasks(),
    booking ? loadToday(branch).catch(() => null) : Promise.resolve(null),
    nav.flows?.daily ? getDailyFees({ from: today, to: addDays(today, 1), branch }) : Promise.resolve(null),
  ]);
  const paidStalls = fees ? new Set(fees.rows.map((f) => f.unit_id)).size : 0;
  const paidTotal = fees ? fees.rows.reduce((a, f) => a + f.amount, 0) : 0;
  const count = (key: string) => groups.find((g) => g.key === key)?.count ?? 0;

  const tiles: Tile[] = [
    // สลิปที่ผู้เช่าแจ้งโอนจากลิงก์บิล · ไม่มี = ไม่ต้องโชว์ช่อง
    ...(count("notices") > 0
      ? [
          {
            key: "notices",
            label: "สลิปรอตรวจ",
            n: count("notices"),
            href: groups.find((g) => g.key === "notices")!.href,
            icon: ReceiptText,
            tone: "brand" as const,
          },
        ]
      : []),
    ...(mode !== "short"
      ? [
          { key: "overdue", label: "บิลเกินกำหนด", n: count("overdue"), href: "/invoices?tab=unpaid", icon: AlertTriangle, tone: "bad" as const },
          { key: "due", label: "ถึงเวลาออกบิล", n: count("due"), href: "/invoices?tab=due", icon: FilePlus2, tone: "brand" as const },
        ]
      : []),
    ...(day
      ? [
          { key: "late", label: "คืนช้า", n: day.overdue.length, href: "/bookings", icon: Undo2, tone: "bad" as const },
          { key: "out", label: "ส่งของวันนี้", n: day.toHandOut.length, href: "/bookings", icon: PackageOpen, tone: "brand" as const },
          { key: "back", label: "รับคืนวันนี้", n: day.toReturn.length, href: "/bookings", icon: PackageCheck, tone: "brand" as const },
        ]
      : []),
    ...(fees && !fees.missing
      ? [
          {
            key: "daily",
            label: paidTotal ? `เก็บรายวันแล้ว · ${baht(paidTotal)}` : "เก็บค่าที่รายวัน",
            n: paidStalls,
            href: "/daily",
            icon: Store,
            tone: "brand" as const,
            info: true,
          },
        ]
      : []),
    ...(mode !== "short"
      ? [{ key: "expiring", label: "ใกล้หมดสัญญา", n: count("expiring"), href: "/contracts?tab=expiring", icon: CalendarClock, tone: "warn" as const }]
      : []),
    // รายจ่ายถึงกำหนด: มีเฉพาะเจ้าของ (กลุ่มนี้ว่างสำหรับพนักงาน) · ไม่มีงาน = ไม่ต้องโชว์ช่อง
    ...(count("expenses") > 0
      ? [{ key: "expenses", label: "รายจ่ายถึงกำหนด", n: count("expenses"), href: "/expenses", icon: HandCoins, tone: "warn" as const }]
      : []),
  ];
  const total = tiles.reduce((a, t) => a + (t.info ? 0 : t.n), 0);
  // แยก "ต้องทำ" ออกจาก "เรียบร้อยแล้ว": การ์ดใหญ่เฉพาะเรื่องที่ยังค้าง · เรื่องที่เป็น 0 ย่อเหลือบรรทัดเล็กบรรทัดเดียว
  const todo = tiles.filter((t) => (t.info ? !paidTotal : t.n > 0));
  const clear = tiles.filter((t) => !t.info && t.n === 0);
  const collected = tiles.find((t) => t.info && paidTotal);
  // จำนวนคอลัมน์ให้แต่ละแถวเต็มพอดี ไม่มีการ์ดใบเดียวตกไปแถวใหม่ (เช่น 7 ใบบนคอม = 4 + 3)
  const n = todo.length;
  const half = Math.ceil(n / 2);
  const cols = { "--cs": n <= 4 ? n : Math.min(half, 4), "--cl": n <= 6 ? n : half } as CSSProperties;

  return (
    <section className="mb-4" aria-label="งานวันนี้">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight">งานวันนี้</h2>
        <span className="text-sm text-muted">{total ? `${total} เรื่องรอทำ` : "เรียบร้อยทั้งหมด"}</span>
      </div>
      {todo.length > 0 ? (
        <div
          style={cols}
          className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 sm:grid-cols-[repeat(var(--cs),minmax(0,1fr))] sm:gap-3 lg:grid-cols-[repeat(var(--cl),minmax(0,1fr))]"
        >
          {todo.map(({ key, label, n, href, icon: Icon, tone, info }) => (
            <Link
              key={key}
              href={href}
              className={clsx(
                "card flex items-center gap-2.5 p-3 transition hover:border-ink/25 active:bg-canvas max-[479px]:odd:last:col-span-2",
                tone === "bad" && n > 0 && "border-bad/40",
              )}
            >
              <span
                className={clsx(
                  "grid size-9 shrink-0 place-items-center rounded-xl",
                  info ? "bg-brand-soft" : tone === "bad" ? "bg-bad-soft text-bad" : tone === "warn" ? "bg-warn-soft text-warn" : "bg-brand-soft",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                {info ? (
                  <span className="block text-sm leading-tight font-bold">ยังไม่ได้เก็บ</span>
                ) : (
                  <span className={clsx("tabular block text-xl leading-tight font-bold", tone === "bad" && "text-bad")}>{n}</span>
                )}
                <span className="block text-xs leading-snug text-muted">{label}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="card flex items-center gap-3 p-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ok-soft text-ok">
            <Check className="size-5" strokeWidth={2.5} />
          </span>
          <span className="text-sm">
            <span className="font-semibold">วันนี้ไม่มีงานค้าง</span>
            <span className="block text-xs text-muted">มีเรื่องต้องทำเมื่อไหร่ จะขึ้นตรงนี้และที่รูปกระดิ่ง</span>
          </span>
        </div>
      )}
      {(collected || (todo.length > 0 && clear.length > 0)) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 text-xs text-muted">
          {collected && (
            <Link href={collected.href} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ok-soft px-3 font-semibold text-ok">
              <Check className="size-3.5" strokeWidth={3} /> เก็บรายวันแล้ว {collected.n} แห่ง · {baht(paidTotal)}
            </Link>
          )}
          {todo.length > 0 && clear.length > 0 && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <Check className="size-3.5 shrink-0 text-ok" strokeWidth={3} />
              <span>เรียบร้อย: {clear.map((t) => t.label).join(" · ")}</span>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
