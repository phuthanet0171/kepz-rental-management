"use client";

import clsx from "clsx";
import { Minus, Plus, Trash2 } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { CATEGORY_ICON } from "@/components/category-icon";
import {
  BUSINESS_TYPES,
  type BusinessType,
  type Draft,
  KIND_INFO,
  type Period,
  PERIOD_LABEL,
  type RentalGroup,
  type BranchDraft,
  branchCounts,
  branchNames,
  groupFlow,
  presetHint,
  uid,
  unitCodes,
} from "@/lib/onboarding";
import { formatPhone, formatPromptpay, promptpayError } from "@/lib/thai-validate";
import { toneOf } from "./tones";

export type Errors = Record<string, string>;
type StepProps = {
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  errors: Errors;
  headRef: RefObject<HTMLHeadingElement | null>;
};

const TYPE_ICON = CATEGORY_ICON;

export function Head({
  headRef,
  title,
  sub,
}: {
  headRef: StepProps["headRef"];
  title: string;
  sub: string;
}) {
  return (
    <div className="mb-7 sm:mb-8">
      <h1
        ref={headRef}
        tabIndex={-1}
        className="text-[1.75rem] leading-[1.2] font-bold tracking-tight text-balance outline-none sm:text-[2.35rem]"
      >
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
        {sub}
      </p>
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
export function BusinessStep({
  draft,
  update,
  errors,
  headRef,
  greet,
}: StepProps & { greet?: string }) {
  const first = greet || draft.owner.name.trim().split(/\s+/)[0];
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
      <Head
        headRef={headRef}
        title={
          first
            ? `สวัสดีคุณ${first} มาเริ่มจากกิจการของคุณ`
            : "มาเริ่มจากกิจการของคุณ"
        }
        sub="ชื่อนี้ขึ้นบนบิล ใบจอง และใบเสร็จ แก้ทีหลังได้ในหน้าตั้งค่า"
      />
      <Card className="space-y-8">
        <Field
          label="ชื่อกิจการ"
          hint="เช่น ชื่อหอ ชื่อร้าน หรือชื่อตลาด"
          error={errors["business.name"]}
        >
          <input
            value={draft.business.name}
            onChange={(e) =>
              update((d) => ({
                ...d,
                business: { ...d.business, name: e.target.value },
              }))
            }
            aria-invalid={Boolean(errors["business.name"]) || undefined}
            autoFocus
            maxLength={80}
            className="input h-13 text-lg sm:text-lg"
            placeholder="เช่น หอพักบ้านสุขใจ"
          />
        </Field>

        <fieldset>
          <legend className="label text-[15px]">
            ให้เช่าอะไรบ้าง{" "}
            <span className="font-normal text-muted">เลือกได้มากกว่า 1</span>
          </legend>
          <div
            className="space-y-6"
            aria-invalid={Boolean(errors["business.types"]) || undefined}
            tabIndex={errors["business.types"] ? -1 : undefined}
          >
          {(["place", "thing"] as const).map((kind) => (
          <div key={kind}>
            {/* แยก สถานที่ / สิ่งของ: วิธีใช้งานต่างกัน (สัญญา/เก็บรายวัน กับ จอง-ส่ง-คืน) */}
            <div className="mb-2.5">
              <div className="font-bold">
                {kind === "place" ? "1." : "2."} {KIND_INFO[kind].label}{" "}
                <span className="font-normal text-muted">({KIND_INFO[kind].hint})</span>
              </div>
              <p className="text-sm leading-snug text-muted">{KIND_INFO[kind].how}</p>
            </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {BUSINESS_TYPES.filter((t) => t.kind === kind).map(({ key, label, hint }) => {
              const Icon = TYPE_ICON[key];
              const on = types.includes(key);
              return (
                <label
                  key={key}
                  className={clsx(
                    "relative flex cursor-pointer flex-col gap-2 rounded-2xl border-2 bg-white p-3.5 transition select-none has-focus-visible:ring-2 has-focus-visible:ring-brand",
                    on
                      ? "border-ink shadow-[3px_3px_0_0_var(--color-ink)]"
                      : "border-line hover:border-ink/30",
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() => toggle(key)}
                  />
                  <span
                    className={clsx(
                      "grid size-10 place-items-center rounded-xl transition",
                      on ? "bg-brand" : "bg-canvas text-ink-2",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <span>
                    <span className="block font-semibold">{label}</span>
                    <span className="block text-sm leading-snug text-muted">
                      {hint}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={clsx(
                      "absolute top-3 right-3 size-5 rounded-full border-2 transition",
                      on ? "border-ink bg-ink" : "border-line",
                    )}
                  >
                    {on && (
                      <span className="absolute inset-1 rounded-full bg-brand" />
                    )}
                  </span>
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

/* ===== ติดต่อและที่อยู่ (ไม่บังคับ) ===== */
export function ContactStep({ draft, update, headRef }: StepProps) {
  return (
    <>
      <Head
        headRef={headRef}
        title="เบอร์โทรและที่อยู่ร้าน"
        sub="ขึ้นบนหัวสัญญา บิล และใบเสร็จ ให้ผู้เช่าติดต่อได้ ยังไม่สะดวกกด “ข้ามไปก่อน” ใส่ทีหลังในหน้าตั้งค่าได้"
      />
      <Card className="space-y-8">
        <Field label="เบอร์โทรของกิจการ" hint="ให้ผู้เช่าโทรหาได้">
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
            autoFocus
            className="input h-12 sm:max-w-xs"
            placeholder="08x-xxx-xxxx"
          />
        </Field>
        <Field label="ที่อยู่ร้าน" hint="ขึ้นบนบิลและใบเสร็จ · เป็นที่อยู่ของสาขาแรกด้วย (มีหลายสาขา ใส่ได้ในหน้าถัดไป)">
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

/* ===== สาขา (สาขาแรกต้องตั้งชื่อ · เพิ่มสาขาอื่นได้) ===== */
export function BranchesStep({ draft, update, errors, headRef }: StepProps) {
  const more = draft.branches ?? [];
  const setFirst = (patch: Partial<Draft["branch"]>) => update((d) => ({ ...d, branch: { ...d.branch, ...patch } }));
  const setMore = (id: string, patch: Partial<BranchDraft>) =>
    update((d) => ({ ...d, branches: (d.branches ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const add = () => update((d) => ({ ...d, branches: [...(d.branches ?? []), { id: uid(), name: "", address: "" }] }));
  // ลบสาขา: เอาจำนวนของสาขานั้นออกจากทุกแบบด้วย
  const remove = (id: string) =>
    update((d) => ({
      ...d,
      branches: (d.branches ?? []).filter((b) => b.id !== id),
      groups: d.groups.map((g) => {
        if (!g.split || !(id in g.split)) return g;
        const split = { ...g.split };
        delete split[id];
        return { ...g, split };
      }),
    }));
  return (
    <>
      <Head
        headRef={headRef}
        title="กิจการของคุณมีกี่สาขา"
        sub="ตั้งชื่อสาขาให้จำง่าย เช่น ชื่อย่านหรือชื่อถนน มีที่เดียวก็ตั้งชื่อเดียว · ถ้ามีหลายที่ กด “เพิ่มสาขา” ขั้นต่อไปจะให้ใส่จำนวนห้องหรือของแยกแต่ละสาขา"
      />
      <div className="space-y-4">
        <BranchCard
          n={1}
          name={draft.branch.name}
          address={draft.branch.address}
          nameError={errors["branch.name"]}
          addressHint="ที่อยู่นี้ขึ้นบนบิลและใบเสร็จด้วย"
          onName={(name) => setFirst({ name })}
          onAddress={(address) => setFirst({ address })}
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
  addressHint,
  onName,
  onAddress,
  onRemove,
  autoFocus,
}: {
  n: number;
  name: string;
  address: string;
  nameError?: string;
  addressHint?: string;
  onName: (v: string) => void;
  onAddress: (v: string) => void;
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
          <Field label={<>ที่อยู่<Optional /></>} hint={addressHint}>
            <textarea
              value={address}
              onChange={(e) => onAddress(e.target.value)}
              rows={2}
              autoComplete="street-address"
              className="input"
              placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด"
            />
          </Field>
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
      groups: d.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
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
        title={
          multi ? `${label} มีแบบไหนบ้าง` : "มีอะไรให้เช่า กี่ชิ้น ราคาเท่าไร"
        }
        sub={
          (draft.branches ?? []).length
            ? "ใส่ชื่อ จำนวนของแต่ละสาขา และราคา ตามของจริง · ของที่ราคาเท่ากันรวมเป็นแบบเดียว สาขาไหนไม่มีใส่ 0"
            : "ใส่ชื่อ จำนวน และราคา ตามของจริง · ของที่ราคาเท่ากันรวมเป็นแบบเดียว"
        }
      />
      <section aria-label={label} className="space-y-4">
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
          {multi ? `เพิ่ม${label}อีกแบบ` : "เพิ่มรายการเช่าอีกแบบ"}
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
  // หลายสาขา: รหัสเริ่ม 01 ใหม่ทุกสาขา แสดงช่วงตามสาขาที่มีมากสุด
  const codes = unitCodes({ ...g, count: Math.max(...counts) });
  const setCount = (i: number, n: number) => {
    const v = Math.min(500, Math.max(0, Math.floor(n) || 0));
    if (i === 0) onChange({ count: v });
    else onChange({ split: { ...g.split, [more[i - 1].id]: v } });
  };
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
              ชื่อรายการเช่า
            </span>
            <input
              value={g.name}
              onChange={(ev) => onChange({ name: ev.target.value })}
              aria-invalid={Boolean(e("name")) || undefined}
              placeholder={hint.name}
              maxLength={40}
              className="input h-12 text-lg font-semibold"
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

      <div className={clsx("mt-3 grid gap-3", more.length ? "grid-cols-2 sm:grid-cols-[10rem_minmax(0,1fr)]" : "grid-cols-2 sm:grid-cols-[8rem_10rem_minmax(0,1fr)]")}>
        {!more.length && (
          <div>
            <span className="mb-1.5 block text-sm text-muted">จำนวน</span>
            <CountBox value={g.count} onChange={(n) => setCount(0, n)} invalid={Boolean(e("count"))} placeholder={hint.count} label="จำนวน" />
          </div>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">ราคา</span>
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
        <div className="col-span-2 sm:col-span-1">
          <span className="mb-1.5 block text-sm text-muted">คิดราคา</span>
          <div
            className="grid h-12 grid-cols-2 rounded-xl bg-canvas p-1"
            role="radiogroup"
            aria-label="คิดราคา"
          >
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={g.period === p}
                onClick={() => onChange({ period: p })}
                className={clsx(
                  "rounded-lg text-sm font-semibold transition",
                  g.period === p
                    ? "bg-white text-ink shadow-sm"
                    : "text-muted hover:text-ink",
                )}
              >
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {more.length > 0 && (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm text-muted">จำนวนแต่ละสาขา (สาขาไหนไม่มีใส่ 0)</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {names.map((name, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-canvas py-1.5 pr-1.5 pl-3">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{name.trim() || `สาขาที่ ${i + 1}`}</span>
                <div className="w-32 shrink-0">
                  <CountBox
                    value={counts[i]}
                    onChange={(n) => setCount(i, n)}
                    invalid={Boolean(e("count"))}
                    placeholder="0"
                    label={`จำนวนที่${name.trim() || `สาขาที่ ${i + 1}`}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-muted select-none hover:text-ink">
          <span className="flex flex-wrap items-center gap-x-1.5">
            รหัส
            <b className="tabular font-semibold text-ink">
              {codes[0]}
              {codes.length > 1 && ` ถึง ${codes[codes.length - 1]}`}
            </b>
            {g.size && <span>· {g.size}</span>}
          </span>
          <span className="underline underline-offset-2">แก้รหัสและขนาด</span>
        </summary>
        <div className="mt-3 grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted">
              อักษรหน้ารหัส
            </span>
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
      <Err msg={e("prefix") || e("count")} />

      {/* มือถือ: เห็นช่องที่จะสร้างทันที */}
      <div className="mt-4 flex flex-wrap gap-1 lg:hidden" aria-hidden>
        {codes.slice(0, 24).map((c, i) => (
          <span
            key={c}
            className={clsx(
              "unit-pop rounded-md border-2 px-1.5 py-0.5 text-[11px] font-bold",
              tone,
            )}
            style={{ ["--i" as string]: i }}
          >
            {c}
          </span>
        ))}
        {codes.length > 24 && (
          <span className="px-1 text-xs text-muted">+{codes.length - 24}</span>
        )}
      </div>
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
        title="ออกบิลค่าเช่ารายเดือนแบบไหน"
        sub="ตั้งครั้งเดียว Kepz ใช้กับทุกสัญญาใหม่ให้อัตโนมัติ ผู้เช่าคนไหนต่างออกไป ปรับเป็นรายคนได้ตอนทำสัญญา"
      />
      <Card className="space-y-9">
        <fieldset>
          <legend className="label text-[15px]">ออกบิลเมื่อไร</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Choice
              on={fixed}
              onSelect={() =>
                set({ billDay: typeof b.billDay === "number" ? b.billDay : 1 })
              }
              title="วันเดียวกันทุกคน"
              desc="ตัดรอบพร้อมกันทุกห้อง ออกบิลรวบเดียวจบ · เดือนแรกคิดค่าเช่าตามจำนวนวันที่อยู่จริง"
            >
              <span className="mt-2 flex items-center gap-2 text-sm">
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
              desc="แต่ละคนถึงรอบไม่พร้อมกัน เช่น เริ่มเช่าวันที่ 15 ก็ออกบิลทุกวันที่ 15"
            />
          </div>
        </fieldset>

        <Chips
          label="ให้ผู้เช่าจ่ายภายใน"
          hint="นับจากวันตัดรอบบิล เลยกำหนดแล้ว Kepz เตือนให้"
          value={b.dueDays}
          options={[3, 5, 7, 15]}
          unit="วัน"
          onChange={(v) => set({ dueDays: v })}
        />

        <Chips
          label="เก็บเงินประกัน"
          hint="เก็บตอนทำสัญญา และ Kepz แยกออกจากรายได้ให้ เพราะต้องคืนตอนย้ายออก"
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
        sub="ของที่เช่าเป็นวัน เก็บค่าเช่าและมัดจำตอนจองหรือตอนรับของ คืนของแล้ว Kepz หักค่าปรับและบอกยอดคืนมัดจำให้"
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
                  ฿{g.price.toLocaleString("th-TH")} {PERIOD_LABEL[g.period]}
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
  return (
    <>
      <Head
        headRef={headRef}
        title="รับเงินช่องทางไหน"
        sub="ขึ้นบนบิลและสัญญา ให้ผู้เช่าโอนได้ถูกบัญชี ยังไม่สะดวกกด “ข้ามไปก่อน” ใส่ทีหลังในหน้าตั้งค่าได้"
      />
      <Card className="space-y-8">
        <div className="space-y-4">
          <Field label="พร้อมเพย์" error={errors["billing.promptpay"]}>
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ธนาคาร">
              <input
                value={b.bank}
                onChange={(e) => set({ bank: e.target.value })}
                className="input h-12"
                placeholder="เช่น กสิกรไทย"
              />
            </Field>
            <Field label="เลขบัญชี">
              <input
                value={b.bankAccount}
                onChange={(e) => set({ bankAccount: e.target.value })}
                inputMode="numeric"
                className="input tabular h-12"
                placeholder="xxx-x-xxxxx-x"
              />
            </Field>
          </div>
        </div>
        <div className="border-t border-line pt-7">
          <Field
            label={
              <>
                เลขประจำตัวผู้เสียภาษี <Optional />
              </>
            }
            hint="ใส่เฉพาะกิจการที่จด VAT และต้องออกใบกำกับภาษี"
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
      <div
        className="flex flex-wrap gap-2"
        role="radiogroup"
        aria-label={label}
      >
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={clsx(
              "h-11 min-w-[4.5rem] rounded-full border-2 px-4 font-semibold transition",
              value === o
                ? "border-ink bg-ink text-white"
                : "border-line bg-white text-ink-2 hover:border-ink/30",
            )}
          >
            {o === 0 && zero ? zero : `${o} ${unit}`}
          </button>
        ))}
      </div>
      <div className="mt-2 text-sm text-muted">{hint}</div>
    </fieldset>
  );
}
