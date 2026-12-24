"use client";

import clsx from "clsx";
import { Building2, Check, ChevronDown, Droplets, MapPin, Minus, Plus, Trash2, Zap } from "lucide-react";
import { type ReactNode, type RefObject, useState } from "react";
import { CATEGORY_ICON, KIND_TINT } from "@/components/category-icon";
import { BANKS, bankAccountError, formatBankAccount } from "@/lib/banks";
import { categoryInfo, PICK_GROUPS } from "@/lib/categories";
import {
  BUSINESS_TYPES,
  type BusinessType,
  type Draft,
  type FloorSpec,
  NO_FLOORS,
  type Period,
  PERIOD_LABEL,
  type RentalGroup,
  type BranchDraft,
  branchCodes,
  branchCounts,
  branchNames,
  canFloor,
  cleanRate,
  groupFlow,
  isMulti,
  money,
  parseRate,
  presetHint,
  setFloors,
  setMulti,
  syncFloors,
  uid,
} from "@/lib/onboarding";
import { formatPhone, formatPromptpay, promptpayError } from "@/lib/thai-validate";
import { FloorRows } from "./floor-rows";
import { toneOf } from "./tones";

export type Errors = Record<string, string>;
type StepProps = {
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  errors: Errors;
  headRef: RefObject<HTMLHeadingElement | null>;
};

const TYPE_ICON = CATEGORY_ICON;

/** หัวข้อหน้า: สั้น บรรทัดเดียว · คำอธิบายแสดงบนจอใหญ่ (keepSub = จำเป็นต้องรู้ แสดงบนมือถือด้วย) */
export function Head({
  headRef,
  title,
  sub,
  keepSub,
}: {
  headRef: StepProps["headRef"];
  title: string;
  sub?: string;
  keepSub?: boolean;
}) {
  return (
    <div className="mb-4 sm:mb-7">
      <h1
        ref={headRef}
        tabIndex={-1}
        className="text-[1.45rem] leading-[1.25] font-bold tracking-tight text-balance outline-none sm:text-[2.1rem]"
      >
        {title}
      </h1>
      {sub && (
        <p className={clsx("mt-1.5 max-w-2xl text-[15px] leading-relaxed text-muted sm:mt-2.5 sm:text-[17px]", !keepSub && "max-sm:hidden")}>
          {sub}
        </p>
      )}
    </div>
  );
}

function Err({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <span role="alert" className="mt-1.5 block text-sm font-medium text-bad">
      {msg}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="label text-[15px]">{label}</span>
      {children}
      {error ? (
        <Err msg={error} />
      ) : (
        hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>
      )}
    </label>
  );
}

/** กล่องขาวรอบเนื้อหาของแต่ละหน้า (ทุกหน้าหน้าตาเดียวกัน) */
export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "rounded-[1.75rem] border border-line bg-white p-5 shadow-[0_1px_0_rgb(0_0_0/0.02)] sm:p-7",
        className,
      )}
    >
      {children}
    </div>
  );
}

const Optional = () => (
  <span className="ml-1 font-normal text-muted">(ไม่บังคับ)</span>
);

/* ===== ขั้นที่ 1: กิจการ ===== */
export function BusinessStep({ draft, update, errors, headRef }: StepProps) {
  const types = draft.business.types;
  const toggle = (k: BusinessType) =>
    update((d) => ({
      ...d,
      business: {
        ...d.business,
        types: d.business.types.includes(k)
          ? d.business.types.filter((t) => t !== k)
          : [...d.business.types, k],
      },
    }));

  return (
    <>
      <Head headRef={headRef} title="กิจการของคุณ" sub="ชื่อนี้ขึ้นบนบิลและใบเสร็จ แก้ทีหลังได้ในหน้าตั้งค่า" />
      <Card className="space-y-5 sm:space-y-7">
        <Field label="ชื่อกิจการ" error={errors["business.name"]}>
          {/* ไม่ autoFocus: แป้นพิมพ์มือถือจะบังปุ่มเลือกด้านล่าง */}
          <input
            value={draft.business.name}
            onChange={(e) =>
              update((d) => ({
                ...d,
                business: { ...d.business, name: e.target.value },
              }))
            }
            aria-invalid={Boolean(errors["business.name"]) || undefined}
            maxLength={80}
            className="input h-12 text-lg sm:h-13 sm:text-lg"
            placeholder="เช่น หอพักบ้านสุขใจ"
          />
        </Field>

        <fieldset>
          <legend className="label text-[15px]">
            ให้เช่าอะไรบ้าง{" "}
            <span className="font-normal text-muted">เลือกได้หลายอย่าง</span>
          </legend>
          {/* 2 กลุ่ม ช่องเท่ากันหมด (ตาราง .pick-grid) */}
          <div
            className="space-y-4 pt-1.5 outline-none"
            aria-invalid={Boolean(errors["business.types"]) || undefined}
            tabIndex={errors["business.types"] ? -1 : undefined}
          >
            {PICK_GROUPS.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <p className="mb-2 text-sm font-semibold text-muted">{g.label}</p>
                <div className="pick-grid">
                  {BUSINESS_TYPES.filter((t) => g.kinds.includes(t.kind)).map(({ key, label, kind }) => {
                    const Icon = TYPE_ICON[key];
                    const on = types.includes(key);
                    return (
                      <label
                        key={key}
                        className={clsx(
                          "relative flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-2 text-center transition select-none has-focus-visible:ring-2 has-focus-visible:ring-brand sm:min-h-28",
                          on ? "border-ink bg-brand-soft" : "border-line bg-white hover:border-ink/30",
                        )}
                      >
                        <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(key)} />
                        <span className={clsx("grid size-12 shrink-0 place-items-center rounded-2xl", KIND_TINT[kind])}>
                          <Icon className="size-9" />
                        </span>
                        <span className="text-[13px] leading-tight font-semibold text-balance">{label}</span>
                        {on && (
                          <span aria-hidden className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-ink text-brand">
                            <Check className="size-3" strokeWidth={3.5} />
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <Err msg={errors["business.types"]} />
        </fieldset>
      </Card>
    </>
  );
}

/* ===== ติดต่อ ที่อยู่ และจำนวนสาขา (ไม่บังคับ) ===== */
export function ContactStep({ draft, update, headRef }: StepProps) {
  const multi = isMulti(draft);
  return (
    <>
      <Head headRef={headRef} title="เบอร์โทรและที่อยู่" sub="ขึ้นบนหัวบิล ใบเสร็จ และสัญญา ใส่ทีหลังในหน้าตั้งค่าได้" />
      <Card className="space-y-6 sm:space-y-7">
        <fieldset>
          <legend className="label text-[15px]">ให้เช่ากี่ที่</legend>
          <div className="grid grid-cols-2 gap-2 sm:max-w-md" role="radiogroup" aria-label="ให้เช่ากี่ที่">
            {([false, true] as const).map((v) => {
              const Icon = v ? Building2 : MapPin;
              return (
                <button
                  key={String(v)}
                  type="button"
                  role="radio"
                  aria-checked={multi === v}
                  onClick={() => update((d) => setMulti(d, v))}
                  className={clsx(
                    "flex h-13 items-center justify-center gap-2 rounded-2xl border-2 font-semibold transition",
                    multi === v ? "border-ink bg-brand-soft" : "border-line bg-white text-ink-2 hover:border-ink/30",
                  )}
                >
                  <Icon className="size-5" /> {v ? "หลายสาขา" : "ที่เดียว"}
                </button>
              );
            })}
          </div>
          {multi && <p className="mt-2 text-sm text-muted">หน้าถัดไปให้ตั้งชื่อแต่ละสาขา</p>}
        </fieldset>
        <Field label="เบอร์โทร">
          <input
            value={draft.business.phone}
            onChange={(e) =>
              update((d) => ({
                ...d,
                business: { ...d.business, phone: e.target.value },
              }))
            }
            onBlur={(e) => {
              const v = formatPhone(e.target.value);
              if (v !== e.target.value)
                update((d) => ({ ...d, business: { ...d.business, phone: v } }));
            }}
            inputMode="tel"
            autoComplete="tel"
            className="input h-12 sm:max-w-xs"
            placeholder="08x-xxx-xxxx"
          />
        </Field>
        <Field label={multi ? "ที่อยู่สาขาแรก" : "ที่อยู่"}>
          <textarea
            value={draft.branch.address}
            onChange={(e) =>
              update((d) => ({
                ...d,
                branch: { ...d.branch, address: e.target.value },
              }))
            }
            rows={3}
            autoComplete="street-address"
            className="input"
            placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด"
          />
        </Field>
      </Card>
    </>
  );
}

/* ===== สาขา (เฉพาะกิจการหลายสาขา) ===== */
export function BranchesStep({ draft, update, errors, headRef }: StepProps) {
  const more = draft.branches ?? [];
  const setMore = (id: string, patch: Partial<BranchDraft>) =>
    update((d) => ({ ...d, branches: (d.branches ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const add = () => update((d) => ({ ...d, branches: [...(d.branches ?? []), { id: uid(), name: "", address: "" }] }));
  // ลบสาขา: เอาจำนวนของสาขานั้นออกจากทุกแบบด้วย
  const remove = (id: string) =>
    update((d) => ({
      ...d,
      branches: (d.branches ?? []).filter((b) => b.id !== id),
      groups: d.groups.map((g) => {
        const drop = <T,>(m?: Record<string, T>) => m && Object.fromEntries(Object.entries(m).filter(([k]) => k !== id));
        return { ...g, split: drop(g.split), floors: drop(g.floors) };
      }),
    }));
  return (
    <>
      <Head headRef={headRef} title="ชื่อแต่ละสาขา" sub="ตั้งให้จำง่าย เช่น ชื่อย่านหรือชื่อถนน" />
      <div className="space-y-3 sm:space-y-4">
        <BranchCard
          n={1}
          name={draft.branch.name}
          nameError={errors["branch.name"]}
          onName={(name) => update((d) => ({ ...d, branch: { ...d.branch, name } }))}
          autoFocus
        />
        {more.map((b, i) => (
          <BranchCard
            key={b.id}
            n={i + 2}
            name={b.name}
            address={b.address}
            nameError={errors[`b.${b.id}.name`]}
            onName={(name) => setMore(b.id, { name })}
            onAddress={(address) => setMore(b.id, { address })}
            onRemove={() => remove(b.id)}
          />
        ))}
        {/* ตั้งค่าครั้งแรกได้ไม่เกิน 20 สาขา (ตรงกับ finishOnboarding) ที่เหลือเพิ่มในหน้าสาขา */}
        {more.length + 1 < 20 ? (
          <button
            type="button"
            onClick={add}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/25 py-4 font-semibold text-ink-2 transition hover:border-ink hover:bg-white hover:text-ink"
          >
            <Plus className="size-5" /> เพิ่มสาขา
          </button>
        ) : (
          <p className="text-center text-sm text-muted">ตั้งค่าครั้งแรกได้ 20 สาขา สาขาที่เหลือเพิ่มได้ในหน้า “สาขา” หลังตั้งค่าเสร็จ</p>
        )}
      </div>
    </>
  );
}

function BranchCard({
  n,
  name,
  address,
  nameError,
  onName,
  onAddress,
  onRemove,
  autoFocus,
}: {
  n: number;
  name: string;
  /** ไม่ส่ง onAddress = ไม่ถามที่อยู่ (สาขาแรกกรอกแล้วในหน้าก่อน) */
  address?: string;
  nameError?: string;
  onName: (v: string) => void;
  onAddress?: (v: string) => void;
  onRemove?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="rounded-3xl border border-line bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-7 grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-brand">{n}</span>
        <div className="min-w-0 flex-1 space-y-4">
          <Field label={`ชื่อสาขาที่ ${n}`} error={nameError}>
            <input
              value={name}
              onChange={(e) => onName(e.target.value)}
              aria-invalid={Boolean(nameError) || undefined}
              autoFocus={autoFocus}
              maxLength={60}
              className="input h-12 text-lg font-semibold"
              placeholder={n === 1 ? "เช่น สาขาพระราม 2" : "เช่น สาขาบางนา"}
            />
          </Field>
          {onAddress && (
            <Field label={<>ที่อยู่<Optional /></>}>
              <textarea
                value={address}
                onChange={(e) => onAddress(e.target.value)}
                rows={2}
                className="input"
                placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด"
              />
            </Field>
          )}
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="mt-6 grid size-12 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-bad-soft hover:text-bad"
            aria-label={`ลบสาขาที่ ${n}`}
          >
            <Trash2 className="size-5" />
          </button>
        )}
      </div>
    </div>
  );
}

/* ===== ขั้นที่ 2: รายการเช่า ===== */
export function UnitsStep({
  draft,
  update,
  errors,
  headRef,
  category,
}: StepProps & { category: BusinessType }) {
  const setGroup = (id: string, patch: Partial<RentalGroup>) =>
    update((d) => ({
      ...d,
      // จำนวนของเลขห้องตามชั้น คิดจากจำนวนชั้นเสมอ
      groups: d.groups.map((g) => (g.id === id ? syncFloors({ ...g, ...patch }) : g)),
    }));
  const remove = (id: string) =>
    update((d) => ({ ...d, groups: d.groups.filter((g) => g.id !== id) }));
  const add = (category: BusinessType) =>
    update((d) => {
      const used = new Set(d.groups.map((g) => g.prefix));
      const prefix =
        "ABCDEFGHJKLMNPQRSTUVWXYZ".split("").find((c) => !used.has(c)) ?? "X";
      const same = d.groups.find((g) => g.category === category);
      const period: Period =
        same?.period ??
        (category === "vehicle" ||
        category === "equipment" ||
        category === "misc" ||
        category === "market"
          ? "day"
          : "month");
      return {
        ...d,
        groups: [
          ...d.groups,
          // ชื่อ จำนวน ราคา ว่างไว้ให้กรอกเอง
          {
            id: uid(),
            category,
            name: "",
            prefix,
            count: 0,
            price: 0,
            period,
            size: "",
            ...(same?.floors ? { floors: { "": NO_FLOORS } } : {}),
          },
        ],
      };
    });

  // หน้านี้แสดงเฉพาะหมวดเดียว (หลายหมวด = หลายหน้า ไม่ปนกัน)
  const cats = new Set<BusinessType>([
    ...draft.business.types,
    ...draft.groups.map((g) => g.category),
  ]);
  const multi = cats.size > 1;
  const info = BUSINESS_TYPES.find((t) => t.key === category);
  const label = info?.label ?? "อื่นๆ";
  const list = draft.groups.filter((g) => g.category === category);

  return (
    <>
      <Head
        headRef={headRef}
        title={multi ? label : "สิ่งที่ให้เช่า"}
        sub="ราคาเท่ากันรวมเป็นแบบเดียว ราคาต่างกันแยกเป็นอีกแบบ"
      />
      <section aria-label={label} className="space-y-3 sm:space-y-4">
        {list.map((g) => (
          <GroupCard
            key={g.id}
            g={g}
            draft={draft}
            tone={toneOf(draft, g.id)}
            errors={errors}
            onChange={(p) => setGroup(g.id, p)}
            onRemove={list.length > 1 ? () => remove(g.id) : undefined}
          />
        ))}
        <button
          type="button"
          onClick={() => add(category)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/25 py-4 font-semibold text-ink-2 transition hover:border-ink hover:bg-white hover:text-ink"
        >
          <Plus className="size-5" />{" "}
          {multi ? `เพิ่ม${label}อีกแบบ` : "เพิ่มอีกแบบ"}
        </button>
        <Err msg={errors.groups} />
      </section>
    </>
  );
}

function GroupCard({
  g,
  draft,
  tone,
  errors,
  onChange,
  onRemove,
}: {
  g: RentalGroup;
  draft: Draft;
  tone: string;
  errors: Errors;
  onChange: (p: Partial<RentalGroup>) => void;
  onRemove?: () => void;
}) {
  const e = (k: string) => errors[`g.${g.id}.${k}`];
  const hint = presetHint(g.category, draft.business.name);
  const more = draft.branches ?? [];
  const counts = branchCounts(g, draft);
  const names = branchNames(draft);
  const floor = !!g.floors;
  const unit = categoryInfo(g.category).unit;
  // ตัวอย่างรหัส: สาขาแรกที่มีของ (ทุกสาขาเริ่มนับใหม่)
  const shown = Math.max(0, counts.findIndex((n) => n > 0));
  const codes = branchCodes(draft, shown)[g.id] ?? [];
  const total = counts.reduce((a, n) => a + n, 0);
  const keyOf = (i: number) => (i === 0 ? "" : more[i - 1].id);
  const specOf = (i: number) => g.floors?.[keyOf(i)] ?? NO_FLOORS;
  const setCount = (i: number, n: number) => {
    const v = Math.min(500, Math.max(0, Math.floor(n) || 0));
    if (i === 0) onChange({ count: v });
    else onChange({ split: { ...g.split, [more[i - 1].id]: v } });
  };
  const setSpec = (i: number, patch: Partial<FloorSpec>) => onChange({ floors: setFloors(g, keyOf(i), patch).floors });
  return (
    <div className="rounded-3xl border border-line bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {/* ช่องกรอกต้องเห็นเป็นกล่องเสมอ (ห้ามทำเป็นข้อความที่ต้องเดาว่าแตะแก้ได้) */}
          <label className="block">
            <span className="mb-1.5 flex items-center gap-2 text-sm text-muted">
              <i
                aria-hidden
                className={clsx("size-3 rounded-[4px] border-2", tone)}
              />
              ชื่อ{canFloor(g.category) ? "แบบห้อง" : "รายการเช่า"}
            </span>
            <input
              value={g.name}
              onChange={(ev) => onChange({ name: ev.target.value })}
              aria-invalid={Boolean(e("name")) || undefined}
              placeholder={hint.name}
              maxLength={40}
              className="input h-12 text-lg font-semibold placeholder:text-sm placeholder:font-normal max-[359px]:placeholder:text-xs"
            />
          </label>
          <Err msg={e("name")} />
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="mt-6 grid size-12 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-bad-soft hover:text-bad"
            aria-label={`ลบ ${g.name || "แบบนี้"}`}
          >
            <Trash2 className="size-5" />
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">ราคา{unit && `ต่อ${unit}`}</span>
          <span className="relative block">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-muted">
              ฿
            </span>
            <input
              value={g.price || ""}
              onChange={(ev) =>
                onChange({
                  price: Math.max(
                    0,
                    Number(ev.target.value.replace(/[^\d.]/g, "")) || 0,
                  ),
                })
              }
              inputMode="decimal"
              aria-invalid={Boolean(e("price")) || undefined}
              placeholder={hint.price}
              className="input tabular h-12 pl-8 text-lg font-semibold"
            />
          </span>
          <Err msg={e("price")} />
        </label>
        <div>
          <span className="mb-1.5 block text-sm text-muted">คิดราคา</span>
          <Segment
            label="คิดราคา"
            value={g.period}
            options={(Object.keys(PERIOD_LABEL) as Period[]).map((p) => [p, p === "month" ? "เดือน" : "วัน"])}
            onChange={(period) => onChange({ period })}
          />
        </div>
      </div>

      {canFloor(g.category) && (
        <div className="mt-3">
          <span className="mb-1.5 block text-sm text-muted">เลขห้อง</span>
          <Segment
            label="แบบเลขห้อง"
            value={floor ? "floor" : "code"}
            options={[
              ["floor", <>ตามชั้น <span className="tabular font-normal opacity-70">101, 201</span></>],
              ["code", <>เรียงเลข <span className="tabular font-normal opacity-70">{g.prefix || "A"}-01</span></>],
            ]}
            onChange={(v) => onChange(v === "floor" ? { floors: g.floors ?? { "": NO_FLOORS } } : { floors: undefined })}
          />
        </div>
      )}

      {more.length > 0 ? (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm text-muted">จำนวนแต่ละสาขา (ไม่มีเว้นว่างได้)</legend>
          <ul className={clsx("grid gap-2", !floor && "sm:grid-cols-2")}>
            {names.map((name, i) => {
              const label = name.trim() || `สาขาที่ ${i + 1}`;
              return floor ? (
                <li key={i} className="rounded-2xl bg-canvas p-3">
                  <p className="mb-2 truncate text-sm font-semibold">{label}</p>
                  <FloorInputs spec={specOf(i)} onChange={(p) => setSpec(i, p)} invalid={Boolean(e("count"))} />
                </li>
              ) : (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-canvas py-1.5 pr-1.5 pl-3">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
                  <div className="w-32 shrink-0">
                    <CountBox
                      value={counts[i]}
                      onChange={(n) => setCount(i, n)}
                      invalid={Boolean(e("count"))}
                      placeholder="0"
                      label={`จำนวนที่${label}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : (
        <div className="mt-3">
          {floor ? (
            <FloorInputs spec={specOf(0)} onChange={(p) => setSpec(0, p)} invalid={Boolean(e("count"))} />
          ) : (
            <div className="sm:max-w-[calc(50%-0.5rem)]">
              <span className="mb-1.5 block text-sm text-muted">จำนวน{unit && ` (${unit})`}</span>
              <CountBox value={g.count} onChange={(n) => setCount(0, n)} invalid={Boolean(e("count"))} placeholder={hint.count} label="จำนวน" />
            </div>
          )}
        </div>
      )}
      <Err msg={e("count")} />

      {/* เลขที่จะได้จริง เห็นทันทีที่ใส่จำนวน */}
      {codes.length > 0 && (
        <div className="mt-4 rounded-2xl bg-canvas p-3">
          <p className="mb-2 text-sm font-semibold">
            {floor ? "ได้" : "รหัส"} <span className="tabular">{codes[0]}</span>
            {codes.length > 1 && (
              <>
                {" "}
                ถึง <span className="tabular">{codes[codes.length - 1]}</span>
              </>
            )}
            <span className="font-normal text-muted">
              {" "}
              · รวม {total.toLocaleString("th-TH")} {unit}
              {more.length > 0 && ` · ตัวอย่าง${names[shown].trim() || `สาขาที่ ${shown + 1}`}`}
            </span>
          </p>
          {floor ? (
            <FloorRows spec={specOf(shown)} codes={codes} tone={tone} />
          ) : (
            <div className="flex flex-wrap gap-1" aria-hidden>
              {codes.slice(0, 10).map((c, i) => (
                <span
                  key={c}
                  className={clsx("unit-pop tabular rounded-md border-2 px-1.5 py-0.5 text-[11px] font-bold", tone)}
                  style={{ ["--i" as string]: i }}
                >
                  {c}
                </span>
              ))}
              {codes.length > 10 && <span className="self-center px-1 text-xs text-muted">+{codes.length - 10}</span>}
            </div>
          )}
          {floor && <p className="mt-2 text-xs text-muted">บางชั้นห้องไม่เท่ากัน เพิ่มหรือลบห้องทีหลังได้</p>}
        </div>
      )}

      <details className="group mt-3" open={Boolean(e("prefix")) || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-2 select-none hover:text-ink">
          <ChevronDown className="size-4 transition group-open:rotate-180" />
          {floor ? "ใส่ขนาดห้อง" : "แก้รหัสและขนาด"}
          {g.size && <span className="font-normal text-muted">· {g.size}</span>}
        </summary>
        <div className={clsx("mt-1 grid gap-3", !floor && "grid-cols-[6rem_minmax(0,1fr)]")}>
          {!floor && (
            <label className="block">
              <span className="mb-1.5 block text-sm text-muted">อักษรนำหน้า</span>
              <input
                value={g.prefix}
                onChange={(ev) =>
                  onChange({
                    prefix: ev.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 4),
                  })
                }
                aria-invalid={Boolean(e("prefix")) || undefined}
                className="input h-12 text-center font-semibold uppercase"
              />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted">
              ขนาด / รายละเอียด
              <Optional />
            </span>
            <input
              value={g.size}
              onChange={(ev) => onChange({ size: ev.target.value })}
              maxLength={60}
              className="input h-12"
              placeholder={hint.size}
            />
          </label>
        </div>
      </details>
      <Err msg={e("prefix")} />
    </div>
  );
}

/** กี่ชั้น × ชั้นละกี่ห้อง · เริ่มที่ชั้นไหน (ตึกที่ชั้นล่างเป็นร้าน เริ่มที่ชั้น 2) */
function FloorInputs({
  spec,
  onChange,
  invalid,
}: {
  spec: FloorSpec;
  onChange: (p: Partial<FloorSpec>) => void;
  invalid?: boolean;
}) {
  const cap = (n: number) => Math.min(99, Math.max(0, Math.floor(n) || 0));
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <span className="mb-1.5 block text-sm text-muted">กี่ชั้น</span>
        <CountBox value={spec.floors} onChange={(n) => onChange({ floors: cap(n) })} invalid={invalid} placeholder="เช่น 3" label="จำนวนชั้น" />
      </div>
      <div>
        <span className="mb-1.5 block text-sm text-muted">ชั้นละกี่ห้อง</span>
        <CountBox value={spec.per} onChange={(n) => onChange({ per: cap(n) })} invalid={invalid} placeholder="เช่น 8" label="จำนวนห้องต่อชั้น" />
      </div>
      <label className="col-span-2 flex items-center gap-2 text-sm text-ink-2">
        เริ่มที่ชั้น
        <select
          value={spec.from}
          onChange={(ev) => onChange({ from: Number(ev.target.value) })}
          className="input h-11 w-20 py-0 font-semibold"
        >
          {Array.from({ length: 50 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** ปุ่มเลือก 1 จาก 2 ในแถวเดียว */
function Segment<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, ReactNode][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid h-12 grid-cols-2 rounded-xl bg-canvas p-1" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={clsx(
            "min-w-0 truncate rounded-lg px-1 text-sm font-semibold transition",
            value === v ? "bg-white text-ink shadow-sm ring-1 ring-ink/15" : "text-muted hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** ช่องจำนวน มีปุ่ม − + · 0 แสดงเป็นช่องว่างพร้อมคำแนะนำจางๆ (ยังไม่ได้กรอก) */
function CountBox({
  value,
  onChange,
  invalid,
  placeholder,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  invalid?: boolean;
  placeholder?: string;
  label: string;
}) {
  return (
    <div className={clsx("flex h-12 items-center rounded-xl border bg-white", invalid ? "border-bad" : "border-line")}>
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        className="grid h-full w-10 shrink-0 place-items-center text-ink-2 hover:text-ink"
        aria-label={`ลด${label}`}
      >
        <Minus className="size-4" />
      </button>
      <input
        value={value || ""}
        onChange={(ev) => onChange(Number(ev.target.value.replace(/\D/g, "")))}
        inputMode="numeric"
        aria-label={label}
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        className="tabular h-full min-w-0 flex-1 bg-transparent text-center text-lg font-semibold outline-none placeholder:text-base placeholder:font-normal placeholder:text-ink/30"
      />
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="grid h-full w-10 shrink-0 place-items-center text-ink-2 hover:text-ink"
        aria-label={`เพิ่ม${label}`}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/* ===== ขั้นที่ 4: การเก็บเงิน ===== */
/* ===== การเก็บเงิน: รอบบิล (ของเช่ารายเดือน) ===== */
export function BillingStep({ draft, update, headRef }: StepProps) {
  const b = draft.billing;
  const set = (patch: Partial<Draft["billing"]>) =>
    update((d) => ({ ...d, billing: { ...d.billing, ...patch } }));
  const fixed = b.billDay !== "start";
  return (
    <>
      <Head
        headRef={headRef}
        title="รอบบิลรายเดือน"
        sub="ใช้กับทุกสัญญาใหม่ ผู้เช่าคนไหนต่างออกไป ปรับเป็นรายคนได้ตอนทำสัญญา"
      />
      <Card className="space-y-7">
        <fieldset>
          <legend className="label text-[15px]">ออกบิลเมื่อไร</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Choice
              on={fixed}
              onSelect={() =>
                set({ billDay: typeof b.billDay === "number" ? b.billDay : 1 })
              }
              title="วันเดียวกันทุกคน"
              desc="ออกบิลรวบเดียวจบ เดือนแรกคิดตามวันที่อยู่จริง"
            >
              <span className="mt-2 flex items-center gap-2 text-sm whitespace-nowrap">
                ทุกวันที่
                <select
                  value={typeof b.billDay === "number" ? b.billDay : 1}
                  onChange={(e) => set({ billDay: Number(e.target.value) })}
                  onClick={(e) => e.stopPropagation()}
                  disabled={!fixed}
                  className="input h-10 w-20 py-0"
                  aria-label="วันที่ออกบิล"
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                ของเดือน
              </span>
            </Choice>
            <Choice
              on={!fixed}
              onSelect={() => set({ billDay: "start" })}
              title="ตามวันเริ่มสัญญา"
              desc="เริ่มเช่าวันที่ 15 ก็ออกบิลทุกวันที่ 15"
            />
          </div>
        </fieldset>

        <Chips
          label="ให้ผู้เช่าจ่ายภายใน"
          hint="นับจากวันออกบิล เลยกำหนดแล้ว Kepz เตือนให้"
          value={b.dueDays}
          options={[3, 5, 7, 15]}
          unit="วัน"
          onChange={(v) => set({ dueDays: v })}
        />

        <Chips
          label="เก็บเงินประกัน"
          hint="เก็บตอนทำสัญญา คืนตอนย้ายออก"
          value={b.depositMonths}
          options={[0, 1, 2, 3]}
          unit="เดือน"
          zero="ไม่เก็บ"
          onChange={(v) => set({ depositMonths: v })}
        />
      </Card>
    </>
  );
}

/* ===== การเก็บเงิน: ค่าน้ำค่าไฟต่อหน่วย (เฉพาะห้องรายเดือน · ไม่บังคับ) ===== */
export function UtilitiesStep({ draft, update, errors, headRef }: StepProps) {
  const b = draft.billing;
  const rows = [
    { key: "waterRate", label: "ค่าน้ำ", icon: Droplets, hint: "เช่น 18", used: 10 },
    { key: "electricRate", label: "ค่าไฟ", icon: Zap, hint: "เช่น 7", used: 100 },
  ] as const;
  return (
    <>
      <Head headRef={headRef} title="ค่าน้ำ ค่าไฟ หน่วยละกี่บาท" sub="จดเลขมิเตอร์ทุกเดือน แล้ว Kepz คิดเงินใส่บิลให้" />
      <Card className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {rows.map(({ key, label, icon: Icon, hint, used }) => {
            const rate = parseRate(b[key]);
            const err = errors[`billing.${key}`];
            return (
              <label key={key} className="block rounded-2xl border border-line p-4">
                <span className="mb-2.5 flex items-center gap-2 font-semibold">
                  <span className="grid size-9 place-items-center rounded-xl bg-brand-soft">
                    <Icon className="size-5" />
                  </span>
                  {label}
                </span>
                <span className="relative block">
                  <input
                    value={b[key]}
                    onChange={(e) => {
                      const v = cleanRate(e.target.value);
                      update((d) => ({ ...d, billing: { ...d.billing, [key]: v } }));
                    }}
                    inputMode="decimal"
                    aria-invalid={Boolean(err) || undefined}
                    placeholder={hint}
                    className="input tabular h-13 pr-24 text-xl font-semibold"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-sm text-muted">บาท/หน่วย</span>
                </span>
                {err ? (
                  <Err msg={err} />
                ) : (
                  <span className="mt-2 block text-sm text-muted">
                    {rate ? (
                      <>
                        ใช้ {used} หน่วย = <b className="tabular text-ink">{money(rate * used)} บาท</b>
                      </>
                    ) : (
                      "เว้นว่าง = ไม่คิดตามมิเตอร์"
                    )}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        <p className="text-sm text-muted">ขั้นต่ำและราคาแยกสาขา ตั้งเพิ่มทีหลังได้</p>
      </Card>
    </>
  );
}

/* ===== การเก็บเงิน: มัดจำและค่าปรับรายการเช่ารายวัน ===== */
export function ShortFeesStep({ draft, update, headRef }: StepProps) {
  const monthly = draft.groups.some((g) => g.period === "month");
  const shortGroups = draft.groups.filter((g) => groupFlow(g) === "booking");
  const setGroup = (id: string, patch: Partial<RentalGroup>) =>
    update((d) => ({
      ...d,
      groups: d.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  return (
    <>
      <Head
        headRef={headRef}
        title="มัดจำและค่าปรับคืนช้า"
        sub="ตอนคืนของ Kepz หักค่าปรับและบอกยอดคืนมัดจำให้"
      />
      <Card>
        <fieldset className="space-y-3">
          <legend className="label text-[15px]">
            {monthly
              ? "ของที่เช่ารายวัน"
              : "ตั้งต่อชิ้น แก้ได้ทีหลัง"}
          </legend>
          {shortGroups.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl border border-line bg-canvas/60 p-4"
            >
              <p className="font-semibold">
                {g.name || "รายการเช่า"}
                <span className="ml-1.5 font-normal text-muted">
                  ฿{money(g.price)} {PERIOD_LABEL[g.period]}
                </span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <MoneyBox
                  label="มัดจำต่อชิ้น"
                  value={g.deposit ?? 0}
                  onChange={(v) => setGroup(g.id, { deposit: v })}
                />
                <MoneyBox
                  label="คืนช้า ปรับต่อวัน"
                  value={g.lateFee ?? 0}
                  onChange={(v) => setGroup(g.id, { lateFee: v })}
                />
              </div>
            </div>
          ))}
          <p className="text-sm text-muted">ใส่ 0 ถ้าไม่เก็บมัดจำหรือไม่ปรับ</p>
        </fieldset>
      </Card>
    </>
  );
}

/* ===== การเก็บเงิน: ช่องทางรับเงิน (ไม่บังคับ) ===== */
export function PaymentStep({ draft, update, errors, headRef }: StepProps) {
  const b = draft.billing;
  const set = (patch: Partial<Draft["billing"]>) =>
    update((d) => ({ ...d, billing: { ...d.billing, ...patch } }));
  const known = BANKS.some((x) => x.name === b.bank);
  // "ธนาคารอื่น": พิมพ์ชื่อเอง (ชื่อที่พิมพ์ไว้แล้วแต่ไม่อยู่ในรายการ นับเป็นธนาคารอื่น)
  const [other, setOther] = useState(false);
  const typing = !known && (other || b.bank !== "");
  const tile = (on: boolean) =>
    clsx(
      "flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl border-2 px-1 text-[13px] font-semibold transition sm:gap-2 sm:text-sm",
      on ? "border-ink bg-brand-soft" : "border-line bg-white text-ink-2 hover:border-ink/30",
    );
  return (
    <>
      <Head headRef={headRef} title="บัญชีรับเงิน" sub="ขึ้นบนบิลและสัญญา ให้ผู้เช่าโอนถูกบัญชี ใส่ทีหลังในหน้าตั้งค่าได้" />
      <Card className="space-y-6 sm:space-y-7">
        <fieldset>
          <legend className="label text-[15px]">ธนาคาร</legend>
          <div
            className="grid grid-cols-3 gap-2 outline-none"
            role="radiogroup"
            aria-label="ธนาคาร"
            aria-invalid={Boolean(errors["billing.bank"]) || undefined}
            tabIndex={errors["billing.bank"] ? -1 : undefined}
          >
            {BANKS.map((x) => (
              <button
                key={x.name}
                type="button"
                role="radio"
                aria-checked={b.bank === x.name}
                onClick={() => {
                  setOther(false);
                  // แตะซ้ำ = เอาออก (ไม่ใช้บัญชีธนาคาร)
                  set({ bank: b.bank === x.name ? "" : x.name });
                }}
                className={tile(b.bank === x.name)}
              >
                <i aria-hidden className="size-2.5 shrink-0 rounded-full max-[359px]:hidden" style={{ background: x.color }} />
                <span className="truncate">{x.short}</span>
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={typing}
              onClick={() => {
                setOther(!typing);
                set({ bank: "" });
              }}
              className={tile(typing)}
            >
              อื่นๆ
            </button>
          </div>
          {typing && (
            <input
              value={b.bank}
              onChange={(e) => set({ bank: e.target.value })}
              maxLength={40}
              aria-label="ชื่อธนาคาร"
              className="input mt-2 h-12"
              placeholder="พิมพ์ชื่อธนาคาร เช่น ยูโอบี"
            />
          )}
          <Err msg={errors["billing.bank"]} />
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="เลขบัญชี" error={errors["billing.bankAccount"]}>
            <input
              value={b.bankAccount}
              onChange={(e) => set({ bankAccount: e.target.value })}
              onBlur={(e) => !bankAccountError(e.target.value) && set({ bankAccount: formatBankAccount(e.target.value) })}
              inputMode="numeric"
              maxLength={24}
              aria-invalid={Boolean(errors["billing.bankAccount"]) || undefined}
              className="input tabular h-12"
              placeholder="xxx-x-xxxxx-x"
            />
          </Field>
          <Field label="ชื่อบัญชี" hint="ผู้เช่าใช้เช็กชื่อก่อนโอน" error={errors["billing.bankAccountName"]}>
            <input
              value={b.bankAccountName}
              onChange={(e) => set({ bankAccountName: e.target.value })}
              maxLength={80}
              aria-invalid={Boolean(errors["billing.bankAccountName"]) || undefined}
              className="input h-12"
              placeholder="เช่น สมชาย ใจดี"
            />
          </Field>
        </div>
        <Field label={<>พร้อมเพย์<Optional /></>} hint="บิลมี QR ให้สแกนจ่ายตามยอด" error={errors["billing.promptpay"]}>
          <input
            value={b.promptpay}
            onChange={(e) => set({ promptpay: e.target.value })}
            onBlur={(e) =>
              !promptpayError(e.target.value) &&
              set({ promptpay: formatPromptpay(e.target.value) })
            }
            inputMode="numeric"
            aria-invalid={Boolean(errors["billing.promptpay"]) || undefined}
            className="input h-12 sm:max-w-xs"
            placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
          />
        </Field>
        <div className="border-t border-line pt-6">
          <Field
            label={
              <>
                เลขประจำตัวผู้เสียภาษี <Optional />
              </>
            }
            hint="เฉพาะกิจการที่จด VAT"
            error={errors["billing.taxId"]}
          >
            <input
              aria-invalid={Boolean(errors["billing.taxId"]) || undefined}
              value={b.taxId}
              onChange={(e) =>
                set({ taxId: e.target.value.replace(/\D/g, "").slice(0, 13) })
              }
              inputMode="numeric"
              className="input tabular h-12 sm:max-w-xs"
              placeholder="13 หลัก"
            />
          </Field>
        </div>
      </Card>
    </>
  );
}

function MoneyBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-muted">
          ฿
        </span>
        <input
          value={value || ""}
          onChange={(e) =>
            onChange(
              Math.max(0, Number(e.target.value.replace(/[^\d.]/g, "")) || 0),
            )
          }
          inputMode="decimal"
          placeholder="0"
          className="input tabular h-12 pl-8 font-semibold"
        />
      </span>
    </label>
  );
}

function Choice({
  on,
  onSelect,
  title,
  desc,
  children,
}: {
  on: boolean;
  onSelect: () => void;
  title: string;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <div
      role="radio"
      aria-checked={on}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) =>
        (e.key === " " || e.key === "Enter") && (e.preventDefault(), onSelect())
      }
      className={clsx(
        "cursor-pointer rounded-2xl border-2 bg-white p-4 transition outline-none focus-visible:ring-2 focus-visible:ring-brand",
        on
          ? "border-ink shadow-[3px_3px_0_0_var(--color-ink)]"
          : "border-line hover:border-ink/30",
      )}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={clsx(
            "grid size-5 place-items-center rounded-full border-2",
            on ? "border-ink" : "border-line",
          )}
        >
          {on && <span className="size-2.5 rounded-full bg-ink" />}
        </span>
        <span className="font-semibold">{title}</span>
      </span>
      <span className="mt-1.5 block pl-7.5 text-sm leading-snug text-muted">
        {desc}
      </span>
      {children && <span className="block pl-7.5">{children}</span>}
    </div>
  );
}

export function Chips({
  label,
  hint,
  value,
  options,
  unit,
  zero,
  onChange,
}: {
  label: string;
  hint: ReactNode;
  value: number;
  options: number[];
  unit: string;
  zero?: string;
  onChange: (v: number) => void;
}) {
  return (
    <fieldset>
      <legend className="label text-[15px]">{label}</legend>
      {/* ทุกตัวเลือกกว้างเท่ากันในแถวเดียว (หน่วยอยู่ใต้ตัวเลข จึงไม่ตกบรรทัดแม้จอ 320) */}
      <div className="flex gap-2 sm:max-w-md" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={clsx(
              "flex h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border-2 leading-tight font-semibold transition",
              value === o
                ? "border-ink bg-ink text-white"
                : "border-line bg-white text-ink-2 hover:border-ink/30",
            )}
          >
            {o === 0 && zero ? (
              <span className="text-[15px]">{zero}</span>
            ) : (
              <>
                <span className="tabular text-lg leading-none">{o}</span>
                {unit && <span className={clsx("mt-1 text-xs leading-none font-medium", value === o ? "text-white/70" : "text-muted")}>{unit}</span>}
              </>
            )}
          </button>
        ))}
      </div>
      <div className="mt-2 text-sm text-muted">{hint}</div>
    </fieldset>
  );
}
