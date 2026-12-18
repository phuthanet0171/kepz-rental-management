"use client";

import clsx from "clsx";
import { Check, ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveStaffMember } from "@/app/(app)/staff/actions";
import { Badge, Card, CardHeader } from "@/components/ui";
import { toast } from "@/components/ui/toast";
import { safeAction } from "@/lib/client-errors";
import { isDemo } from "@/lib/demo/mode";
import { money, thMonthLong } from "@/lib/format";
import { fullName, loadStaff, saveStaff, teamPayroll, withPaid, type Employee } from "@/lib/staff";

const saveRemote = safeAction(saveStaffMember, "บันทึกการจ่ายค่าจ้างไม่สำเร็จ");

/**
 * ค่าจ้างพนักงานของเดือนในหน้ารายจ่าย: ใครได้เท่าไหร่ จ่ายแล้วหรือยัง กด "จ่ายแล้ว" ได้จากตรงนี้
 * จ่ายแล้ว = ระบบลงรายจ่ายหมวด "ค่าจ้าง" (เงินเดือน + OT) ของสาขาพนักงานให้ (staff/actions.ts)
 * initial = null คือโหมดทดลอง (ข้อมูลพนักงานอยู่ในเครื่อง)
 */
export function PayrollCard({
  initial,
  month,
  branchId,
  branches,
}: {
  initial: Employee[] | null;
  month: string;
  /** null = ทุกสาขา */
  branchId: string | null;
  branches: { id: string; name: string }[];
}) {
  const router = useRouter();
  const local = initial === null;
  const [list, setList] = useState<Employee[] | null>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านข้อมูลในเครื่องได้หลัง mount เท่านั้น
    if (local) setList(loadStaff({ demo: isDemo }));
  }, [local]);

  if (!list?.length) return null;
  const branchName = (id: string | null | undefined) => (id ? (branches.find((b) => b.id === id)?.name ?? null) : null);
  const scoped = branchId ? list.filter((e) => e.branchId === branchId) : list;
  const team = teamPayroll(scoped, month);
  if (team.n === 0) return null;
  const showBranch = !branchId && branches.length > 1;

  const payrollCost = (e: Employee) => team.rows.find((r) => r.e.id === e.id)?.p.cost ?? 0;
  const setPaid = async (e: Employee, paid: boolean) => {
    const next = withPaid(e, month, paid);
    const all = (list ?? []).map((x) => (x.id === e.id ? next : x));
    setList(all);
    const name = fullName(e) || "พนักงาน";
    const undo = () => void setPaid(next, !paid);
    if (local) {
      saveStaff(all);
      toast(paid ? `บันทึกว่าจ่ายค่าจ้าง ${name} แล้ว (โหมดทดลองไม่ลงรายจ่าย)` : `ยกเลิกการจ่ายของ ${name} แล้ว`, { undo });
      return;
    }
    setBusy(e.id);
    const res = await saveRemote(next);
    setBusy(null);
    if (res?.error) {
      setList((l) => l && l.map((x) => (x.id === e.id ? e : x)));
      toast(res.error, { tone: "bad" });
      return;
    }
    // ข้อความจากเซิร์ฟเวอร์ = ลงรายจ่ายไม่ได้ (เช่น ยังไม่ระบุสาขา) แจ้งให้รู้
    if (res?.message) toast(res.message, { tone: "info", ms: 8000 });
    else toast(paid ? `จ่ายค่าจ้าง ${name} แล้ว · ลงรายจ่าย ${money(payrollCost(e))} บาท` : `ยกเลิกการจ่ายของ ${name} แล้ว`, { undo });
    router.refresh();
  };

  const pct = team.cost > 0 ? Math.round((team.paidCost / team.cost) * 100) : 0;

  return (
    <Card className="mb-4 overflow-hidden">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Users className="size-4" /> ค่าจ้างพนักงาน
          </span>
        }
        description={`${thMonthLong(month)} · ${team.n} คน · รวม ${money(team.cost)} บาท`}
        action={
          <Link href="/staff" className="btn btn-ghost btn-sm -mr-2 text-ink-2">
            พนักงาน <ChevronRight className="size-4" />
          </Link>
        }
      />
      {/* จ่ายไปแล้วกี่บาทจากทั้งหมด */}
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-muted">
            จ่ายแล้ว {team.paidN}/{team.n} คน
          </span>
          <span className="tabular font-medium">
            {team.paidN === team.n ? (
              <span className="text-ok">จ่ายครบแล้ว</span>
            ) : (
              <>
                ยังต้องจ่าย <b className="text-ink">{money(team.dueNet)}</b> บาท
              </>
            )}
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line/60" aria-hidden>
          <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {team.rows.map(({ e, p }) => {
          const branch = branchName(e.branchId);
          const sub = [
            e.position,
            showBranch ? (branch ?? null) : null,
            p.otHours > 0 ? `OT ${p.otHours} ชม.` : null,
          ].filter(Boolean);
          return (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand font-bold text-ink">
                {e.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.photo} alt="" className="size-full object-cover" />
                ) : (
                  e.firstName.charAt(0) || "?"
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{fullName(e) || "ยังไม่ใส่ชื่อ"}</div>
                <div className="truncate text-xs text-muted">
                  {sub.join(" · ")}
                  {!branch && branches.length > 0 && <span className="text-warn"> {sub.length ? "· " : ""}ยังไม่ระบุสาขา</span>}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="tabular font-semibold">{money(p.cost)}</div>
                {p.advances > 0 && <div className="tabular text-xs text-muted">หักเบิก {money(p.advances)}</div>}
              </div>
              {p.paid ? (
                <button
                  type="button"
                  onClick={() => setPaid(e, false)}
                  disabled={busy === e.id}
                  title="กดเพื่อยกเลิกการจ่าย"
                  className="shrink-0 rounded-full"
                >
                  <Badge tone="ok" className="py-1">
                    <Check className="size-3.5" strokeWidth={3} /> จ่ายแล้ว
                  </Badge>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPaid(e, true)}
                  disabled={busy === e.id}
                  className={clsx("btn btn-brand btn-sm shrink-0", busy === e.id && "opacity-60")}
                >
                  จ่าย
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted sm:px-5">
        กด &quot;จ่าย&quot; แล้วระบบลงรายจ่ายหมวด &quot;ค่าจ้าง&quot; (เงินเดือน + OT) ของสาขาพนักงานให้ · OT และเบิกเงินบันทึกที่หน้าพนักงาน
      </p>
    </Card>
  );
}
