import clsx from "clsx";
import Link from "next/link";
import type { UnitView } from "@/lib/types";
import { ExpLegend, ExpTag } from "./exp-tag";
import { OverdueBadge, PendingBadge } from "./floor-plan/viewer";

export function unitTileState(u: Pick<UnitView, "status" | "is_expiring">) {
  if (u.status === "occupied" && u.is_expiring) return "expiring" as const;
  return u.status;
}

const tileClass = {
  available: "border-ok bg-ok-soft text-ink hover:brightness-95",
  occupied: "tile-taken border-ok bg-ok-soft text-ink hover:brightness-95",
  overdue: "border-bad bg-bad text-white hover:brightness-95",
  expiring: "border-brand-strong bg-brand text-ink hover:bg-brand-strong",
  maintenance: "border-muted/40 bg-line text-muted",
  inactive: "border-dashed border-line bg-surface text-muted/70",
};

const subLabel = {
  available: "ว่าง",
  occupied: "",
  expiring: "ใกล้หมดสัญญา",
  overdue: "ค้างชำระเกินกำหนด",
  maintenance: "ปิดปรับปรุง",
  inactive: "ปิดใช้งาน",
};

/**
 * ของเช่ารายวัน: สีเดียวกับปฏิทินว่างในหน้าเช่ารายวัน
 * ว่าง = เขียว · จองไว้ (ถึงวันรับแล้ว) = ฟ้า · อยู่กับผู้เช่า = ดำ · คืนช้า = แดง
 */
const dailyClass = {
  reserved: "border-info bg-info-soft text-ink hover:brightness-95",
  out: "border-ink bg-ink text-white hover:brightness-110",
};

export function UnitTile({
  unit,
  overdue,
  pending,
  daily,
  reservedBy,
}: {
  unit: UnitView;
  overdue?: boolean;
  pending?: boolean;
  daily?: boolean;
  /** ชื่อผู้จอง ถ้าของชิ้นนี้ถึงวันส่งแล้วแต่ยังไม่ได้ส่ง */
  reservedBy?: string;
}) {
  const base = unitTileState(unit);
  const state = overdue && unit.status === "occupied" ? "overdue" : base;
  const dailyState = !daily || state === "overdue" ? null : unit.status === "occupied" ? "out" : reservedBy && unit.status === "available" ? "reserved" : null;
  return (
    <Link
      href={`/units/${unit.id}`}
      className={clsx(
        "relative flex min-h-[4.25rem] flex-col justify-between rounded-xl border-2 px-2.5 py-2 transition active:scale-[0.97]",
        dailyState ? dailyClass[dailyState] : tileClass[state],
      )}
      title={`${unit.tenant_name ?? reservedBy ?? subLabel[state]}${state === "overdue" ? (daily ? " · คืนช้า" : " · ค้างชำระเกินกำหนด") : dailyState === "reserved" ? " · จองไว้ รอส่งของ" : pending ? " · วันวางบิล" : ""}`}
    >
      {state === "overdue" && <OverdueBadge size={20} className="absolute -top-2 -right-2" />}
      {state !== "overdue" && pending && unit.status === "occupied" && (
        <PendingBadge size={20} className="absolute -top-2 -right-2" />
      )}
      <span className="text-sm leading-snug font-bold">{unit.code}</span>
      <span className={clsx("truncate text-[11px] leading-snug", state === "available" && !dailyState && "text-ok")}>
        {dailyState === "reserved"
          ? `จอง · ${reservedBy}`
          : state === "occupied" || state === "expiring" || state === "overdue"
            ? (unit.tenant_name ?? "")
            : subLabel[state]}
      </span>
      {/* Exp = วันสิ้นสุดสัญญาที่ใช้งานอยู่ */}
      {unit.status === "occupied" && unit.contract_end_date && (
        <ExpTag end={unit.contract_end_date} expiring={unit.is_expiring} className="mt-0.5 self-start text-[10.5px]" />
      )}
    </Link>
  );
}

export function UnitGrid({
  units,
  overdue,
  pending,
  daily,
  reserved,
}: {
  units: UnitView[];
  overdue?: Set<string>;
  pending?: Set<string>;
  /** id ของชิ้นที่เช่ารายวัน (ใช้สีแบบปฏิทินจอง) */
  daily?: Set<string>;
  /** id → ชื่อผู้จอง: จองไว้และถึงวันส่งแล้ว */
  reserved?: Map<string, string>;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
      {units.map((u) => (
        <UnitTile
          key={u.id}
          unit={u}
          overdue={overdue?.has(u.id)}
          pending={pending?.has(u.id)}
          daily={daily?.has(u.id)}
          reservedBy={reserved?.get(u.id)}
        />
      ))}
    </div>
  );
}

/**
 * items = ร้านเช่าของรายวัน: สถานะมาจากการจอง (อยู่กับผู้เช่า / คืนช้า) ไม่มีสัญญาและบิล
 * fees = สถานที่รายวัน (แผงตลาด): สถานะ = เก็บค่าเช่าวันนี้แล้วหรือยัง
 */
export function UnitLegend({
  withOverdue = false,
  items: itemMode = false,
  fees = false,
}: {
  withOverdue?: boolean;
  items?: boolean;
  fees?: boolean;
}) {
  if (fees) {
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {[
          { cls: "border-ok bg-ok-soft", label: "ว่างวันนี้" },
          { cls: "tile-taken border-ok bg-ok-soft", label: "เก็บค่าเช่าวันนี้แล้ว" },
          { cls: "border-muted/40 bg-line", label: "ปิดปรับปรุง" },
        ].map((i) => (
          <span key={i.label} className="inline-flex items-center gap-1.5">
            <span className={clsx("size-3 rounded border-2", i.cls)} />
            {i.label}
          </span>
        ))}
      </div>
    );
  }
  if (itemMode) {
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {[
          { cls: "border-ok bg-ok-soft", label: "ว่าง" },
          { cls: "border-info bg-info-soft", label: "จองไว้ รอส่งของ" },
          { cls: "border-ink bg-ink", label: "อยู่กับผู้เช่า" },
          { cls: "border-muted/40 bg-line", label: "ปิดปรับปรุง" },
        ].map((i) => (
          <span key={i.label} className="inline-flex items-center gap-1.5">
            <span className={clsx("size-3 rounded border-2", i.cls)} />
            {i.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="flex size-3.5 items-center justify-center rounded bg-bad text-[10px] leading-none font-black text-white">!</span>
          คืนช้า
        </span>
      </div>
    );
  }
  const items = [
    { cls: "border-ok bg-ok-soft", label: "ว่าง" },
    { cls: "tile-taken border-ok bg-ok-soft", label: "มีผู้เช่า" },
    { cls: "border-brand-strong bg-brand", label: "ใกล้หมดสัญญา" },
    { cls: "border-muted/40 bg-line", label: "ปิดปรับปรุง" },
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className={clsx("size-3 rounded border-2", i.cls)} />
          {i.label}
        </span>
      ))}
      {withOverdue && (
        <span className="inline-flex items-center gap-1.5">
          <PendingBadge size={14} /> วันวางบิล
        </span>
      )}
      {withOverdue && (
        <span className="inline-flex items-center gap-1.5">
          <span className="flex size-3.5 items-center justify-center rounded bg-bad text-[10px] leading-none font-black text-white">
            !
          </span>
          ค้างชำระ
        </span>
      )}
      <ExpLegend />
    </div>
  );
}

/** จัดกลุ่มห้องตามประเภท เรียงตามลำดับประเภทและรหัส */
export function groupByType(units: UnitView[]) {
  const groups = new Map<string, { code: string; name: string; sort: number; units: UnitView[] }>();
  for (const u of units) {
    const g = groups.get(u.unit_type_code) ?? { code: u.unit_type_code, name: u.unit_type_name, sort: u.type_sort, units: [] };
    g.units.push(u);
    groups.set(u.unit_type_code, g);
  }
  const collator = new Intl.Collator("th", { numeric: true });
  return [...groups.values()]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({ ...g, units: g.units.sort((a, b) => collator.compare(a.code, b.code)) }));
}
