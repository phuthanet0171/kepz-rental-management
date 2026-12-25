"use client";

import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** เลือกห้อง/ของในสาขาที่เลือก (ว่าง = ทั้งสาขา) · เลือกแล้วเปลี่ยนหน้าทันที */
export function UnitFilter({
  value,
  options,
  links,
  allLabel,
  label,
}: {
  value: string;
  options: { id: string; label: string }[];
  /** ลิงก์ของแต่ละตัวเลือก (คีย์ "" = ทั้งสาขา) */
  links: Record<string, string>;
  allLabel: string;
  label: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={clsx("relative block min-w-0 flex-1 md:min-w-64 md:flex-none", pending && "opacity-60")}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => start(() => router.push(links[e.target.value] ?? links[""]))}
        className="h-11 w-full appearance-none rounded-xl border border-line bg-surface pr-9 pl-3.5 text-sm font-medium outline-none focus:border-ink focus:ring-2 focus:ring-brand/60"
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
    </label>
  );
}
