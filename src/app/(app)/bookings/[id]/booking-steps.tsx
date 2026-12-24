import clsx from "clsx";
import { CalendarCheck, Check, PackageCheck, Truck, type LucideIcon } from "lucide-react";
import type { BookingView } from "@/lib/bookings";

type State = "done" | "now" | "later";

/**
 * ขั้นของการเช่ารายวัน: จองไว้ → ส่งของ → รับคืน
 * เขียว + เครื่องหมายถูก = เสร็จแล้ว · เหลืองขยับ = ขั้นที่ต้องทำต่อ (ตรงกับปุ่มดำข้างล่าง) · แดง = คืนช้า · เทา = ยังไม่ถึง
 * ภาพเคลื่อนไหวหยุดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว (ดู .step-* ใน globals.css)
 */
export function BookingSteps({ status, late }: { status: BookingView["status"]; late: boolean }) {
  if (status === "cancelled") return null;
  // จำนวนขั้นที่เสร็จแล้ว
  const done = status === "reserved" ? 1 : status === "out" ? 2 : 3;
  const steps: { icon: LucideIcon; done: string; now: string; later: string }[] = [
    { icon: CalendarCheck, done: "จองแล้ว", now: "จอง", later: "จอง" },
    { icon: Truck, done: "ส่งของแล้ว", now: "รอส่งของ", later: "ส่งของ" },
    { icon: PackageCheck, done: "รับคืนแล้ว", now: late ? "ยังไม่คืน" : "รอรับคืน", later: "รับคืน" },
  ];
  return (
    <ol aria-label="ขั้นตอน" className="mb-5 grid grid-cols-3">
      {steps.map((s, i) => {
        const state: State = i < done ? "done" : i === done ? "now" : "later";
        const red = state === "now" && late;
        const Icon = s.icon;
        return (
          <li key={s.later} aria-current={state === "now" ? "step" : undefined} className="relative flex min-w-0 flex-col items-center gap-2">
            {/* เส้นจากขั้นก่อนหน้า: ผ่านแล้ว = เขียวทึบ · กำลังรอ = เส้นประวิ่งไปหาขั้นถัดไป */}
            {i > 0 && (
              <span
                aria-hidden
                className={clsx(
                  "absolute top-[1.375rem] right-[calc(50%+1.875rem)] left-[calc(-50%+1.875rem)] h-1 rounded-full",
                  state === "done" ? "bg-ok" : state === "now" ? clsx("step-flow", red ? "text-bad" : "text-brand-strong") : "bg-line",
                )}
              />
            )}
            <span
              className={clsx(
                "relative grid size-12 place-items-center rounded-full",
                state === "done" && "bg-ok-soft text-ok",
                state === "now" && (red ? "step-now bg-bad text-white [--step-ring:var(--color-bad)]" : "step-now bg-brand text-ink [--step-ring:var(--color-brand-strong)]"),
                state === "later" && "bg-canvas text-muted ring-1 ring-line ring-inset",
              )}
            >
              <Icon className={clsx("size-5.5", state === "now" && "step-icon")} strokeWidth={2} />
              {state === "done" && (
                <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-ok text-white ring-2 ring-surface">
                  <Check className="size-3" strokeWidth={3.5} />
                </span>
              )}
            </span>
            <span
              className={clsx(
                "text-center text-xs sm:text-sm",
                state === "done" && "font-medium text-ok",
                state === "now" && clsx("font-bold", red ? "text-bad" : "text-ink"),
                state === "later" && "text-muted",
              )}
            >
              {s[state]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
