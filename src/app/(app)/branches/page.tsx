import { requireOwner } from "@/lib/auth";
import { Building2, ChevronRight, MapPin, Phone, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fetchAll, getBranches, getMonthlyTypeCodes } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { monthRange } from "@/lib/expenses";
import { getExpenses, getIncomeByBranch } from "@/lib/expenses-server";
import { getDailyFees } from "@/lib/daily-fees";
import { addDays, baht, thMonthLong, todayTH } from "@/lib/format";
import type { UnitView } from "@/lib/types";
import { formatPhone } from "@/lib/thai-validate";

export const metadata: Metadata = { title: "สาขา" };

export default async function BranchesPage() {
  await requireOwner();
  const supabase = await createClient();
  const month = todayTH().slice(0, 7);
  const { from: mFrom, to: mTo } = monthRange(month);
  const [branches, units, income, expenses, monthlyTypes, outRows, feesToday] = await Promise.all([
    getBranches(),
    fetchAll<Pick<UnitView, "id" | "branch_id" | "status" | "kind" | "unit_type_code">>((from, to) =>
      supabase.from("v_units").select("id, branch_id, status, kind, unit_type_code").neq("status", "inactive").order("id").range(from, to),
    ),
    getIncomeByBranch(mFrom, mTo),
    getExpenses({ from: mFrom, to: mTo }),
    getMonthlyTypeCodes(),
    // ของรายวันที่ไม่ว่างตอนนี้: ส่งให้ผู้เช่าไปแล้ว หรือเก็บค่าที่ของวันนี้แล้ว (สถานะของชิ้นเองเป็น "ว่าง" เสมอ)
    supabase.from("v_bookings").select("unit_id").eq("status", "out"),
    getDailyFees({ from: todayTH(), to: addDays(todayTH(), 1) }),
  ]);
  const busyNow = new Set([...((outRows.data ?? []) as { unit_id: string }[]), ...feesToday.rows].map((r) => r.unit_id));
  // อัตราการเช่านับเฉพาะของรายเดือน (ตรงกับหน้าภาพรวม) · ของรายวันแสดงแยกบรรทัดเดียว
  // กิจการที่มีแต่รายวัน (ไม่มีประเภทรายเดือน) = นับทุกชิ้น
  const isDaily = (code: string) => Boolean(monthlyTypes?.size) && !monthlyTypes!.has(code);
  // รายจ่ายเดือนนี้ต่อสาขา (ยังไม่ได้รัน 0027 = ไม่แสดง)
  const spent = new Map<string, number>();
  for (const e of expenses.rows) spent.set(e.branch_id, (spent.get(e.branch_id) ?? 0) + Number(e.amount));

  const stats = new Map<string, { total: number; occupied: number; available: number; parking: number; daily: number; dailyFree: number }>();
  for (const u of units) {
    const s = stats.get(u.branch_id) ?? { total: 0, occupied: 0, available: 0, parking: 0, daily: 0, dailyFree: 0 };
    stats.set(u.branch_id, s);
    if (isDaily(u.unit_type_code)) {
      s.daily++;
      if (u.status === "available" && !busyNow.has(u.id)) s.dailyFree++;
      continue;
    }
    s.total++;
    if (u.status === "occupied") s.occupied++;
    if (u.status === "available") s.available++;
    if (u.kind === "parking") s.parking++;
  }

  return (
    <>
      <PageHeader
        title="สาขา"
        subtitle={`ทั้งหมด ${branches.length} สาขา · แตะสาขาเพื่อจัดการทุกอย่างในสาขานั้น`}
        actions={
          <Link href="/branches/new" className="btn btn-primary">
            <Plus className="size-4" /> เพิ่มสาขา
          </Link>
        }
      />

      {branches.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="ยังไม่มีสาขา"
            description="เริ่มต้นด้วยการเพิ่มสาขาแรก และระบุจำนวนห้องแต่ละไซส์กับที่จอดรถ ระบบจะสร้างรหัสห้องให้อัตโนมัติ"
            action={
              <Link href="/branches/new" className="btn btn-primary">
                <Plus className="size-4" /> เพิ่มสาขาแรก
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {branches.map((b) => {
            const s = stats.get(b.id) ?? { total: 0, occupied: 0, available: 0, parking: 0, daily: 0, dailyFree: 0 };
            const rate = s.total ? Math.round((s.occupied / s.total) * 100) : 0;
            return (
              <Link key={b.id} href={`/branches/${b.id}`} className="card group block min-w-0 p-4 transition hover:border-ink/25 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-lg font-semibold">{b.name}</h2>
                      {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
                    </div>
                    {b.address && (
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-muted">
                        <MapPin className="size-3.5 shrink-0" /> <span className="min-w-0 truncate">{b.address}</span>
                      </p>
                    )}
                    {b.phone && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                        <Phone className="size-3.5 shrink-0" /> {formatPhone(b.phone)}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-canvas py-2">
                    <div className="tabular text-lg font-bold">{s.total}</div>
                    <div className="text-xs text-muted">ทั้งหมด</div>
                  </div>
                  <div className="rounded-xl bg-canvas py-2">
                    <div className="tabular text-lg font-bold">{s.occupied}</div>
                    <div className="text-xs text-muted">มีผู้เช่า</div>
                  </div>
                  <div className="rounded-xl bg-ok-soft py-2 text-ok">
                    <div className="tabular text-lg font-bold">{s.available}</div>
                    <div className="text-xs">ว่าง</div>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-xs text-muted">
                    <span>อัตราการเช่า</span>
                    <span className="tabular font-medium text-ink">{rate}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${rate}%` }} />
                  </div>
                  {s.daily > 0 && (
                    <p className="mt-1.5 text-xs text-muted">
                      เช่ารายวัน {s.daily} รายการ · ว่าง {s.dailyFree}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-3 text-xs">
                  <span className="text-muted">{thMonthLong(month)}</span>
                  <span className="tabular">
                    <span className="text-muted">รับ</span> <span className="font-semibold text-ok">{baht(income.get(b.id) ?? 0)}</span>
                    {!expenses.missing && (
                      <>
                        <span className="mx-1.5 text-line">|</span>
                        <span className="text-muted">จ่าย</span> <span className="font-semibold text-bad">{baht(spent.get(b.id) ?? 0)}</span>
                      </>
                    )}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
