"use client";

import clsx from "clsx";
import { ArrowLeft, FileSignature, LayoutGrid, Loader2, ReceiptText, Search, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { searchAll, type SearchHit, type SearchResult } from "@/lib/search";

const noopSubscribe = () => () => {};

const GROUPS: { key: keyof SearchResult; label: string; icon: LucideIcon }[] = [
  { key: "tenants", label: "ผู้เช่า", icon: Users },
  { key: "units", label: "ของให้เช่า", icon: LayoutGrid },
  { key: "invoices", label: "บิล", icon: ReceiptText },
  { key: "contracts", label: "สัญญา", icon: FileSignature },
];

/**
 * ค้นหาทั้งแอป (ผู้เช่า เบอร์โทร รหัสห้อง เลขบิล เลขสัญญา) จากแถบบน
 * มือถือ: เปิดเต็มจอ ช่องพิมพ์อยู่บนสุด ผลลัพธ์ไม่ถูกคีย์บอร์ดบัง · คอม: กล่องกลางจอ กด Ctrl+K หรือ / เพื่อเปิด
 */
export function GlobalSearch({ variant = "icon" }: { variant?: "icon" | "bar" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const open = () => {
    dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.focus());
  };
  const close = () => dialog.current?.close();

  // Ctrl/⌘+K หรือ / (ตอนไม่ได้พิมพ์อยู่ในช่องไหน) เปิดค้นหา · ปุ่มนี้มีทั้งบนแถบข้าง (คอม) และหัวจอ (มือถือ) ให้ฟังแค่ตัวเดียว
  useEffect(() => {
    if (variant !== "bar") return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant]);

  // พิมพ์หยุด 250ms ค่อยค้น · ผลของคำค้นเก่าที่มาช้ากว่าไม่ทับผลล่าสุด
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const search = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    const term = value.trim();
    const id = ++seq.current;
    if (term.length < 2) {
      setRes(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(() => {
      searchAll(term)
        .then((r) => id === seq.current && setRes(r))
        .catch(() => id === seq.current && setRes({ tenants: [], units: [], invoices: [], contracts: [] }))
        .finally(() => id === seq.current && setLoading(false));
    }, 250);
  };

  const total = res ? GROUPS.reduce((a, g) => a + res[g.key].length, 0) : 0;

  return (
    <>
      {variant === "bar" ? (
        <button
          type="button"
          onClick={open}
          className="flex h-10 w-full items-center gap-2.5 rounded-xl bg-white/10 px-3 text-sm text-white/60 transition hover:bg-white/15 hover:text-white"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">ค้นหา</span>
          <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-medium">Ctrl K</kbd>
        </button>
      ) : (
        <button
          type="button"
          onClick={open}
          aria-label="ค้นหา"
          className="grid size-10 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
        >
          <Search className="size-5" />
        </button>
      )}
      {mounted &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label="ค้นหา"
            onClick={(e) => e.target === e.currentTarget && close()}
            onClose={() => search("")}
            className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink backdrop:bg-ink/40 sm:mx-auto sm:mt-[10vh] sm:h-auto sm:max-h-[75vh] sm:max-w-xl sm:rounded-2xl sm:shadow-2xl"
          >
            <div className="flex h-full flex-col sm:max-h-[75vh]">
              <div className="flex items-center gap-1 border-b border-line px-2 py-2" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
                <button type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink sm:hidden" aria-label="ปิด">
                  <ArrowLeft className="size-5" />
                </button>
                <Search className="ml-2 hidden size-5 shrink-0 text-muted sm:block" />
                <input
                  ref={input}
                  type="search"
                  autoFocus
                  value={q}
                  onChange={(e) => search(e.target.value)}
                  placeholder="ชื่อผู้เช่า เบอร์โทร รหัสห้อง เลขบิล"
                  enterKeyHint="search"
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
                />
                {loading ? (
                  <Loader2 className="mr-3 size-5 shrink-0 animate-spin text-muted" />
                ) : (
                  q && (
                    <button type="button" onClick={() => (search(""), input.current?.focus())} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink" aria-label="ล้างคำค้น">
                      <X className="size-5" />
                    </button>
                  )
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
                {!res ? (
                  <p className="px-5 py-8 text-center text-sm text-muted">พิมพ์อย่างน้อย 2 ตัวอักษร เช่น ชื่อ “สมชาย” เบอร์ “0812” หรือรหัสห้อง “A101”</p>
                ) : total === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-muted">ไม่พบ “{q.trim()}” · ลองพิมพ์ให้สั้นลง หรือค้นด้วยเบอร์โทร</p>
                ) : (
                  GROUPS.filter((g) => res[g.key].length).map((g) => (
                    <section key={g.key} className="py-1.5">
                      <h3 className="flex items-center gap-1.5 px-5 pt-2 pb-1 text-xs font-semibold text-muted">
                        <g.icon className="size-3.5" /> {g.label}
                      </h3>
                      <ul>
                        {res[g.key].map((h) => (
                          <Hit key={h.href} hit={h} onPick={close} />
                        ))}
                      </ul>
                    </section>
                  ))
                )}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}

function Hit({ hit, onPick }: { hit: SearchHit; onPick: () => void }) {
  return (
    <li>
      <Link href={hit.href} onClick={onPick} className={clsx("block px-5 py-2.5 transition hover:bg-canvas active:bg-canvas focus-visible:bg-canvas focus-visible:outline-none")}>
        <span className="block truncate font-medium">{hit.title}</span>
        {hit.detail && <span className="block truncate text-xs text-muted">{hit.detail}</span>}
      </Link>
    </li>
  );
}
