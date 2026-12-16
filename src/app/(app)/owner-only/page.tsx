import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "เฉพาะเจ้าของกิจการ" };

/** พนักงานเปิดหน้าที่เจ้าของเท่านั้นเข้าได้ (การเงิน รายงาน ตั้งค่า พนักงาน สาขา): บอกตรงๆ แทนหน้า "ไม่พบ" */
export default function OwnerOnlyPage() {
  return (
    <Card className="mx-auto mt-6 max-w-lg">
      <EmptyState
        icon={<LockKeyhole className="size-6" />}
        title="หน้านี้เฉพาะเจ้าของกิจการ"
        description="บัญชีพนักงานเปิดหน้านี้ไม่ได้ ถ้าต้องใช้ ขอให้เจ้าของกิจการทำให้ หรือเปลี่ยนสิทธิ์บัญชีที่เมนู พนักงาน → บัญชีเข้าระบบ"
        action={
          <Link href="/" className="btn btn-primary">
            กลับหน้าภาพรวม
          </Link>
        }
      />
    </Card>
  );
}
