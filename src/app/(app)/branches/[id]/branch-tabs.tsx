"use client";

import clsx from "clsx";
import { useSearchParams } from "next/navigation";
import type { KeyboardEvent, ReactNode } from "react";
import { FormActions } from "@/components/ui";

export type BranchTab = { key: string; label: string; /** เรื่องที่ค้างในแท็บนี้ (จุดแดงบนชื่อแท็บ) */ alert?: string; panel: ReactNode; /** ปุ่มหลักของแท็บ: มือถือติดล่างจอ · คอมอยู่ขวาของแท็บ */ action: ReactNode };

/** แท็บของหน้าจัดการสาขา: สลับทันทีไม่โหลดใหม่ · จำแท็บไว้ใน URL (?tab=) กดย้อนกลับมาแล้วอยู่แท็บเดิม */
export function BranchTabs({ tabs }: { tabs: BranchTab[] }) {
  const asked = useSearchParams().get("tab");
  const on = Math.max(0, tabs.findIndex((t) => t.key === asked));

  const go = (i: number) => {
    const url = new URL(window.location.href);
    if (i === 0) url.searchParams.delete("tab");
    else url.searchParams.set("tab", tabs[i].key);
    // ส่ง state ที่ยังมี __NA ของ Next กลับไป = Next คิดว่าเป็นของตัวเอง ไม่บอก useSearchParams ว่า URL เปลี่ยน
    // (Next ใส่คืนให้เอง · ค่าอื่น เช่นของ nav-trail ต้องคงไว้ ปุ่มย้อนกลับจึงถูกหน้า)
    window.history.replaceState({ ...window.history.state, __NA: undefined }, "", url);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = { ArrowRight: on + 1, ArrowLeft: on - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = (to + tabs.length) % tabs.length;
    go(i);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[i]?.focus();
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="เรื่องของสาขา"
        onKeyDown={onKey}
        className="card my-3 grid gap-1 rounded-[18px] p-[5px] sm:my-4 lg:w-full lg:max-w-xl"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t, i) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={i === on}
            aria-controls={`panel-${t.key}`}
            tabIndex={i === on ? 0 : -1}
            onClick={() => go(i)}
            className={clsx(
              "relative min-h-11 rounded-[13px] px-0.5 text-[13px] font-semibold whitespace-nowrap transition min-[360px]:text-sm",
              i === on ? "bg-brand text-[#111]" : "text-ink-2 hover:bg-canvas",
            )}
          >
            {t.label}
            {t.alert && (
              <>
                <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-bad ring-2 ring-white" />
                <span className="sr-only"> ({t.alert})</span>
              </>
            )}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`} hidden={i !== on} className="branch-panel">
          {t.panel}
        </div>
      ))}
      <FormActions className="branch-action">
        {tabs.map((t, i) => (
          <div key={t.key} hidden={i !== on} className="grid">
            {t.action}
          </div>
        ))}
      </FormActions>
    </>
  );
}
