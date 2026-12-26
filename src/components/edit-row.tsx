"use client";

import clsx from "clsx";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

/**
 * บรรทัดเดียวต่อ 1 เรื่องในฟอร์ม: ไอคอน + ชื่อเรื่อง + ค่าที่ตั้งไว้ แตะแล้วช่องกรอกกางออก
 * ช่องข้างในอยู่ในฟอร์มตลอด (แค่ซ่อน) จึงส่งค่าไปด้วยเสมอ · กดบันทึกแล้วช่องข้างในยังไม่ครบ = กางให้เอง
 */
export function EditRow({
  icon: Icon,
  label,
  value,
  sub,
  need = false,
  open,
  onOpenChange,
  children,
  after,
  id,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** ยังไม่ได้เลือก (จำเป็น): พื้นเหลืองและปุ่ม "เลือก" */
  need?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  /** เนื้อหาใต้บรรทัดที่ไม่พับตาม เช่น ช่องแนบบัตรที่ยังขาด */
  after?: ReactNode;
  id?: string;
}) {
  const panel = useId();
  return (
    <div id={id} className="scroll-mt-20" onInvalidCapture={() => onOpenChange(true)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => onOpenChange(!open)}
        className={clsx("flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left sm:px-5", need && "bg-brand-soft")}
      >
        <span aria-hidden className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", need ? "bg-brand" : "bg-canvas")}>
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-muted">{label}</span>
          <span className="block leading-snug font-semibold break-words">{value}</span>
          {sub && <span className="block text-[13px] text-muted">{sub}</span>}
        </span>
        {need && !open ? (
          <span className="shrink-0 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white">เลือก</span>
        ) : (
          <ChevronDown className={clsx("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        )}
      </button>
      <div id={panel} hidden={!open} className="edit-row-panel space-y-4 px-4 pt-1.5 pb-4 sm:px-5">
        {children}
      </div>
      {after}
    </div>
  );
}
