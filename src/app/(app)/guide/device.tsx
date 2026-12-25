"use client";

import clsx from "clsx";
import { Monitor, Smartphone } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";

type Device = "phone" | "pc";
const WIDE = "(min-width: 1024px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/**
 * ปุ่มสลับ มือถือ / คอม ของหน้าวิธีใช้งาน · เปิดมาตรงกับจอที่ใช้อยู่ (ก่อนโหลดเสร็จใช้ CSS เลือกให้ ไม่กระพริบ)
 * children มีข้อความทั้ง 2 ชุด (.on-phone / .on-pc) ดู guide.css
 */
export function GuideDevice({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState<Device | null>(null);
  const screen = useSyncExternalStore<Device | null>(subscribe, () => (window.matchMedia(WIDE).matches ? "pc" : "phone"), () => null);
  const device = picked ?? screen;
  return (
    <div className="guide" data-device={device ?? "auto"}>
      <div role="group" aria-label="ดูวิธีใช้สำหรับ" className="mb-4 grid grid-cols-2 rounded-2xl bg-line/60 p-1 sm:max-w-sm">
        {(
          [
            ["phone", "มือถือ", Smartphone],
            ["pc", "คอมพิวเตอร์", Monitor],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={device === key}
            onClick={() => setPicked(key)}
            className={clsx(
              "flex min-h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition",
              device === key ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:text-ink",
            )}
          >
            <Icon className="size-[18px]" /> {label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
