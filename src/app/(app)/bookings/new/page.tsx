import { getBranchScope } from "@/lib/branch-scope";
import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui";
import { hoursAgoIso, isShortPeriod, nextHourLocal } from "@/lib/bookings";
import { fetchAll, getBranches } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BookingForm, type BusySlot, type ItemOption, type RentalTypeOption } from "./booking-form";

export const metadata: Metadata = { title: "จองใหม่" };

export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: typeRows, error: typeErr } = await supabase
    .from("unit_types")
    .select("code, name, rate_period, default_deposit, late_fee, sort_order")
    .order("sort_order");

  if (typeErr) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="จองใหม่" back={{ href: "/bookings", label: "เช่าของรายวัน" }} />
        <Alert tone="warn">ฐานข้อมูลยังไม่รองรับการจอง กรุณารันไฟล์ 0020_short_rentals.sql ใน Supabase &gt; SQL Editor ก่อน</Alert>
      </div>
    );
  }

  const types: RentalTypeOption[] = ((typeRows ?? []) as (RentalTypeOption & { rate_period: string })[])
    .filter((t) => isShortPeriod(t.rate_period))
    .map((t) => ({
      code: t.code,
      name: t.name,
      rate_period: "day" as const,
      default_deposit: Number(t.default_deposit),
      late_fee: Number(t.late_fee),
    }));
  const codes = types.map((t) => t.code);

  const [allBranches, items, busy, tenants, scope] = await Promise.all([
    getBranches({ activeOnly: true }),
    codes.length
      ? fetchAll<ItemOption>((from, to) =>
          supabase
            .from("v_units")
            .select("id, code, branch_id, unit_type_code, effective_price, status")
            .in("unit_type_code", codes)
            .in("status", ["available", "occupied"])
            .order("code")
            .range(from, to),
        )
      : Promise.resolve([] as ItemOption[]),
    codes.length
      ? Promise.all([
          fetchAll<BusySlot>((from, to) =>
            supabase
              .from("v_bookings")
              .select("unit_id, start_at, end_at, booking_no, tenant_name, status")
              .in("status", ["reserved", "out"])
              .gt("end_at", hoursAgoIso(24))
              .order("start_at")
              .range(from, to),
          ),
          // ส่งของไปแล้ว เลยเวลาคืนนานแล้วแต่ยังไม่บันทึกรับคืน: ของยังไม่กลับมา ต้องถือว่าไม่ว่าง
          fetchAll<BusySlot>((from, to) =>
            supabase
              .from("v_bookings")
              .select("unit_id, start_at, end_at, booking_no, tenant_name, status")
              .eq("status", "out")
              .lte("end_at", hoursAgoIso(24))
              .order("start_at")
              .range(from, to),
          ),
        ]).then(([recent, overdue]) => [...overdue, ...recent])
      : Promise.resolve([] as BusySlot[]),
    fetchAll<{ id: string; full_name: string; phone: string }>((from, to) =>
      supabase.from("tenants").select("id, full_name, phone").order("full_name").range(from, to),
    ),
    getBranchScope(),
  ]);

  if (!types.length) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="จองใหม่" back={{ href: "/bookings", label: "เช่าของรายวัน" }} />
        <Card>
          <EmptyState
            icon={<CalendarPlus className="size-6" />}
            title="ยังไม่มีของให้เช่ารายวัน"
            description="ตั้งว่าของประเภทไหนเช่ารายวัน ที่ ตั้งค่า › รายเดือนหรือรายวัน"
            action={
              <Link href="/bookings" className="btn btn-primary">
                ไปหน้าเช่าของรายวัน
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  // เลือกสาขาไว้ด้านบน = จองได้เฉพาะของในสาขานั้น
  const branches = scope.id ? allBranches.filter((b) => b.id === scope.id) : allBranches;
  const activeBranch = new Set(branches.map((b) => b.id));
  const collator = new Intl.Collator("th", { numeric: true });
  const pieces = items.filter((i) => activeBranch.has(i.branch_id)).sort((a, b) => collator.compare(a.code, b.code));

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="จองใหม่" back={{ href: "/bookings", label: "เช่าของรายวัน" }} />
      <BookingForm
        key={crypto.randomUUID()}
        types={types}
        items={pieces}
        busy={busy}
        tenants={tenants}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        defaultUnitId={typeof sp.unit === "string" ? sp.unit : null}
        defaultTenantId={typeof sp.tenant === "string" ? sp.tenant : null}
        defaultStart={nextHourLocal()}
      />
    </div>
  );
}
