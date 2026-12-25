import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { tickGrid, type Tick } from "@/lib/timeline";

/** สีของแถบ: ใช้สีเดียวกับจุดหน้าปุ่มกรอง */
export const BAR = { late: "#ff9d80", soon: "#ffd21f", pick: "#ffe99a", ok: "#8fd19e", next: "#a9d5f5" } as const;

/** รายการแบบแถบเวลา (หน้าการเช่า): หัวเป็นขีดวัน/เดือน แต่ละแถวใช้มาตราส่วนเดียวกัน · now = เส้นวันนี้ (%) */
export function TimeList({ ticks, now, children }: { ticks: Tick[]; now?: number; children: ReactNode }) {
  const style = { "--grid": tickGrid(ticks) || "none", ...(now !== undefined && { "--now": `${now}%` }) } as CSSProperties;
  return (
    <div style={style} data-now={now !== undefined || undefined} className="time-list">
      <div className="time-axis" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t.at} style={{ left: `${t.at}%` }}>
            {t.label}
          </span>
        ))}
      </div>
      <ul>{children}</ul>
    </div>
  );
}

export function TimeRow({ k, color, bar, title, side, action, wideAction }: { k: number; color: string; bar: { left: number; width: number; before: boolean; after: boolean }; title: ReactNode; side: ReactNode; action?: ReactNode; /** ปุ่มนี้แสดงเฉพาะจอกว้าง */ wideAction?: boolean }) {
  return (
    <li className="time-row">
      <div className="flex min-h-7 items-center gap-2.5">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{title}</div>
        <div className="shrink-0 text-right text-[13px] leading-snug font-semibold">{side}</div>
        {action && <div className={clsx("relative z-10 shrink-0", wideAction && "max-lg:hidden")}>{action}</div>}
      </div>
      <div className="time-track" aria-hidden="true">
        <i
          data-before={bar.before || undefined}
          data-after={bar.after || undefined}
          style={{ left: `${bar.left}%`, width: `${bar.width}%`, background: color, "--k": Math.min(k, 20) } as CSSProperties}
        />
      </div>
    </li>
  );
}
