import { getBranchScope } from "@/lib/branch-scope";
import { MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui";
import { hoursAgoIso, nextHourLocal } from "@/lib/bookings";
import { isOwner } from "@/lib/auth";
import { categoryOf, flowOf } from "@/lib/categories";
import { fetchAll, getBranches } from "@/lib/data";
import { getItemTerms, termsOf } from "@/lib/item-terms";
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
      ? fetchAll<Omit<ItemOption, "deposit" | "late_fee">>((from, to) =>
          supabase
            .from("v_units")
            .select("id, code, branch_id, unit_type_code, effective_price, status")
            .in("unit_type_code", codes)
            .in("status", ["available", "occupied"])
            .order("code")
            .range(from, to),
        )
      : Promise.resolve([] as Omit<ItemOption, "deposit" | "late_fee">[]),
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
            scene="box"
            title="ยังไม่มีของให้เช่ารายวัน"
            description="ตั้งว่าของประเภทไหนเช่ารายวัน ที่ ตั้งค่า › สาขาและแบบเช่า"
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
  // มัดจำและค่าปรับของแต่ละชิ้น: ตั้งที่ชิ้น (0045) ไม่งั้นใช้ของแบบ
  const own = await getItemTerms(supabase, items.map((i) => i.id));
  const typeOf = new Map(types.map((t) => [t.code, t]));
  const pieces: ItemOption[] = items.map((i) => ({ ...i, ...termsOf(own?.get(i.id), typeOf.get(i.unit_type_code)) })).filter((i) => activeBranch.has(i.branch_id)).sort((a, b) => collator.compare(a.code, b.code));

  // สาขานี้ไม่มีของให้จองเลย: บอกตรงๆ พร้อมทางไปต่อ แทนฟอร์มยาวที่กรอกต่อไม่ได้
  if (!pieces.length) {
    const others = allBranches
      .filter((b) => !activeBranch.has(b.id))
      .map((b) => ({ id: b.id, name: b.name, count: items.filter((i) => i.branch_id === b.id).length }))
      .filter((b) => b.count > 0);
    const keep = new URLSearchParams();
    for (const k of ["unit", "tenant"]) if (typeof sp[k] === "string") keep.set(k, sp[k]);
    const next = encodeURIComponent(`/bookings/new${keep.size ? `?${keep}` : ""}`);
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="จองใหม่" back={{ href: "/bookings", label: "เช่าของรายวัน" }} />
        <Card>
          <EmptyState
            scene="box"
            title={`${scope.branch?.name ?? "ตอนนี้"}ยังไม่มีของให้จอง`}
            description={
              others.length
                ? owner
                  ? "เพิ่มของที่สาขานี้ หรือสลับไปสาขาที่มีของ"
                  : "สลับไปสาขาที่มีของเพื่อจอง"
                : owner
                  ? "เพิ่มของชิ้นแรก แล้วกลับมาจองได้เลย"
                  : "ให้เจ้าของกิจการเพิ่มของก่อน แล้วกลับมาจองได้เลย"
            }
            action={
              <div className="flex w-full flex-col gap-2 sm:w-72">
                {owner && (
                  <Link href={scope.id ? `/units/add?branch=${scope.id}` : "/units/add"} className="btn btn-brand w-full">
                    <Plus className="size-4" /> เพิ่มของให้เช่า
                  </Link>
                )}
                {others.map((b) => (
                  // <a> ไม่ใช่ Link: สลับสาขาต้องโหลดหน้าใหม่ทั้งหน้า
                  <a key={b.id} href={`/branch/${b.id}?next=${next}`} className="btn btn-outline w-full">
                    <MapPin className="size-4 shrink-0" />
                    <span className="truncate">ไป{b.name}</span>
                    <span className="shrink-0 font-normal text-muted">{b.count} ชิ้น</span>
                  </a>
                ))}
              </div>
            }
          />
        </Card>
      </div>
    );
  }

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
