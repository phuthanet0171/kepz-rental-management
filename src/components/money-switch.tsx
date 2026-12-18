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
 * เมนู "การเช่า" (กิจการที่มีหลายวิธีเช่า): แท็บแถวเดียว รายเดือน · ค่าที่รายวัน · เช่าของรายวัน (เฉพาะที่กิจการมี)
 * มีวิธีเช่าแบบเดียว = ไม่แสดงอะไร
 */
export function RentalSwitch({ active, flows }: { active: "month" | "daily" | "booking"; flows: Flows }) {
  const items = [
    ...(flows.month ? [{ key: "month" as const, href: "/contracts", label: "รายเดือน" }] : []),
    ...(flows.daily ? [{ key: "daily" as const, href: "/daily", label: "ค่าที่รายวัน" }] : []),
    ...(flows.booking ? [{ key: "booking" as const, href: "/bookings", label: "เช่าของรายวัน" }] : []),
  ];
  if (items.length < 2) return null;
  return <SwitchTabs items={items} active={active} />;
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
