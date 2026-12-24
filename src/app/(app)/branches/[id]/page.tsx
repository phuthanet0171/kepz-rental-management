import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { BranchHome } from "./branch-home";

export const metadata: Metadata = { title: "จัดการสาขา" };

/** หน้าจัดการสาขา (จากหน้ารายชื่อสาขา) · เนื้อหาเดียวกับหน้าแรกเมื่อเลือกสาขาไว้ด้านบน */
/** สร้างสาขาแล้วแต่บางส่วนบันทึกไม่สำเร็จ (จาก createBranch) */
const WARN: Record<string, string> = {
  price: "สร้างสาขาแล้ว แต่ราคาเฉพาะสาขานี้บันทึกไม่สำเร็จ · กด “แก้ไข” แล้วตรวจราคาอีกครั้ง",
  units: "สร้างสาขาแล้ว แต่ชิ้นที่ตั้งชื่อเองเพิ่มไม่สำเร็จ · กด “เพิ่มสิ่งที่ให้เช่า” เพื่อเพิ่มอีกครั้ง",
};

export default async function BranchPage({ params, searchParams }: PageProps<"/branches/[id]">) {
  await requireOwner();
  const { id } = await params;
  const { warn } = await searchParams;
  const text = typeof warn === "string" ? WARN[warn] : undefined;
  return (
    <>
      {text && (
        <Alert tone="warn" className="mb-4">
          {text}
        </Alert>
      )}
      <BranchHome id={id} />
    </>
  );
}
