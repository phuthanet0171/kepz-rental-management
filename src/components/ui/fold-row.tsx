"use client";

import clsx from "clsx";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

type RowText = { icon: ReactNode; title: string; sub?: ReactNode; /** ข้อความรองเป็นสีแดง (เกินกำหนด) */ bad?: boolean; value?: ReactNode };

const ROW = "flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left font-normal sm:px-5";

function RowBody({ icon, title, sub, bad, value }: RowText) {
  return (
    <>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas [&>svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-snug font-semibold">{title}</span>
        {sub && <span className={clsx("tabular block text-[13px]", bad ? "font-medium text-bad" : "text-muted")}>{sub}</span>}
      </span>
      {value && <span className="tabular shrink-0 font-bold whitespace-nowrap">{value}</span>}
    </>
  );
}

/** เรื่องละบรรทัด: ชื่อ + ตัวเลขสำคัญ แตะแล้วรายละเอียดกางออก · ตอนพิมพ์กางครบทุกบรรทัด */
export function FoldRow({ children, ...text }: RowText & { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <section>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} className={ROW}>
          <RowBody {...text} />
          <ChevronDown className={clsx("no-print size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      <div id={panel} className={clsx("edit-row-panel px-4 pb-4 sm:px-5", !open && "hidden print:block")}>
        {children}
      </div>
    </section>
  );
}

/** บรรทัดหน้าตาเดียวกัน แต่แตะแล้วไปอีกหน้า */
export function OpenRow({ onOpen, ...text }: RowText & { onOpen: () => void }) {
  return (
    <section>
      <h2>
        <button type="button" onClick={onOpen} className={ROW}>
          <RowBody {...text} />
          <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      </h2>
    </section>
  );
}
