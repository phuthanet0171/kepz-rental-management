import clsx from "clsx";
import type { FloorSpec } from "@/lib/onboarding";

/** เลขห้องเรียงตามชั้น (ชั้นละแถว) ชั้นและห้องที่เหลือบอกเป็นจำนวน */
export function FloorRows({
  spec,
  codes,
  tone,
  maxFloors = 4,
  maxRooms = 4,
}: {
  spec: FloorSpec;
  codes: string[];
  tone: string;
  maxFloors?: number;
  maxRooms?: number;
}) {
  if (!codes.length) return null;
  const floors = Array.from({ length: spec.floors }, (_, i) => ({
    no: spec.from + i,
    rooms: codes.slice(i * spec.per, (i + 1) * spec.per),
  }));
  return (
    <div className="space-y-1.5">
      {floors.slice(0, maxFloors).map(({ no, rooms }) => (
        <div key={no} className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-xs text-muted">ชั้น {no}</span>
          <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {rooms.slice(0, maxRooms).map((c, i) => (
              <span
                key={c}
                className={clsx("unit-pop tabular rounded-md border-2 px-1.5 py-0.5 text-[11px] font-bold", tone)}
                style={{ ["--i" as string]: i }}
              >
                {c}
              </span>
            ))}
            {rooms.length > maxRooms && (
              <span className="self-center text-xs text-muted">
                ถึง <b className="tabular text-ink">{rooms[rooms.length - 1]}</b>
              </span>
            )}
          </span>
        </div>
      ))}
      {floors.length > maxFloors && (
        <p className="pl-12 text-xs text-muted">
          และอีก {floors.length - maxFloors} ชั้น ถึงห้อง <b className="tabular text-ink">{codes[codes.length - 1]}</b>
        </p>
      )}
    </div>
  );
}
