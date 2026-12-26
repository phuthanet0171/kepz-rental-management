import { getBranchScope } from "@/lib/branch-scope";
import type { Metadata } from "next";
import { TeamSwitch } from "@/components/money-switch";
import { Alert, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { loadError } from "@/lib/app-errors";
import { getBranches } from "@/lib/data";
import { isDemo } from "@/lib/demo/mode";
import { withBranch, type Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import { StaffApp } from "./staff-app";

export const metadata: Metadata = { title: "พนักงาน" };

/** ข้อมูลพนักงาน: มีรูปบัตรประชาชน ที่อยู่ เงินเดือน จึงเปิดได้เฉพาะเจ้าของ */
export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  await requireOwner();
  const sp = await searchParams;
  // ไม่ระบุ = พนักงานของสาขาที่เลือกไว้ด้านบน
  // สาขาเดียว: ไม่กรอง (พนักงานเก่าอาจยังไม่ได้ผูกสาขา)
  const scope = await getBranchScope();
  const scopeId = scope.multi ? scope.id : null;
  const branchParam = typeof sp.branch === "string" ? sp.branch : scopeId;
  // สาขาของกิจการนี้ (สาขาที่ปิดใช้งานยังแสดง เพราะพนักงานเก่าอาจยังผูกอยู่)
  const allBranches = await getBranches();
  const branches = allBranches.map((b) => ({ id: b.id, name: b.is_active ? b.name : `${b.name} (ปิดใช้งาน)` }));
  const initialBranch = branchParam === "none" || branches.some((b) => b.id === branchParam) ? branchParam : null;
  const who = typeof sp.who === "string" ? sp.who : null;
  const locked = Boolean(scopeId) && initialBranch === scopeId;
  if (isDemo) return <StaffApp initial={null} branches={branches} initialBranch={initialBranch} initialWho={who} locked={locked} />;

  // เฉพาะพนักงานของกิจการตัวเอง (กฎแยกกิจการในฐานข้อมูลบังคับอีกชั้น)
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_members").select("data").order("created_at");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      // บอกรหัสจริง: ตารางยังไม่มี หรือ Supabase ยังจำโครงสร้างเก่า หรือเว็บต่อกับ Supabase คนละ project
      const host = (() => {
        try {
          return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
        } catch {
          return "";
        }
      })();
      return (
        <>
          <PageHeader title="พนักงาน" />
          <TeamSwitch active="staff" />
          <Alert tone="warn">
            <p className="font-semibold">Supabase หาตารางข้อมูลพนักงาน (staff_members) ไม่เจอ</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>ถ้ายังไม่ได้รัน ให้รันไฟล์ 0024_staff_members.sql ใน Supabase &gt; SQL Editor</li>
              <li>ถ้ารันแล้ว ให้รัน <code>notify pgrst, &apos;reload schema&apos;;</code> ใน SQL Editor (ให้ Supabase อ่านโครงสร้างใหม่) แล้วรีเฟรชหน้านี้</li>
              <li>ถ้ายังไม่หาย เว็บนี้อาจต่อกับ Supabase คนละ project กับที่รันไฟล์: เว็บนี้ต่ออยู่กับ {host || "(ไม่ได้ตั้งค่า)"}</li>
            </ol>
            <p className="mt-2 font-mono text-[11px] opacity-70">รหัส {error.code}</p>
          </Alert>
        </>
      );
    }
    throw loadError("โหลดข้อมูลพนักงาน", error);
  }
  return <StaffApp initial={(data ?? []).map((r) => withBranch(r.data as Employee, allBranches))} branches={branches} initialBranch={initialBranch} initialWho={who} locked={locked} />;
}
