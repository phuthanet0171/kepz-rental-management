import clsx from "clsx";
import { ChevronRight, Phone } from "lucide-react";
import Link from "next/link";
import { CodeTile, isLongCode } from "@/components/code-tile";
import { Badge } from "@/components/ui";
import { BOOKING_STATUS_LABEL, latePeriods, PERIOD_UNIT, thRange, type BookingView } from "@/lib/bookings";
import { baht } from "@/lib/format";

export function BookingStatusBadge({ b }: { b: Pick<BookingView, "status" | "is_overdue" | "is_late_pickup"> }) {
  if (b.is_overdue) return <Badge tone="bad">คืนช้า</Badge>;
  if (b.is_late_pickup) return <Badge tone="warn">ยังไม่มารับ</Badge>;
  const tone = { reserved: "info", out: "dark", returned: "ok", cancelled: "neutral" } as const;
  return <Badge tone={tone[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>;
}

/** แถวการจอง 1 รายการ: ของ ผู้เช่า ช่วงเวลา ยอดค้าง · การจองที่ยังไม่ปิดมีปุ่มโทรหาผู้เช่า */
export function BookingRow({ b, showBranch, tag }: { b: BookingView; showBranch?: boolean; /** แทนป้ายสถานะ (หัวกลุ่มบอกสถานะแล้ว) */ tag?: { text: string; tone: "bad" | "warn" | "neutral" } }) {
  const call = (b.status === "reserved" || b.status === "out") && b.tenant_phone;
  const late = b.is_overdue ? latePeriods(b.end_at, new Date().toISOString(), b.rate_period) : 0;
  const due = b.status === "reserved" ? Number(b.due_amount) : 0;
  return (
    <li className="flex items-center hover:bg-canvas/50">
      <Link href={`/bookings/${b.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-canvas sm:pl-5">
        <CodeTile code={b.unit_code} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className="line-clamp-2 min-w-0 flex-1 font-semibold break-words">{b.tenant_name}</span>
            {/* คืนช้า: บอกจำนวนวันเลย รู้ว่าต้องตามใครก่อน */}
            {late > 0 ? (
              <Badge tone="bad" className="mt-0.5">
                ช้า {late} {PERIOD_UNIT[b.rate_period]}
              </Badge>
            ) : tag ? (
              <Badge tone={tag.tone} className="mt-0.5">
                {tag.text}
              </Badge>
            ) : (
              <BookingStatusBadge b={b} />
            )}
          </span>
          <span className="block text-xs text-ink-2">{thRange(b.start_at, b.end_at, { dow: false })}</span>
          <span className="flex gap-2 text-xs text-muted">
            <span className="min-w-0 flex-1 truncate">
              {isLongCode(b.unit_code) ? b.unit_code : b.unit_type_name}
              {showBranch && ` · ${b.branch_name}`}
            </span>
            {due > 0 && <b className="tabular shrink-0 font-semibold text-warn">ค้างรับ {baht(due)}</b>}
          </span>
        </span>
        {!call && <ChevronRight className="mr-4 size-4 shrink-0 text-muted sm:mr-5" />}
      </Link>
      {call && (
        <a
          href={`tel:${b.tenant_phone}`}
          className={clsx(
            "mx-3 grid size-11 shrink-0 place-items-center rounded-full border transition sm:mr-4",
            b.is_overdue ? "border-bad/25 bg-bad-soft text-bad hover:border-bad/50" : "border-line text-ink hover:bg-canvas",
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
