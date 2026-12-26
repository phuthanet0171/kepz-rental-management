"use client";

import clsx from "clsx";
import { Eye, FileText, MoreHorizontal, Phone, Printer, ReceiptText, UserRound, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** ไอคอนส่งเป็นชื่อ (ส่ง component จาก Server Component ไม่ได้) */
const ICONS = { wallet: Wallet, phone: Phone, view: Eye, file: FileText, print: Printer, receipt: ReceiptText, user: UserRound } satisfies Record<string, LucideIcon>;
export type RowAction = { label: string; href: string; icon: keyof typeof ICONS; tone?: "brand" | "ink" | "ok" | "muted" };

const TONE = {
  brand: "bg-brand text-ink",
  ink: "bg-ink text-white",
  ok: "bg-ok text-white",
  muted: "bg-ink-2 text-white",
};
const SLOT = 76; // ความกว้างปุ่มที่โผล่ตอนปัด (px)

const MenuCtx = createContext<(() => void) | null>(null);
/** แถวที่เปิดค้างอยู่ (ปัดเปิดแถวใหม่ = ปิดแถวเก่า) */
let closeOpen: (() => void) | null = null;

/**
 * แถวในรายการบนมือถือ: ปัดซ้ายเห็นปุ่มลัด · กดค้างเปิดเมนูลัด (สั่นเบาๆ) · ปุ่ม ⋯ (RowMenuButton) เปิดเมนูเดียวกัน
 * ท่าทางเป็นทางลัดเท่านั้น ทุกอย่างกดจากปุ่มปกติได้เสมอ · คอม: คลิกขวาเปิดเมนูได้
 */
export function SwipeRow({
  actions,
  title,
  className,
  itemClassName,
  children,
}: {
  actions: RowAction[];
  /** หัวเมนูลัด (เช่น ชื่อผู้เช่า · เลขบิล) */
  title: string;
  className?: string;
  /** คลาสของกรอบนอกสุด (เช่น การ์ดแยกใบ) */
  itemClassName?: string;
  children: ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const [menu, setMenu] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null } | null>(null);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const swallowClick = useRef(false);
  const shown = actions.slice(0, 3);
  const max = shown.length * SLOT;

  const close = () => setDx(0);
  useEffect(() => {
    if (dx === 0) return;
    closeOpen?.();
    closeOpen = close;
    const off = (e: PointerEvent) => !(e.target as Element).closest("[data-swipe-open]") && close();
    window.addEventListener("pointerdown", off);
    return () => {
      window.removeEventListener("pointerdown", off);
      if (closeOpen === close) closeOpen = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dx === 0]);

  const openMenu = () => {
    setDx(0);
    setMenu(true);
  };

  return (
    <MenuCtx.Provider value={openMenu}>
      <li className={clsx("relative overflow-hidden", itemClassName)} data-swipe-open={dx !== 0 || undefined}>
        {/* ปุ่มที่ซ่อนอยู่ด้านขวา โผล่เมื่อปัดซ้าย */}
        <div className={clsx("absolute inset-y-0 right-0 flex transition-[visibility] duration-200", dx === 0 && "invisible")} aria-hidden={dx === 0}>
          {shown.map((a) => {
            const Icon = ICONS[a.icon];
            return (
              <Link
                key={a.href + a.label}
                href={a.href}
                tabIndex={dx === 0 ? -1 : 0}
                onClick={close}
                className={clsx("flex flex-col items-center justify-center gap-1 text-xs font-semibold", TONE[a.tone ?? "ink"])}
                style={{ width: SLOT }}
              >
                <Icon className="size-5" />
                {a.label}
              </Link>
            );
          })}
        </div>
        {/* ชั้นนอกพื้นขาวทึบเสมอ (ปิดปุ่มที่ซ่อนอยู่) · หน้าตาแถวและสีตอนชี้เมาส์อยู่ชั้นใน
            เดิมรวมเป็นชั้นเดียว: hover:bg-canvas/60 ของหน้าที่เรียกใช้มาแทนพื้นทึบ เลยเห็นปุ่มปัดทะลุบนคอม (แก้ 21 ธ.ค. 2569) */}
        <div
          className={clsx(
            "relative h-full bg-surface select-none [-webkit-touch-callout:none] [touch-action:pan-y]",
            !drag && "transition-transform duration-200 ease-out",
          )}
          style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
          onPointerDown={(e) => {
            if (e.pointerType !== "touch") return;
            start.current = { x: e.clientX, y: e.clientY, base: dx, axis: null };
            swallowClick.current = false;
            clearTimeout(press.current);
            press.current = setTimeout(() => {
              // กดค้าง: เปิดเมนูลัด (ไม่นับเป็นการแตะเปิดรายการ)
              swallowClick.current = true;
              start.current = null;
              navigator.vibrate?.(12);
              openMenu();
            }, 480);
          }}
          onPointerMove={(e) => {
            const s = start.current;
            if (!s) return;
            const mx = e.clientX - s.x;
            const my = e.clientY - s.y;
            if (!s.axis && Math.hypot(mx, my) > 8) {
              s.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
              clearTimeout(press.current);
            }
            if (s.axis !== "x") return;
            swallowClick.current = true;
            setDrag(true);
            setDx(Math.max(-max - 24, Math.min(0, s.base + mx)));
          }}
          onPointerUp={() => {
            clearTimeout(press.current);
            const s = start.current;
            start.current = null;
            setDrag(false);
            if (s?.axis === "x") setDx((d) => (d < -max / 2 ? -max : 0));
          }}
          onPointerCancel={() => {
            clearTimeout(press.current);
            start.current = null;
            setDrag(false);
            setDx((d) => (d < -max / 2 ? -max : 0));
          }}
          onClickCapture={(e) => {
            // หลังปัดหรือกดค้าง ไม่ให้ไปเปิดหน้ารายการ · แถวที่เปิดค้าง แตะ = ปิด
            if (swallowClick.current || dx !== 0) {
              e.preventDefault();
              e.stopPropagation();
              swallowClick.current = false;
              if (dx !== 0) close();
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === "touch") return;
            openMenu();
          }}
        >
          <div className={className}>{children}</div>
        </div>
      </li>
      {menu && <ActionMenu title={title} actions={actions} onClose={() => setMenu(false)} />}
    </MenuCtx.Provider>
  );
}

/** ปุ่ม ⋯ ในแถว เปิดเมนูลัดเดียวกับการกดค้าง (สำหรับคนที่ไม่รู้ว่ากดค้าง/ปัดได้) */
export function RowMenuButton({ className }: { className?: string }) {
  const open = useContext(MenuCtx);
  if (!open) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        open();
      }}
      aria-label="ตัวเลือกเพิ่มเติม"
      className={clsx("relative z-10 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-ink/5 hover:text-ink", className)}
    >
      <MoreHorizontal className="size-5" />
    </button>
  );
}

function ActionMenu({ title, actions, onClose }: { title: string; actions: RowAction[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/40 sm:m-auto sm:max-w-sm sm:rounded-3xl"
    >
      <div className="px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <span className="min-w-0 truncate text-sm font-semibold text-muted">{title}</span>
          <button type="button" onClick={() => ref.current?.close()} aria-label="ปิด" className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5">
            <X className="size-5" />
          </button>
        </div>
        <ul className="grid gap-1">
          {actions.map((a) => {
            const Icon = ICONS[a.icon];
            return (
              <li key={a.href + a.label}>
                <Link
                  href={a.href}
                  onClick={() => ref.current?.close()}
                  className="flex min-h-13 items-center gap-3 rounded-2xl px-3 text-base font-medium transition hover:bg-canvas active:bg-canvas"
                >
                  <span className={clsx("grid size-9 place-items-center rounded-xl", TONE[a.tone ?? "ink"])}>
                    <Icon className="size-[18px]" />
                  </span>
                  {a.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>,
    document.body,
  );
}
