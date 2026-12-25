"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { goBackTo } from "@/components/shell/go-back";
import { onTrail, readTrail } from "@/components/shell/nav-trail";
import { backTarget, pathOf } from "@/lib/nav-trail";

/**
 * ลิงก์ย้อนกลับบนหัวหน้า: กลับไปหน้าที่เพิ่งมา (แท็บ คำค้น และตำแหน่งที่เลื่อนไว้เหมือนเดิม)
 * เปิดหน้านี้ตรงๆ จากลิงก์/แจ้งเตือน ไม่มีหน้าก่อนหน้า = ไปที่ href ตามปกติ
 * round = ปุ่มกลมมีแต่ลูกศร (หัวแถวเดียวบนมือถือ)
 */
export function BackLink({ href, label, round = false }: { href: string; label: string; round?: boolean }) {
  const router = useRouter();
  const previous = useSyncExternalStore(
    onTrail,
    () => backTarget(readTrail(), href)?.url ?? "",
    () => "",
  );

  const text = previous && pathOf(previous) !== pathOf(href) ? "ย้อนกลับ" : label;

  return (
    <Link
      href={previous || href}
      onNavigate={(e) => {
        const target = backTarget(readTrail(), href);
        if (!target) return;
        e.preventDefault();
        goBackTo(router, target);
      }}
      // พื้นที่กดสูง 44px ตามขนาดนิ้ว (ตัวอักษรเท่าเดิม)
      aria-label={round ? text : undefined}
      className={
        round
          ? "grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface active:bg-canvas"
          : "-mt-2.5 -ml-2 mb-0 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm text-muted hover:text-ink active:bg-line/50"
      }
    >
      <ChevronLeft className={round ? "size-5" : "size-4"} />
      {!round && text}
    </Link>
  );
}
