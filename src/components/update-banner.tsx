"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

const MINE = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
const EVERY_MS = 5 * 60_000;

/**
 * แอปที่เปิดค้างไว้ (โดยเฉพาะที่เพิ่มไว้ที่หน้าจอหลักของมือถือ ซึ่งไม่มีปุ่มรีเฟรช) จะยังรันรุ่นเก่า
 * จนกว่าจะโหลดใหม่ทั้งหน้า: เช็กรุ่นล่าสุดตอนกลับมาเปิดแอปและทุก 5 นาที ถ้าไม่ตรงให้แตะเพื่ออัปเดต
 * (ไม่โหลดใหม่เอง เพราะอาจกำลังกรอกฟอร์มอยู่)
 */
export function UpdateBanner() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    if (MINE === "dev") return;
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: string };
        if (alive && version && version !== "dev" && version !== MINE) setStale(true);
      } catch {
        /* ออฟไลน์อยู่ ไว้เช็กรอบหน้า */
      }
    };
    void check();
    const t = setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (!stale) return null;
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="no-print fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-left text-sm text-white shadow-xl"
      style={{ marginTop: "env(safe-area-inset-top)" }}
    >
      <RefreshCw className="size-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <b className="block">มีเว็บรุ่นใหม่</b>
        <span className="text-white/70">แตะเพื่ออัปเดต (บันทึกงานที่กรอกค้างไว้ก่อน)</span>
      </span>
    </button>
  );
}
