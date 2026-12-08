import clsx from "clsx";
import Link from "next/link";

/** หน้า "รายรับรายจ่าย": สลับระหว่างใบวางบิล ใบเสร็จ และรายจ่าย (ใบเสร็จและรายจ่ายเห็นเฉพาะเจ้าของ) */
export function MoneySwitch({ active, owner }: { active: "bills" | "receipts" | "expenses"; owner: boolean }) {
  if (!owner) return null;
  const items = [
    { key: "bills", href: "/invoices", label: "ใบวางบิล" },
    { key: "receipts", href: "/payments", label: "ใบเสร็จ" },
    { key: "expenses", href: "/expenses", label: "รายจ่าย" },
  ] as const;
  return (
    <div className="mb-4 grid grid-cols-3 rounded-xl bg-line/50 p-1 sm:inline-grid sm:w-96">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          className={clsx(
            "rounded-lg py-2 text-center text-sm font-semibold transition",
            active === it.key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}
