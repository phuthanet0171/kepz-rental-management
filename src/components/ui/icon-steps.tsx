import clsx from "clsx";
import { Check, type LucideIcon } from "lucide-react";
import type { StepState } from "@/lib/progress-steps";

export type IconStep = { key: string; icon: LucideIcon; label: string; state: StepState; onClick?: () => void };

/**
 * แถบขั้นตอนแบบไอคอน ใช้หน้าตาเดียวกันทั้งแอป
 * เขียว + เครื่องหมายถูก = เสร็จแล้ว · เหลืองขยับ = ต้องทำต่อ · เหลืองนิ่ง = อยู่ขั้นนี้ ไม่ต้องทำอะไร · แดงขยับ = เลยกำหนด/ต้องแก้ · เทา = ยังไม่ถึง
 * ให้ขยับทีละขั้นเดียวต่อหน้า · ภาพเคลื่อนไหวหยุดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว (ดู .step-* ใน globals.css)
 */
export function IconSteps({ steps, compact, className }: { steps: IconStep[]; compact?: boolean; className?: string }) {
  return (
    <ol aria-label="ขั้นตอน" className={clsx("grid", className)} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map(({ key, icon: Icon, label: text, state, onClick }, i) => {
        const moving = state === "now" || state === "late";
        const here = moving || state === "here";
        const body = (
          <>
            <span
              className={clsx(
                "relative grid shrink-0 place-items-center rounded-full",
                compact ? "size-9" : "size-12",
                state === "done" && "bg-ok-soft text-ok",
                state === "now" && "step-now bg-brand text-ink [--step-ring:var(--color-brand-strong)]",
                state === "late" && "step-now bg-bad text-white [--step-ring:var(--color-bad)]",
                state === "here" && "bg-brand text-ink",
                state === "later" && "bg-canvas text-muted ring-1 ring-line ring-inset",
              )}
            >
              <Icon className={clsx(compact ? "size-4.5" : "size-5.5", moving && "step-icon")} strokeWidth={2} />
              {state === "done" && (
                <span className={clsx("absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full bg-ok text-white ring-2 ring-surface", compact ? "size-4" : "size-5")}>
                  <Check className={compact ? "size-2.5" : "size-3"} strokeWidth={3.5} />
                </span>
              )}
            </span>
            <span
              className={clsx(
                "text-center text-xs leading-snug",
                !compact && "sm:text-sm",
                state === "done" && "font-medium text-ok",
                here && clsx("font-bold", state === "late" ? "text-bad" : "text-ink"),
                state === "later" && "text-muted",
              )}
            >
              {text}
              {state === "done" && <span className="sr-only"> (เสร็จแล้ว)</span>}
            </span>
          </>
        );
        const box = clsx("flex w-full min-w-0 flex-col items-center", compact ? "gap-1" : "gap-2");
        return (
          <li key={key} aria-current={here ? "step" : undefined} className="relative min-w-0">
            {/* เส้นจากขั้นก่อนหน้า: ผ่านแล้ว = เขียวทึบ · กำลังรอ = เส้นประวิ่งไปหาขั้นถัดไป */}
            {i > 0 && (
              <span
                aria-hidden
                className={clsx(
                  "absolute rounded-full",
                  compact
                    ? "top-[1.0625rem] right-[calc(50%+1.375rem)] left-[calc(-50%+1.375rem)] h-0.5"
                    : "top-[1.375rem] right-[calc(50%+1.875rem)] left-[calc(-50%+1.875rem)] h-1",
                  state === "done" || state === "here" ? "bg-ok" : moving ? clsx("step-flow", state === "late" ? "text-bad" : "text-brand-strong") : "bg-line",
                )}
              />
            )}
            {onClick ? (
              <button type="button" onClick={onClick} className={clsx(box, "rounded-xl")}>
                {body}
              </button>
            ) : (
              <span className={box}>{body}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
