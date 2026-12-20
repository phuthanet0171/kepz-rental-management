import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { BrandLoader } from "@/components/brand-loader";

// ลิงก์บิลของผู้เช่า: ไม่ให้เครื่องมือค้นหาเก็บ และไม่ส่งที่อยู่ลิงก์ไปเว็บอื่น
export const metadata: Metadata = {
  title: "บิลค่าเช่า",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PayLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="kepz-delayed grid min-h-dvh place-items-center bg-canvas">
          <BrandLoader size="lg" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
