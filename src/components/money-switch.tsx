import clsx from "clsx";
import Link from "next/link";
import { STAFF_ACCOUNTS } from "@/lib/features";
import type { Flows } from "@/lib/nav";

type Tab<K extends string> = { key: K; href: string; label: string };

/** แท็บสลับหน้าในเมนูเดียวกัน (มือถือเต็มความกว้าง · คอมกว้างพอดีจำนวนแท็บ) */
function SwitchTabs<K extends string>({ items, active }: { items: readonly Tab<K>[]; active: K }) {
  return (
    <nav
      aria-label="สลับหน้า"
      className="no-print mb-4 grid rounded-xl bg-line/50 p-1 sm:inline-grid"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, minWidth: `min(100%, ${items.length * 8}rem)` }}
    >
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          aria-current={active === it.key ? "page" : undefined}
          className={clsx(
            "rounded-lg px-1 py-2 text-center text-sm font-semibold whitespace-nowrap transition",
            active === it.key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * เมนู "การเงิน": สลับระหว่างใบวางบิลและใบเสร็จ
 * (ใบเสร็จเห็นเฉพาะเจ้าของ · พนักงานไม่เห็นแท็บเลย) · รายจ่ายและรายงานเป็นเมนูของตัวเอง
 */
export function MoneySwitch({ active, owner }: { active: "bills" | "receipts"; owner: boolean }) {
  if (!owner) return null;
  const items = [
    { key: "bills", href: "/invoices", label: "ใบวางบิล" },
    { key: "receipts", href: "/payments", label: "ใบเสร็จ" },
  ] as const;
  return <SwitchTabs items={items} active={active} />;
}

/**
 * เมนู "การเช่า" แบ่งเหมือนหน้าผังและของ: สถานที่ / สิ่งของ
 * - สถานที่ = สัญญารายเดือน (/contracts) + เก็บค่าที่รายวัน (/daily) · มีทั้งสองแบบ = แถบย่อยใต้แท็บ
 * - สิ่งของ = การจอง (/bookings)
 * ไม่มีสิ่งของ แต่มีสถานที่ 2 แบบ = แท็บหลักเป็น สัญญารายเดือน / เก็บค่าที่รายวัน เลย · มีวิธีเช่าแบบเดียว = ไม่แสดงอะไร
 */
export function RentalSwitch({ active, flows }: { active: "month" | "daily" | "booking"; flows: Flows }) {
  const placeTabs = [
    ...(flows.month ? [{ key: "month" as const, href: "/contracts", label: "สัญญารายเดือน" }] : []),
    ...(flows.daily ? [{ key: "daily" as const, href: "/daily", label: "เก็บค่าที่รายวัน" }] : []),
  ];
  const place = placeTabs.length > 0;
  if (!flows.booking) return placeTabs.length > 1 ? <SwitchTabs items={placeTabs} active={active} /> : null;
  if (!place) return null;
  const group = active === "booking" ? "thing" : "place";
  const items = [
    { key: "place" as const, href: placeTabs[0].href, label: "สถานที่" },
    { key: "thing" as const, href: "/bookings", label: "สิ่งของ" },
  ];
  return (
    <>
      <SwitchTabs items={items} active={group} />
      {group === "place" && placeTabs.length > 1 && (
        // แถบย่อยของสถานที่: เล็กกว่าแท็บหลัก ไม่แย่งสายตา
        <nav aria-label="ประเภทการเช่าสถานที่" className="no-print -mt-2 mb-4 flex flex-wrap gap-1.5">
          {placeTabs.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              aria-current={active === t.key ? "page" : undefined}
              className={clsx(
                "inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition",
                active === t.key ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

/** เมนู "พนักงาน" (เฉพาะเจ้าของ): ข้อมูลพนักงาน กับบัญชีที่ใช้เข้าระบบ */
export function TeamSwitch({ active }: { active: "staff" | "users" }) {
  // ปิดบัญชีพนักงานอยู่: เหลือหน้าเดียว ไม่ต้องมีแท็บ
  if (!STAFF_ACCOUNTS) return null;
  const items = [
    { key: "staff", href: "/staff", label: "ข้อมูลพนักงาน" },
    { key: "users", href: "/users", label: "บัญชีเข้าระบบ" },
  ] as const;
  return <SwitchTabs items={items} active={active} />;
}
