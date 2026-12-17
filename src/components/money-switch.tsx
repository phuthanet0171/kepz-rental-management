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
 * เมนู "การเงิน": สลับระหว่างใบวางบิล ใบเสร็จ และรายจ่าย
 * (ใบเสร็จและรายจ่ายเห็นเฉพาะเจ้าของ · พนักงานไม่เห็นแท็บเลย) · รายงานเป็นเมนูของตัวเองในกลุ่มหลังบ้าน
 */
export function MoneySwitch({ active, owner }: { active: "bills" | "receipts" | "expenses"; owner: boolean }) {
  if (!owner) return null;
  const items = [
    { key: "bills", href: "/invoices", label: "ใบวางบิล" },
    { key: "receipts", href: "/payments", label: "ใบเสร็จ" },
    { key: "expenses", href: "/expenses", label: "รายจ่าย" },
  ] as const;
  return <SwitchTabs items={items} active={active} />;
}

/**
 * เมนู "การเช่า" (กิจการที่มีหลายวิธีเช่า)
 * - แท็บบน: สถานที่ / สิ่งของ
 * - ในสถานที่ที่มีทั้งสองแบบ: รายเดือน (สัญญา) / รายวัน (เก็บค่าเช่า)
 * มีวิธีเช่าแบบเดียว = ไม่แสดงอะไร
 */
export function RentalSwitch({ active, flows }: { active: "month" | "daily" | "booking"; flows: Flows }) {
  const place = flows.month || flows.daily;
  const top =
    place && flows.booking ? (
      <SwitchTabs
        items={[
          { key: "place", href: flows.month ? "/contracts" : "/daily", label: "สถานที่" },
          { key: "thing", href: "/bookings", label: "สิ่งของ" },
        ]}
        active={active === "booking" ? "thing" : "place"}
      />
    ) : null;
  const sub =
    active !== "booking" && flows.month && flows.daily ? (
      <SwitchTabs
        items={[
          { key: "month", href: "/contracts", label: "รายเดือน (สัญญา)" },
          { key: "daily", href: "/daily", label: "รายวัน (เก็บค่าเช่า)" },
        ]}
        active={active}
      />
    ) : null;
  if (!top && !sub) return null;
  return (
    <>
      {top}
      {sub && <div className={top ? "-mt-2" : undefined}>{sub}</div>}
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
