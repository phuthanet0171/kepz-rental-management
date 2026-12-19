"use client";

import clsx from "clsx";
import { Check, Footprints, LayoutGrid, List, Search } from "lucide-react";
import type { RefObject } from "react";
import { TILE_CLASS, type TileState } from "@/components/floor-plan/shared";
import { categoryInfo, hasFloorPlan } from "@/lib/categories";
import { type Draft, unitCodes } from "@/lib/onboarding";
import { Head } from "./steps";

/** สถานะตัวอย่างของแต่ละช่อง (วนซ้ำ) ให้เห็นว่าผัง/รายการบอกอะไรได้บ้าง */
const SAMPLE_STATES: TileState[] = ["available", "occupied", "occupied", "overdue", "available", "occupied", "expiring", "occupied", "available"];
const STATE_TEXT: Partial<Record<TileState, string>> = {
  available: "ว่าง",
  occupied: "มีผู้เช่า",
  overdue: "ค้างชำระ",
  expiring: "ใกล้หมดสัญญา",
};
const PILL: Partial<Record<TileState, string>> = {
  available: "bg-ok-soft text-ok",
  occupied: "bg-canvas text-ink-2",
  overdue: "bg-bad-soft text-bad",
  expiring: "bg-brand-soft text-ink",
};

/** รหัสห้อง/ช่องจริงที่ผู้ใช้ตั้งไว้ (เฉพาะสถานที่) ใช้ในตัวอย่าง */
function placeInfo(d: Draft) {
  const groups = d.groups.filter((g) => hasFloorPlan(g.category));
  const codes = groups.flatMap((g) => unitCodes(g, 9).map((code) => ({ code, name: g.name.trim() || categoryInfo(g.category).thing })));
  const cats = [...new Set(groups.map((g) => g.category))];
  const unit = cats.length ? categoryInfo(cats[0]).unit : "ห้อง";
  const label = cats.map((c) => categoryInfo(c).label).join(" / ") || "สถานที่";
  return { codes, unit, label };
}

/**
 * ขั้นตั้งค่า "ผังสถานที่" (เฉพาะกิจการที่มีสถานที่ เช่น หอพัก ห้องเก็บของ ที่จอดรถ แผงตลาด)
 * ระบบไม่จัดผังให้อัตโนมัติแล้ว: ผู้ใช้เลือกว่าจะจัดผังเอง หรือใช้แบบรายการ มีตัวอย่างหน้าตาจริงของทั้งสองแบบ
 */
export function FloorPlanStep({
  draft,
  update,
  error,
  headRef,
}: {
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  error?: string;
  headRef: RefObject<HTMLHeadingElement | null>;
}) {
  const info = placeInfo(draft);
  const pick = (v: "plan" | "list") => update((d) => ({ ...d, floorPlan: v }));
  // เลือกแล้ว ข้อความเตือนหายทันที (ไม่ต้องรอกดต่อไปอีกครั้ง)
  const err = draft.floorPlan ? undefined : error;
  return (
    <div>
      <Head
        headRef={headRef}
        title="อยากจัดผังสถานที่ไหม?"
        sub={`ผังคือแผนที่${info.label}ที่คุณจัดเอง วาง${info.unit}ตามตำแหน่งจริง ดูทีเดียวรู้ว่า${info.unit}ไหนว่าง ไหนมีคนเช่า ไหนค้างจ่าย · ไม่จัดผังก็ใช้งานได้ครบทุกอย่าง`}
      />
      {err && (
        <p role="alert" tabIndex={-1} data-step-error className="mb-4 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad outline-none">
          {err}
        </p>
      )}
      <div
        role="radiogroup"
        aria-label="รูปแบบการดูสถานที่"
        aria-invalid={!!err}
        className="grid gap-4 md:grid-cols-2"
      >
        <Option
          on={draft.floorPlan === "plan"}
          onSelect={() => pick("plan")}
          icon={<LayoutGrid className="size-5" />}
          title="จัดผังเอง"
          desc={`ตั้งค่าเสร็จแล้วพาไปหน้าจัดผัง ลาก${info.unit}ไปวางตามตำแหน่งจริง ใส่ทางเดิน บันไดได้`}
        >
          <PlanSample codes={info.codes.map((c) => c.code)} />
        </Option>
        <Option
          on={draft.floorPlan === "list"}
          onSelect={() => pick("list")}
          icon={<List className="size-5" />}
          title="ไม่จัดผัง ใช้แบบรายการ"
          desc={`เริ่มใช้ได้ทันที เห็น${info.unit}เรียงเป็นรายการพร้อมสถานะ ค้นหาได้`}
        >
          <ListSample rows={info.codes.slice(0, 4)} />
        </Option>
      </div>
      <p className="mt-4 text-sm text-muted">เปลี่ยนใจได้ภายหลัง · จัดผังเพิ่มหรือแก้ผังได้ทุกเมื่อที่หน้ารายการเช่า</p>
    </div>
  );
}

function Option({
  on,
  onSelect,
  icon,
  title,
  desc,
  children,
}: {
  on: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="radio"
      aria-checked={on}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), onSelect())}
      className={clsx(
        "flex min-w-0 cursor-pointer flex-col rounded-[1.5rem] border-2 bg-white p-4 transition outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-5",
        on ? "border-ink shadow-[4px_4px_0_0_var(--color-ink)]" : "border-line hover:border-ink/30",
      )}
    >
      <span className="flex items-center gap-3">
        <span className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", on ? "bg-ink text-brand" : "bg-canvas text-ink-2")}>
          {icon}
        </span>
        <span className="min-w-0 flex-1 text-lg font-bold">{title}</span>
        <span className={clsx("grid size-6 shrink-0 place-items-center rounded-full border-2", on ? "border-ink bg-ink text-brand" : "border-line")}>
          {on && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </span>
      <span className="mt-2 block text-sm leading-relaxed text-muted">{desc}</span>
      <span aria-hidden className="mt-4 block">
        {children}
      </span>
    </div>
  );
}

/** ตัวอย่างผัง: แถว 2 ฝั่งทางเดิน มีบันได ช่องเปลี่ยนสีตามสถานะ (สีเดียวกับผังในแอป) */
function PlanSample({ codes }: { codes: string[] }) {
  const list = (codes.length ? codes : ["01", "02", "03", "04", "05", "06", "07", "08"]).slice(0, 8);
  const top = list.slice(0, 4);
  const bottom = list.slice(4, 7);
  const tile = (code: string, i: number) => (
    <span
      key={code}
      className={clsx(
        "grid h-11 min-w-0 place-items-center truncate rounded-md border-2 px-0.5 text-[11px] font-bold",
        TILE_CLASS[SAMPLE_STATES[i % SAMPLE_STATES.length]],
      )}
    >
      {code}
    </span>
  );
  return (
    <span className="block rounded-2xl border border-line bg-[radial-gradient(circle,rgb(0_0_0/0.09)_1px,transparent_1px)] bg-[length:12px_12px] p-3">
      <span className="mb-2 inline-block rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold text-white">ชั้น 1</span>
      <span className="grid grid-cols-4 gap-1.5">{top.map(tile)}</span>
      <span className="my-1.5 flex h-7 items-center justify-center gap-1 rounded-md bg-line/70 text-[11px] font-medium text-muted">
        <Footprints className="size-3.5" /> ทางเดิน
      </span>
      <span className="grid grid-cols-4 gap-1.5">
        {bottom.map((c, i) => tile(c, i + 4))}
        <span className="grid h-11 place-items-center rounded-md border-2 border-dashed border-ink/25 text-[11px] font-medium text-muted">บันได</span>
      </span>
      <Legend />
    </span>
  );
}

/** ตัวอย่างแบบรายการ: ช่องค้นหา + แถวรายการพร้อมป้ายสถานะ */
function ListSample({ rows }: { rows: { code: string; name: string }[] }) {
  const list = rows.length ? rows : [{ code: "01", name: "ห้องพัก" }];
  return (
    <span className="block rounded-2xl border border-line bg-canvas/60 p-3">
      <span className="flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs text-muted">
        <Search className="size-3.5" /> ค้นหาเลข ชื่อผู้เช่า
      </span>
      <span className="mt-2 block divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {list.map((r, i) => {
          const s = SAMPLE_STATES[i % SAMPLE_STATES.length];
          return (
            <span key={r.code} className="flex items-center gap-2.5 px-3 py-2">
              <span className={clsx("grid size-8 shrink-0 place-items-center rounded-md border-2 text-[10px] font-bold", TILE_CLASS[s])}>
                {r.code.split("-").pop()?.slice(-3)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{r.code}</span>
                <span className="block truncate text-[11px] text-muted">{r.name}</span>
              </span>
              <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", PILL[s])}>{STATE_TEXT[s]}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

function Legend() {
  const items: TileState[] = ["available", "occupied", "overdue"];
  return (
    <span className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
      {items.map((s) => (
        <span key={s} className="inline-flex items-center gap-1">
          <i className={clsx("size-2.5 rounded-[3px] border-2", TILE_CLASS[s])} /> {STATE_TEXT[s]}
        </span>
      ))}
    </span>
  );
}
