import clsx from "clsx";
import { ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { BranchScene, Money } from "@/components/overview-parts";
import { Badge, Card, EmptyState } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { branchAlerts } from "@/lib/branch-alerts";
import { getDailyFees } from "@/lib/daily-fees";
import { fetchAll, getBranches } from "@/lib/data";
import { duePlans, monthRange } from "@/lib/expenses";
import { getExpensePlans, getExpenses, getIncomeByBranch, getPaidForPeriod } from "@/lib/expenses-server";
import { addDays, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, UnitView } from "@/lib/types";

export const metadata: Metadata = { title: "สาขา" };

type BranchRow = Branch & { photo_path?: string | null };

/** รายชื่อสาขา (เจ้าของเลือกแบบ "ถนนสาขา" 26 ธ.ค. 2569): ทุกสาขาเป็นจุดจอดบนถนนเส้นเดียว แตะเพื่อเข้าไปจัดการสาขานั้น */
export default async function BranchesPage() {
  await requireOwner();
  const supabase = await createClient();
  const today = todayTH();
  const month = today.slice(0, 7);
  const { from: mFrom, to: mTo } = monthRange(month);
  const [branches, units, income, expenses, plans, paid, lateBills, outRows, feesToday] = await Promise.all([
    getBranches() as Promise<BranchRow[]>,
    fetchAll<Pick<UnitView, "id" | "branch_id" | "status">>((from, to) =>
      supabase.from("v_units").select("id, branch_id, status").neq("status", "inactive").order("id").range(from, to),
    ),
    getIncomeByBranch(mFrom, mTo),
    getExpenses({ from: mFrom, to: mTo }),
    getExpensePlans(),
    getPaidForPeriod(month),
    fetchAll<{ branch_id: string; tenant_id: string }>((from, to) =>
      supabase.from("v_invoices").select("branch_id, tenant_id").in("status", ["unpaid", "partial"]).eq("is_overdue", true).order("id").range(from, to),
    ),
    // ของรายวันที่ไม่ว่างตอนนี้: ส่งให้ผู้เช่าไปแล้ว หรือเก็บค่าที่ของวันนี้แล้ว (สถานะของชิ้นเองเป็น "ว่าง" เสมอ)
    supabase.from("v_bookings").select("unit_id").eq("status", "out"),
    getDailyFees({ from: today, to: addDays(today, 1) }),
  ]);

  // รูปสาขา (ต้องรัน 0018 ก่อน · ยังไม่รัน = ไม่มีรูป ใช้รูปวาดแทน)
  const paths = branches.map((b) => b.photo_path).filter((p): p is string => Boolean(p));
  const signed = paths.length ? await supabase.storage.from("branch-photos").createSignedUrls(paths, 60 * 60) : null;
  const photoUrl = new Map((signed?.data ?? []).map((s) => [s.path, s.signedUrl]));

  const busyNow = new Set([...((outRows.data ?? []) as { unit_id: string }[]), ...feesToday.rows].map((r) => r.unit_id));
  const overdue = plans.missing ? [] : duePlans(plans.rows, paid, month).filter((d) => d.dueOn < today);
  const spent = new Map<string, number>();
  for (const e of expenses.rows) spent.set(e.branch_id, (spent.get(e.branch_id) ?? 0) + Number(e.amount));

  const stops = branches.map((b) => {
    const mine = units.filter((u) => u.branch_id === b.id);
    const free = mine.filter((u) => u.status === "available" && !busyNow.has(u.id)).length;
    const taken = mine.filter((u) => u.status === "occupied" || busyNow.has(u.id)).length;
    const got = income.get(b.id) ?? 0;
    // ยังไม่ได้รัน 0027 = ไม่รู้รายจ่าย แสดงแค่รายรับ
    const net = expenses.missing ? null : got - (spent.get(b.id) ?? 0);
    return {
      b,
      total: mine.length,
      free,
      rate: mine.length ? taken / mine.length : 0,
      got,
      net,
      photo: b.photo_path ? photoUrl.get(b.photo_path) : undefined,
      alerts: branchAlerts({
        units: mine.length,
        late: new Set(lateBills.filter((i) => i.branch_id === b.id).map((i) => i.tenant_id)).size,
        dueExpenses: overdue.filter((d) => d.plan.branch_id === b.id).length,
        net,
      }),
    };
  });

  return (
    <div className="overview">
      <header className="mb-4 flex items-center justify-between gap-3 lg:mb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">สาขา</h1>
          {branches.length > 0 && <p className="text-sm text-muted">{branches.length} สาขา</p>}
        </div>
        <Link href="/branches/new" className="btn btn-brand shrink-0">
          <Plus className="size-4" /> เพิ่มสาขา
        </Link>
      </header>

      {stops.length === 0 ? (
        <Card>
          <EmptyState scene="vacant" title="ยังไม่มีสาขา" description="เพิ่มสาขาแรก แล้วเลือกว่าสาขานี้ให้เช่าอะไรบ้าง" />
        </Card>
      ) : (
        <div className="branch-road" data-count={Math.min(stops.length, 3)} style={{ "--drive": `${Math.max(9, stops.length * 4)}s` } as CSSProperties}>
          <ul>
            {stops.map(({ b, total, free, rate, got, net, photo, alerts }, i) => (
              <li key={b.id} style={{ "--i": Math.min(i, 6) } as CSSProperties}>
                <span className="road-rail" aria-hidden>
                  <Pin />
                </span>
                <Link href={`/branches/${b.id}`} className="road-stop group">
                  <span className={clsx("road-scene", !b.is_active && "opacity-50 grayscale")}>
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo} alt="" className="size-full object-cover" />
                    ) : (
                      <BranchScene index={i} rate={rate} />
                    )}
                  </span>
                  <div className="p-3.5 lg:p-4.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 text-lg leading-snug font-bold [overflow-wrap:anywhere]">
                        {b.name} {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
                      </h2>
                      <ChevronRight className="mt-1 size-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
                    </div>
                    {b.address && <span className="line-clamp-2 text-[13px] text-muted">{b.address}</span>}
                    <span className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-muted">
                      <span>
                        ว่างวันนี้
                        <span className="tabular block whitespace-nowrap">
                          <b className="text-xl leading-tight text-ink">{free}</b> จาก {total}
                        </span>
                      </span>
                      <span>
                        {net === null ? "รับเดือนนี้" : "เหลือเดือนนี้"}
                        <b className={clsx("tabular block text-xl leading-tight whitespace-nowrap", net !== null && net < 0 ? "text-bad" : "text-ink")}>
                          {net !== null && net < 0 && "−"}
                          <Money value={Math.abs(net ?? got)} />
                        </b>
                      </span>
                    </span>
                    {alerts.length > 0 && (
                      <span className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold text-[#9a3412]">
                        {alerts.map((a) => (
                          <span key={a} className="inline-flex items-center gap-1.5">
                            <span aria-hidden className="size-2 shrink-0 rounded-full bg-bad" /> {a}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <span className="road-lane" aria-hidden>
            <span>
              <Car />
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

function Pin() {
  return (
    <svg viewBox="0 0 34 42" className="road-pin" stroke="#111" strokeLinejoin="round">
      <path d="M17 40C10 30 3 24 3 16a14 14 0 0 1 28 0c0 8-7 14-14 24z" fill="#ffd21f" strokeWidth="2.6" />
      <circle cx="17" cy="16" r="5" fill="#fff" strokeWidth="2.4" />
    </svg>
  );
}

/** รถมองจากด้านบน หัวรถชี้ลง (คอมหมุนให้ชี้ขวาใน CSS) */
function Car() {
  return (
    <svg viewBox="0 0 24 40" className="road-car" stroke="#111" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="34" rx="8" fill="#ef5350" strokeWidth="2.4" />
      <path d="M6 26q6 4 12 0l-1.5-5h-9zM7 11h10l1-4H6z" fill="#fff" strokeWidth="1.8" />
    </svg>
  );
}
