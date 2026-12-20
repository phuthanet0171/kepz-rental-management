"use client";

/**
 * แก้สัญญาแบบเลือกข้อ: ส่วนหลักระบบใส่ให้ · ข้อตกลงอื่นติ๊กเปิด/ปิด แก้ทีละข้อ เลื่อนลำดับ เพิ่มข้อเอง
 * ใช้ทั้งหน้าตั้งค่า > สัญญาเช่า และขั้นตรวจสัญญาตอนตั้งค่าครั้งแรก
 */

import clsx from "clsx";
import { ArrowDown, ArrowUp, Check, GripVertical, Lock, PencilLine, Plus, RotateCcw, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { Category } from "@/lib/categories";
import {
  CLAUSE_COUNT_MAX,
  CLAUSE_TEXT_MAX,
  CLAUSE_TITLE_MAX,
  type Clause,
  type ClauseDoc,
  clauseNumbers,
  type ContractPeriod,
  coreSections,
  libraryClause,
} from "@/lib/contract-clauses";
import { ALL_FIELDS } from "@/lib/contract-template";

const FIELD_RE = /\{([^{}\n]{1,40})\}/g;

/** ข้อความของข้อ: ช่องข้อมูลแสดงเป็นค่าตัวอย่างไฮไลต์เหลือง (ยังไม่มีข้อมูล = จุดไข่ปลา) */
function SampleText({ text, samples }: { text: string; samples: Record<string, string> }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(FIELD_RE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = m[1].trim();
    const known = ALL_FIELDS.has(key);
    const v = samples[key];
    out.push(
      <mark
        key={m.index}
        title={known ? `ระบบเติมให้: ${key}` : `ระบบไม่รู้จัก “${key}”`}
        className={clsx("rounded px-0.5", known ? "bg-brand-soft text-ink" : "bg-bad-soft text-bad")}
      >
        {known ? v || "……" : `{${key}}`}
      </mark>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <span className="whitespace-pre-line">{out}</span>;
}

export function ClauseEditor({
  doc,
  onChange,
  category,
  period,
  samples,
  groups,
}: {
  doc: ClauseDoc;
  onChange: (doc: ClauseDoc) => void;
  category: Category;
  period: ContractPeriod;
  /** ค่าตัวอย่างของช่องข้อมูล (แสดงแทน {ชื่อช่อง}) */
  samples: Record<string, string>;
  /** ช่องข้อมูลที่แทรกได้ */
  groups: { title: string; fields: string[] }[];
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const numbers = clauseNumbers(doc);
  const clauses = doc.clauses;

  const set = (next: Clause[]) => onChange({ v: 1, clauses: next });
  const patch = (id: string, p: Partial<Clause>) => set(clauses.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= clauses.length) return;
    const next = [...clauses];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  // ลบข้อ: ไม่ถามยืนยัน มี "เลิกทำ" ล่างจอแทน (ข้อกลับมาที่ตำแหน่งเดิม)
  const latest = useRef(clauses);
  useEffect(() => {
    latest.current = clauses;
  });
  // ลากเรียงลำดับด้วยที่จับ ⋮⋮ (นิ้วหรือเมาส์) · ปุ่ม ↑↓ ยังใช้ได้เสมอ · ที่จับกดลูกศรขึ้น/ลงบนคีย์บอร์ดได้
  const [dragId, setDragId] = useState<string | null>(null);
  const moveTo = (from: number, to: number) => {
    const now = latest.current;
    if (from === to || from < 0 || to < 0 || to >= now.length) return;
    const next = [...now];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    latest.current = next;
    set(next);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!dragId) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-clause]");
    const now = latest.current;
    const from = now.findIndex((c) => c.id === dragId);
    const to = over ? now.findIndex((c) => c.id === over.dataset.clause) : -1;
    if (to >= 0 && to !== from) moveTo(from, to);
  };
  const remove = (id: string) => {
    const i = clauses.findIndex((c) => c.id === id);
    const gone = clauses[i];
    set(clauses.filter((c) => c.id !== id));
    setEditing(null);
    toast(`ลบข้อ “${gone?.title || "ไม่มีชื่อ"}” แล้ว`, {
      undo: () => {
        const now = latest.current;
        if (!gone || now.some((c) => c.id === id)) return;
        set([...now.slice(0, i), gone, ...now.slice(i)]);
      },
    });
  };
  const add = () => {
    const id = `c-${Date.now().toString(36)}`;
    set([...clauses, { id, on: true, title: "", text: "" }]);
    setEditing(id);
  };
  /** แทรก {ชื่อช่อง} ตรงตำแหน่งเคอร์เซอร์ */
  const insertField = (c: Clause, key: string) => {
    const el = textRef.current;
    const token = `{${key}}`;
    const at = el ? el.selectionStart : c.text.length;
    const end = el ? el.selectionEnd : c.text.length;
    const text = (c.text.slice(0, at) + token + c.text.slice(end)).slice(0, CLAUSE_TEXT_MAX);
    patch(c.id, { text });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  return (
    <div className="space-y-3">
      {/* ส่วนหลัก: ระบบสร้างจากข้อมูลจริงทุกครั้งที่พิมพ์ */}
      <div className="rounded-2xl border border-line bg-canvas/60 p-3.5 sm:p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="size-4 text-muted" /> ข้อ 1–3 ระบบใส่ให้อัตโนมัติ
        </p>
        <p className="mt-0.5 text-xs text-muted">ใช้ข้อมูลจริงของสัญญาแต่ละฉบับ ไม่ต้องแก้</p>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {coreSections(period).map((s, i) => (
            <li key={s.title} className="text-ink-2">
              <b className="font-medium text-ink">{i === 0 ? "คู่สัญญา" : `ข้อ ${i} ${s.title}`}</b>
              <span className="block text-xs text-muted">{s.desc}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-baseline justify-between gap-2 pt-1">
        <p className="font-semibold">ข้อตกลง</p>
        <p className="text-xs text-muted">ติ๊ก = ใส่ในสัญญา · ลาก ⋮⋮ = ย้ายข้อ</p>
      </div>

      <ul className="space-y-2">
        {clauses.map((c, i) => {
          const open = editing === c.id;
          const base = libraryClause(c.id, category, period);
          const changed = base && (base.title !== c.title || base.text !== c.text);
          return (
            <li
              key={c.id}
              data-clause={c.id}
              className={clsx(
                "rounded-2xl border bg-white transition",
                open ? "border-ink shadow-sm" : c.on ? "border-line" : "border-dashed border-line bg-white/60",
                dragId === c.id && "relative z-10 scale-[1.02] border-ink shadow-lg",
              )}
            >
              <div className="flex items-start gap-2 p-3 sm:gap-3 sm:p-3.5">
                {!open && (
                  <button
                    type="button"
                    aria-label={`ลากเพื่อย้ายข้อ “${c.title || "ข้อที่เพิ่มเอง"}” (หรือกดลูกศรขึ้น/ลง)`}
                    className="-my-1.5 -ml-2.5 grid h-10 w-10 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink active:cursor-grabbing"
                    onPointerDown={(e) => {
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {}
                      setDragId(c.id);
                      navigator.vibrate?.(8);
                    }}
                    onPointerMove={onDragMove}
                    onPointerUp={() => setDragId(null)}
                    onPointerCancel={() => setDragId(null)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                        e.preventDefault();
                        move(i, e.key === "ArrowUp" ? -1 : 1);
                      }
                    }}
                  >
                    <GripVertical className="size-4" />
                  </button>
                )}
                {/* พื้นที่กด 40px (ช่องติ๊กเห็น 20px) ระยะขอบติดลบไม่ให้ดันข้อความ */}
                <label className="-mx-2.5 -my-2 grid size-10 shrink-0 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    checked={c.on}
                    onChange={(e) => patch(c.id, { on: e.target.checked })}
                    className="size-5 accent-ink"
                    aria-label={`ใส่ข้อ “${c.title || "ข้อที่เพิ่มเอง"}” ในสัญญา`}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <p className={clsx("text-sm font-semibold", !c.on && "text-muted")}>
                    {numbers[i] ? <span className="text-muted">ข้อ {numbers[i]} · </span> : null}
                    {c.title || <span className="text-muted">ข้อที่เพิ่มเอง (ยังไม่มีชื่อ)</span>}
                    {changed && <span className="ml-1.5 text-xs font-normal text-muted">· แก้แล้ว</span>}
                  </p>
                  {!open && (
                    <p className={clsx("mt-0.5 text-sm leading-relaxed", c.on ? "text-ink-2" : "text-muted")}>
                      {c.text ? <SampleText text={c.text} samples={samples} /> : <span className="text-muted">ยังไม่มีข้อความ</span>}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {!open && (
                    <>
                      <button
                        type="button"
                        onClick={() => move(i, -1)}
                        disabled={i === 0}
                        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-30 max-sm:hidden"
                        aria-label="เลื่อนขึ้น"
                      >
                        <ArrowUp className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(i, 1)}
                        disabled={i === clauses.length - 1}
                        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-30 max-sm:hidden"
                        aria-label="เลื่อนลง"
                      >
                        <ArrowDown className="size-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditing(open ? null : c.id)}
                    className={clsx(
                      "inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium",
                      open ? "bg-ink text-white" : "text-ink-2 hover:bg-canvas",
                    )}
                  >
                    {open ? <Check className="size-4" /> : <PencilLine className="size-4" />}
                    {open ? "เสร็จ" : "แก้"}
                  </button>
                </div>
              </div>

              {open && (
                <div className="space-y-3 border-t border-line px-3 pt-3 pb-3.5 sm:px-3.5">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-muted">ชื่อข้อ</span>
                    <input
                      value={c.title}
                      onChange={(e) => patch(c.id, { title: e.target.value.slice(0, CLAUSE_TITLE_MAX) })}
                      className="input"
                      placeholder="เช่น ที่จอดรถของผู้เช่า"
                      autoFocus={!c.title}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-muted">ข้อความ</span>
                    <textarea
                      ref={textRef}
                      value={c.text}
                      onChange={(e) => patch(c.id, { text: e.target.value.slice(0, CLAUSE_TEXT_MAX) })}
                      rows={4}
                      className="input min-h-28 py-2.5 leading-relaxed"
                      placeholder="พิมพ์ข้อตกลงเป็นภาษาธรรมดาได้เลย"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value=""
                      onChange={(e) => e.target.value && insertField(c, e.target.value)}
                      className="input h-10 w-auto min-w-0 flex-1 py-0 text-sm sm:flex-none"
                      aria-label="แทรกข้อมูลที่ระบบเติมให้"
                    >
                      <option value="">+ แทรกข้อมูลอัตโนมัติ (เช่น ชื่อผู้เช่า)</option>
                      {groups.map((g) => (
                        <optgroup key={g.title} label={g.title}>
                          {g.fields.map((f) => (
                            <option key={f} value={f}>
                              {f}
                              {samples[f] ? ` — ${samples[f].slice(0, 30)}` : ""}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  {c.text && (
                    <p className="rounded-xl bg-canvas px-3 py-2 text-sm leading-relaxed">
                      <span className="mb-0.5 block text-xs text-muted">ในสัญญาจะเป็น</span>
                      <SampleText text={c.text} samples={samples} />
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {base ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={!changed}
                        onClick={() => patch(c.id, { title: base.title, text: base.text })}
                      >
                        <RotateCcw className="size-3.5" /> ใช้ข้อความเดิม
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline btn-sm text-bad" onClick={() => remove(c.id)}>
                        <Trash2 className="size-3.5" /> ลบข้อนี้
                      </button>
                    )}
                    <div className="flex gap-1 sm:hidden">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, -1)} disabled={i === 0}>
                        <ArrowUp className="size-3.5" /> ขึ้น
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => move(i, 1)}
                        disabled={i === clauses.length - 1}
                      >
                        <ArrowDown className="size-3.5" /> ลง
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={add}
        disabled={clauses.length >= CLAUSE_COUNT_MAX}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line py-3 text-sm font-semibold text-ink-2 transition hover:border-ink hover:text-ink"
      >
        <Plus className="size-4" /> เพิ่มข้อของคุณเอง
      </button>
      <p className="text-xs text-muted">
        <span className="rounded bg-brand-soft px-1">ไฮไลต์เหลือง</span> = ข้อมูลที่ระบบเติมให้ตอนพิมพ์ · จุดไข่ปลา = ยังไม่มีข้อมูล
        เว้นให้เขียนด้วยมือ
      </p>
    </div>
  );
}
