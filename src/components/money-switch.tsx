import clsx from "clsx";
import Link from "next/link";

/** หน้า "เงิน": สลับระหว่างใบวางบิล กับใบเสร็จ (ใบเสร็จเห็นเฉพาะเจ้าของ) */
export function MoneySwitch({ active, owner }: { active: "bills" | "receipts"; owner: boolean }) {
  if (!owner) return null;
  const items = [
    { key: "bills", href: "/invoices", label: "ใบวางบิล" },
    { key: "receipts", href: "/payments", label: "ใบเสร็จ" },
  ] as const;
  return (
    <div className="mb-4 grid grid-cols-2 rounded-xl bg-line/50 p-1 sm:inline-grid sm:w-72">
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
