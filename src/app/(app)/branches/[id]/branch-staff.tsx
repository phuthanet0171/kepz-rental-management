import { ChevronRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { isDemo } from "@/lib/demo/mode";
import { baht, thMonthLong } from "@/lib/format";
import { fullName, payroll, sampleStaff, type Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

/** เฉพาะช่องที่ต้องใช้คิดเงินเดือน (ไม่ดึงรูปและเอกสาร ซึ่งใหญ่) */
type StaffLite = Pick<Employee, "id" | "firstName" | "lastName" | "nickname" | "position" | "salary" | "ot" | "advances" | "paidMonths" | "branchId">;

async function getBranchStaff(branchId: string): Promise<StaffLite[] | null> {
  if (isDemo) return sampleStaff().filter((e) => e.branchId === branchId);
  const supabase = await createClient();
  // พนักงานของกิจการนี้เท่านั้น (กฎแยกกิจการในฐานข้อมูล) ที่ประจำสาขานี้
  const { data, error } = await supabase
    .from("staff_members")
    .select(
      "id, firstName:data->>firstName, lastName:data->>lastName, nickname:data->>nickname, position:data->>position, salary:data->salary, ot:data->ot, advances:data->advances, paidMonths:data->paidMonths, branchId:data->>branchId",
    )
    .eq("data->>branchId", branchId)
    .order("created_at");
  if (error) return null; // ยังไม่มีตารางพนักงาน (0024) = ไม่แสดงส่วนนี้
  return ((data ?? []) as Partial<StaffLite>[]).map((r) => ({
    id: String(r.id),
    firstName: r.firstName ?? "",
    lastName: r.lastName ?? "",
    nickname: r.nickname ?? "",
    position: r.position ?? "",
    salary: Number(r.salary) || 0,
    ot: Array.isArray(r.ot) ? r.ot : [],
    advances: Array.isArray(r.advances) ? r.advances : [],
    paidMonths: Array.isArray(r.paidMonths) ? r.paidMonths : [],
    branchId: r.branchId ?? null,
  }));
}

/** พนักงานประจำสาขา + ค่าจ้างเดือนนี้ (เงินเดือน + OT) · กดจ่ายแล้วที่หน้าพนักงาน = ลงรายจ่ายของสาขานี้ */
export async function BranchStaffCard({ branchId, month }: { branchId: string; month: string }) {
  const staff = await getBranchStaff(branchId);
  if (!staff) return null;
  const rows = staff.map((e) => ({ e, p: payroll(e as Employee, month) }));
  const total = rows.reduce((a, r) => a + r.p.cost, 0);
  const paid = rows.filter((r) => r.p.paid).reduce((a, r) => a + r.p.cost, 0);
  const href = `/staff?branch=${branchId}`;

  return (
    <Card className="mb-4">
      <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold">
            <Users className="size-4 text-muted" /> พนักงานสาขานี้
          </h2>
          <p className="mt-0.5 text-sm text-muted">ค่าจ้าง {thMonthLong(month)} · เงินเดือน + OT</p>
        </div>
        <Link href={href} className="inline-flex shrink-0 items-center gap-0.5 text-sm text-muted hover:text-ink">
          จัดการ <ChevronRight className="size-4" />
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-4 sm:px-5">
          <p className="text-sm text-muted">ยังไม่มีพนักงานประจำสาขานี้</p>
          <Link href={href} className="btn btn-outline btn-sm mt-3">
            <Plus className="size-4" /> เลือกสาขาให้พนักงาน
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {rows.map(({ e, p }) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {fullName(e) || "ไม่มีชื่อ"}
                    {e.nickname && <span className="ml-1 font-normal text-muted">({e.nickname})</span>}
                  </span>
                  {e.position && <span className="block truncate text-xs text-muted">{e.position}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular font-semibold">{baht(p.cost)}</span>
                  <Badge tone={p.paid ? "ok" : "warn"}>{p.paid ? "จ่ายแล้ว" : "ยังไม่จ่าย"}</Badge>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line bg-canvas/60 px-4 py-3 text-sm sm:px-5">
            <span className="text-muted">
              รวม {rows.length} คน · จ่ายแล้ว <span className="tabular font-medium text-ok">{baht(paid)}</span>
            </span>
            <span className="tabular font-bold">{baht(total)}</span>
          </div>
        </>
      )}
    </Card>
  );
}
