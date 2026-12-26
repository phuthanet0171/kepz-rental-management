import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui";

/**
 * การ์ดดำบนสุดของหน้ารายละเอียด (บิล สัญญา การจอง ห้อง/ของ ออกบิล)
 * ใคร/อะไร + ป้ายสถานะ → ตัวเลขสำคัญตัวเดียว → บรรทัดเสริม → แถวปุ่มกลม (footer = QuickLinks)
 */
export function HeroCard({
  icon,
  title,
  href,
  sub,
  badge,
  label,
  amount,
  unit = "บาท",
  children,
  footer,
}: {
  icon?: ReactNode;
  title: ReactNode;
  /** แตะชื่อแล้วไปหน้าไหน */
  href?: string;
  sub?: ReactNode;
  badge?: ReactNode;
  label?: ReactNode;
  amount?: ReactNode;
  unit?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const name = <span className="min-w-0 text-lg leading-snug font-bold break-words">{title}</span>;
  return (
    <Card className="card-dark overflow-hidden">
      <div className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          {icon}
          <div className="min-w-0 flex-1">
            {href ? (
              <Link href={href} className="-my-1.5 flex min-h-10 w-fit max-w-full items-center gap-1 hover:underline">
                {name} <ChevronRight className="size-4 shrink-0 text-muted" />
              </Link>
            ) : (
              name
            )}
            {sub && <div className="text-[13px] text-muted">{sub}</div>}
          </div>
          {badge && <div className="pt-0.5">{badge}</div>}
        </div>
        {amount !== undefined && (
          <>
            <div className="mt-3 text-[13px] text-muted">{label}</div>
            <div className="tabular flex flex-wrap items-baseline gap-x-2 text-[2rem] leading-tight font-bold">
              {amount} <span className="text-base font-medium">{unit}</span>
            </div>
          </>
        )}
        {children}
      </div>
      {footer}
    </Card>
  );
}
