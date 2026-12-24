"use client";

import clsx from "clsx";
import { Maximize2, Minimize2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * ตัวอย่างเอกสารในหน้าแก้ไข: วางบนกระดาษ A4 ขนาดจริงแล้วย่อทั้งแผ่นให้พอดีช่อง (หน้าตาตรงกับตอนพิมพ์ ไม่บีบข้อความ)
 * กด "ขยาย" = ขนาดจริง เลื่อนดูในกรอบได้ · ย่อด้วย transform เหมือนหน้าเอกสาร (iPhone ไม่ย่อตัวหนังสือตาม zoom)
 */
export function PaperPreview({ children, className }: { children: ReactNode; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [big, setBig] = useState(false);
  const [fit, setFit] = useState<{ z: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const paper = paperRef.current;
    if (!wrap || !paper) return;
    const measure = () => {
      // ช่องที่ซ่อนอยู่ (มือถืออยู่แท็บ "เลือกข้อ") กว้าง 0: รอวัดตอนแสดง
      if (!wrap.clientWidth || !paper.offsetWidth) return;
      const z = Math.min(1, wrap.clientWidth / paper.offsetWidth);
      setFit({ z, w: paper.offsetWidth, h: paper.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const z = big ? 1 : (fit?.z ?? 1);
  return (
    <div className="relative">
      <div ref={wrapRef} className={clsx("rounded-xl border border-line bg-white shadow-sm", big ? "overflow-auto" : "overflow-x-hidden overflow-y-auto", className)}>
        <div className="overflow-hidden" style={fit ? { width: fit.w * z, height: fit.h * z } : undefined}>
          <div
            ref={paperRef}
            className="w-[210mm] origin-top-left bg-white p-[14mm] text-[14.5px] leading-relaxed text-ink"
            style={{ transform: z < 1 ? `scale(${z})` : undefined }}
          >
            {children}
          </div>
        </div>
      </div>
      {fit && fit.z < 0.95 && (
        <button
          type="button"
          onClick={() => setBig((v) => !v)}
          className="btn btn-outline absolute right-3 bottom-3 min-h-10 shadow-md"
        >
          {big ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          {big ? "ย่อทั้งแผ่น" : "ขยายอ่าน"}
        </button>
      )}
    </div>
  );
}
