import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";
import { Card } from "@/components/ui";

/**
 * หน้า "ไม่พบ" ในเมนูหลัก (มีแถบเมนูครบ): เปิดสัญญา/บิล/ผู้เช่า/ห้องที่ถูกลบไปแล้ว
 * หรือลิงก์เก่าที่บันทึกไว้ · ไม่ใช้ client component (Next ส่งไฟล์นี้ไปกับทุกหน้าในกลุ่ม)
 */
export default function AppNotFound() {
  return (
    <Card className="mx-auto max-w-lg">
      <div className="flex flex-col items-center px-6 py-10 text-center">
        <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-ink">
          <FileQuestion className="size-6" />
        </div>
        <h1 className="text-lg font-semibold">ไม่พบรายการนี้</h1>
        <p className="mt-1.5 max-w-sm text-sm text-muted">
          อาจถูกลบไปแล้ว อยู่ในสาขาที่คุณไม่มีสิทธิ์ดู หรือลิงก์ไม่ครบ
        </p>
        <div className="mt-4 w-full max-w-sm rounded-xl bg-canvas px-4 py-3 text-left text-sm">
          <span className="block text-xs font-semibold text-muted">ทำอย่างไรต่อ</span>
          กดปุ่มค้นหา แล้วพิมพ์ชื่อผู้เช่า เบอร์โทร รหัสห้อง หรือเลขบิล
        </div>
        <Link href="/" className="btn btn-primary mt-5">
          <Home className="size-4" /> กลับหน้าภาพรวม
        </Link>
      </div>
    </Card>
  );
}
