import clsx from "clsx";
import { AlertTriangle, CalendarClock, FilePlus2, HandCoins, PackageCheck, PackageOpen, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { RentalMode } from "@/lib/nav";
import { getBranchScope } from "@/lib/branch-scope";
import { getOpenTasks } from "@/lib/tasks";
import { loadToday } from "./booking-overview";

type Tile = { key: string; label: string; n: number; href: string; icon: LucideIcon; tone: "bad" | "warn" | "brand" };

/**
 * "งานวันนี้" บนสุดของภาพรวม: ทุกงานที่ต้องทำรวมไว้ก้อนเดียว (รายเดือน + รายวัน)
 * ตัวเลขมาจากชุดเดียวกับกระดิ่ง จึงตรงกันเสมอ · ช่องที่เป็น 0 แสดงจางๆ ให้รู้ว่าเรื่องนั้นเรียบร้อย
 */
export async function TodayWork({ mode }: { mode: RentalMode }) {
  const { id: branch } = await getBranchScope();
  const [groups, day] = await Promise.all([getOpenTasks(), mode === "month" ? Promise.resolve(null) : loadToday(branch).catch(() => null)]);
  const count = (key: string) => groups.find((g) => g.key === key)?.count ?? 0;

  const tiles: Tile[] = [
    ...(mode !== "short"
      ? [
          { key: "overdue", label: "บิลเกินกำหนด", n: count("overdue"), href: "/invoices?tab=unpaid", icon: AlertTriangle, tone: "bad" as const },
          { key: "due", label: "ถึงรอบออกบิล", n: count("due"), href: "/invoices?tab=due", icon: FilePlus2, tone: "brand" as const },
        ]
      : []),
    ...(day
      ? [
          { key: "late", label: "คืนช้า", n: day.overdue.length, href: "/bookings", icon: Undo2, tone: "bad" as const },
          { key: "out", label: "ส่งของวันนี้", n: day.toHandOut.length, href: "/bookings", icon: PackageOpen, tone: "brand" as const },
          { key: "back", label: "รับคืนวันนี้", n: day.toReturn.length, href: "/bookings", icon: PackageCheck, tone: "brand" as const },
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
  const total = tiles.reduce((a, t) => a + t.n, 0);

  return (
    <section className="mb-4" aria-label="งานวันนี้">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight">งานวันนี้</h2>
        <span className="text-sm text-muted">{total ? `${total} เรื่องรอทำ` : "เรียบร้อยทั้งหมด"}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:gap-3">
        {tiles.map(({ key, label, n, href, icon: Icon, tone }) => (
          <Link
            key={key}
            href={href}
            className={clsx(
              "card flex items-center gap-2.5 p-3 transition hover:border-ink/25",
              n > 0 && tone === "bad" && "border-bad/40",
              n === 0 && "opacity-60",
            )}
          >
            <span
              className={clsx(
                "grid size-9 shrink-0 place-items-center rounded-xl",
                n > 0 && tone === "bad" ? "bg-bad-soft text-bad" : n > 0 && tone === "warn" ? "bg-warn-soft text-warn" : n > 0 ? "bg-brand-soft" : "bg-canvas text-muted",
              )}
            >
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className={clsx("tabular block text-xl leading-tight font-bold", n > 0 && tone === "bad" && "text-bad")}>{n}</span>
              <span className="block text-xs leading-snug text-muted">{label}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
