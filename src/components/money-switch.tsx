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
      className="no-print mb-3.5 grid rounded-2xl bg-[#e9e6da] p-1 sm:inline-grid"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, minWidth: `min(100%, ${items.length * 8}rem)` }}
    >
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          aria-current={active === it.key ? "page" : undefined}
          className={clsx(
            "grid min-h-11 place-items-center rounded-xl px-1 text-sm font-semibold whitespace-nowrap transition",
            active === it.key ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * เมนู "การเช่า" แบ่งเหมือนหน้าผังและของ: สถานที่ / สิ่งของ
 * - สถานที่ = สัญญารายเดือน (/contracts) หรือเก็บค่าที่รายวัน (/daily)
 * - สิ่งของ = การจอง (/bookings)
 * มีครบ 3 แบบ = แถวเดียว 3 ช่อง รายเดือน / ค่าที่รายวัน / สิ่งของ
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
  // มีครบ 3 แบบ: แถวเดียวเลือกได้ตรงๆ (เดิมซ้อน 2 ชั้น สถานที่ › รายเดือน/รายวัน แล้วยังมีแท็บกรองอีกชั้น)
  if (placeTabs.length > 1) {
    const items = [
      { key: "month" as const, href: "/contracts", label: "รายเดือน" },
      { key: "daily" as const, href: "/daily", label: "ค่าที่รายวัน" },
      { key: "booking" as const, href: "/bookings", label: "สิ่งของ" },
    ];
    return <SwitchTabs items={items} active={active} />;
  }
  const items = [
    { key: "place" as const, href: placeTabs[0].href, label: "สถานที่" },
    { key: "thing" as const, href: "/bookings", label: "สิ่งของ" },
  ];
  return <SwitchTabs items={items} active={active === "booking" ? "thing" : "place"} />;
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
