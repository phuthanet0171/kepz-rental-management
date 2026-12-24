import clsx from "clsx";
import { CalendarPlus, FileSignature, Images } from "lucide-react";
import Link from "next/link";
import { CATEGORY_ICON } from "@/components/category-icon";
import { periodSuffix } from "@/lib/bookings";
import type { Category } from "@/lib/categories";
import { baht } from "@/lib/format";
import type { UnitView } from "@/lib/types";
import type { UnitPhoto } from "@/lib/unit-photos";

/** สถานะของสิ่งของตอนนี้ (มาจากการจอง) */
export type ItemState = "available" | "reserved" | "out" | "late" | "maintenance";

export type ItemInfo = {
  state: ItemState;
  /** ชื่อผู้เช่า/ผู้จอง (ของที่ไม่ว่าง) */
  who?: string | null;
  /** กำหนดคืน (ของที่อยู่กับผู้เช่า) */
  dueAt?: string | null;
  /** การจองครั้งถัดไป (ของที่ว่างตอนนี้) */
  nextAt?: string | null;
  /** ปุ่มบนการ์ด เช่น จอง (ของรายวัน) / ทำสัญญา (ของรายเดือน) */
  cta?: { href: string; label: string };
};

const PILL: Record<ItemState, { label: string; cls: string }> = {
  available: { label: "ว่าง", cls: "bg-ok text-white" },
  reserved: { label: "จองไว้ รอส่ง", cls: "bg-info text-white" },
  out: { label: "กำลังเช่า", cls: "bg-ink text-white" },
  late: { label: "คืนช้า", cls: "bg-bad text-white" },
  maintenance: { label: "ปิดปรับปรุง", cls: "bg-line text-muted" },
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

/** 2 บรรทัดใต้ชื่อ: ใครเช่าอยู่ + คืนวันไหน (วันที่อยู่บรรทัดของตัวเอง ไม่ถูกตัดบนมือถือ) */
function detail(i: ItemInfo): { who?: string; when: string; tone: string } {
  switch (i.state) {
    case "late":
      return { who: i.who ?? "ผู้เช่า", when: i.dueAt ? `เลยกำหนดคืน ${shortDate(i.dueAt)}` : "เลยกำหนดคืน", tone: "font-medium text-bad" };
    case "out":
      return { who: i.who ?? "ผู้เช่า", when: i.dueAt ? `คืน ${shortDate(i.dueAt)}` : "กำลังเช่า", tone: "text-ink-2" };
    case "reserved":
      return { who: i.who ?? "ผู้จอง", when: "ถึงวันรับแล้ว รอส่งของ", tone: "text-info" };
    case "maintenance":
      return { when: "ยังไม่เปิดให้เช่า", tone: "text-muted" };
    default:
      return { when: i.nextAt ? `ว่าง · มีจอง ${shortDate(i.nextAt)}` : "ว่าง พร้อมให้เช่า", tone: "text-ok" };
  }
}

/**
 * สิ่งของให้เช่าแบบการ์ดมีรูป (รถ ชุด อุปกรณ์): เห็นของจริง ราคา สถานะ และจองได้จากการ์ด
 * แตะการ์ด = ดูรายละเอียด · ปุ่ม "จอง" เฉพาะชิ้นที่ว่างตอนนี้
 */
export function ItemCards({
  units,
  info,
  photos,
  categoryOf,
  periodOf,
}: {
  units: UnitView[];
  info: Map<string, ItemInfo>;
  photos: Map<string, UnitPhoto[]>;
  /** หมวดย่อยของแต่ละประเภท (ไอคอนแทนรูปของชิ้นที่ยังไม่มีรูป) */
  categoryOf: (typeCode: string) => Category | null;
  /** รอบราคาของแต่ละประเภท (วัน/เดือน) */
  periodOf: (typeCode: string) => string | null | undefined;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
      {units.map((u) => {
        const i = info.get(u.id) ?? { state: u.status === "maintenance" ? "maintenance" : "available" };
        const pics = photos.get(u.id) ?? [];
        const d = detail(i);
        const pill = PILL[i.state];
        const c = categoryOf(u.unit_type_code);
        const Icon = c ? CATEGORY_ICON[c] : Images;
        return (
          <li key={u.id} className="card group relative flex min-w-0 flex-col overflow-hidden transition hover:shadow-md">
            <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
              {pics[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={pics[0].url}
                  alt={u.code}
                  loading="lazy"
                  className={clsx("size-full object-cover transition duration-300 group-hover:scale-[1.03]", i.state === "maintenance" && "grayscale")}
                />
              ) : (
                <div className="grid size-full place-items-center bg-linear-to-br from-brand/30 via-brand/10 to-canvas">
                  <Icon className={c ? "size-16 sm:size-20" : "size-10 text-ink/45 sm:size-12"} strokeWidth={1.4} />
                </div>
              )}
              <span className={clsx("absolute top-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm", pill.cls)}>
                {pill.label}
              </span>
              {pics.length > 1 && (
                <span className="tabular absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-white">
                  <Images className="size-3" /> {pics.length}
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-3 sm:p-3.5">
              {/* รหัสยาว (รุ่น + ทะเบียน) ได้เต็มบรรทัด ราคาลงบรรทัดถัดไป ไม่ตัดเป็น "BIKE ทะ…" */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="max-w-full font-bold break-words">{u.code}</span>
                <span className="tabular shrink-0 text-sm font-semibold">
                  {baht(u.effective_price).replace(".00", "")}
                  <span className="text-xs font-normal text-muted">{periodSuffix(periodOf(u.unit_type_code))}</span>
                </span>
              </div>
              <p className="truncate text-xs text-muted">{u.unit_type_name}</p>
              <div className="mt-1.5 min-w-0 text-xs leading-snug">
                {d.who && <p className="truncate font-medium text-ink">{d.who}</p>}
                <p className={clsx("truncate", d.tone)}>{d.when}</p>
              </div>
              {/* ปุ่มชิดล่างการ์ด การ์ดในแถวเดียวกันปุ่มตรงกัน */}
              {i.cta && (
                <div className="mt-auto pt-3">
                  <Link href={i.cta.href} className="btn btn-brand btn-sm relative z-10 w-full">
                    {i.cta.href.startsWith("/contracts") ? <FileSignature className="size-3.5" /> : <CalendarPlus className="size-3.5" />}{" "}
                    {i.cta.label}
                  </Link>
                </div>
              )}
            </div>
            {/* ทั้งการ์ดกดดูรายละเอียดได้ (ปุ่มจองอยู่ชั้นบน) */}
            <Link href={`/units/${u.id}`} className="absolute inset-0 rounded-[inherit]" aria-label={`ดู ${u.code} ${pill.label}`} />
          </li>
        );
      })}
    </ul>
  );
}
