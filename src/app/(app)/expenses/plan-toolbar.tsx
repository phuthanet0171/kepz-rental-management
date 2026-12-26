"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** แถวปุ่มบนหน้ารายจ่าย: ปุ่ม "รายจ่ายประจำ" อยู่ข้าง "เพิ่มรายจ่าย" กดแล้วรายการกางตรงใต้ปุ่ม (เดิมอยู่ล่างสุด หาไม่เจอ) */
export function PlanToolbar({ count, filter, add, children }: { count: number; filter?: ReactNode; add: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mb-3.5 lg:mb-4.5">
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        {filter && <div className="flex w-full min-w-0 md:w-auto">{filter}</div>}
        <div className="grid flex-1 grid-cols-2 gap-2 *:px-2 *:whitespace-nowrap md:flex md:justify-end md:*:px-4.5">
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="btn btn-outline">
            รายจ่ายประจำ{count > 0 && <span className="tabular font-normal">{count}</span>}
            <ChevronDown className={open ? "size-4 rotate-180 transition-transform" : "size-4 transition-transform"} />
          </button>
          {add}
        </div>
      </div>
      <div id={id} hidden={!open} className="mt-2.5">
        {children}
      </div>
    </div>
  );
}
