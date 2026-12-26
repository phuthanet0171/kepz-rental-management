"use client";

import clsx from "clsx";
import { Check, ChevronDown, Download } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/client";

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
