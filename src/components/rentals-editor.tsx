"use client";

import clsx from "clsx";
import { ArrowLeft, ChevronDown, ChevronRight, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CATEGORY_ICON } from "@/components/category-icon";
import { Field } from "@/components/ui";
import { CATEGORIES, type Category, categoryInfo, KIND_LABEL, kindOf, RENT_KINDS } from "@/lib/categories";
import { baht } from "@/lib/format";
import { MISC_HINT, presetHint } from "@/lib/onboarding";
import {
  entryCodes,
  entryCount,
  entryFromType,
  hasBookingTerms,
  MAX_ENTRIES,
  MAX_PER_ENTRY,
  newEntry,
  type KnownType,
  type RentalEntry,
} from "@/lib/rental-entries";

let seq = 0;
const nextKey = () => `e${++seq}`;

/**
 * เลือกสิ่งที่จะให้เช่า แล้วตั้งค่าเอง: แตะหมวด → ใช้แบบที่มี หรือสร้างแบบใหม่ → จำนวน ราคา
 * ค่าทั้งหมดส่งในช่องซ่อน name="items" (JSON) · ตรวจซ้ำที่เซิร์ฟเวอร์ด้วย parseEntries
 * branchPrice = ราคาที่แก้ใช้กับทั้งสาขา (สาขาใหม่) · ไม่ใช่ = ใช้เฉพาะชิ้นที่เพิ่มครั้งนี้
 */
export function RentalsEditor({
  types,
  taken = [],
  entries,
  onChange,
  startCategory = null,
  branchPrice = false,
}: {
  types: KnownType[];
  /** รหัสที่มีอยู่แล้วในสาขานี้ */
  taken?: string[];
  entries: RentalEntry[];
  onChange: (list: RentalEntry[]) => void;
  startCategory?: Category | null;
  branchPrice?: boolean;
}) {
  // กำลังเลือก: grid = เลือกหมวด · หมวด = เลือกแบบในหมวดนั้น · null = ปิด (ยังไม่มีรายการ = กางตารางหมวดให้เอง)
  const [picking, setPicking] = useState<"grid" | Category | null>(startCategory && types.some((t) => t.category === startCategory) ? startCategory : null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const open = picking ?? (entries.length === 0 ? "grid" : null);
  const used = new Set(entries.map((e) => e.typeCode));
  const prefixes = [...types.flatMap((t) => [t.prefix, t.code]), ...entries.map((e) => e.prefix)];

  const add = (e: RentalEntry) => {
    onChange([...entries, e]);
    setJustAdded(e.key);
    setPicking(null);
  };
  const pickCategory = (c: Category) => {
    if (types.some((t) => t.category === c && !used.has(t.code))) setPicking(c);
    else add(newEntry(c, prefixes, nextKey()));
  };

  return (
    <div className="space-y-4">
      <input type="hidden" name="items" value={JSON.stringify(entries)} />

      {entries.map((e) => (
        <EntryCard
          key={e.key}
          entry={e}
          taken={[...taken, ...entries.filter((x) => x.key !== e.key && x.names !== null).flatMap((x) => entryCodes(x, []))]}
          autoFocus={justAdded === e.key}
          branchPrice={branchPrice}
          onChange={(patch) => onChange(entries.map((x) => (x.key === e.key ? { ...x, ...patch } : x)))}
          onRemove={() => onChange(entries.filter((x) => x.key !== e.key))}
        />
      ))}

      {open === "grid" && (
        <section className="card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{entries.length ? "เพิ่มอะไรอีก" : "จะให้เช่าอะไร"}</h2>
            {entries.length > 0 && (
              <button type="button" onClick={() => setPicking(null)} className="btn btn-ghost btn-sm -my-1.5 -mr-2">
                ยกเลิก
              </button>
            )}
          </div>
          {RENT_KINDS.map((k) => (
            <div key={k} className="mt-4">
              {k !== "misc" && <h3 className="mb-2 text-xs font-semibold text-muted">{KIND_LABEL[k]}</h3>}
              <div className={clsx("grid gap-2", k !== "misc" && "grid-cols-3 sm:grid-cols-5")}>
                {CATEGORIES.filter((c) => c.kind === k).map((c) => {
                  const Icon = CATEGORY_ICON[c.key];
                  const have = types.filter((t) => t.category === c.key).length;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => pickCategory(c.key)}
                      className={clsx(
                        "relative flex items-center gap-2 rounded-2xl border border-line bg-surface text-sm leading-tight font-medium transition hover:border-ink/40 active:scale-[0.97]",
                        k === "misc" ? "min-h-16 px-3 py-2 text-left" : "min-h-24 flex-col justify-center px-1.5 py-3 text-center",
                      )}
                    >
                      <span className="grid size-11 place-items-center rounded-xl bg-brand-soft">
                        <Icon className={k === "misc" ? "size-9" : "size-6"} strokeWidth={1.7} />
                      </span>
                      {k === "misc" ? (
                        <span>
                          {c.label}
                          <span className="mt-1 block text-xs font-normal text-muted">{MISC_HINT}</span>
                        </span>
                      ) : (
                        c.label
                      )}
                      {have > 0 && (
                        <span className="tabular absolute top-1.5 right-1.5 rounded-full bg-ink px-1.5 text-[0.6875rem] leading-5 font-semibold text-white" title={`มีอยู่แล้ว ${have} แบบ`}>
                          {have}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {open && open !== "grid" && (
        <section className="card overflow-hidden">
          <div className="flex items-center gap-1 border-b border-line py-2 pr-4 pl-2">
            <button type="button" onClick={() => setPicking("grid")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/5" aria-label="กลับไปเลือกหมวด">
              <ArrowLeft className="size-5" />
            </button>
            <h2 className="font-semibold">{categoryInfo(open).label}</h2>
          </div>
          <ul className="divide-y divide-line">
            {types
              .filter((t) => t.category === open && !used.has(t.code))
              .map((t) => (
                <PickRow
                  key={t.code}
                  title={t.name}
                  sub={
                    <>
                      <span className="tabular">{baht(t.price)}</span>
                      {t.period === "day" ? "/วัน" : "/เดือน"}
                      {t.size && ` · ${t.size}`}
                    </>
                  }
                  badge={t.prefix}
                  onClick={() => add(entryFromType(t, nextKey()))}
                />
              ))}
            <PickRow title="สร้างแบบใหม่" sub="ตั้งชื่อ ราคา และวิธีคิดเงินเอง" badge={<Plus className="size-5" />} brand onClick={() => add(newEntry(open, prefixes, nextKey()))} />
          </ul>
        </section>
      )}

      {!open && entries.length < MAX_ENTRIES && (
        <button
          type="button"
          onClick={() => setPicking("grid")}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-card border border-dashed border-ink/30 bg-surface/60 text-sm font-semibold transition hover:border-ink hover:bg-surface"
        >
          <Plus className="size-4.5" /> เพิ่มอย่างอื่นอีก
        </button>
      )}
    </div>
  );
}

function PickRow({ title, sub, badge, brand, onClick }: { title: string; sub: React.ReactNode; badge: React.ReactNode; brand?: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas/60 active:bg-canvas sm:px-5">
        <span className={clsx("grid h-10 min-w-12 shrink-0 place-items-center rounded-lg px-1.5 text-sm font-bold", brand ? "bg-brand" : "bg-brand-soft")}>{badge}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          <span className="block text-xs text-muted">{sub}</span>
        </span>
        <ChevronRight className="size-4.5 shrink-0 text-muted" />
      </button>
    </li>
  );
}

const toNum = (v: string) => (v.trim() === "" ? null : Number(v));

function EntryCard({
  entry: e,
  taken,
  autoFocus,
  branchPrice,
  onChange,
  onRemove,
}: {
  entry: RentalEntry;
  taken: string[];
  autoFocus: boolean;
  branchPrice: boolean;
  onChange: (patch: Partial<RentalEntry>) => void;
  onRemove: () => void;
}) {
  const info = categoryInfo(e.category);
  const Icon = CATEGORY_ICON[e.category];
  const hint = presetHint(e.category);
  const fresh = !e.typeCode;
  const codes = entryCodes(e, taken);
  const n = entryCount(e);
  const per = e.period === "day" ? "วัน" : "เดือน";
  const place = kindOf(e.category) === "place";
  const how =
    e.period === "month" ? "ทำสัญญา ระบบออกบิลให้ทุกเดือน" : place ? "เก็บเงินเป็นวัน ได้ใบเสร็จทันที ไม่ต้องทำสัญญา" : "จองวัน ส่งของ รับคืน";

  return (
    <section className="card overflow-hidden" aria-label={e.name || info.label}>
      <div className="flex items-center gap-3 border-b border-line py-2.5 pr-2 pl-4 sm:pl-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand">
          <Icon className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{fresh ? info.label : e.name}</h2>
          <p className="truncate text-xs text-muted">{fresh ? "แบบใหม่" : `${info.label}${e.size ? ` · ${e.size}` : ""}`}</p>
        </div>
        <button type="button" onClick={onRemove} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-bad-soft hover:text-bad" aria-label={`เอา${e.name || info.label}ออก`}>
          <Trash2 className="size-4.5" />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {fresh && (
          <>
            <Field label="ชื่อ" required>
              <input
                required
                maxLength={60}
                // เพิ่งแตะเลือกหมวดมา: พิมพ์ชื่อต่อได้เลย
                autoFocus={autoFocus}
                value={e.name}
                onChange={(x) => onChange({ name: x.target.value })}
                placeholder={hint.name}
                className="input"
              />
            </Field>
            <div>
              <div className="label">คิดเงินแบบไหน</div>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-line/60 p-1">
                {(["month", "day"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={e.period === p}
                    onClick={() => onChange({ period: p })}
                    className={clsx("min-h-10 rounded-lg text-sm font-medium transition", e.period === p ? "bg-surface shadow-sm" : "text-muted")}
                  >
                    {p === "month" ? "รายเดือน" : "รายวัน"}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted">{how}</p>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          {e.names === null ? (
            <div>
              <label htmlFor={`count-${e.key}`} className="label">
                จำนวน ({info.unit})<span className="ml-0.5 text-bad">*</span>
              </label>
              <div data-field-box className="flex items-stretch overflow-hidden rounded-xl border border-line bg-surface has-aria-invalid:border-bad focus-within:border-ink focus-within:ring-2 focus-within:ring-brand/60">
                <StepButton label="ลดจำนวน" disabled={(e.count ?? 0) <= 1} onClick={() => onChange({ count: Math.max(1, (e.count ?? 1) - 1) })}>
                  <Minus className="size-4" />
                </StepButton>
                <input
                  id={`count-${e.key}`}
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={MAX_PER_ENTRY}
                  step={1}
                  aria-label={`จำนวน (${info.unit})`}
                  value={e.count ?? ""}
                  onChange={(x) => onChange({ count: toNum(x.target.value) })}
                  placeholder="0"
                  className="tabular w-full min-w-0 [appearance:textfield] bg-transparent py-2.5 text-center text-base font-semibold outline-none sm:text-sm [&::-webkit-inner-spin-button]:appearance-none"
                />
                <StepButton label="เพิ่มจำนวน" disabled={(e.count ?? 0) >= MAX_PER_ENTRY} onClick={() => onChange({ count: (e.count ?? 0) + 1 })}>
                  <Plus className="size-4" />
                </StepButton>
              </div>
            </div>
          ) : (
            <div>
              <div className="label">จำนวน</div>
              <div className="tabular flex h-[2.875rem] items-center rounded-xl bg-canvas px-3.5 text-sm font-semibold">
                {n} {info.unit}
              </div>
            </div>
          )}
          <Field label={`ราคา (บาท/${per})`} required>
            <input
              type="number"
              inputMode="decimal"
              required
              min={fresh ? 1 : 0}
              step="0.01"
              value={e.price ?? ""}
              onChange={(x) => onChange({ price: toNum(x.target.value) })}
              placeholder={hint.price}
              className="input tabular font-semibold"
            />
          </Field>
        </div>

        {codes.length > 0 && (
          <p className="tabular rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-2">
            จะได้{" "}
            <b className="text-ink">
              {codes.length === 1 ? codes[0] : e.names !== null ? `${codes.slice(0, 3).join(", ")}${codes.length > 3 ? " …" : ""}` : `${codes[0]} ถึง ${codes.at(-1)}`}
            </b>
            {e.price ? (
              <>
                {" "}
                <span className="whitespace-nowrap">
                  · เช่าเต็ม {baht(e.price * n)}/{per}
                </span>
              </>
            ) : null}
          </p>
        )}

        {hasBookingTerms(e) && fresh && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="มัดจำต่อชิ้น" hint="เว้นว่าง = ไม่มี">
              <input type="number" inputMode="decimal" min={0} step="0.01" value={e.deposit ?? ""} onChange={(x) => onChange({ deposit: toNum(x.target.value) })} className="input tabular" />
            </Field>
            <Field label="คืนช้า ปรับวันละ" hint="เว้นว่าง = ไม่ปรับ">
              <input type="number" inputMode="decimal" min={0} step="0.01" value={e.lateFee ?? ""} onChange={(x) => onChange({ lateFee: toNum(x.target.value) })} className="input tabular" />
            </Field>
          </div>
        )}

        <details className="group">
          <summary className="-my-2 inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-2 select-none [&::-webkit-details-marker]:hidden">
            ตั้งค่าเพิ่ม <span className="font-normal text-muted">({fresh ? "ขนาด รหัส ตั้งชื่อเอง" : "ตั้งชื่อเอง"})</span>
            <ChevronDown className="size-4 text-muted transition group-open:rotate-180" />
          </summary>
          <div className="space-y-4 pt-3">
            {fresh && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="ขนาด / รายละเอียด">
                  <input maxLength={60} value={e.size} onChange={(x) => onChange({ size: x.target.value })} placeholder={place ? hint.size : "เช่น ไซซ์ M"} className="input" />
                </Field>
                <Field label="อักษรหน้ารหัส" required>
                  <input
                    required
                    maxLength={6}
                    autoCapitalize="characters"
                    value={e.prefix}
                    onChange={(x) => onChange({ prefix: x.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                    className="input tabular uppercase"
                  />
                </Field>
              </div>
            )}
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input type="checkbox" checked={e.names !== null} onChange={(x) => onChange({ names: x.target.checked ? codes.join("\n") : null })} className="size-5 accent-ink" />
              ตั้งชื่อทีละ{info.unit}เอง
            </label>
            {e.names !== null && (
              <Field label={`ชื่อหรือรหัส (บรรทัดละ 1 ${info.unit})`} required hint="ชื่อละไม่เกิน 20 ตัวอักษร">
                <textarea required rows={5} value={e.names} onChange={(x) => onChange({ names: x.target.value })} className="input uppercase" />
              </Field>
            )}
            {!fresh && <p className="text-xs text-muted">{branchPrice ? "ราคานี้ใช้เฉพาะสาขาใหม่นี้" : "แก้ราคาตรงนี้ = ใช้เฉพาะที่เพิ่มครั้งนี้ ของเดิมราคาเท่าเดิม"}</p>}
          </div>
        </details>
      </div>
    </section>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="grid w-11 shrink-0 place-items-center text-ink hover:bg-canvas active:bg-line disabled:opacity-30">
      {children}
    </button>
  );
}
