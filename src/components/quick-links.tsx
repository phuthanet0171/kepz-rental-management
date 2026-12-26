import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

/** ป้ายบนการ์ดดำ */
export const DARK_BADGE = "bg-white/12! text-white! ring-transparent!";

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

/** แถวปุ่มกลมท้ายการ์ดดำ (หน้าผู้เช่า หน้าบิล) */
export function QuickLinks({ items }: { items: Quick[] }) {
  return (
    <nav aria-label="ทำรายการ" className="flex border-t border-line">
      {items.map((a) => (
        <QuickLink key={a.label} {...a} />
      ))}
    </nav>
  );
}

const QUICK = "group flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 py-3 text-xs font-medium hover:bg-white/5";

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
