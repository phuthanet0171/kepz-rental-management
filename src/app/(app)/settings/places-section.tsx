import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import type { Branch } from "@/lib/types";
import { RentalTypesButton, type RentalTypeRow } from "../bookings/rental-types";
import { Panel } from "./settings-ui";

/** สาขาและแบบเช่า: รายชื่อสาขา + แต่ละประเภทให้เช่ารายเดือนหรือรายวัน · daily = มีของเช่ารายวัน */
export function PlacesSection({ branches, types, daily }: { branches: Branch[]; types: RentalTypeRow[]; daily: boolean }) {
  return (
    <div className="space-y-3">
      <Panel title="สาขา">
        <ul className="-mx-2 divide-y divide-line">
          {branches.map((b) => (
            <li key={b.id}>
              <Link
                href={`/branches/${b.id}`}
                className="group flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-canvas active:bg-canvas"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-medium">{b.name}</span>
                    {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
                  </span>
                  {b.address && <span className="block truncate text-[13px] text-muted">{b.address}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/branches/new" className="btn btn-outline mt-2 w-full">
          <Plus className="size-4" /> เพิ่มสาขา
        </Link>
      </Panel>

      {types.length > 0 && (
        <div id="rental-period" className="scroll-mt-20">
          <Panel title="ให้เช่าแบบไหน" note="รายเดือนทำสัญญาและออกบิล · รายวันจองและรับคืน">
            <ul className="divide-y divide-line">
              {types.map((t) => (
                <li key={t.code} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-[15px]">
                  <span className="min-w-0 truncate">{t.name}</span>
                  <span className="shrink-0 text-sm font-semibold">{t.rate_period === "day" ? "รายวัน" : "รายเดือน"}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <RentalTypesButton variant="period" types={types} triggerClassName="btn btn-outline flex-1" />
              {daily && <RentalTypesButton variant="fees" types={types} triggerClassName="btn btn-outline flex-1" />}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
