"use client";

import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

const TRIGGER = 72; // ดึงลงเกินเท่านี้ (px) แล้วปล่อย = โหลดใหม่

/**
 * ดึงลงเพื่อโหลดข้อมูลใหม่ (บนสุดของหน้า) · เปิดเฉพาะตอนติดตั้งเป็นแอปบนหน้าจอ (PWA standalone)
 * เพราะแบบนั้นไม่มีดึงลงของเบราว์เซอร์ให้ · ในเบราว์เซอร์ปกติใช้ของเบราว์เซอร์เอง (ไม่ซ้อนกัน)
 * โหลดใหม่แบบ router.refresh(): ดึงข้อมูลล่าสุดโดยไม่ล้างสิ่งที่กรอกค้างไว้ในหน้า
 * ทดสอบในเบราว์เซอร์ได้ด้วย sessionStorage.setItem("kepz-ptr", "1")
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [pending, startTransition] = useTransition();
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    let on = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    try {
      on ||= sessionStorage.getItem("kepz-ptr") === "1";
    } catch {}
    if (!on) return;
    const set = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };
    const down = (e: TouchEvent) => {
      // เริ่มดึงได้เฉพาะตอนอยู่บนสุด และไม่มีหน้าต่าง/เมนูเปิดอยู่
      if (window.scrollY > 0 || document.querySelector("dialog[open]") || e.touches.length > 1) return;
      startY.current = e.touches[0].clientY;
    };
    const move = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0 || window.scrollY > 0) return set(0);
      set(Math.min(120, dy * 0.5)); // หน่วงให้รู้สึกเหมือนยางยืด
    };
    const up = () => {
      if (startY.current === null) return;
      startY.current = null;
      if (pullRef.current >= TRIGGER) {
        navigator.vibrate?.(10);
        startTransition(() => router.refresh());
      }
      set(0);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, [router]);

  const show = pending ? TRIGGER : pull;
  if (!show) return null;
  const ready = pull >= TRIGGER;
  return (
    <div
      className="no-print pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center"
      style={{ transform: `translateY(calc(env(safe-area-inset-top) + ${show - 8}px))` }}
      role="status"
      aria-label={pending ? "กำลังโหลดข้อมูลใหม่" : ready ? "ปล่อยเพื่อโหลดใหม่" : "ดึงลงเพื่อโหลดใหม่"}
    >
      <span className={clsx("grid size-10 place-items-center rounded-full shadow-lg transition-colors", ready || pending ? "bg-brand text-ink" : "bg-surface text-muted")}>
        <RefreshCw className={clsx("size-5", pending && "animate-spin")} style={pending ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
      </span>
    </div>
  );
}
