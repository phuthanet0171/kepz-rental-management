"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { hereUrl, onTrail, readTrail } from "@/components/shell/nav-trail";
import { backTarget, pathOf } from "@/lib/nav-trail";

/**
 * ลิงก์ย้อนกลับบนหัวหน้า: กลับไปหน้าที่เพิ่งมา (แท็บ คำค้น และตำแหน่งที่เลื่อนไว้เหมือนเดิม)
 * เปิดหน้านี้ตรงๆ จากลิงก์/แจ้งเตือน ไม่มีหน้าก่อนหน้า = ไปที่ href ตามปกติ
 */
export function BackLink({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const previous = useSyncExternalStore(
    onTrail,
    () => backTarget(readTrail(), href)?.url ?? "",
    () => "",
  );

  return (
    <Link
      href={previous || href}
      onNavigate={(e) => {
        const target = backTarget(readTrail(), href);
        if (!target) return;
        e.preventDefault();
        // ย้อนในประวัติจริง ไม่ใช่เปิดหน้าใหม่ทับ: ตำแหน่งที่เลื่อนไว้ยังอยู่ และปุ่มย้อนของเครื่องไม่วนไปมา
        let moved = false;
        const landed = () => {
          moved = true;
          if (hereUrl() !== target.url) router.replace(target.url);
        };
        window.addEventListener("popstate", landed, { once: true });
        window.history.go(target.delta);
        setTimeout(() => {
          window.removeEventListener("popstate", landed);
          if (!moved) router.push(target.url);
        }, 600);
      }}
      // พื้นที่กดสูง 44px ตามขนาดนิ้ว (ตัวอักษรเท่าเดิม)
      className="-mt-2.5 -ml-2 mb-0 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm text-muted hover:text-ink active:bg-line/50"
    >
      <ChevronLeft className="size-4" />
      {previous && pathOf(previous) !== pathOf(href) ? "ย้อนกลับ" : label}
    </Link>
  );
}
