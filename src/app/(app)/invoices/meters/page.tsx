import { pageBranch } from "@/lib/branch-scope";
import { Gauge } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import {
  meterSince,
  meterSpan,
  type MeterKind,
  ratesByBranch,
  type Reading,
  readingsFor,
  usesMeter,
  utilityCharges,
} from "@/lib/bill-extras";
import type { Category } from "@/lib/categories";
import { fetchAll, getBranches, getTypeCategories } from "@/lib/data";
import { isDate } from "@/lib/form";
import { todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MeterSheet, type MeterRow } from "./meter-sheet";

export const metadata: Metadata = { title: "จดมิเตอร์น้ำ / ไฟ" };

/** หมวดที่มีมิเตอร์น้ำ/ไฟ (ที่จอดรถ ของเช่ารายวัน ไม่มี) */
const METER_CATEGORIES = new Set<Category>(["dorm", "office", "storage", "market", "other"]);

type ContractRow = {
  id: string;
  unit_id: string;
  unit_code: string;
  unit_type_code: string;
  branch_id: string;
  tenant_name: string;
  start_date: string;
};

/**
 * จดมิเตอร์ทั้งตึกในหน้าเดียว: เลือกวันที่จด → ใส่เลขทุกห้อง → เห็นหน่วยที่ใช้และค่าน้ำไฟโดยประมาณ
 * → ออกบิลห้องที่มีค่าน้ำไฟรอเก็บ (รวมค่าเช่าที่ถึงรอบ) ได้ทันที
 */
export default async function MetersPage({ searchParams }: PageProps<"/invoices/meters">) {
  const me = await getCurrentUser();
  const owner = me?.role === "owner";
  const sp = await searchParams;
  const today = todayTH();
  const date = typeof sp.date === "string" && isDate(sp.date) && sp.date <= today ? sp.date : today;
  const supabase = await createClient();

  const [branches, contracts, types, rates] = await Promise.all([
    getBranches({ activeOnly: true }),
    fetchAll<ContractRow>((a, b) =>
      supabase
        .from("v_contracts")
        .select("id, unit_id, unit_code, unit_type_code, branch_id, tenant_name, start_date")
        .eq("status", "active")
        .order("id")
        .range(a, b),
    ),
    getTypeCategories(),
    ratesByBranch(supabase),
  ]);
  const catOf = new Map(types.map((t) => [t.code, t.category]));
  const withMeter = contracts.filter((c) => METER_CATEGORIES.has(catOf.get(c.unit_type_code) ?? "other"));
  const branchIds = [...new Set(withMeter.map((c) => c.branch_id))];
  const branchList = branches.filter((b) => branchIds.includes(b.id));
  // ไม่ระบุ = สาขาที่เลือกไว้ด้านบน (ถ้าสาขานั้นมีห้องที่ต้องจดมิเตอร์)
  const picked = await pageBranch(sp.branch);
  const branchId = picked && branchIds.includes(picked) ? picked : (branchList[0]?.id ?? null);
  const list = withMeter
    .filter((c) => c.branch_id === branchId)
    .sort((a, b) => a.unit_code.localeCompare(b.unit_code, "th", { numeric: true }));

  const readings = await readingsFor(supabase, list.map((c) => c.unit_id), meterSince(date));
  if (readings === null) {
    return (
      <>
        <PageHeader title="จดมิเตอร์น้ำ / ไฟ" back={{ href: "/invoices?tab=due", label: "วางบิล" }} />
        <Alert tone="warn">ยังจดมิเตอร์ไม่ได้ กรุณารันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase &gt; SQL Editor ก่อน</Alert>
      </>
    );
  }

  const rate = (branchId && rates.byBranch.get(branchId)) || rates.base;
  const kinds: MeterKind[] = (["water", "electric"] as MeterKind[]).filter(
    (k) => usesMeter(rate, k) || readings.some((r) => r.kind === k),
  );
  const shownKinds: MeterKind[] = kinds.length ? kinds : ["water", "electric"];

  const rows: MeterRow[] = list.map((c) => {
    const mine = readings.filter((r) => r.unit_id === c.unit_id);
    const pending = utilityCharges(c.unit_id, mine, rate, c.start_date);
    const perKind = Object.fromEntries(
      shownKinds.map((k) => {
        const all = mine.filter((r) => r.kind === k);
        const cur = all.find((r) => r.read_on === date) ?? null;
        const prev = all.filter((r) => r.read_on < date).at(-1) ?? null;
        // ถ้าใส่เลขวันนี้: คิดหน่วยตั้งแต่เลขไหน (เลขล่าสุดที่ออกบิลแล้ว หรือเลขตอนย้ายเข้า)
        const virtual: Reading = { id: "new", unit_id: c.unit_id, kind: k, read_on: date, value: 0, invoice_id: null, billed: false };
        const span = meterSpan([...all.filter((r) => r.read_on !== date), virtual], c.start_date);
        const base = span && span.newest.id === "new" ? span.base : null;
        return [
          k,
          {
            prev: prev ? { value: prev.value, date: prev.read_on } : null,
            base: base ? { value: base.value, date: base.read_on } : null,
            cur: cur ? { value: cur.value, billed: cur.billed } : null,
            later: all.some((r) => r.read_on > date),
          },
        ];
      }),
    ) as MeterRow["kinds"];
    return {
      contract_id: c.id,
      unit_id: c.unit_id,
      unit_code: c.unit_code,
      tenant_name: c.tenant_name,
      start_date: c.start_date,
      kinds: perKind,
      pending: pending
        .filter((p) => p.item || p.problem)
        .map((p) => ({ kind: p.kind, usage: p.usage, amount: p.item ? p.amount : 0, problem: p.problem ?? null })),
    };
  });

  return (
    <>
      <PageHeader
        title="จดมิเตอร์น้ำ / ไฟ"
        subtitle="ใส่เลขบนมิเตอร์ของทุกห้อง ระบบคิดหน่วยที่ใช้และค่าน้ำไฟให้ แล้วออกบิลพร้อมค่าเช่าได้ทันที"
        back={{ href: "/invoices?tab=due", label: "วางบิล" }}
      />
      {list.length === 0 ? (
        <EmptyState
          icon={<Gauge className="size-6" />}
          title="ยังไม่มีห้องที่มีผู้เช่า"
          description="หน้านี้แสดงห้องพัก ห้องเก็บของ และแผงที่มีสัญญาเช่าอยู่ ทำสัญญาก่อนแล้วค่อยมาจดมิเตอร์"
        />
      ) : !kinds.length && sp.all !== "1" ? (
        // ยังไม่ได้ตั้งราคาและไม่เคยจดเลย: ให้ตั้งราคาก่อน ไม่เปิดช่องว่างยาวๆ ที่กรอกแล้วไม่คิดเงิน
        <Card>
          <EmptyState
            icon={<Gauge className="size-6" />}
            title="ตั้งราคาค่าน้ำ / ค่าไฟก่อน"
            description={
              owner
                ? "บอกว่าหน่วยละกี่บาท แล้วกลับมาจดเลขมิเตอร์ ระบบคิดเงินและใส่ในบิลให้เอง"
                : "ให้เจ้าของกิจการตั้งราคาต่อหน่วยในหน้าตั้งค่าก่อน แล้วค่อยมาจดเลข"
            }
            action={
              <div className="flex flex-col items-center gap-1">
                {owner && (
                  <Link href="/settings?section=utilities" className="btn btn-primary">
                    ตั้งราคาน้ำ / ไฟ
                  </Link>
                )}
                <Link
                  href={`/invoices/meters?${new URLSearchParams({ all: "1", ...(branchId ? { branch: branchId } : {}) })}`}
                  className="inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-2"
                >
                  จดเลขเก็บไว้ก่อน ยังไม่คิดเงิน
                </Link>
              </div>
            }
          />
        </Card>
      ) : (
        <MeterSheet
          key={`${date}:${branchId}`}
          date={date}
          today={today}
          branches={branchList.map((b) => ({ id: b.id, name: b.name }))}
          branchId={branchId}
          kinds={shownKinds}
          rates={rate}
          hasRates={kinds.some((k) => usesMeter(rate, k))}
          owner={owner}
          rows={rows}
        />
      )}
    </>
  );
}
