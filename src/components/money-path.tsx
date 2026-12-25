import clsx from "clsx";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { bahtShort, shortDay } from "@/lib/format";

export type MoneyStop = "due" | "owe" | "got" | "out";

const ICON: Record<MoneyStop, ReactNode> = {
  due: (
    <>
      <path d="M16 4h32v40l-5-4-5 4-6-4-6 4-5-4-5 4z" fill="#fff" />
      <path d="M24 14h16M24 22h16M24 30h9" fill="none" />
    </>
  ),
  owe: (
    <>
      <path d="M20 4h24M20 44h24" fill="none" />
      <path d="M23 4c0 12 7 14 7 20s-7 8-7 20h18c0-12-7-14-7-20s7-8 7-20z" fill="#fff" />
      <path d="M26 40c1-6 6-6 6-11 0 5 5 5 6 11z" fill="#ff8a65" />
    </>
  ),
  got: (
    <>
      <rect x="9" y="8" width="46" height="24" rx="4" fill="#8fd19e" />
      <rect x="5" y="17" width="50" height="26" rx="4" fill="#bfe3c4" />
      <circle cx="30" cy="30" r="7" fill="#fff" />
    </>
  ),
  // เงินออก: ธนบัตรกับลูกศรชี้ออก
  out: (
    <>
      <rect x="5" y="14" width="46" height="26" rx="4" fill="#ffd9cc" />
      <circle cx="24" cy="27" r="6" fill="#fff" />
      <circle cx="47" cy="17" r="13" fill="#ff8a65" />
      <path d="M42 22 52 12M44 12h8v8" fill="none" />
    </>
  ),
};

/** ตั้งแต่ร้อยล้านย่อเป็น "ล้าน" ให้พอดีช่อง 4 จุดบนจอ 320px */
const stopValue = (n: number) => (n >= 1e8 ? `${bahtShort(n / 1e6)} ล้าน` : bahtShort(n));

/**
 * หน้าการเงิน แบบ "เส้นทาง" (เจ้าของเลือก 26 ธ.ค. 2569): ต้องออกบิล → ค้างจ่าย → รับแล้ว → รายจ่าย (จุดที่ 4 เจ้าของให้ย้ายจากเมนูมาอยู่ตรงนี้)
 * พนักงานเห็นแค่ 2 จุดแรก · ไม่มีเช่ารายเดือน (และไม่มีบิลค้าง) = เหลือ รับแล้ว กับ รายจ่าย
 */
export function MoneyPath({
  active,
  due,
  owe,
  got,
  out,
  month,
  branch,
}: {
  /** null = ดูใบวางบิลทั้งเดือน (ไม่ได้อยู่จุดไหน) */
  active: MoneyStop | null;
  /** บิลที่ต้องออก · null = ไม่แสดง 2 จุดแรก */
  due: { n: number; sum: number } | null;
  owe: { n: number; sum: number };
  /** รายได้ของเดือน · null = ไม่แสดง (พนักงาน) */
  got: number | null;
  /** รายจ่ายของเดือน (n = ถึงกำหนดแล้วยังไม่จ่าย) · null = ไม่แสดง (พนักงาน) */
  out: { n: number; sum: number } | null;
  /** เดือนที่ดูอยู่ (YYYY-MM) · null = เดือนนี้ · รับแล้ว กับ รายจ่าย เปิดเดือนเดียวกัน */
  month: string | null;
  /** ลิงก์ระบุสาขามา = พาไปด้วย */
  branch?: string | null;
}) {
  const b = branch ? `&branch=${branch}` : "";
  const q = new URLSearchParams({ ...(month && { month }), ...(branch && { branch }) }).toString();
  const monthly = q ? `?${q}` : "";
  const stops = [
    ...(due !== null
      ? [
          { key: "due" as const, label: "ต้องออกบิล", value: stopValue(due.sum), href: `/invoices?tab=due${b}`, n: due.n },
          { key: "owe" as const, label: "ค้างจ่าย", value: stopValue(owe.sum), href: `/invoices?tab=unpaid${b}`, n: owe.n },
        ]
      : []),
    ...(got !== null ? [{ key: "got" as const, label: "รับแล้ว", value: stopValue(got), href: `/payments${monthly}`, n: 0 }] : []),
    ...(out !== null ? [{ key: "out" as const, label: "รายจ่าย", value: stopValue(out.sum), href: `/expenses${monthly}`, n: out.n }] : []),
  ];
  return (
    <nav className={clsx("money-path no-print", stops.length > 3 && "is-four")} aria-label="ขั้นของเงิน" style={{ "--n": stops.length } as React.CSSProperties}>
      {stops.map((s) => (
        <Link key={s.key} href={s.href} aria-current={active === s.key ? "page" : undefined} className="money-stop">
          <span className="money-dot">
            <svg viewBox="0 0 64 48" stroke="#111" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
              {ICON[s.key]}
            </svg>
            {s.n > 0 && (
              <span className="money-count tabular">
                {s.n > 99 ? "99+" : s.n}
                <span className="sr-only"> บิล</span>
              </span>
            )}
          </span>
          <span className="text-sm">{s.label}</span>
          <b className={clsx("money-value tabular", s.value.length > 8 && "is-long")}>{s.value}</b>
        </Link>
      ))}
      {stops.length > 1 && <i className="money-coin" aria-hidden="true" />}
    </nav>
  );
}

/** วันที่หน้าแถว: วันตัวใหญ่ เดือนตัวเล็ก · late = เลยกำหนดแล้ว */
export function DateTile({ date, late, children }: { date: string; late?: boolean; children?: ReactNode }) {
  const [d, m] = shortDay(date);
  return (
    <span className={clsx("grid w-13 shrink-0 justify-items-center self-start rounded-xl px-1 py-1.5 text-xs leading-tight", late ? "bg-[#ffe0d8] text-[#a01616]" : "bg-canvas")}>
      <b className="tabular text-xl leading-tight">{d}</b>
      {m}
      {children}
    </span>
  );
}

/** ปุ่มกรองเม็ดเล็กในการ์ด */
export function Chips({ label, items }: { label: string; items: { href: string; label: string; n?: string | number; active: boolean; /** สีของกลุ่มในแถบเวลา */ dot?: string }[] }) {
  return (
    <nav className="no-scrollbar -mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={label}>
      {items.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          scroll={false}
          aria-current={c.active ? "true" : undefined}
          className={clsx("inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition", c.active ? "bg-ink text-white" : "bg-canvas hover:bg-line/60")}
        >
          {c.dot && <i className="size-2.5 rounded-full border border-black/50" style={{ background: c.dot }} />}
          {c.label}
          {c.n !== undefined && <span className="tabular font-normal">{c.n}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** ช่องค้นหาในการ์ด: ส่งค่าอื่นที่เลือกไว้ไปด้วย */
export function SearchBox({ action, q, placeholder, keep }: { action: string; q: string; placeholder: string; keep: Record<string, string | null | undefined> }) {
  return (
    <form className="relative min-w-0 md:max-w-md" action={action}>
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input key={q} name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} className="input border-transparent bg-canvas pl-10" type="search" enterKeyHint="search" />
    </form>
  );
}

/** ลูกศรเลื่อนทีละช่วง (เดือน/วัน) · null = สุดทางแล้ว */
export function StepArrow({ href, dir, label }: { href: string | null; dir: "prev" | "next"; label: string }) {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  if (!href)
    return (
      <span className="grid size-10 shrink-0 place-items-center text-muted/35" aria-hidden="true">
        <Icon className="size-5" />
      </span>
    );
  return (
    <Link href={href} className="btn size-10 min-h-0 shrink-0 bg-surface p-0" aria-label={label}>
      <Icon className="size-5" />
    </Link>
  );
}
