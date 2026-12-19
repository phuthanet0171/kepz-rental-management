import type { LucideIcon } from "lucide-react";
import type { PlanShape } from "@/lib/types";

/** สถานะย่อของแต่ละชิ้นบนภาพย่อหมวด */
export type MiniState = "free" | "busy" | "warn" | "late" | "fix";

/** สีบนภาพย่อ (ใช้ตัวแปรสีของธีม) · ตรงกับจุดสีใต้การ์ด */
export const MINI_FILL: Record<MiniState, string> = {
  free: "var(--color-ok)",
  busy: "var(--color-ink)",
  warn: "var(--color-brand)",
  late: "var(--color-bad)",
  fix: "var(--color-line)",
};

export type MiniTile = { x: number; y: number; w: number; h: number; shape?: PlanShape; state?: MiniState };

/** ผังย่อ: ห้อง/ช่องตามตำแหน่งจริงบนผัง สีตามสถานะ · ชิ้นหมวดอื่นบนผังเดียวกัน = เส้นจาง · ตัดขอบว่างออกให้เต็มกรอบ */
export function MiniPlan({ tiles, objects, others = [] }: { tiles: MiniTile[]; objects: MiniTile[]; others?: MiniTile[] }) {
  const all = [...tiles, ...objects, ...others];
  const x0 = Math.min(...all.map((t) => t.x)) - 1;
  const y0 = Math.min(...all.map((t) => t.y)) - 1;
  const x1 = Math.max(...all.map((t) => t.x + t.w)) + 1;
  const y1 = Math.max(...all.map((t) => t.y + t.h)) + 1;
  const shape = (t: MiniTile, fill: string, opacity: number, key: string) =>
    t.shape === "circle" ? (
      <ellipse key={key} cx={t.x + t.w / 2} cy={t.y + t.h / 2} rx={t.w / 2 - 0.15} ry={t.h / 2 - 0.15} fill={fill} opacity={opacity} />
    ) : (
      <rect key={key} x={t.x + 0.15} y={t.y + 0.15} width={t.w - 0.3} height={t.h - 0.3} rx={0.35} fill={fill} opacity={opacity} />
    );
  return (
    <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} preserveAspectRatio="xMidYMid meet" className="size-full" aria-hidden>
      {objects.map((o, i) => shape(o, "var(--color-muted)", 0.18, `o${i}`))}
      {others.map((o, i) => shape(o, "var(--color-muted)", 0.3, `x${i}`))}
      {tiles.map((t, i) => shape(t, MINI_FILL[t.state ?? "free"], t.state === "busy" ? 0.78 : 0.9, `t${i}`))}
    </svg>
  );
}

/** สถานที่ที่ยังไม่จัดผัง: ช่องสี่เหลี่ยมเรียงกัน 1 ช่อง = 1 ชิ้น (ไม่เกิน 60) */
export function StateGrid({ states }: { states: MiniState[] }) {
  const list = states.slice(0, 60);
  const cols = Math.max(3, Math.ceil(Math.sqrt(list.length * 1.6)));
  const rows = Math.max(2, Math.ceil(list.length / cols));
  return (
    <svg viewBox={`-0.4 -0.4 ${cols + 0.8} ${rows + 0.8}`} preserveAspectRatio="xMidYMid meet" className="size-full" aria-hidden>
      {list.map((s, i) => (
        <rect
          key={i}
          x={(i % cols) + 0.12}
          y={Math.floor(i / cols) + 0.12}
          width={0.76}
          height={0.76}
          rx={0.16}
          fill={MINI_FILL[s]}
          opacity={s === "busy" ? 0.78 : 0.9}
        />
      ))}
    </svg>
  );
}

/** สิ่งของ: รูปจริงของชิ้นในหมวด (1–3 รูป) · ยังไม่มีรูป = ไอคอนหมวด */
export function PhotoCollage({ urls, icon: Icon, alt }: { urls: string[]; icon: LucideIcon; alt: string }) {
  if (!urls.length) {
    return (
      <div className="grid size-full place-items-center bg-linear-to-br from-brand/35 via-brand/12 to-canvas">
        <Icon className="size-10 text-ink/40 sm:size-12" strokeWidth={1.4} />
      </div>
    );
  }
  const [a, ...rest] = urls.slice(0, 3);
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className="flex size-full gap-0.5">
      <img src={a} alt={alt} loading="lazy" className="min-w-0 flex-[2] object-cover" />
      {rest.length > 0 && (
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {rest.map((u, i) => (
            <img key={i} src={u} alt="" loading="lazy" className="min-h-0 w-full flex-1 object-cover" />
          ))}
        </div>
      )}
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}
