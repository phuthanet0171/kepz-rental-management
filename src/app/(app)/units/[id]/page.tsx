import { OtherBranchNote } from "@/components/branch-note";
import { CalendarPlus, ChevronRight, FilePlus2, FileSignature, Phone, Store, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingStatusBadge } from "../../bookings/booking-parts";
import { CATEGORY_ICON } from "@/components/category-icon";
import { HeroCard } from "@/components/hero-card";
import { DarkBadge, QUICK_BUTTON, QuickLinks, type Quick } from "@/components/quick-links";
import { ContractStatusBadge } from "@/components/status";
import { Alert, Card, CardHeader, DefinitionList, PageHeader } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { categoryInfo, flowOf } from "@/lib/categories";
import { DAILY_MISSING_TEXT, getDailyFees } from "@/lib/daily-fees";
import { getTypeCategories, getUnitTypes } from "@/lib/data";
import { addDays, baht, BILLING_CYCLE_LABEL, contractCountText, daysBetween, money, thDate, todayTH } from "@/lib/format";
import { periodSuffix, thRange, toRatePeriod, type BookingView } from "@/lib/bookings";
import { getItemTerms, termsOf } from "@/lib/item-terms";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { ContractView, UnitView } from "@/lib/types";
import { DeleteUnitButton, EditUnitButton } from "./unit-actions";
import { UnitMoneyCard } from "./unit-money";
import { UnitPhotos } from "./unit-photos";
import { getUnitPhotos } from "@/lib/unit-photos";

export const metadata: Metadata = { title: "รายละเอียด" };

export default async function UnitPage({ params }: PageProps<"/units/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: unitData }, { data: history }] = await Promise.all([
    supabase.from("v_units").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_contracts").select("*").eq("unit_id", id).order("start_date", { ascending: false }),
  ]);
  if (!unitData) notFound();
  const unitTypes = await getUnitTypes((unitData as UnitView).branch_id);
  const [owner, cats] = await Promise.all([isOwner(), getTypeCategories()]);
  const unit = unitData as UnitView;
  // กลับไปหมวดเดียวกับรายการเช่านี้ (หอพัก / ที่จอดรถ / รถ ...)
  const cat = cats.find((t) => t.code === unit.unit_type_code)?.category;
  const backHref = `/units?${new URLSearchParams({ branch: unit.branch_id, ...(cat ? { cat } : {}) })}`;
  const contracts = (history ?? []) as ContractView[];
  const current = contracts.find((c) => c.status === "active");

  let payHref = "/invoices?tab=unpaid";
  let lastPayment: { paid_on: string; amount: number } | null = null;
  if (current) {
    const { data } = await supabase
      .from("payments")
      .select("paid_on, amount, invoices!inner(contract_id)")
      .eq("invoices.contract_id", current.id)
      .eq("is_void", false)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    lastPayment = data ? { paid_on: data.paid_on, amount: data.amount } : null;
    if (current.outstanding > 0) {
      // ค้างใบเดียว = เปิดหน้าต่างรับเงินของใบนั้นเลย · ค้างหลายใบ = ให้เลือกใบ
      const { data: owed } = await supabase
        .from("v_invoices")
        .select("id")
        .eq("contract_id", current.id)
        .in("status", ["unpaid", "partial"])
        .limit(2);
      payHref = owed?.length === 1 ? `/invoices/${owed[0].id}` : `/invoices?tab=unpaid&q=${encodeURIComponent(current.unit_code)}`;
    }
  }

  // รายการเช่ารายวัน: แสดงคิวจองแทนสัญญา
  const ratePeriod = toRatePeriod(unitTypes.find((t) => t.code === unit.unit_type_code)?.rate_period);
  // สถานที่รายวัน (แผงตลาด): เก็บค่าเช่ารายวัน ไม่มีคิวจอง/ส่งของ/รับคืน
  const dailyPlace = flowOf({ category: cat, rate_period: ratePeriod, name: unit.unit_type_name }) === "daily";
  // สิ่งของที่เช่ารายวัน: แสดงคิวจองแทนสัญญา
  const shortTerm = ratePeriod !== "month" && !dailyPlace;
  // ตามหมวด: ห้อง ช่อง คัน (รายเดือน) · ของ (จอง) · แผง/ที่ (สถานที่รายวัน)
  const noun = dailyPlace ? (cat ? categoryInfo(cat).unit : "ที่") : shortTerm ? "ของชิ้นนี้" : cat ? categoryInfo(cat).unit : "ห้อง";
  const w = wordsOf(await getNavContext());
  const bookings: BookingView[] = shortTerm
    ? (((
        await supabase
          .from("v_bookings")
          .select("*")
          .eq("unit_id", id)
          .in("status", ["reserved", "out"])
          .order("start_at")
          .limit(20)
      ).data ?? []) as BookingView[])
    : [];
  // ประวัติการจองที่จบแล้ว (คืนของแล้ว / ยกเลิก) ของชิ้นนี้ แทนประวัติสัญญา
  const pastBookings: BookingView[] = shortTerm
    ? (((
        await supabase
          .from("v_bookings")
          .select("*")
          .eq("unit_id", id)
          .in("status", ["returned", "cancelled"])
          .order("start_at", { ascending: false })
          .limit(30)
      ).data ?? []) as BookingView[])
    : [];
  const { count: bookingCount } = shortTerm
    ? await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("unit_id", id)
    : { count: 0 };

  const outNow = bookings.find((k) => k.status === "out");

  const today = todayTH();
  const daysLeft = current ? daysBetween(today, current.end_date) : 0;
  // ค่าเช่ารายวันของที่นี้ 30 วันล่าสุด
  const fees = dailyPlace
    ? await getDailyFees({ from: addDays(today, -30), to: addDays(today, 1), unitId: id })
    : { rows: [], missing: false };
  const paidToday = fees.rows.filter((f) => f.fee_date === today);
  const photos = (await getUnitPhotos({ ids: [id] })).get(id) ?? [];

  // มัดจำและค่าปรับคืนช้าของชิ้นนี้ (0045) · ไม่ได้ตั้งเอง = ใช้ของแบบ
  const itemType = unitTypes.find((t) => t.code === unit.unit_type_code);
  const ownTerms = shortTerm ? await getItemTerms(supabase, [id]) : null;
  const itemTerms = termsOf(ownTerms?.get(id), itemType);

  const Toon = cat ? CATEGORY_ICON[cat] : null;
  const price = { amount: money(unit.effective_price), unit: `บาท${periodSuffix(ratePeriod)}` };
  const place = `${unit.unit_type_name} · ${unit.branch_name}`;
  const queue = bookings.length;
  // งานถัดไปของชิ้นนี้ = ปุ่มเหลืองปุ่มเดียว · มียอดค้างให้รับเงินก่อนออกบิลเพิ่ม
  const next = current
    ? current.outstanding > 0
      ? { href: payHref, icon: Wallet, label: `รับเงิน ${money(current.outstanding)} บาท` }
      : { href: `/invoices/new?contract=${current.id}`, icon: FilePlus2, label: "ออกบิล" }
    : unit.status !== "available"
      ? null
      : dailyPlace
        ? { href: `/daily?${new URLSearchParams({ branch: unit.branch_id })}`, icon: Store, label: "เก็บค่าเช่า" }
        : shortTerm
          ? { href: `/bookings/new?unit=${unit.id}`, icon: CalendarPlus, label: "จองชิ้นนี้" }
          : { href: `/contracts/new?unit=${unit.id}`, icon: FileSignature, label: `ทำสัญญาเช่า${noun}นี้` };
  const actions: Quick[] = current
    ? [
        ...(current.tenant_phone ? [{ href: `tel:${current.tenant_phone}`, icon: Phone, label: "โทร", main: true }] : []),
        { href: `/contracts/${current.id}`, icon: FileSignature, label: "ดูสัญญา" },
      ]
    : outNow?.tenant_phone
      ? [{ href: `tel:${outNow.tenant_phone}`, icon: Phone, label: "โทร", main: true }]
      : [];
  const footer = (
    <QuickLinks items={actions}>
      <EditUnitButton
        unit={unit}
        unitTypes={unitTypes}
        terms={shortTerm ? { own: ownTerms?.get(id) ?? null, type: termsOf(null, itemType) } : undefined}
        triggerClassName={QUICK_BUTTON}
      />
      {owner && photos.length === 0 && <UnitPhotos quick unitId={unit.id} code={unit.code} photos={photos} canEdit />}
    </QuickLinks>
  );

  return (
    <>
      <OtherBranchNote branchId={unit.branch_id} here={`/units/${unit.id}`} />
      <PageHeader
        back={{ href: backHref, label: cat ? categoryInfo(cat).label : w.units }}
        title={<span className="break-words">{unit.code}</span>}
      />

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ซ้าย: ตอนนี้ใครเช่า/ว่างไหม ราคา และงานถัดไป */}
        <div className="space-y-4">
          {current ? (
            <HeroCard
              title={current.tenant_name}
              href={`/tenants/${current.tenant_id}`}
              sub={place}
              badge={
                daysLeft < 0 ? (
                  <DarkBadge tone="bad">หมดสัญญาแล้ว</DarkBadge>
                ) : current.is_expiring ? (
                  <DarkBadge tone="warn">เหลือ {daysLeft} วัน</DarkBadge>
                ) : (
                  <DarkBadge>เช่าอยู่</DarkBadge>
                )
              }
              label="ค่าเช่าต่อเดือน"
              amount={money(current.monthly_rent)}
              footer={footer}
            >
              <div className="mt-1 text-sm text-ink-2">
                ถึง <b className="font-semibold">{thDate(current.end_date)}</b> · {daysLeft >= 0 ? `อีก ${daysLeft} วัน` : `เลยมา ${-daysLeft} วัน`}
              </div>
              <div className={current.outstanding > 0 ? "tabular text-sm font-semibold text-bad" : "text-sm text-ok"}>
                {current.outstanding > 0 ? `ค้างจ่าย ${money(current.outstanding)} บาท` : "ไม่มียอดค้าง"}
              </div>
            </HeroCard>
          ) : (
            <HeroCard
              icon={
                Toon && (
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft">
                    <Toon className="size-11" />
                  </span>
                )
              }
              title={
                outNow
                  ? outNow.tenant_name
                  : unit.status === "available"
                    ? "ว่าง พร้อมให้เช่า"
                    : unit.status === "maintenance"
                      ? "ปิดปรับปรุงอยู่"
                      : "ปิดใช้งาน"
              }
              href={outNow ? `/bookings/${outNow.id}` : undefined}
              sub={place}
              badge={
                outNow ? (
                  <DarkBadge tone={outNow.is_overdue ? "bad" : "plain"}>{outNow.is_overdue ? "คืนช้า" : "ถูกเช่าอยู่"}</DarkBadge>
                ) : unit.status === "available" ? (
                  <DarkBadge tone="ok">ว่าง</DarkBadge>
                ) : (
                  <DarkBadge>ไม่ให้เช่า</DarkBadge>
                )
              }
              label={unit.monthly_price !== null ? `ราคาเฉพาะ${shortTerm ? "ชิ้น" : noun}นี้` : "ราคาของสาขา"}
              {...price}
              footer={footer}
            >
              {outNow ? (
                <div className="mt-1 text-sm text-ink-2">{thRange(outNow.start_at, outNow.end_at)}</div>
              ) : dailyPlace && !fees.missing ? (
                <div className="mt-1 text-sm text-ink-2">{paidToday.length ? `วันนี้เก็บแล้ว (${paidToday[0].payer_name})` : "วันนี้ยังไม่ได้เก็บ"}</div>
              ) : unit.status !== "available" ? (
                <div className="mt-1 text-sm text-ink-2">กด “แก้ไข” เพื่อเปิดให้เช่า</div>
              ) : null}
              {shortTerm && (
                <div className="tabular mt-1 text-sm text-ink-2">
                  {itemTerms.deposit > 0 ? `มัดจำ ${money(itemTerms.deposit)}` : "ไม่มีมัดจำ"} ·{" "}
                  {itemTerms.late_fee > 0 ? `คืนช้าปรับวันละ ${money(itemTerms.late_fee)}` : "ไม่คิดค่าปรับคืนช้า"}
                </div>
              )}
            </HeroCard>
          )}

          {next && (
            <Link href={next.href} className="btn btn-brand min-h-12 w-full text-base">
              <next.icon className="size-4" /> {next.label}
            </Link>
          )}

          {unit.note && (
            <Card className="px-4 py-3 text-sm sm:px-5">
              <span className="text-muted">หมายเหตุ: </span>
              {unit.note}
            </Card>
          )}

          {current && (
            <Card>
              <CardHeader title="สัญญา" description={current.contract_no} />
              <div className="p-4 sm:p-5">
                <DefinitionList
                  items={[
                    { label: "เริ่มเช่า", value: thDate(current.start_date) },
                    { label: "จ่ายค่าเช่า", value: BILLING_CYCLE_LABEL[current.billing_cycle] },
                    {
                      label: "จ่ายล่าสุด",
                      value: lastPayment ? (
                        <>
                          {thDate(lastPayment.paid_on)}
                          <span className="tabular block text-xs text-muted">{money(lastPayment.amount)} บาท</span>
                        </>
                      ) : (
                        "ยังไม่มี"
                      ),
                    },
                    { label: "เงินประกันที่ถือไว้", value: `${money(current.deposit_balance)} บาท` },
                  ]}
                />
              </div>
            </Card>
          )}
        </div>

        {/* ขวา: รูป คิวจอง/ค่าเช่ารายวัน ประวัติ รายรับรายจ่าย */}
        <div className="space-y-4">
          {dailyPlace && (
            <Card>
              <CardHeader title="เก็บค่าเช่า 30 วันล่าสุด" />
              {fees.missing ? (
                <div className="p-4 sm:p-5">
                  <Alert tone="warn">{DAILY_MISSING_TEXT}</Alert>
                </div>
              ) : fees.rows.length === 0 ? (
                <p className="px-5 py-6 text-sm text-muted">30 วันที่ผ่านมายังไม่มีการเก็บค่าเช่า{noun}นี้</p>
              ) : (
                <ul className="divide-y divide-line">
                  {fees.rows.map((f) => (
                    <li key={f.id}>
                      <Link
                        href={`/print/daily/${f.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{f.payer_name}</span>
                          <span className="block text-xs text-muted">
                            {thDate(f.fee_date)} · {f.receipt_no}
                          </span>
                        </span>
                        <span className="tabular font-semibold whitespace-nowrap">{baht(f.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {shortTerm && !current && (
            <Card>
              <CardHeader title="คิวจอง" description={queue ? `${queue} รายการ` : undefined} />
              {bookings.length === 0 ? (
                <p className="px-4 py-5 text-sm text-muted sm:px-5">ยังไม่มีคิวจอง ว่างทุกช่วงเวลา</p>
              ) : (
                <ul className="divide-y divide-line">
                  {bookings.map((k) => (
                    <BookingLine key={k.id} k={k} />
                  ))}
                </ul>
              )}
            </Card>
          )}
          <UnitPhotos unitId={unit.id} code={unit.code} photos={photos} canEdit={owner} />
          {shortTerm && (
            <Card>
              <CardHeader title="ประวัติการจอง" description={`${bookingCount ?? 0} ครั้ง`} />
              {pastBookings.length === 0 ? (
                <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการจองที่จบแล้ว</p>
              ) : (
                <ul className="divide-y divide-line">
                  {pastBookings.map((k) => (
                    <BookingLine key={k.id} k={k} />
                  ))}
                </ul>
              )}
            </Card>
          )}
          {/* ร้านเช่ารายวัน: แสดงประวัติสัญญาเฉพาะเมื่อเคยทำสัญญารายเดือนกับชิ้นนี้ */}
          {((!shortTerm && !dailyPlace) || contracts.length > 0) && (
          <Card>
            <CardHeader title="ประวัติการเช่า" description={contractCountText(contracts)} />
            {contracts.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">ยังไม่เคยมีสัญญาเช่า</p>
            ) : (
              <ul className="divide-y divide-line">
                {contracts.map((c) => (
                  <li key={c.id}>
                    <Link href={`/contracts/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{c.tenant_name}</div>
                        <div className="text-xs text-muted">
                          {c.contract_no} · {thDate(c.start_date)} – {thDate(c.ended_on ?? c.end_date)}
                        </div>
                      </div>
                      <ContractStatusBadge status={c.status} expiring={c.is_expiring} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          )}
          {/* รายรับ-รายจ่ายของห้องนี้ (ข้อมูลเงินเห็นเฉพาะเจ้าของ) */}
          {owner && (
            <UnitMoneyCard
              unitId={unit.id}
              branchId={unit.branch_id}
              noun={`${shortTerm ? "ชิ้น" : noun}นี้`}
              unitWord={w.unitsShort}
            />
          )}
          {owner && contracts.length === 0 && (bookingCount ?? 0) === 0 && (
            <div className="flex justify-center lg:justify-end">
              <DeleteUnitButton unit={unit} item={shortTerm} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** แถวการจองของชิ้นนี้: ผู้เช่า สถานะ ช่วงเวลา */
function BookingLine({ k }: { k: BookingView }) {
  return (
    <li>
      <Link href={`/bookings/${k.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas/50 active:bg-canvas sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0 truncate font-medium">{k.tenant_name}</span>
            <BookingStatusBadge b={k} />
          </span>
          <span className="mt-0.5 block text-xs text-ink-2">
            {thRange(k.start_at, k.end_at)}
            <span className="text-muted max-sm:hidden"> · {k.booking_no}</span>
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" />
      </Link>
    </li>
  );
}
