"use client";

import { Car, Package } from "lucide-react";
import { periodSuffix } from "@/lib/bookings";
import type { UnitType } from "@/lib/types";

/** ราคาและขนาดของแต่ละประเภทในสาขา (หน้าแก้ไขสาขา) · ชื่อช่อง: price_<code>, size_<code> */
export function BranchPriceFields({ unitTypes }: { unitTypes: UnitType[] }) {
  return (
    <div className="divide-y divide-line">
      {unitTypes.map((t) => {
        const Icon = t.kind === "parking" ? Car : Package;
        return (
          <div key={t.code} className="px-4 py-3.5 sm:px-5">
            <div className="mb-2 flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft">
                <Icon className="size-4" />
              </span>
              <span className="font-semibold">{t.name}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-xs text-muted">ราคา (บาท{periodSuffix(t.rate_period)})</span>
                <input
                  name={`price_${t.code}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  defaultValue={t.default_monthly_price}
                  className="input tabular"
                  aria-label={`ราคา${t.name}`}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-muted">ขนาด / รายละเอียด</span>
                <input
                  name={`size_${t.code}`}
                  maxLength={60}
                  defaultValue={t.size_label ?? ""}
                  placeholder="เช่น 1.5 × 1 ม."
                  className="input"
                  aria-label={`ขนาด${t.name}`}
                />
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );
}
