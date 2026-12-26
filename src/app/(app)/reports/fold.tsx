"use client";

import clsx from "clsx";
import { Check, ChevronDown, Download } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/client";

/** เรื่องละบรรทัด: ชื่อ + ตัวเลขสำคัญ แตะแล้วรายละเอียดกางออก · ตอนพิมพ์กางครบทุกบรรทัด */
export function FoldRow({ icon, title, sub, bad, value, children }: { icon: ReactNode; title: string; sub?: ReactNode; /** ข้อความรองเป็นสีแดง (เกินกำหนด) */ bad?: boolean; value: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen(!open)}
          className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left font-normal sm:px-5"
        >
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas [&>svg]:size-5">
            {icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-semibold">{title}</span>
            {sub && <span className={clsx("tabular block text-[13px]", bad ? "font-medium text-bad" : "text-muted")}>{sub}</span>}
          </span>
          <span className="tabular shrink-0 font-bold whitespace-nowrap">{value}</span>
          <ChevronDown className={clsx("no-print size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      <div id={panel} className={clsx("edit-row-panel px-4 pb-4 sm:px-5", !open && "hidden print:block")}>
        {children}
      </div>
    </section>
  );
}

/** รายการยาว: แสดงส่วนแรกก่อน กดแล้วเห็นครบ */
export function ShowMore({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={clsx("border-t border-line", !open && "hidden print:block")}>{children}</div>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="no-print min-h-12 w-full border-t border-line text-left text-sm font-semibold">
          {label}
        </button>
      )}
    </>
  );
}

export type ReportDoc = { title: string; pdf: string; csv: string };

/** ปุ่ม "ดาวน์โหลด" บนหัวหน้า: เอกสารทุกแบบในหน้าต่างเดียว  */
export function DownloadButton({ docs, description }: { docs: ReportDoc[]; description: string }) {
  return (
    <Sheet
      title="ดาวน์โหลด"
      description={description}
      triggerClassName="btn btn-outline no-print max-sm:px-3"
      trigger={
        <>
          {/* มือถือ: ชื่อหน้ายาว เหลือแค่คำ · จอเล็กกว่า 390px เหลือแค่ไอคอน ปุ่มจึงไม่ตกไปอีกแถว */}
          <Download className="size-4 min-[390px]:max-sm:hidden" aria-hidden /> <span className="max-[389px]:sr-only">ดาวน์โหลด</span>
        </>
      }
    >
      {(close) => (
        <ul className="-my-2 divide-y divide-line">
          {docs.map((d) => (
            <li key={d.title} className="flex items-center gap-2 py-2.5">
              <span className="min-w-0 flex-1 font-semibold">{d.title}</span>
              <Link href={d.pdf} prefetch={false} onClick={close} aria-label={`${d.title} PDF`} className="btn btn-outline min-h-10 px-3.5 text-sm">
                PDF
              </Link>
              {/* ไฟล์ดาวน์โหลด ไม่ใช่หน้าเว็บ */}
              <a href={d.csv} aria-label={`${d.title} Excel`} className="btn btn-outline min-h-10 px-3.5 text-sm">
                Excel
              </a>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** เลือกปีที่ดู */
export function YearButton({ year, years }: { year: number; years: { year: number; href: string }[] }) {
  return (
    <Sheet
      title="เลือกปี"
      triggerClassName="btn btn-outline no-print max-sm:gap-1 max-sm:px-3"
      trigger={
        <>
          <span className="max-sm:sr-only">ปี </span>
          {year + 543} <ChevronDown className="size-4" aria-hidden />
        </>
      }
    >
      {(close) => (
        <ul className="-my-2 divide-y divide-line">
          {years.map((y) => (
            <li key={y.year}>
              <Link href={y.href} onClick={close} aria-current={y.year === year ? "true" : undefined} className="flex min-h-13 items-center justify-between font-semibold">
                ปี {y.year + 543} {y.year === year && <Check className="size-5" aria-hidden />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
