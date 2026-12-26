"use client";

import clsx from "clsx";
import { Check, ChevronDown, LayoutGrid, MapPin, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** เมนูที่สลับสาขาแล้วอยู่เมนูเดิมต่อได้ (หน้ารายละเอียดของสาขาเก่า → หน้ารายการของเมนูนั้น) */
const SECTIONS = ["/contracts", "/bookings", "/units", "/tenants", "/invoices", "/payments", "/expenses", "/staff", "/quotations", "/reports"];

function sectionOf(pathname: string) {
  return SECTIONS.find((s) => pathname === s || pathname.startsWith(`${s}/`)) ?? "/";
}

/**
 * ตัวเลือกสาขาด้านบน (กิจการที่มีหลายสาขา): เลือกแล้วทุกเมนูแสดงเฉพาะของสาขานั้น
 * สลับผ่าน /branch/<id> ซึ่งจำสาขาไว้ใน cookie แล้วพากลับเมนูเดิม
 */
export function BranchSwitcher({
  current,
  branches,
  owner,
  compact,
}: {
  current: { id: string; name: string } | null;
  branches: { id: string; name: string }[];
  owner: boolean;
  /** แถบบนมือถือ: ปุ่มเล็ก */
  compact?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const box = useRef<HTMLDivElement>(null);
  const next = encodeURIComponent(sectionOf(pathname));

  // ปิดเมื่อกดที่อื่น / กด Esc / เปลี่ยนหน้า
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const label = current?.name ?? "ทุกสาขา";
  // แถบบนมือถือ (compact): ย่อได้ ชื่อสาขาตัดเป็น … ไม่ดันทับปุ่มค้นหาบนจอแคบ
  return (
    <div ref={box} className={clsx("relative", compact ? "min-w-0" : "w-full")}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "flex items-center gap-2 text-left transition",
          compact
            ? "w-full max-w-[11rem] min-h-10 rounded-full bg-white/10 py-1.5 pr-2.5 pl-3 text-xs font-semibold text-white active:bg-white/20"
            : "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 hover:bg-white/10",
        )}
      >
        {!compact && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-ink">
            {current ? <MapPin className="size-4" /> : <LayoutGrid className="size-4" />}
          </span>
        )}
        <span className="min-w-0 flex-1">
          {!compact && <span className="block text-[11px] leading-tight text-white/50">{current ? "สาขาที่ทำงานอยู่" : "ดูอยู่"}</span>}
          <span className={clsx("block truncate", !compact && "text-sm font-semibold text-white")}>{label}</span>
        </span>
        <ChevronDown className={clsx("size-4 shrink-0 text-white/60 transition", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute z-50 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface p-1 text-ink shadow-xl",
            compact ? "left-1/2 w-64 -translate-x-1/2" : "inset-x-0",
          )}
        >
          <div className="px-3 pt-2 pb-1 text-xs font-semibold text-muted">เลือกสาขาที่จะทำงาน</div>
          {branches.map((b) => (
            // <a> ไม่ใช่ Link: สลับสาขาต้องโหลดหน้าใหม่ทั้งหน้า (Link อาจแสดงหน้าเดิมจากแคชของเบราว์เซอร์)
            <a
              key={b.id}
              role="menuitem"
              href={`/branch/${b.id}?next=${next}`}
              onClick={close}
              className={clsx(
                "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-canvas",
                current?.id === b.id && "font-semibold",
              )}
            >
              <MapPin className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
              {current?.id === b.id && <Check className="size-4 shrink-0" />}
            </a>
          ))}
          <div className="my-1 border-t border-line" />
          <a
            role="menuitem"
            // รายงานดูทุกสาขารวมกันได้ จึงอยู่หน้าเดิม · เมนูอื่นไปหน้าภาพรวม
            href={sectionOf(pathname) === "/reports" ? `/branch/all?next=${next}` : "/branch/all"}
            onClick={close}
            className={clsx("flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-canvas", !current && "font-semibold")}
          >
            <LayoutGrid className="size-4 shrink-0 text-muted" />
            <span className="flex-1">ภาพรวมทุกสาขา</span>
            {!current && <Check className="size-4 shrink-0" />}
          </a>
          {owner && (
            <Link role="menuitem" href="/branches" onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-canvas hover:text-ink">
              <Settings2 className="size-4 shrink-0" />
              เพิ่ม / แก้ไขสาขา
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
