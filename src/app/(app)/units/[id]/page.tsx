import { OtherBranchNote } from "@/components/branch-note";
import { CalendarPlus, ChevronRight, FilePlus2, FileSignature, Phone, Store, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingStatusBadge } from "../../bookings/booking-parts";
import { ContractStatusBadge, UnitStatusBadge } from "@/components/status";
import { Alert, Card, CardHeader, DefinitionList, EmptyState, PageHeader } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { categoryInfo, flowOf, kindOf } from "@/lib/categories";
import { DAILY_MISSING_TEXT, getDailyFees } from "@/lib/daily-fees";
import { getTypeCategories, getUnitTypes } from "@/lib/data";
import { addDays, baht, BILLING_CYCLE_LABEL, contractCountText, daysBetween, money, thDate, todayTH } from "@/lib/format";
import { periodSuffix, RATE_PERIOD_LABEL, thRange, toRatePeriod, type BookingView } from "@/lib/bookings";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { ContractView, UnitView } from "@/lib/types";
import { DeleteUnitButton, EditUnitButton } from "./unit-actions";
import { UnitMoneyCard } from "./unit-money";
import { UnitPhotos } from "./unit-photos";
import { getUnitPhotos } from "@/lib/unit-photos";
import { formatPhone } from "@/lib/thai-validate";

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
      payHref = owed?.length === 1 ? `/invoices/${owed[0].id}?pay=1` : `/invoices?tab=unpaid&q=${encodeURIComponent(current.unit_code)}`;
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

  return (
    <>
      <OtherBranchNote branchId={unit.branch_id} here={`/units/${unit.id}`} />
      <PageHeader
        back={{ href: backHref, label: cat ? categoryInfo(cat).label : w.units }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-words">{unit.code}</span>{" "}
            {/* ของที่อยู่กับผู้เช่าตอนนี้ต้องไม่ขึ้นว่า "ว่าง" */}
            {outNow ? <BookingStatusBadge b={outNow} /> : <UnitStatusBadge status={unit.status} expiring={unit.is_expiring} />}
          </span>
        }
        subtitle={`${unit.unit_type_name} · ${unit.branch_name}`}
        actions={<EditUnitButton unit={unit} unitTypes={unitTypes} triggerClassName="btn btn-outline max-lg:hidden" />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* มือถือ: รูป → ผู้เช่า/คิวจอง (งานที่ทำบ่อย) → ข้อมูล → ประวัติ */}
        <div className="max-lg:contents lg:col-span-2 lg:space-y-4">
          {/* รูปของชิ้นนี้ (สิ่งของเสมอ · ห้อง/ช่องแสดงเมื่อมีรูปหรือเป็นเจ้าของ) */}
          {(shortTerm || photos.length > 0 || owner) && (
            <div className="max-lg:order-0">
              <UnitPhotos unitId={unit.id} code={unit.code} photos={photos} category={cat} canEdit={owner} />
            </div>
          )}
          {dailyPlace ? (
            <Card className="max-lg:order-1">
              <CardHeader
                title="ค่าเช่ารายวัน"
                description={`${baht(unit.effective_price)} ต่อวัน · ${paidToday.length ? `วันนี้เก็บแล้ว (${paidToday[0].payer_name})` : "วันนี้ยังไม่ได้เก็บ"}`}
                action={
                  unit.status === "available" && (
                    <Link
                      href={`/daily?${new URLSearchParams({ branch: unit.branch_id })}`}
                      className="btn btn-primary btn-sm"
                    >
                      <Store className="size-3.5" /> เก็บค่าเช่า
                    </Link>
                  )
                }
              />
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
          ) : shortTerm && !current ? (
            <Card className="max-lg:order-1">
              <CardHeader
                title="คิวจอง"
                description={`${baht(unit.effective_price)} ${RATE_PERIOD_LABEL[ratePeriod]}`}
                action={
                  unit.status === "available" && (
                    <Link href={`/bookings/new?unit=${unit.id}`} className="btn btn-primary shrink-0">
                      <CalendarPlus className="size-4" /> จองชิ้นนี้
                    </Link>
                  )
                }
              />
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
          ) : current ? (
            <Card className="max-lg:order-1">
              <CardHeader
                title="ผู้เช่าปัจจุบัน"
                action={<ContractStatusBadge status={current.status} expiring={current.is_expiring} />}
              />
              <div className="p-4 sm:p-5">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link href={`/tenants/${current.tenant_id}`} className="-my-1 inline-block py-2 text-xl font-semibold hover:underline">
                      {current.tenant_name}
                    </Link>
                    <a
                      href={`tel:${current.tenant_phone}`}
                      className="tap mt-0! flex w-fit gap-1.5 text-sm text-muted hover:text-ink"
                    >
                      <Phone className="size-3.5" /> {formatPhone(current.tenant_phone)}
                    </a>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-2xl font-bold">{baht(current.monthly_rent)}</div>
                    <div className="text-xs text-muted">ต่อเดือน · ชำระ{BILLING_CYCLE_LABEL[current.billing_cycle]}</div>
                  </div>
                </div>

                <DefinitionList
                  items={[
                    { label: "เลขที่สัญญา", value: <Link href={`/contracts/${current.id}`} className="underline">{current.contract_no}</Link> },
                    { label: "ระยะสัญญา", value: `${thDate(current.start_date)} – ${thDate(current.end_date)}` },
                    {
                      label: "สัญญาหมดใน",
                      value: (
                        <span className={daysLeft <= 30 ? "text-warn" : undefined}>
                          {daysLeft >= 0 ? `${daysLeft} วัน` : `เลยกำหนด ${-daysLeft} วัน`}
                        </span>
                      ),
                    },
                    {
                      label: "ชำระล่าสุด",
                      value: lastPayment ? `${thDate(lastPayment.paid_on)} (${money(lastPayment.amount)} บาท)` : "ยังไม่มีการชำระ",
                    },
                    {
                      label: "ยอดค้างชำระ",
                      value: (
                        <span className={current.outstanding > 0 ? "text-bad" : "text-ok"}>
                          {current.outstanding > 0 ? `${money(current.outstanding)} บาท` : "ไม่มียอดค้าง"}
                        </span>
                      ),
                    },
                    { label: "เงินประกันคงเหลือ", value: `${money(current.deposit_balance)} บาท` },
                  ]}
                />

                <div className="mt-5 grid grid-cols-2 gap-2 sm:flex">
                  {/* มียอดค้าง = งานถัดไปคือรับเงิน ไม่ใช่ออกบิลเพิ่ม */}
                  {current.outstanding > 0 ? (
                    <Link href={payHref} className="btn btn-brand">
                      <Wallet className="size-4" /> รับเงิน
                    </Link>
                  ) : (
                    <Link href={`/invoices/new?contract=${current.id}`} className="btn btn-brand">
                      <FilePlus2 className="size-4" /> ออกใบวางบิล
                    </Link>
                  )}
                  <Link href={`/contracts/${current.id}`} className="btn btn-outline">
                    <FileSignature className="size-4" /> ดูสัญญา
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="max-lg:order-1">
              <EmptyState
                scene={unit.status !== "available" ? "lock" : cat && kindOf(cat) === "place" ? "vacant" : "contract"}
                title={unit.status === "available" ? "ว่าง พร้อมให้เช่า" : `${noun}ยังไม่พร้อมให้เช่า`}
                description={
                  unit.status === "available"
                    ? `ราคา ${baht(unit.effective_price)}${periodSuffix(ratePeriod)}`
                    : unit.status === "maintenance"
                      ? `${noun}อยู่ระหว่างปิดปรับปรุง กด “แก้ไข” เพื่อเปิดให้เช่า`
                      : `${noun}ถูกปิดใช้งาน`
                }
                action={
                  unit.status === "available" && (
                    <Link href={`/contracts/new?unit=${unit.id}`} className="btn btn-primary">
                      <FileSignature className="size-4" /> ทำสัญญาเช่า{noun}นี้
                    </Link>
                  )
                }
              />
            </Card>
          )}

          {shortTerm && (
            <Card className="max-lg:order-3">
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
          <Card className="max-lg:order-3">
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
              className="max-lg:order-3"
            />
          )}
        </div>

        <div className="max-lg:contents lg:space-y-4">
          <Card className="max-lg:order-2">
            <CardHeader
              title="ข้อมูล"
              // มือถือ: ปุ่มแก้ไขอยู่หัวการ์ด (คอมอยู่มุมขวาบนของหน้า)
              action={<EditUnitButton unit={unit} unitTypes={unitTypes} triggerClassName="btn btn-outline btn-sm lg:hidden" />}
            />
            <div className="p-4 sm:p-5">
              <DefinitionList
                items={[
                  {
                    label: "ราคาเช่า",
                    value: (
                      <>
                        {baht(unit.effective_price)}
                        {periodSuffix(ratePeriod)}
                        <span className="block text-xs text-muted">{unit.monthly_price !== null ? `ราคาเฉพาะ${shortTerm ? "ชิ้น" : noun}นี้` : "ราคาของสาขา"}</span>
                      </>
                    ),
                  },
                  { label: "ประเภท", value: unit.unit_type_name },
                  { label: "สาขา", value: <Link href={backHref} className="underline">{unit.branch_name}</Link> },
                  ...(unit.note ? [{ label: "หมายเหตุ", value: unit.note, full: true }] : []),
                ]}
              />
            </div>
          </Card>
          {owner && contracts.length === 0 && (bookingCount ?? 0) === 0 && (
            <div className="flex justify-end max-lg:order-4">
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
