import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";

/** ป้ายบนการ์ดดำ */
export const DARK_BADGE = "bg-white/12! text-white! ring-transparent!";

const DARK_TONE = { plain: DARK_BADGE, bad: "bg-bad! text-[#111]! ring-transparent!", warn: "bg-warn! text-[#111]! ring-transparent!", ok: "bg-ok! text-[#111]! ring-transparent!" };

/** ป้ายสถานะบนการ์ดดำ: แดง = เลยกำหนด · ส้ม = ใกล้ถึง · เขียว = เรียบร้อย · เทา = ปกติ */
export function DarkBadge({ tone = "plain", children }: { tone?: keyof typeof DARK_TONE; children: ReactNode }) {
  return <Badge className={clsx("shrink-0 whitespace-nowrap", DARK_TONE[tone])}>{children}</Badge>;
}

export type Quick = {
  href: string;
  icon: LucideIcon;
  label: string;
  /** ปุ่มหลักของแถว (วงกลมเหลือง) */
  main?: boolean;
  external?: boolean;
  /** จุดเตือนบนปุ่ม พร้อมข้อความบอกว่าขาดอะไร */
  alert?: string;
};

/** แถวปุ่มกลมท้ายการ์ดดำ · children = ปุ่มที่เปิดหน้าต่าง (ใช้คลาส QUICK_BUTTON) ต่อท้ายลิงก์ */
export function QuickLinks({ items, children }: { items: Quick[]; children?: ReactNode }) {
  return (
    <nav aria-label="ทำรายการ" className="flex border-t border-line">
      {items.map((a) => (
        <QuickLink key={a.label} {...a} />
      ))}
      {children}
    </nav>
  );
}

const QUICK = "group flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 py-3 text-xs font-medium hover:bg-white/5";

/** ปุ่มเปิดหน้าต่าง (Sheet) หน้าตาเดียวกับลิงก์วงกลม: ไอคอนกลายเป็นวงกลม ข้อความอยู่ใต้ */
export const QUICK_BUTTON = `${QUICK} cursor-pointer text-center whitespace-nowrap [&>svg]:size-11 [&>svg]:shrink-0 [&>svg]:rounded-full [&>svg]:bg-white/12 [&>svg]:p-3 [&>svg]:transition active:[&>svg]:scale-90`;

function QuickLink({ href, icon: Icon, label, main, external, alert }: Quick) {
  const body = (
    <>
      <span className={clsx("relative grid size-11 place-items-center rounded-full transition group-active:scale-90", main ? "bg-brand text-[#111]" : "bg-white/12")}>
        <Icon className="size-5" strokeWidth={1.8} />
        {alert && (
          <span title={alert} className="absolute -top-0.5 -right-0.5 grid size-4.5 place-items-center rounded-full bg-bad text-xs font-bold text-[#111]">
            <span aria-hidden>!</span>
            <span className="sr-only">{alert}</span>
          </span>
        )}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
  if (/^(tel|https):/.test(href))
    return (
      <a href={href} className={QUICK} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {body}
      </a>
    );
  return (
    <Link href={href} className={QUICK}>
      {body}
    </Link>
  );
}
