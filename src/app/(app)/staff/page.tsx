import type { Metadata } from "next";
import { Alert, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { loadError } from "@/lib/app-errors";
import { isDemo } from "@/lib/demo/mode";
import type { Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import { StaffApp } from "./staff-app";

export const metadata: Metadata = { title: "พนักงาน" };

/** ข้อมูลพนักงาน: มีรูปบัตรประชาชน ที่อยู่ เงินเดือน จึงเปิดได้เฉพาะเจ้าของ */
export default async function StaffPage() {
  await requireOwner();
  if (isDemo) return <StaffApp initial={null} />;

  // เฉพาะพนักงานของกิจการตัวเอง (กฎแยกกิจการในฐานข้อมูลบังคับอีกชั้น)
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_members").select("data").order("created_at");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return (
        <>
          <PageHeader title="พนักงาน" />
          <Alert tone="warn">ฐานข้อมูลยังไม่รองรับการเก็บข้อมูลพนักงาน กรุณารันไฟล์ 0024_staff_members.sql ใน Supabase &gt; SQL Editor แล้วรีเฟรชหน้านี้</Alert>
        </>
      );
    }
    throw loadError("โหลดข้อมูลพนักงาน", error);
  }
  return <StaffApp initial={(data ?? []).map((r) => r.data as Employee)} />;
}
