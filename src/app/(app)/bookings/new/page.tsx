import { getBranchScope } from "@/lib/branch-scope";
import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui";
import { hoursAgoIso, nextHourLocal } from "@/lib/bookings";
import { isOwner } from "@/lib/auth";
import { categoryOf, flowOf } from "@/lib/categories";
import { fetchAll, getBranches } from "@/lib/data";
import { toPicker } from "@/lib/rental-doc-server";
import { docFor } from "@/lib/rental-docs";
import { createClient } from "@/lib/supabase/server";
import { cardReady } from "@/lib/tenant-id-card";
import type { Tenant } from "@/lib/types";
import { BookingForm, type BusySlot, type ItemOption, type RentalTypeOption } from "./booking-form";

export const metadata: Metadata = { title: "จองใหม่" };

export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: typeRows, error: typeErr } = await supabase
    .from("unit_types")
    .select("*")
    .order("sort_order");

  // select * : ไม่มีคอลัมน์ค่ามัดจำ/ค่าปรับ = ยังไม่ได้รัน 0020
  if (typeErr || (typeRows?.length && !("late_fee" in typeRows[0]))) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="จองใหม่" back={{ href: "/bookings", label: "เช่าของรายวัน" }} />
        <Alert tone="warn">ฐานข้อมูลยังไม่รองรับการจอง กรุณารันไฟล์ 0020_short_rentals.sql ใน Supabase &gt; SQL Editor ก่อน</Alert>
      </div>
    );
  }

  const types: RentalTypeOption[] = ((typeRows ?? []) as (Omit<RentalTypeOption, "rate_period"> & { rate_period: string; category?: string | null; kind?: string })[])
    // แผงตลาด/ที่รายวันเก็บเงินที่หน้า "เก็บค่าที่รายวัน" ไม่ใช่การจอง: ไม่ให้เลือกตรงนี้
    .filter((t) => flowOf(t) === "booking")
    .map((t) => ({
      code: t.code,
      name: t.name,
      rate_period: "day" as const,
      default_deposit: Number(t.default_deposit),
      late_fee: Number(t.late_fee),
      doc: docFor(categoryOf(t), t.name),
    }));
  const codes = types.map((t) => t.code);

  const [allBranches, items, busy, tenants, scope, owner, idReady, licenseReady] = await Promise.all([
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
    // select * : คอลัมน์รูปบัตรมีหลังรัน 0039/0040 (ส่งไปหน้าเว็บแค่ว่ามีบัตรแล้วหรือยัง)
    fetchAll<Tenant>((from, to) => supabase.from("tenants").select("*").order("full_name").range(from, to)),
    getBranchScope(),
    isOwner(),
    cardReady("id"),
    cardReady("license"),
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
        tenants={tenants.map(toPicker)}
        owner={owner}
        ready={{ id: idReady, license: licenseReady }}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        defaultUnitId={typeof sp.unit === "string" ? sp.unit : null}
        defaultTenantId={typeof sp.tenant === "string" ? sp.tenant : null}
        defaultStart={nextHourLocal()}
      />
    </div>
  );
}
