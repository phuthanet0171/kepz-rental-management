import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui";
import { flowOf, kindOf } from "@/lib/categories";
import { getDailyToday } from "@/lib/daily-fees";
import type { TypeCategory } from "@/lib/data";
import type { UnitStatus, UnitView } from "@/lib/types";
import { doorSpan, pickDoors, statusToday } from "@/lib/unit-doors";
import { loadToday } from "../../booking-overview";

const LOOK: Record<UnitStatus, { cls: string; word: string }> = {
  occupied: { cls: "is-taken", word: "มีผู้เช่า" },
  available: { cls: "is-free", word: "ว่าง" },
  maintenance: { cls: "is-shut", word: "ปิดปรับปรุง" },
  inactive: { cls: "is-shut", word: "ปิดใช้งาน" },
};

/**
 * ที่ให้เช่าทุกแห่งของสาขาเป็นประตู: เหลือง = มีผู้เช่า · เส้นประ = ว่าง · แตะเพื่อเปิดดูห้องนั้น
 * สาขาที่มีรายเดือน = แสดงเฉพาะรายเดือน (ตัวเลขตรงกับหน้าภาพรวมและหน้าสาขา) · มีแต่รายวัน = สถานะของวันนี้
 */
export async function BranchDoors({ branchId, units, types }: { branchId: string; units: UnitView[]; types: TypeCategory[] }) {
  const typeOf = new Map(types.map((t) => [t.code, t]));
  const flow = (code: string) => {
    const t = typeOf.get(code);
    return t ? flowOf({ category: t.category, rate_period: t.rate_period }) : "month";
  };
  const months = units.filter((u) => flow(u.unit_type_code) === "month");
  const monthly = months.length > 0;
  const list = monthly ? months : units;

  const busy = new Set<string>();
  if (!monthly && list.length) {
    const [day, fees] = await Promise.all([
      list.some((u) => flow(u.unit_type_code) === "booking") ? loadToday(branchId).catch(() => null) : null,
      list.some((u) => flow(u.unit_type_code) === "daily") ? getDailyToday(branchId) : null,
    ]);
    for (const b of day?.out ?? []) busy.add(b.unit_id);
    for (const f of fees?.rows ?? []) busy.add(f.unit_id);
  }

  const doors = list.map((u) => ({
    id: u.id,
    code: u.code,
    sort: u.type_sort,
    status: statusToday(u.status, monthly, busy.has(u.id)),
    who: monthly ? u.tenant_name : null,
    place: kindOf(typeOf.get(u.unit_type_code)?.category) === "place",
  }));
  const { shown, more } = pickDoors(doors);
  const n = (s: UnitStatus) => doors.filter((d) => d.status === s).length;
  const shut = n("maintenance");

  return (
    <section className="branch-doors card p-4 sm:p-5" aria-label="ที่ให้เช่า">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">
          {doors.length === 0 ? "ที่ให้เช่า" : monthly ? "ให้เช่ารายเดือน" : "ให้เช่ารายวัน"} {doors.length > 0 && <span className="tabular">{doors.length}</span>}
        </h2>
        {doors.length > 0 && (
          <Link href="/units" className="-my-2 inline-flex min-h-10 shrink-0 items-center rounded-full bg-canvas px-3.5 text-[13px] font-semibold hover:bg-line">
            ดูทั้งหมด
          </Link>
        )}
      </div>
      {doors.length === 0 ? (
        <EmptyState
          scene="vacant"
          title="สาขานี้ยังไม่มีที่ให้เช่า"
          action={
            <Link href={`/units/add?branch=${branchId}`} className="btn btn-brand">
              <Plus className="size-4" /> เพิ่มสิ่งที่ให้เช่า
            </Link>
          }
        />
      ) : (
        <>
          <ul className="unit-doors">
            {shown.map((d) => {
              const look = LOOK[d.status];
              const word = monthly ? look.word : d.status === "occupied" ? "มีคนเช่าวันนี้" : look.word;
              return (
                <li key={d.id} style={{ gridColumn: `span ${doorSpan(d.code)}` }}>
                  <Link
                    href={`/units/${d.id}`}
                    prefetch={false}
                    title={`${d.code} · ${d.who ?? word}`}
                    aria-label={`${d.code} ${word}`}
                    className={clsx("unit-door", look.cls, d.place && "is-door")}
                  >
                    <span className="truncate">{d.code}</span>
                  </Link>
                </li>
              );
            })}
            {more > 0 && (
              <li>
                <Link href="/units" className="unit-door is-more" aria-label={`ดูอีก ${more} แห่ง`}>
                  +{more}
                </Link>
              </li>
            )}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
            <Key cls="is-taken" text={`${monthly ? "มีผู้เช่า" : "มีคนเช่าวันนี้"} ${n("occupied")}`} />
            <Key cls="is-free" text={`ว่าง ${n("available")}`} />
            {shut > 0 && <Key cls="is-shut" text={`ปิดปรับปรุง ${shut}`} />}
          </ul>
        </>
      )}
    </section>
  );
}

function Key({ cls, text }: { cls: string; text: string }) {
  return (
    <li className="tabular inline-flex items-center gap-1.5">
      <span aria-hidden className={clsx("unit-door-key", cls)} />
      {text}
    </li>
  );
}
