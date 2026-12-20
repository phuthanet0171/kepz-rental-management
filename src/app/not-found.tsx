import Link from "next/link";
import type { Metadata } from "next";
import { FileQuestion, Home } from "lucide-react";
import { Logo } from "@/components/shell/logo";

export const metadata: Metadata = { title: "ไม่พบหน้านี้" };

/**
 * หน้า "ไม่พบ" นอกเมนูหลัก: ที่อยู่ที่ไม่มีในระบบ และหน้าพิมพ์ (print/*) ของรายการที่ถูกลบ
 * ไม่มีแถบเมนู จึงมีโลโก้กับปุ่มกลับหน้าแรก (ยังไม่เข้าสู่ระบบ หน้าแรกจะพาไปหน้าเข้าสู่ระบบเอง)
 */
export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md text-center">
        <Logo className="text-2xl" />
        <section className="card mt-6 px-6 py-10">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-ink">
            <FileQuestion className="size-6" />
          </div>
          <h1 className="text-lg font-semibold">ไม่พบหน้านี้</h1>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">
            ลิงก์อาจพิมพ์ผิด ไม่ครบ หรือรายการนี้ถูกลบไปแล้ว
          </p>
          <Link href="/" className="btn btn-primary mt-5">
            <Home className="size-4" /> กลับหน้าแรก
          </Link>
        </section>
      </div>
    </div>
  );
}
