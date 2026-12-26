"use client";

import clsx from "clsx";
import { Check, CircleAlert, X } from "lucide-react";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * ข้อความเด้งล่างจอ (toast) + "เลิกทำ" แทนการถามยืนยันก่อนลบ
 *
 * deleteWithUndo: ซ่อนแถวทันที (เปลี่ยนก่อน) แล้วรอ 5 วินาทีค่อยลบจริงที่เซิร์ฟเวอร์ · กด "เลิกทำ" = แถวกลับมา ไม่ลบ
 * ลบไม่สำเร็จ = แถวกลับมาเอง พร้อมแจ้งเหตุ · ปิดแท็บ/ออกจากหน้าเว็บระหว่างรอ = ลบทันที (ไม่ค้าง)
 * เก็บสถานะไว้ระดับโมดูล จึงอยู่ข้ามการเปลี่ยนหน้าในแอป
 */
type ToastItem = { id: number; message: string; tone: "ok" | "bad" | "info"; undo?: () => void; ms: number };

let toasts: ToastItem[] = [];
let hidden = new Set<string>();
const NONE: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const pending = new Map<number, { run: () => void; timer: ReturnType<typeof setTimeout> }>();
let seq = 0;

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(message: string, opts: { tone?: ToastItem["tone"]; undo?: () => void; ms?: number } = {}) {
  const id = ++seq;
  const ms = opts.ms ?? (opts.undo ? 5000 : 3000);
  // ซ้อนได้ไม่เกิน 3 อัน (อันเก่าสุดออกก่อน)
  toasts = [...toasts.slice(-2), { id, message, tone: opts.tone ?? "ok", undo: opts.undo, ms }];
  emit();
  setTimeout(() => dismiss(id), ms);
  return id;
}

function setHidden(key: string, on: boolean) {
  hidden = new Set(hidden);
  if (on) hidden.add(key);
  else hidden.delete(key);
  emit();
}

/** แถวนี้ถูกซ่อนไว้ระหว่างรอลบ (ใช้ซ่อนแถวในรายการทันทีที่กดลบ) */
export function useHiddenRow(key: string) {
  return useSyncExternalStore(
    subscribe,
    () => hidden.has(key),
    () => false,
  );
}

/** แถวทั้งหมดที่ซ่อนไว้ระหว่างรอลบ (หน้าที่ต้องเลือกคน/รายการถัดไปแทนแถวที่ซ่อน) */
export function useHiddenRows(): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribe,
    () => hidden,
    () => NONE,
  );
}

/** ห่อแถวในรายการ (ใช้ได้จาก Server Component): ซ่อนทันทีระหว่างรอลบ/เพิ่งทำเสร็จ */
export function HideIfDeleting({ id, children }: { id: string; children: ReactNode }) {
  return useHiddenRow(id) ? null : children;
}

/** เปลี่ยนก่อน (optimistic): ซ่อนแถวทันทีหลังทำรายการสำเร็จ ระหว่างรอหน้าโหลดข้อมูลใหม่ · คืนเองหลัง ms */
export function hideRow(key: string, ms = 8000) {
  setHidden(key, true);
  setTimeout(() => setHidden(key, false), ms);
}

export function deleteWithUndo({
  key,
  message,
  commit,
  restore,
}: {
  /** คีย์ของแถวที่จะซ่อน (เช่น id) · ไม่ใส่ = ไม่ซ่อนแถว (ใช้ restore คืนค่าเองแทน) */
  key?: string;
  message: string;
  /** ลบจริง · คืน { error } ถ้าไม่สำเร็จ */
  commit: () => Promise<{ error?: string } | null | undefined | void>;
  /** เรียกเมื่อกดเลิกทำ หรือลบไม่สำเร็จ */
  restore?: () => void;
}) {
  if (key) setHidden(key, true);
  const back = () => {
    if (key) setHidden(key, false);
    restore?.();
  };
  let id = 0;
  const run = async () => {
    pending.delete(id);
    try {
      const res = await commit();
      if (res && res.error) {
        back();
        toast(res.error, { tone: "bad" });
      }
      // ลบสำเร็จ: ปล่อยให้แถวซ่อนไว้ จนหน้าโหลดข้อมูลใหม่ (แถวหายไปจริง)
    } catch {
      back();
      toast("ลบไม่สำเร็จ ลองใหม่อีกครั้ง", { tone: "bad" });
    }
  };
  id = toast(message, {
    undo: () => {
      const p = pending.get(id);
      if (p) clearTimeout(p.timer);
      pending.delete(id);
      back();
      dismiss(id);
    },
  });
  pending.set(id, { run, timer: setTimeout(run, 5000) });
}

/** ปิดแท็บหรือออกจากเว็บระหว่างรอ: ลบที่ค้างไว้ทันที */
function flush() {
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.run();
  }
}

const EMPTY: ToastItem[] = [];

/** วางครั้งเดียวใน layout · มือถือ: อยู่เหนือแถบเมนูล่าง ใกล้นิ้วโป้ง · คอม: ล่างกลางจอ */
export function Toaster() {
  const items = useSyncExternalStore(
    subscribe,
    () => toasts,
    () => EMPTY,
  );
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);
  if (!mounted) return null;
  return createPortal(
    <div
      className="no-print pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6"
      aria-live="polite"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === "bad" ? "alert" : "status"}
          className="toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink py-2 pr-2 pl-4 text-sm text-white shadow-xl"
        >
          {t.tone === "bad" ? (
            <CircleAlert className="size-5 shrink-0 text-red-300" />
          ) : (
            <Check className="size-5 shrink-0 text-brand" strokeWidth={2.5} />
          )}
          <span className="min-w-0 flex-1 py-1.5">{t.message}</span>
          {t.undo ? (
            <button
              type="button"
              onClick={t.undo}
              className="min-h-10 shrink-0 rounded-xl px-3 font-semibold text-brand transition hover:bg-white/10 active:bg-white/15"
            >
              เลิกทำ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="ปิด"
              className={clsx("grid size-10 shrink-0 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white")}
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      ))}
    </div>,
    document.body,
  );
}
