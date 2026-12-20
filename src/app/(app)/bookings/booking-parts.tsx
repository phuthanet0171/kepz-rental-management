import clsx from "clsx";
import { ChevronRight, Phone } from "lucide-react";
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

/** แถวการจอง 1 รายการ: ของ ผู้เช่า ช่วงเวลา ยอดค้าง · การจองที่ยังไม่ปิดมีปุ่มโทรหาผู้เช่า */
export function BookingRow({ b, showBranch }: { b: BookingView; showBranch?: boolean }) {
  const call = (b.status === "reserved" || b.status === "out") && b.tenant_phone;
  return (
    <li className="flex items-center hover:bg-canvas/50">
      <Link href={`/bookings/${b.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-canvas sm:pl-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-xs font-bold">{b.unit_code}</span>
        <span className="min-w-0 flex-1">
          {/* มือถือแคบ: ชื่อขึ้นได้ 2 บรรทัด ป้ายสถานะตกบรรทัดได้ · เวลารับ-คืนอยู่บรรทัดของตัวเองไม่ถูกตัด */}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="line-clamp-2 font-medium break-words">{b.tenant_name}</span>
            <BookingStatusBadge b={b} />
          </span>
          <span className="block text-xs text-ink-2">{thRange(b.start_at, b.end_at)}</span>
          <span className="block truncate text-xs text-muted">
            {b.unit_type_name}
            {showBranch && ` · ${b.branch_name}`}
          </span>
        </span>
        {Number(b.due_amount) > 0 && b.status === "reserved" && (
          <span className="tabular shrink-0 text-right text-xs">
            <span className="block text-muted">ค้างรับ</span>
            <b className="text-warn">{baht(b.due_amount)}</b>
          </span>
        )}
        {!call && <ChevronRight className="mr-4 size-4 shrink-0 text-muted sm:mr-5" />}
      </Link>
      {call && (
        <a
          href={`tel:${b.tenant_phone}`}
          className={clsx(
            "mx-2 grid size-11 shrink-0 place-items-center rounded-xl sm:mr-3",
            b.is_overdue ? "bg-bad text-white hover:brightness-95" : "text-ink hover:bg-brand-soft",
          )}
          aria-label={`โทรหา ${b.tenant_name}`}
          title={`โทร ${b.tenant_phone}`}
        >
          <Phone className="size-4" />
        </a>
      )}
    </li>
  );
}
