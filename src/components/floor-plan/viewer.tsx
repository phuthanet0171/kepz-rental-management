"use client";

import clsx from "clsx";
import { ChevronRight, FileSignature, Hand, Palette, Phone, ReceiptText, Store, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ExpLegend, ExpTag } from "@/components/exp-tag";
import { baht, thDate } from "@/lib/format";
import type { FloorPlan, Placement, PlanObject, PlanUnit } from "@/lib/types";
import { CATEGORY_ICON } from "@/components/category-icon";
import { type Category, categoryInfo, sortCategories } from "@/lib/categories";
import { fitFont, isTight, tileName, tileText } from "@/lib/plan-text";
import { usePinchZoom, ZoomBar } from "./zoom-controls";
import {
  BASE_CELL,
  colorStyle,
  defaultUnitColor,
  gridBackground,
  TILE_CLASS,
  labelStyle,
  TILE_LABEL,
  TILE_LEGEND,
  type TileState,
  tileState,
} from "./shared";

type ViewMode = "plan" | "status";
const MODE_KEY = "kepz-plan-view";
const modeListeners = new Set<() => void>();
/** ค่าเริ่มต้น = ดูสถานะเช่า (ใช้งานประจำวัน) · จำแบบที่เลือกล่าสุดไว้ในเครื่อง */
function readMode(): ViewMode {
  try {
    return localStorage.getItem(MODE_KEY) === "plan" ? "plan" : "status";
  } catch {
    return "status";
  }
}
function writeMode(m: ViewMode) {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {}
  modeListeners.forEach((l) => l());
}
function subscribeMode(cb: () => void) {
  modeListeners.add(cb);
  return () => modeListeners.delete(cb);
}

export function FloorPlanLegend({ className }: { className?: string }) {
  return (
    <div className={clsx("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted", className)}>
      {TILE_LEGEND.map((l) => (
        <Fragment key={l.state}>
          {/* วันวางบิล (฿) อยู่ก่อน ค้างชำระ */}
          {l.state === "overdue" && (
            <span className="inline-flex items-center gap-1.5">
              <PendingBadge size={14} /> วันวางบิล
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span
              className={clsx(
                "flex size-3.5 items-center justify-center rounded border-2 text-[10px] leading-none font-black",
                TILE_CLASS[l.state],
              )}
            >
              {l.state === "overdue" && "!"}
            </span>
            {l.label}
          </span>
        </Fragment>
      ))}
      <ExpLegend />
    </div>
  );
}

/** ป้าย ! สีแดง มุมขวาบนของห้องที่มีบิลค้างชำระเกินกำหนด */
export function OverdueBadge({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-label="ค้างชำระเกินกำหนด"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-bad leading-none font-black text-white ring-2 ring-white",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.7 }}
    >
      !
    </span>
  );
}

/** ป้าย ฿ วงกลมเหลือง มุมขวาบนของห้องที่ถึงวันวางบิล (จนกว่าบิลรอบนั้นจะชำระ) */
export function PendingBadge({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-label="วันวางบิล"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-brand-strong bg-brand leading-none font-black text-ink ring-2 ring-white",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.62 }}
    >
      ฿
    </span>
  );
}

/** สัญลักษณ์บนผัง (ทางเข้า ลิฟต์ เสา ป้ายโซน) ดูอย่างเดียว */
export function PlanObjectBox({
  o,
  cell,
}: {
  o: Pick<PlanObject, "label" | "shape" | "color" | "x" | "y" | "w" | "h">;
  cell: number;
}) {
  // ข้อความลงไม่ได้ (ย่อดูทั้งผัง) = ไม่แสดง ไม่ย่อจนอ่านไม่ออก
  const font = fitFont(o.label ?? "", o.w * cell - 8, o.h * cell - 6, o.color === "none" ? 20 : 15);
  return (
    <div
      className={clsx(
        "absolute flex items-center justify-center overflow-hidden border-2 text-center leading-tight font-semibold",
        o.shape === "circle" ? "rounded-full" : "rounded-md",
      )}
      style={{
        ...colorStyle(o.color),
        left: o.x * cell + 1,
        top: o.y * cell + 1,
        width: o.w * cell - 2,
        height: o.h * cell - 2,
        fontSize: font ?? undefined,
      }}
      title={o.label ?? undefined}
    >
      {font && <span className="px-0.5">{o.label}</span>}
    </div>
  );
}

/** ตัวกรองบนผัง: สถานะ หรือ "฿ วันวางบิล" (ห้องที่ไม่ตรงจะจางลง) */
type Filter = TileState | "pending";

/** ห้องนี้ถึงวันวางบิล/รอจ่าย (ยังไม่เลยกำหนด) */
const isPending = (u: PlanUnit) => tileState(u) !== "overdue" && !!u.has_unpaid && u.status === "occupied";

/** ขนาดช่องที่อ่านรหัสได้และแตะด้วยนิ้วได้ (px) · คอมใช้เมาส์ ช่องเล็กกว่าได้ เห็นผังมากขึ้น */
/** ขอบผังที่แสดง: เผื่อ 1 ช่องจากห้องสุดท้าย · ห้องที่เลยขนาดผังที่ตั้งไว้ก็ต้องเห็นครบ ไม่ถูกตัด */
const lastCol = (size: number, end: number) => Math.max(end, Math.min(size, end + 1));
const TAP = 44;
const CLICK = 30;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 1.25;

/**
 * ผังสถานที่แบบดูอย่างเดียว: เห็นหน้างานจริง แตะห้องแล้วทำงานต่อได้ทันที
 * - เปิดมาเห็นทั้งผังพอดีจอ · "ขยาย" = ช่องใหญ่พอแตะ (ผังกว้างกว่าจอ = เลื่อนดู มีเงาบอกว่ายังมีต่อ)
 * - ชิปสถานะ (นับจากผังนี้) แตะเพื่อเน้นเฉพาะห้องสถานะนั้น เช่น หาห้องว่างเร็วๆ
 * - ผังเป็นของสาขา มีได้หลายหมวด (ห้องเก็บของ + ที่จอดรถ): ชิปหมวดกรองดู หมวดอื่นจางแต่ยังแตะได้
 * - แตะห้อง: มือถือ = แผ่นข้อมูลจากด้านล่าง · คอม = แผงด้านขวา พร้อมปุ่มตามประเภทการเช่า
 *   (ว่าง: ทำสัญญา / เก็บค่าที่วันนี้ · มีผู้เช่า: โทร รับชำระ ดูรายละเอียด)
 */
export function FloorPlanViewer({
  plan,
  placements,
  objects = [],
  units,
  unitWord = "ห้อง",
  branchId,
  focusCat = null,
}: {
  plan: FloorPlan;
  placements: Placement[];
  objects?: PlanObject[];
  units: Map<string, PlanUnit>;
  /** คำเรียกช่องบนผังนี้ (ห้อง / ช่อง / แผง) */
  unitWord?: string;
  /** สาขาของผัง (ลิงก์ไปหน้าเก็บค่าที่รายวัน) */
  branchId?: string;
  /** หมวดที่เข้ามาดู: เน้นหมวดนี้ตอนเปิด (ผังที่มีหลายหมวด) */
  focusCat?: Category | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mode = useSyncExternalStore(subscribeMode, readMode, () => "status" as ViewMode);
  const [zoom, setZoom] = useState(1);
  const fitted = useRef<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);
  // ยังมีผังต่อด้านไหน (แสดงเงาที่ขอบ บอกให้เลื่อนดู)
  const [edge, setEdge] = useState({ l: false, r: false, t: false, b: false });
  // ซูมที่พอดีความกว้างกรอบ (ใช้บอกว่าตอนนี้ย่อดูทั้งผังอยู่ไหม)
  const [widthFit, setWidthFit] = useState(0);
  const pickedUnit = picked ? units.get(picked) : undefined;

  // แสดงเฉพาะส่วนที่มีห้อง/สัญลักษณ์ (ตัดพื้นที่ว่างรอบนอก) เผื่อขอบ 1 ช่อง
  const boxes = [...placements, ...objects];
  const offX = boxes.length ? Math.max(0, Math.min(...boxes.map((b) => b.x)) - 1) : 0;
  const offY = boxes.length ? Math.max(0, Math.min(...boxes.map((b) => b.y)) - 1) : 0;
  const viewCols = boxes.length ? lastCol(plan.cols, Math.max(...boxes.map((b) => b.x + b.w))) - offX : plan.cols;
  const viewRows = boxes.length ? lastCol(plan.rows, Math.max(...boxes.map((b) => b.y + b.h))) - offY : plan.rows;

  // หมวดบนผังนี้: มีมากกว่า 1 หมวด = แสดงชิปหมวด · เปิดมาเน้นหมวดที่เข้ามาดู
  const placedAll = placements.map((p) => units.get(p.unit_id)).filter((u): u is PlanUnit => !!u);
  const catsOnPlan = sortCategories(placedAll.flatMap((u) => (u.category ? [u.category] : [])));
  const multi = catsOnPlan.length > 1;
  const [catFilter, setCatFilter] = useState<Category | null>(focusCat && catsOnPlan.includes(focusCat) ? focusCat : null);
  const activeCat = multi ? catFilter : null;
  const inCat = (u: PlanUnit) => !activeCat || u.category === activeCat;
  const word = activeCat ? categoryInfo(activeCat).unit : catsOnPlan.length === 1 ? categoryInfo(catsOnPlan[0]).unit : unitWord;
  // คำเรียกของชิ้นที่แตะ (ห้อง / ช่อง / แผง) ตามหมวดของชิ้นนั้น
  const wordOf = (u: PlanUnit) => (u.category ? categoryInfo(u.category).unit : word);

  // ห้องบนผังนี้ (ในหมวดที่ดูอยู่) + จำนวนแต่ละสถานะ (ชิปแสดงเฉพาะสถานะที่มีจริง)
  const placed = placedAll.filter(inCat);
  // แผงตลาดทั้งหมด = "เก็บแล้ววันนี้" · อื่นๆ = "มีผู้เช่า"
  const busyLabel = placed.length > 0 && placed.every((u) => u.flow === "daily") ? "เก็บแล้ววันนี้" : "มีผู้เช่า";
  const counts = new Map<Filter, number>();
  for (const u of placed) {
    const s = tileState(u);
    counts.set(s, (counts.get(s) ?? 0) + 1);
    if (isPending(u)) counts.set("pending", (counts.get("pending") ?? 0) + 1);
  }
  const label = (s: Filter) => (s === "pending" ? "วันวางบิล" : s === "occupied" ? busyLabel : (TILE_LEGEND.find((l) => l.state === s)?.label ?? TILE_LABEL[s]));
  const chips: Filter[] = (["available", "occupied", "expiring", "pending", "overdue", "maintenance"] as Filter[]).filter((s) => counts.get(s));
  const matches = (u: PlanUnit) => !filter || (filter === "pending" ? isPending(u) : tileState(u) === filter);
  const hasExp = placed.some((u) => u.status === "occupied" && u.contract_end_date);

  const clamp = (z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;
  const widthZoom = (el: HTMLElement) => (el.clientWidth - 2) / (viewCols * BASE_CELL);

  const measure = () => {
    const el = wrapRef.current;
    if (!el) return;
    setWidthFit(clamp(widthZoom(el)));
    setEdge({
      l: el.scrollLeft > 4,
      r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      t: el.scrollTop > 4,
      b: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    });
  };

  /** ขยาย: ช่องใหญ่พอแตะ (อย่างน้อยพอดีความกว้าง) แล้วเลื่อนดู */
  const fit = () => {
    const el = wrapRef.current;
    if (!el) return;
    const sizes = placements.map((p) => Math.min(p.w, p.h)).sort((a, b) => a - b);
    // ใช้ขนาดช่องเล็กกลุ่มล่าง (ไม่ยึดช่องเล็กสุดช่องเดียว ซึ่งอาจเป็นช่องพิเศษ)
    const small = sizes.length ? sizes[Math.floor(sizes.length * 0.25)] : 2;
    const target = window.matchMedia("(pointer: fine)").matches ? CLICK : TAP;
    setZoom(clamp(Math.max(widthZoom(el), target / (small * BASE_CELL))));
    el.scrollTo({ left: 0, top: 0 });
    if (activeCat) revealCat(activeCat, false);
  };
  /** เลื่อนผังไปที่ชิ้นของหมวดนั้น (ผังรวมหลายหมวด ชิ้นอาจอยู่นอกจอ) · วัดจากกล่องจริงหลังซูมเสร็จ */
  const revealCat = (c: Category, smooth = true) =>
    requestAnimationFrame(() => {
      const el = wrapRef.current;
      const tiles = el ? [...el.querySelectorAll<HTMLElement>(`[data-cat="${c}"]`)] : [];
      if (!el || !tiles.length) return;
      const left = Math.min(...tiles.map((t) => t.offsetLeft));
      const top = Math.min(...tiles.map((t) => t.offsetTop));
      el.scrollTo({ left: Math.max(0, left - 12), top: Math.max(0, top - 12), behavior: smooth ? "smooth" : "auto" });
    });
  /** ทั้งผัง: ย่อให้เห็นครบในกรอบ (ภาพรวม) */
  const fitAll = () => {
    const el = wrapRef.current;
    if (!el) return;
    // ความสูงที่ผังใช้ได้โดยไม่ต้องเลื่อนหน้า (มือถือ = กรอบสูงสุดของผัง)
    const maxH = Math.max(240, window.innerHeight - (window.innerWidth < 1024 ? 272 : 220));
    setZoom(clamp(Math.min(widthZoom(el), (maxH - 2) / (viewRows * BASE_CELL))));
  };
  const zoomedOut = widthFit > 0 && zoom <= widthFit + 0.01;

  // ครั้งแรกที่เปิดผังแต่ละแผ่น: เห็นทั้งผังพอดีจอก่อน (ไม่ถูกตัดขอบ) · อยากดูใกล้กด "ขยาย" หรือใช้ 2 นิ้ว
  useLayoutEffect(() => {
    if (fitted.current === plan.id) return;
    fitted.current = plan.id;
    fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id]);

  useEffect(() => {
    const onResize = () => fitAll();
    window.addEventListener("orientationchange", onResize);
    return () => window.removeEventListener("orientationchange", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.cols]);

  // กรอบเปลี่ยนขนาด (แผงข้าง/หมุนจอ/ย่อหน้าต่าง) → วัดใหม่
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measure อ่านจากกรอบจริง
  }, [viewCols, viewRows]);

  // ขนาดผังเปลี่ยน (ซูม/หมุนจอ) → ดูใหม่ว่ายังมีส่วนที่ต้องเลื่อนไหม
  useEffect(() => {
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measure อ่านจากกรอบจริง ไม่ขึ้นกับ state อื่น
  }, [zoom, viewCols, viewRows]);

  // ปิดแผ่นข้อมูลด้วยปุ่ม Esc
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicked(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked]);

  usePinchZoom(wrapRef, zoom, setZoom, { min: MIN_ZOOM, max: 3 });

  const cell = BASE_CELL * zoom;
  // ย่อจนช่องส่วนใหญ่ใส่รหัสที่อ่านออกไม่ได้: บอกให้ขยาย
  const hideCodes =
    placements.filter((p) => !tileText(units.get(p.unit_id)?.code ?? "", p.w * cell - 2, p.h * cell - 2, { name: false, exp: false }).code).length >
    placements.length / 2;
  const zoomIn = () => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)));
  const zoomOut = () => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.15).toFixed(2)));
  const colorToggle = (
    <button
      type="button"
      onClick={() => writeMode(mode === "plan" ? "status" : "plan")}
      aria-pressed={mode === "plan"}
      title={mode === "plan" ? "กลับไปสีตามสถานะเช่า" : "แสดงสีตามที่จัดผังไว้"}
      className={clsx(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition",
        mode === "plan" ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
      )}
    >
      <Palette className="size-3.5" /> สีผัง
    </button>
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="card min-w-0 p-2 sm:p-3">
        {/* ชิปหมวด (ผังที่มีหลายหมวด): เลือกหมวดแล้วหมวดอื่นจาง ตัวเลขด้านล่างนับเฉพาะหมวดนั้น */}
        {multi && (
          <div className="no-scrollbar -mx-2 mb-2 flex gap-1.5 overflow-x-auto px-2 sm:-mx-3 sm:px-3" role="group" aria-label="กรองตามหมวด">
            {[null, ...catsOnPlan].map((c) => {
              const on = activeCat === c;
              const Icon = c ? CATEGORY_ICON[c] : null;
              const n = c ? placedAll.filter((u) => u.category === c).length : placedAll.length;
              return (
                <button
                  key={c ?? "all"}
                  type="button"
                  aria-pressed={on}
                  // จอแคบ: เลื่อนแถวชิปให้เห็นหมวดที่เลือกอยู่
                  ref={on ? (el) => el?.scrollIntoView({ inline: "nearest", block: "nearest" }) : undefined}
                  onClick={() => {
                    setCatFilter(c);
                    setFilter(null);
                    if (c) revealCat(c);
                  }}
                  className={clsx(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold whitespace-nowrap transition sm:px-3",
                    on ? "bg-ink text-white shadow-sm" : "bg-canvas text-ink-2 hover:bg-line/60",
                  )}
                >
                  {Icon && <Icon className="size-5.5" />}
                  {c ? categoryInfo(c).label : "ทุกหมวด"}
                  <span className={clsx("tabular text-xs", on ? "text-white/70" : "text-muted")}>{n}</span>
                </button>
              );
            })}
          </div>
        )}
        {/* ชิปสถานะ: นับจากผังนี้ แตะเพื่อเน้น (แตะซ้ำ = ดูทั้งหมด) · ไม่ตัดคำ ขึ้นบรรทัดใหม่ได้ */}
        <div className="mb-2 flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label="เน้นตามสถานะ">
            {chips.map((s) => {
              const on = filter === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(on ? null : s)}
                  className={clsx(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border pr-2.5 pl-2 text-xs font-medium whitespace-nowrap transition",
                    on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
                    filter && !on && "opacity-60",
                  )}
                >
                  {s === "pending" ? (
                    <PendingBadge size={14} className="ring-0" />
                  ) : (
                    <span
                      className={clsx(
                        "flex size-3.5 items-center justify-center rounded border-2 text-[10px] leading-none font-black",
                        TILE_CLASS[s],
                      )}
                    >
                      {s === "overdue" && "!"}
                    </span>
                  )}
                  {label(s)}
                  <span className="tabular font-semibold">{counts.get(s)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <div
            ref={wrapRef}
            onScroll={measure}
            className="overflow-auto overscroll-contain rounded-xl border border-line bg-surface max-lg:max-h-[calc(100dvh-17rem)]"
            style={{ touchAction: "pan-x pan-y" }}
          >
            <div className="relative" style={{ width: viewCols * cell, height: viewRows * cell, ...gridBackground(cell) }}>
              {objects.map((o) => (
                <PlanObjectBox key={o.id} o={{ ...o, x: o.x - offX, y: o.y - offY }} cell={cell} />
              ))}
              {placements.map((p) => {
                const u = units.get(p.unit_id);
                if (!u) return null;
                const state = tileState(u);
                const w = p.w * cell - 2;
                const h = p.h * cell - 2;
                // ข้อความขึ้นเท่าที่อ่านออก (ช่องเล็กเหลือแค่รหัส · ชื่อและวันหมดสัญญาดูได้เมื่อขยาย หรือแตะช่อง)
                const text = tileText(u.code, w, h, { name: !!u.tenant_name, exp: u.status === "occupied" && !!u.contract_end_date });
                // มีผู้เช่า = เส้นแดงทแยง: รองพื้นหลังข้อความ เส้นจึงไม่ทับตัวหนังสือ
                const back = mode === "status" && state === "occupied" && "rounded bg-ok-soft";
                const dim = !matches(u);
                const other = !inCat(u);
                const sel = picked === u.id;
                // ช่องจิ๋ว: ป้ายไม่บังทั้งช่อง (แดงบอกค้างชำระอยู่แล้ว)
                const badge = Math.max(Math.min(w, h) < 30 ? 10 : 16, Math.min(22, cell * 0.8));
                return (
                  <Link
                    key={p.unit_id}
                    href={`/units/${u.id}`}
                    onClick={(e) => {
                      // แตะ = เปิดข้อมูลในหน้าเดิม (กดค้าง/คลิกกลาง ยังเปิดหน้าห้องได้)
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                      e.preventDefault();
                      setPicked(sel ? null : u.id);
                    }}
                    aria-current={sel ? "true" : undefined}
                    data-cat={u.category ?? undefined}
                    title={`${u.code} · ${u.tenant_name ?? TILE_LABEL[state]}${state === "overdue" ? " · ค้างชำระเกินกำหนด" : u.has_unpaid ? " · วันวางบิล" : ""}`}
                    className={clsx(
                      "absolute flex flex-col items-center justify-center text-center leading-snug transition hover:z-10 hover:brightness-95 active:scale-[0.97]",
                      isTight(w) ? "border" : "border-2",
                      p.shape === "circle" ? "rounded-full" : isTight(w) ? "rounded" : "rounded-md",
                      mode === "status" && TILE_CLASS[state],
                      other ? "opacity-25 grayscale" : dim && "opacity-20 saturate-50",
                      sel && "z-20 ring-4 ring-ink ring-offset-1",
                    )}
                    style={{
                      left: (p.x - offX) * cell + 1,
                      top: (p.y - offY) * cell + 1,
                      width: w,
                      height: h,
                      ...(mode === "plan" ? colorStyle(p.color ?? defaultUnitColor(u.unit_type_code)) : {}),
                    }}
                  >
                    {text.code ? (
                      <span
                        className={clsx("font-bold", !isTight(w) && "max-w-full px-0.5", back)}
                        style={labelStyle(text.code, h, (text.name ?? 0) * 1.4 + (text.exp ?? 0) * 1.4)}
                      >
                        {u.code}
                      </span>
                    ) : (
                      <span className="sr-only">{u.code}</span>
                    )}
                    {text.name && (
                      <span className={clsx("max-w-full truncate px-0.5", back)} style={{ fontSize: text.name }}>
                        {tileName(u.tenant_name ?? "")}
                      </span>
                    )}
                    {text.exp && (
                      <ExpTag
                        end={u.contract_end_date!}
                        expiring={u.is_expiring}
                        className={clsx(back && !u.is_expiring && "rounded bg-ok-soft px-0.5 !opacity-100")}
                        style={{ fontSize: text.exp }}
                      />
                    )}
                    {isPending(u) && (
                      <PendingBadge
                        size={badge}
                        className={clsx("absolute", p.shape === "circle" ? "top-[8%] right-[8%]" : "-top-1.5 -right-1.5")}
                      />
                    )}
                    {state === "overdue" && (
                      <OverdueBadge
                        size={badge}
                        className={clsx("absolute", p.shape === "circle" ? "top-[8%] right-[8%]" : "-top-1.5 -right-1.5")}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
          {/* เงาที่ขอบ: ยังมีผังต่อด้านนั้น เลื่อนดูได้ */}
          <span aria-hidden className={clsx("pointer-events-none absolute inset-y-px left-px w-6 rounded-l-xl bg-linear-to-r from-ink/12 to-transparent transition-opacity", edge.l ? "opacity-100" : "opacity-0")} />
          <span aria-hidden className={clsx("pointer-events-none absolute inset-y-px right-px w-6 rounded-r-xl bg-linear-to-l from-ink/12 to-transparent transition-opacity", edge.r ? "opacity-100" : "opacity-0")} />
          <span aria-hidden className={clsx("pointer-events-none absolute inset-x-px bottom-px h-6 rounded-b-xl bg-linear-to-t from-ink/12 to-transparent transition-opacity", edge.b ? "opacity-100" : "opacity-0")} />
        </div>

        {/* ซูมอยู่ใต้ผัง ไม่ลอยทับห้อง (ทุกจอ) · มือถือใช้สองนิ้วซูมได้ */}
        <div className="mt-2 flex items-center gap-2">
          {colorToggle}
          <ZoomBar
            className="min-w-0 flex-1"
            zoom={zoom}
            hint={hideCodes ? "ขยายดูเลข" : edge.r || edge.b ? "เลื่อนดูต่อ" : `แตะ${word}ดูข้อมูล`}
            fitLabel={zoomedOut ? "ขยาย" : "ทั้งผัง"}
            onIn={zoomIn}
            onOut={zoomOut}
            onFit={zoomedOut ? fit : fitAll}
          />
        </div>
        {hasExp && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted">
            <ExpLegend />
          </p>
        )}
      </div>

      {/* คอม: แผงด้านขวา (ยังไม่เลือก = ภาพรวมผังนี้) */}
      <aside className="max-lg:hidden lg:sticky lg:top-20">
        <div className="card overflow-hidden">
          {pickedUnit ? (
            <UnitPanel u={pickedUnit} unitWord={wordOf(pickedUnit)} branchId={branchId} busyLabel={pickedUnit.flow === "daily" ? "เก็บแล้ววันนี้" : "มีผู้เช่า"} onClose={() => setPicked(null)} />
          ) : (
            <PlanSummary name={plan.name} units={placed} counts={counts} unitWord={word} busyLabel={busyLabel} />
          )}
        </div>
      </aside>

      {/* มือถือ/แท็บเล็ต: แผ่นข้อมูลจากด้านล่าง ไม่ต้องออกจากผัง */}
      {pickedUnit && (
        <>
          <div aria-hidden className="fixed inset-0 z-50 bg-ink/30 lg:hidden" onClick={() => setPicked(null)} />
          <div
            role="dialog"
            aria-label={`${wordOf(pickedUnit)} ${pickedUnit.code}`}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t-2 border-brand bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_40px_rgb(0_0_0/0.25)] sm:mx-auto sm:max-w-lg lg:hidden"
          >
            <span aria-hidden className="mx-auto mt-2 block h-1 w-10 rounded-full bg-line" />
            <UnitPanel u={pickedUnit} unitWord={wordOf(pickedUnit)} branchId={branchId} busyLabel={pickedUnit.flow === "daily" ? "เก็บแล้ววันนี้" : "มีผู้เช่า"} onClose={() => setPicked(null)} />
          </div>
        </>
      )}
    </div>
  );
}

/** คอม: ยังไม่ได้แตะห้อง = ภาพรวมผังนี้ (ว่างกี่ห้อง ต้องตามกี่ห้อง) */
function PlanSummary({
  name,
  units,
  counts,
  unitWord,
  busyLabel,
}: {
  name: string;
  units: PlanUnit[];
  counts: Map<Filter, number>;
  unitWord: string;
  busyLabel: string;
}) {
  const free = counts.get("available") ?? 0;
  const busy = (counts.get("occupied") ?? 0) + (counts.get("expiring") ?? 0) + (counts.get("overdue") ?? 0);
  const late = counts.get("overdue") ?? 0;
  const pct = units.length ? Math.round((busy / units.length) * 100) : 0;
  return (
    <div className="p-5">
      <p className="text-xs font-medium text-muted">ภาพรวม</p>
      <p className="mt-0.5 truncate text-lg font-bold">{name}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-ok-soft p-3">
          <p className="text-xs text-ok">ว่าง</p>
          <p className="tabular text-2xl font-bold text-ok">{free}</p>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <p className="truncate text-xs text-muted">{busyLabel}</p>
          <p className="tabular text-2xl font-bold">{busy}</p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/70" role="img" aria-label={`${busyLabel} ${pct}%`}>
        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {busyLabel} {pct}% จาก {units.length} {unitWord}
      </p>
      {late > 0 && (
        <p className="mt-3 rounded-xl bg-bad-soft px-3 py-2 text-sm font-medium text-bad">ค้างชำระเกินกำหนด {late} {unitWord}</p>
      )}
      <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-sm text-muted">
        <Hand className="mt-0.5 size-4 shrink-0" />
        แตะ{unitWord}บนผังเพื่อดูข้อมูล ทำสัญญา หรือรับเงินได้ทันที
      </p>
    </div>
  );
}

/** ข้อมูลห้องที่แตะบนผัง + ปุ่มทำงานต่อตามประเภทการเช่า (ใช้ทั้งแผ่นล่างบนมือถือและแผงขวาบนคอม) */
function UnitPanel({
  u,
  unitWord,
  branchId,
  busyLabel,
  onClose,
}: {
  u: PlanUnit;
  unitWord: string;
  branchId?: string;
  busyLabel: string;
  onClose: () => void;
}) {
  const state = tileState(u);
  const pending = isPending(u);
  const daily = u.flow === "daily";
  const stallHref = `/daily?${new URLSearchParams({ ...(branchId ? { branch: branchId } : {}), stall: u.id })}`;
  const stateLabel = state === "occupied" ? busyLabel : TILE_LABEL[state];
  const main =
    u.status === "maintenance"
      ? null
      : daily
        ? u.status === "available"
          ? { href: stallHref, icon: Store, label: "เก็บค่าเช่าวันนี้" }
          : { href: stallHref, icon: ReceiptText, label: "ดูใบเสร็จวันนี้" }
        : u.status === "available"
          ? { href: `/contracts/new?unit=${u.id}`, icon: FileSignature, label: `ทำสัญญาเช่า${unitWord}นี้` }
          : state === "overdue" || pending
            ? { href: `/units/${u.id}`, icon: ReceiptText, label: "รับเงิน" }
            : null;
  return (
    <div>
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="truncate text-2xl font-bold tracking-tight">{u.code}</div>
          <div className="truncate text-sm text-muted">{u.unit_type_name}</div>
        </div>
        <button type="button" onClick={onClose} className="btn btn-ghost -mr-2 size-10 min-h-0 shrink-0 rounded-full p-0" aria-label="ปิด">
          <X className="size-5" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 px-5">
        <span className={clsx("inline-flex items-center rounded-full border-2 px-2.5 py-0.5 text-xs font-semibold", TILE_CLASS[state])}>
          {stateLabel}
        </span>
        {pending && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ffedd5] px-2.5 py-0.5 text-xs font-semibold text-[#c2410c]">
            <PendingBadge size={14} /> วันวางบิล
          </span>
        )}
      </div>
      {u.tenant_name && (
        <div className="mx-5 mt-3 rounded-xl bg-canvas px-3.5 py-3">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">{daily ? "คนเช่าวันนี้" : "ผู้เช่า"}</p>
              <p className="truncate font-semibold">{u.tenant_name}</p>
            </div>
            {u.tenant_phone && (
              <a
                href={`tel:${u.tenant_phone.replace(/[^\d+]/g, "")}`}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-ink ring-1 ring-line hover:ring-ink/30"
                aria-label={`โทรหา ${u.tenant_name}`}
              >
                <Phone className="size-4" />
              </a>
            )}
          </div>
          {(u.contract_rent != null || u.contract_end_date) && (
            <dl className="mt-2.5 grid grid-cols-2 gap-x-4 border-t border-line pt-2.5">
              {u.contract_rent != null && (
                <div>
                  <dt className="text-xs text-muted">ค่าเช่า/เดือน</dt>
                  <dd className="tabular font-semibold">{baht(u.contract_rent)}</dd>
                </div>
              )}
              {u.contract_end_date && (
                <div>
                  <dt className="text-xs text-muted">สัญญาสิ้นสุด</dt>
                  <dd className={clsx("font-semibold", u.is_expiring && "text-warn")}>{thDate(u.contract_end_date)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      )}
      <div className="grid gap-2 p-5">
        {main && (
          <Link href={main.href} className="btn btn-brand w-full">
            <main.icon className="size-4" /> {main.label}
          </Link>
        )}
        <Link href={`/units/${u.id}`} className={clsx("btn w-full", main ? "btn-outline" : "btn-primary")}>
          ดูรายละเอียด{unitWord} <ChevronRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
