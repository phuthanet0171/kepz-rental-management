import type { ReactNode } from "react";
import { expenseIcon, type ExpenseIconName } from "@/lib/expense-icon";

const SHAPES: Record<ExpenseIconName, ReactNode> = {
  rent: (
    <>
      <path d="M8 21L24 7l16 14v20H8z" fill="#ffd21f" />
      <path d="M19 41V28h10v13z" fill="#fff" />
    </>
  ),
  power: <path d="M27 4L10 27h12l-3 17 19-25H26z" fill="#ffd21f" />,
  water: (
    <>
      <path d="M24 5c8 11 13 17 13 24a13 13 0 0 1-26 0C11 22 16 16 24 5z" fill="#7cc7f2" />
      <path d="M18 30a6 6 0 0 0 5 6" stroke="#fff" />
    </>
  ),
  care: (
    <>
      <path d="M24 4l17 6v13c0 11-7 18-17 22C14 41 7 34 7 23V10z" fill="#8fd19e" />
      <path d="M16 24l6 6 11-12" />
    </>
  ),
  repair: <path d="M41 13a11 11 0 0 1-15 12L14 42a5 5 0 0 1-8-7l17-13A11 11 0 0 1 35 7l-6 7 5 5z" fill="#c9d3dc" />,
  clean: (
    <>
      <path d="M26 4l5 2-6 17-5-2z" fill="#d9a066" />
      <path d="M14 21l17 6-2 17H7z" fill="#ffd21f" />
      <path d="M16 33l-3 10M23 35l-1 8" />
    </>
  ),
  internet: (
    <>
      <path d="M6 19c10-10 26-10 36 0M13 27c6-6 16-6 22 0" strokeWidth="5" />
      <circle cx="24" cy="36" r="5" fill="#ffd21f" />
    </>
  ),
  wage: (
    <>
      <path d="M8 43c0-10 6-15 16-15s16 5 16 15z" fill="#ff8a65" />
      <circle cx="24" cy="16" r="10" fill="#ffe0bd" />
    </>
  ),
  receipt: (
    <>
      <path d="M10 5h28v38l-7-4-7 4-7-4-7 4z" fill="#fff" />
      <path d="M17 15h14M17 23h14M17 31h7" />
    </>
  ),
};

/** รูปวาดของหมวดรายจ่าย (สีเต็ม วางบนพื้นขาว) */
export function CategoryIcon({ category, className = "size-9.5" }: { category: string; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="#111" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round">
      {SHAPES[expenseIcon(category)]}
    </svg>
  );
}
