"use client";

import clsx from "clsx";
import { Bell, CheckCircle2, ChevronRight, Phone, Wallet, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArtIcon, type ArtName } from "@/components/art-icon";
import type { TaskGroup, TaskTone } from "@/lib/tasks";

const PILL: Record<TaskTone, string> = {
  bad: "bg-bad-soft text-bad",
  warn: "bg-warn-soft text-warn",
  brand: "bg-brand text-ink",
};
/** รูปของแต่ละกลุ่มงาน (key จาก lib/tasks.ts) */
const ART: Record<string, ArtName> = { notices: "slip", overdue: "late", bookings: "back", due: "bill", expenses: "expense", expiring: "expiring" };

/** กระดิ่งแจ้งเตือน: จุดแดงเมื่อมีงานค้าง กดแล้วเห็นรายการ ค้างชำระ / การจอง / ถึงวันวางบิล / รายจ่าย / สัญญาใกล้หมด · มีปุ่มรับเงินและโทรในแถว */
export function BellButton({ groups, dark }: { groups: TaskGroup[]; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const total = groups.reduce((a, g) => a + g.count, 0);
  // เลขบนกระดิ่งเด้งเมื่อมีงานเพิ่มจากครั้งก่อน (จำเลขล่าสุดไว้ในแท็บนี้ · ลดลงหรือเท่าเดิมไม่เด้ง)
  const [pop, setPop] = useState(false);
  useEffect(() => {
    let prev = total;
    try {
      prev = Number(sessionStorage.getItem("kepz-bell") ?? total);
      sessionStorage.setItem("kepz-bell", String(total));
    } catch {}
    if (total <= prev) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- เทียบกับค่าที่เก็บนอก React (sessionStorage)
    setPop(true);
    const t = setTimeout(() => setPop(false), 700);
    return () => clearTimeout(t);
  }, [total]);

  // ปิดเมื่อเปลี่ยนหน้า กด Esc หรือแตะนอกกล่อง
  // eslint-disable-next-line react-hooks/set-state-in-effect -- ปิดแผงเมื่อเปลี่ยนหน้า
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={total ? `งานที่ต้องจัดการ ${total} รายการ` : "ไม่มีงานค้าง"}
        className={clsx(
          "relative grid size-10 place-items-center rounded-full transition",
          dark ? "text-white hover:bg-white/10" : "text-ink hover:bg-ink/5",
        )}
      >
        <Bell className="size-5" />
        {total > 0 && (
          <span
            className={clsx(
              "tabular absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-bad px-1 text-xs leading-5 font-bold text-white ring-2 ring-ink",
              pop && "badge-pop",
            )}
          >
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="งานที่ต้องจัดการ"
          className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] z-50 max-h-[75dvh] overflow-y-auto rounded-2xl border border-line bg-surface text-ink shadow-xl lg:absolute lg:inset-x-auto lg:top-12 lg:left-0 lg:w-[24rem]"
        >
          <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-4 py-3">
            <b>งานที่ต้องจัดการ</b>
            <button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas" aria-label="ปิด">
              <X className="size-4" />
            </button>
          </div>
          {total === 0 ? (
            <p className="flex items-center gap-2 px-4 py-6 text-sm text-ink-2">
              <CheckCircle2 className="size-5 text-ok" /> ไม่มีงานค้าง
            </p>
          ) : (
            groups
              .filter((g) => g.count > 0)
              .map((g) => (
                <section key={g.key} className="border-b border-line last:border-0">
                  <Link href={g.href} className="flex items-center gap-2 px-4 pt-3 pb-1.5 text-sm font-semibold hover:underline">
                    <ArtIcon name={ART[g.key] ?? "today"} className="size-7 shrink-0" />
                    {g.title}
                    <span className="tabular ml-auto shrink-0 text-xs whitespace-nowrap text-muted">ดูทั้งหมด {g.count}</span>
                  </Link>
                  <ul>
                    {g.items.map((r) => (
                      <li key={r.key} className="flex items-center pr-2 hover:bg-canvas">
                        <Link href={r.href} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4">
                          <span className="grid h-9 w-16 shrink-0 grid-cols-1 items-center rounded-lg text-center bg-canvas px-1 text-xs font-bold">
                            <span className="truncate">{r.code}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{r.title}</span>
                            <span className="block truncate text-xs text-muted">{r.sub}</span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-0.5">
                            {r.amount && <span className={clsx("tabular text-xs font-semibold", r.tone === "bad" && "text-bad")}>{r.amount}</span>}
                            <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", PILL[r.tone])}>{r.pill}</span>
                          </span>
                          {!r.payHref && !r.phone && <ChevronRight className="size-4 shrink-0 text-muted" />}
                        </Link>
                        {r.payHref && (
                          <Link
                            href={r.payHref}
                            className="ml-1 grid size-10 shrink-0 place-items-center rounded-lg text-ink hover:bg-brand-soft"
                            aria-label={`รับเงิน ${r.code} ${r.title}`}
                            title="รับเงิน"
                          >
                            <Wallet className="size-4" />
                          </Link>
                        )}
                        {r.phone && (
                          <a
                            href={`tel:${r.phone}`}
                            className="grid size-10 shrink-0 place-items-center rounded-lg text-ink hover:bg-brand-soft"
                            aria-label={`โทรหา ${r.title}`}
                            title={`โทร ${r.phone}`}
                          >
                            <Phone className="size-4" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))
          )}
        </div>
      )}
    </div>
  );
}
