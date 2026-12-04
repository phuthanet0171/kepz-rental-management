import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import { BOOKING_STATUS_LABEL, thRange, type BookingView } from "@/lib/bookings";
import { baht } from "@/lib/format";

export function BookingStatusBadge({ b }: { b: Pick<BookingView, "status" | "is_overdue" | "is_late_pickup"> }) {
  if (b.is_overdue) return <Badge tone="bad">คืนช้า</Badge>;
  if (b.is_late_pickup) return <Badge tone="warn">ยังไม่มารับ</Badge>;
  const tone = { reserved: "info", out: "dark", returned: "ok", cancelled: "neutral" } as const;
  return <Badge tone={tone[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>;
}

/** แถวการจอง 1 รายการ: ของ ผู้เช่า ช่วงเวลา ยอดค้าง */
export function BookingRow({ b, showBranch }: { b: BookingView; showBranch?: boolean }) {
  return (
    <li>
      <Link href={`/bookings/${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas/50 active:bg-canvas sm:px-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-xs font-bold">{b.unit_code}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{b.tenant_name}</span>
            <BookingStatusBadge b={b} />
          </span>
          <span className="block truncate text-xs text-muted">
            {b.unit_type_name} · {thRange(b.start_at, b.end_at)}
            {showBranch && ` · ${b.branch_name}`}
          </span>
        </span>
        {Number(b.due_amount) > 0 && b.status === "reserved" && (
          <span className="tabular shrink-0 text-right text-xs">
            <span className="block text-muted">ค้างรับ</span>
            <b className="text-warn">{baht(b.due_amount)}</b>
          </span>
        )}
        <ChevronRight className="size-4 shrink-0 text-muted" />
      </Link>
    </li>
  );
}
