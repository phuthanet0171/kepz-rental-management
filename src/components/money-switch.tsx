import clsx from "clsx";
import Link from "next/link";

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
 * เมนู "การเงิน": สลับระหว่างใบวางบิล ใบเสร็จ รายจ่าย และรายงาน
 * (ใบเสร็จ รายจ่าย และรายงานเห็นเฉพาะเจ้าของ · พนักงานไม่เห็นแท็บเลย)
 */
export function MoneySwitch({ active, owner }: { active: "bills" | "receipts" | "expenses" | "reports"; owner: boolean }) {
  if (!owner) return null;
  const items = [
    { key: "bills", href: "/invoices", label: "ใบวางบิล" },
    { key: "receipts", href: "/payments", label: "ใบเสร็จ" },
    { key: "expenses", href: "/expenses", label: "รายจ่าย" },
    { key: "reports", href: "/reports", label: "รายงาน" },
  ] as const;
  return <SwitchTabs items={items} active={active} />;
}

/** เมนู "ทีมงาน" (เฉพาะเจ้าของ): ข้อมูลพนักงาน กับบัญชีที่ใช้เข้าระบบ */
export function TeamSwitch({ active }: { active: "staff" | "users" }) {
  const items = [
    { key: "staff", href: "/staff", label: "พนักงาน" },
    { key: "users", href: "/users", label: "บัญชีเข้าระบบ" },
  ] as const;
  return <SwitchTabs items={items} active={active} />;
}
