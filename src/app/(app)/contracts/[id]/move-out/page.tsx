import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Alert, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import {
  lateFeesFor,
  meterSince,
  meterSpan,
  type MeterKind,
  ratesByBranch,
  type Reading,
  readingsFor,
  usesMeter,
  utilityCharges,
} from "@/lib/bill-extras";
import { isDate } from "@/lib/form";
import { addDays, todayTH } from "@/lib/format";
import { rentCredit, unbilledRent } from "@/lib/move-out";
import { createClient } from "@/lib/supabase/server";
import type { ContractView } from "@/lib/types";
import { MoveOutForm, type MoveOutMeter } from "./move-out-form";

export const metadata: Metadata = { title: "ย้ายออก" };

/**
 * ย้ายออกในหน้าเดียว: ค่าเช่าถึงวันย้ายออก + ค่าน้ำไฟงวดสุดท้าย + ค่าปรับ + ค่าทำความสะอาด/ซ่อม
 * → หักเงินประกัน → คืนส่วนที่เหลือ → ปิดสัญญา (ห้องกลับเป็นว่าง)
 */
export default async function MoveOutPage({ params, searchParams }: PageProps<"/contracts/[id]/move-out">) {
  await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("v_contracts").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const c = data as ContractView;
  if (c.status !== "active") redirect(`/contracts/${id}`);

  const today = todayTH();
  // วันย้ายออก: ไม่ก่อนวันเริ่มสัญญา ไม่เกินวันนี้ (สัญญาที่ยังไม่เริ่ม = ยกเลิกได้ในวันเริ่มสัญญา)
  const maxDate = c.start_date > today ? c.start_date : today;
  const fallback = today > c.end_date ? c.end_date : today < c.start_date ? c.start_date : today;
  const date = typeof sp.date === "string" && isDate(sp.date) && sp.date >= c.start_date && sp.date <= maxDate ? sp.date : fallback;

  const [{ data: row }, { data: unpaidData }, { data: due }, { data: lastInv }, { data: s }, rates, late, readingsAll] =
    await Promise.all([
      supabase.from("contracts").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("v_invoices")
        .select("id, invoice_no, due_date, total, outstanding")
        .eq("contract_id", id)
        .in("status", ["unpaid", "partial"])
        .order("due_date"),
      supabase.from("v_billing_due").select("period_start").eq("contract_id", id).maybeSingle(),
      supabase
        .from("invoices")
        .select("vat_rate, vat_inclusive, wht_rate")
        .eq("contract_id", id)
        .neq("status", "void")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("settings").select("vat_rate, vat_inclusive").eq("id", 1).maybeSingle(),
      ratesByBranch(supabase),
      lateFeesFor(supabase, [id], date),
      readingsFor(supabase, [c.unit_id], meterSince(date)),
    ]);

  const header = (
    <PageHeader
      title="ย้ายออก / สิ้นสุดสัญญา"
      subtitle={`${c.contract_no} · ${c.unit_code} · ${c.tenant_name}`}
      back={{ href: `/contracts/${id}`, label: "สัญญาเช่า" }}
    />
  );
  const cycleDay = (row as { cycle_day?: number | null } | null)?.cycle_day;
  if (cycleDay === undefined || readingsAll === null) {
    return (
      <>
        {header}
        <Alert tone="warn">หน้าสรุปย้ายออกต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase &gt; SQL Editor ก่อน (ระหว่างนี้กด “สิ้นสุดสัญญา” ในหน้าสัญญาได้)</Alert>
      </>
    );
  }

  // บิลค้าง · บิลที่มีเงินประกันในบิล (ผู้เช่ายังไม่ได้จ่ายเงินประกัน) ไม่หักจากเงินประกัน
  const unpaidRows = (unpaidData ?? []) as { id: string; invoice_no: string; due_date: string; total: number; outstanding: number }[];
  const { data: depItems } = unpaidRows.length
    ? await supabase.from("invoice_items").select("invoice_id").eq("item_type", "deposit").in("invoice_id", unpaidRows.map((u) => u.id))
    : { data: [] as { invoice_id: string }[] };
  const withDeposit = new Set((depItems ?? []).map((d) => d.invoice_id as string));
  const unpaid = unpaidRows.map((u) => ({
    id: u.id,
    invoice_no: u.invoice_no,
    due_date: u.due_date,
    outstanding: Number(u.outstanding),
    hasDeposit: withDeposit.has(u.id),
  }));

  // ค่าเช่าที่ยังไม่ได้ออกบิล ตั้งแต่วันถัดจากรอบที่ออกบิลแล้ว ถึงวันย้ายออก
  const billedUntil = due?.period_start ? addDays(due.period_start as string, -1) : c.end_date;
  const rent = unbilledRent({
    from: addDays(billedUntil, 1),
    to: date,
    monthlyRent: Number(c.monthly_rent),
    anchorDay: cycleDay ?? Number(c.start_date.slice(8, 10)),
    unitCode: c.unit_code,
  });
  // ออกบิลค่าเช่าเลยวันย้ายออกไปแล้ว: ค่าเช่าส่วนที่เกินคืนให้ผู้เช่า
  const credit = rentCredit({
    movedOut: date,
    billedUntil,
    monthlyRent: Number(c.monthly_rent),
    anchorDay: cycleDay ?? Number(c.start_date.slice(8, 10)),
    unitCode: c.unit_code,
  });

  // มิเตอร์: เลขก่อนหน้า เลขที่จะใช้เป็นฐาน และเลขวันย้ายออก (ถ้าจดไว้แล้ว)
  const rate = rates.byBranch.get(c.branch_id) ?? rates.base;
  const readings = readingsAll.filter((r) => r.read_on <= date);
  const kinds = (["water", "electric"] as MeterKind[]).filter((k) => usesMeter(rate, k) || readings.some((r) => r.kind === k));
  const pendingNow = utilityCharges(c.unit_id, readings.filter((r) => r.read_on !== date), rate, c.start_date);
  const meters: MoveOutMeter[] = kinds.map((k) => {
    const all = readings.filter((r) => r.kind === k);
    const cur = all.find((r) => r.read_on === date) ?? null;
    const prev = all.filter((r) => r.read_on < date).at(-1) ?? null;
    const virtual: Reading = { id: "new", unit_id: c.unit_id, kind: k, read_on: date, value: 0, invoice_id: null, billed: false };
    const span = meterSpan([...all.filter((r) => r.read_on !== date), virtual], c.start_date);
    const base = span && span.newest.id === "new" ? span.base : null;
    const pend = pendingNow.find((p) => p.kind === k);
    return {
      kind: k,
      prev: prev ? { value: prev.value, date: prev.read_on } : null,
      base: base ? { value: base.value, date: base.read_on } : null,
      cur: cur ? { value: cur.value, billed: cur.billed } : null,
      pending: pend && !pend.problem ? { usage: pend.usage, amount: pend.item ? pend.amount : 0, to: pend.to_value } : null,
      priced: usesMeter(rate, k),
    };
  });

  const settings = (s ?? {}) as { vat_rate?: number | null; vat_inclusive?: boolean | null };
  const last = lastInv as { vat_rate: number; vat_inclusive: boolean; wht_rate: number | null } | null;

  return (
    <>
      {header}
      <MoveOutForm
        key={date}
        contract={{
          id: c.id,
          unit_code: c.unit_code,
          tenant_name: c.tenant_name,
          start_date: c.start_date,
          end_date: c.end_date,
          deposit_balance: Number(c.deposit_balance),
        }}
        date={date}
        maxDate={maxDate}
        today={today}
        unpaid={unpaid}
        rent={rent ? { description: rent.description, amount: rent.amount } : null}
        credit={credit ? { amount: credit.amount, billedUntil, months: credit.months, days: credit.days } : null}
        late={(late.get(id) ?? []).map((f) => ({ invoice_no: f.invoice_no, days: f.days, rate: f.rate, amount: f.amount }))}
        meters={meters}
        rates={rate}
        tax={{
          vat: Number(last?.vat_rate ?? 0) > 0,
          inclusive: last?.vat_inclusive ?? settings.vat_inclusive ?? true,
          wht: Number(last?.wht_rate ?? 0) > 0,
        }}
        vatRate={Number(settings.vat_rate) || 7}
      />
    </>
  );
}
