import { RentalTypesButton, type RentalTypeRow } from "../bookings/rental-types";
import { Panel } from "./settings-ui";

/** แบบเช่า: แต่ละประเภทให้เช่ารายเดือนหรือรายวัน · daily = มีของเช่ารายวัน */
export function PlacesSection({ types, daily }: { types: RentalTypeRow[]; daily: boolean }) {
  if (types.length === 0) return null;
  return (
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
  );
}
