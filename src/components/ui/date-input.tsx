"use client";

/**
 * ช่องเลือกวันที่ / เดือน ภาษาไทย ปี พ.ศ. (แทนช่องวันที่ของเบราว์เซอร์ที่บนคอมขึ้นเป็นภาษาอังกฤษ ค.ศ.)
 * ใช้แทน <input type="date"> / <input type="month"> ได้ทันที: รับ name value defaultValue onChange min max required
 * ค่าที่ส่งไปกับฟอร์มยังเป็นรูปแบบเดิม (YYYY-MM-DD / YYYY-MM) ฝั่งเซิร์ฟเวอร์ไม่ต้องแก้
 */
import clsx from "clsx";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayIso = () => {
  // วันนี้ตามเวลาไทย
  const t = new Date(Date.now() + 7 * 3_600_000);
  return t.toISOString().slice(0, 10);
};
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const validMonth = (v: string) => /^\d{4}-\d{2}$/.test(v);

/** 15 ธ.ค. 2569 */
export function thaiDateText(v: string) {
  if (!validDate(v)) return "";
  const [y, m, d] = v.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y + 543}`;
}
/** ธันวาคม 2569 */
export function thaiMonthText(v: string) {
  if (!validMonth(v.slice(0, 7))) return "";
  const [y, m] = v.slice(0, 7).split("-").map(Number);
  return `${MONTHS[m - 1]} ${y + 543}`;
}

type ChangeLike = { target: { value: string } };

type BaseProps = {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: ChangeLike) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  /** คลาสของกรอบนอก (ใช้จัดความกว้างในแถว flex) */
  wrapperClassName?: string;
  id?: string;
  placeholder?: string;
  "aria-label"?: string;
};

/** สถานะร่วมของช่องวันที่และช่องเดือน: ค่าปัจจุบัน แบบควบคุม/ไม่ควบคุม และรีเซ็ตพร้อมฟอร์ม */
function usePickerValue({ value, defaultValue, onChange }: Pick<BaseProps, "value" | "defaultValue" | "onChange">) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = controlled ? (value ?? "") : inner;
  const set = (v: string) => {
    if (!controlled) setInner(v);
    onChange?.({ target: { value: v } });
  };
  return { current, set, resetTo: () => !controlled && setInner(defaultValue ?? "") };
}

/** กล่องเลือกที่เปิด/ปิด ปิดเมื่อแตะข้างนอกหรือกด Esc */
function usePopover() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  return { open, setOpen, wrapRef };
}

/**
 * ช่องจริงของฟอร์ม (ซ่อน) ใช้ตรวจ required/min/max และส่งค่าไปกับฟอร์ม
 * ถ้าฟอร์มแจ้งว่ายังไม่ได้กรอก จะย้ายโฟกัสไปที่ปุ่มที่มองเห็นแทน
 */
function HiddenField({
  inputRef,
  type,
  name,
  value,
  min,
  max,
  required,
  disabled,
  onInvalid,
  focusTarget,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  type: "date" | "month";
  name?: string;
  value: string;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  onInvalid: () => void;
  focusTarget: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <input
      ref={inputRef}
      type={type}
      name={name}
      value={value}
      min={min}
      max={max}
      required={required}
      disabled={disabled}
      onChange={() => {}}
      onInvalid={onInvalid}
      onFocus={() => focusTarget.current?.focus()}
      tabIndex={-1}
      aria-hidden
      className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
    />
  );
}

/** ล้างข้อความ "กรุณากรอก" ของฟอร์มเมื่อเลือกค่าแล้ว */
function useClearInvalid(inputRef: React.RefObject<HTMLInputElement | null>, value: string, setInvalid: (b: boolean) => void) {
  useEffect(() => {
    const el = inputRef.current;
    if (!el || el.getAttribute("aria-invalid") !== "true" || !el.checkValidity()) return;
    el.removeAttribute("aria-invalid");
    const msg = el.nextElementSibling;
    if (msg?.hasAttribute("data-field-error")) msg.remove();
    setInvalid(false);
  }, [inputRef, value, setInvalid]);
}

/** รีเซ็ตค่าเมื่อฟอร์มถูกล้าง (เช่น หลังบันทึกสำเร็จ) */
function useFormReset(inputRef: React.RefObject<HTMLInputElement | null>, reset: () => void) {
  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  });
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const on = () => resetRef.current();
    form.addEventListener("reset", on);
    return () => form.removeEventListener("reset", on);
  }, [inputRef]);
}

function Trigger({
  buttonRef,
  text,
  placeholder,
  open,
  invalid,
  disabled,
  readOnly,
  className,
  id,
  label,
  popupId,
  word,
  onClick,
  onKeyDown,
}: {
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  text: string;
  placeholder: string;
  open: boolean;
  invalid: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  id?: string;
  label?: string;
  popupId: string;
  /** คำบนป้ายเหลืองท้ายช่อง */
  word: string;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  return (
    <button
      ref={buttonRef}
      id={id}
      type="button"
      disabled={disabled}
      aria-label={label ? `${label}${text ? `: ${text}` : ""}` : undefined}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? popupId : undefined}
      onClick={readOnly ? undefined : onClick}
      onKeyDown={onKeyDown}
      className={clsx(
        "input @container flex items-center justify-between gap-1.5 pr-2! text-left",
        readOnly && "cursor-default",
        invalid && "border-bad ring-2 ring-bad/30",
        className,
      )}
    >
      <span className={clsx("truncate", !text && "text-muted")}>{text || placeholder}</span>
      {/* ป้ายเหลือง: เห็นชัดว่าแตะแล้วระบุวันเองได้ · ช่องแคบเหลือแค่ไอคอน แคบกว่านั้นไม่แสดง (วันที่ต้องอ่านได้ครบก่อน) */}
      <span
        aria-hidden
        className={clsx("-my-1 hidden h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold @min-[8.5rem]:flex", disabled || readOnly ? "text-muted" : "bg-brand text-ink")}
      >
        {!disabled && !readOnly && <span className="hidden @min-[10.75rem]:inline">{word}</span>}
        <CalendarDays className="size-4" />
      </span>
    </button>
  );
}

function Panel({ id, title, children, onClose }: { id: string; title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div
      id={id}
      role="dialog"
      aria-label={title}
      className={clsx(
        "z-50 rounded-2xl border border-line bg-surface p-3 shadow-[0_18px_48px_-18px_rgb(0_0_0/0.35)]",
        // มือถือ: ลอยกลางล่างจอ กดง่าย · คอม: ใต้ช่อง
        "max-sm:fixed max-sm:inset-x-3 max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:absolute sm:top-[calc(100%+6px)] sm:left-0 sm:w-[19.5rem]",
      )}
    >
      <div className="mb-2 flex items-center justify-between sm:hidden">
        <span className="text-sm font-semibold">{title}</span>
        <button type="button" onClick={onClose} className="btn btn-ghost size-9 p-0" aria-label="ปิด">
          <X className="size-4" />
        </button>
      </div>
      {children}
    </div>
  );
}

const navBtn = "grid size-10 place-items-center rounded-xl text-ink-2 transition hover:bg-canvas disabled:opacity-30";

/** ช่องเลือกวันที่ภาษาไทย ปี พ.ศ. */
export function DateInput(props: BaseProps) {
  const { name, min, max, required, disabled, readOnly, className, id, placeholder = "ยังไม่ได้ระบุ" } = props;
  const { current, set, resetTo } = usePickerValue(props);
  const { open, setOpen, wrapRef } = usePopover();
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupId = useId();
  useClearInvalid(inputRef, current, setInvalid);
  useFormReset(inputRef, resetTo);

  const base = validDate(current) ? current : validDate(max ?? "") && todayIso() > max! ? max! : todayIso();
  const [view, setView] = useState(() => ({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 }));
  const openPicker = () => {
    const b = validDate(current) ? current : base;
    setView({ y: Number(b.slice(0, 4)), m: Number(b.slice(5, 7)) - 1 });
    setOpen((o) => !o);
  };
  const allowed = useCallback((iso: string) => (!min || iso >= min) && (!max || iso <= max), [min, max]);
  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    set(iso);
    setOpen(false);
    buttonRef.current?.focus();
  };
  const move = (delta: number) =>
    setView((v) => {
      const t = v.m + delta;
      return { y: v.y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });

  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const today = todayIso();
  const prevDisabled = Boolean(min && isoOf(view.y, view.m, 1) <= min);
  const nextDisabled = Boolean(max && isoOf(view.y, view.m, days) >= max);
  const minY = min ? Number(min.slice(0, 4)) : Math.min(view.y, Number(today.slice(0, 4))) - 80;
  const maxY = max ? Number(max.slice(0, 4)) : Math.max(view.y, Number(today.slice(0, 4))) + 20;

  return (
    <div ref={wrapRef} className={clsx("relative", props.wrapperClassName)}>
      <Trigger
        buttonRef={buttonRef}
        text={thaiDateText(current)}
        placeholder={placeholder}
        open={open}
        invalid={invalid}
        disabled={disabled}
        readOnly={readOnly}
        className={className}
        id={id}
        label={props["aria-label"]}
        popupId={popupId}
        word="ระบุวัน"
        onClick={openPicker}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      />
      <HiddenField
        inputRef={inputRef}
        type="date"
        name={name}
        value={current}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        onInvalid={() => setInvalid(true)}
        focusTarget={buttonRef}
      />
      {open && (
        <Panel id={popupId} title={props["aria-label"] ?? "เลือกวันที่"} onClose={() => setOpen(false)}>
          <div className="mb-2 flex items-center gap-1" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
            <button type="button" className={navBtn} onClick={() => move(-1)} disabled={prevDisabled} aria-label="เดือนก่อน">
              <ChevronLeft className="size-4" />
            </button>
            <select
              aria-label="เดือน"
              className="h-10 min-w-0 flex-1 rounded-xl bg-canvas px-2 text-sm font-semibold"
              value={view.m}
              onChange={(e) => setView((v) => ({ ...v, m: Number(e.target.value) }))}
            >
              {MONTHS.map((mn, i) => (
                <option key={mn} value={i}>
                  {mn}
                </option>
              ))}
            </select>
            <select
              aria-label="ปี พ.ศ."
              className="tabular h-10 w-[5.5rem] rounded-xl bg-canvas px-2 text-sm font-semibold"
              value={view.y}
              onChange={(e) => setView((v) => ({ ...v, y: Number(e.target.value) }))}
            >
              {Array.from({ length: maxY - minY + 1 }, (_, i) => maxY - i).map((y) => (
                <option key={y} value={y}>
                  {y + 543}
                </option>
              ))}
            </select>
            <button type="button" className={navBtn} onClick={() => move(1)} disabled={nextDisabled} aria-label="เดือนถัดไป">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-medium text-muted" aria-hidden>
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5" role="grid">
            {Array.from({ length: first }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = i + 1;
              const iso = isoOf(view.y, view.m, d);
              const sel = iso === current;
              const ok = allowed(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!ok}
                  onClick={() => pick(iso)}
                  aria-label={thaiDateText(iso)}
                  aria-pressed={sel}
                  className={clsx(
                    "tabular grid h-10 place-items-center rounded-xl text-sm transition",
                    sel ? "bg-ink font-bold text-white" : ok ? "hover:bg-brand-soft" : "text-muted/40",
                    !sel && iso === today && "font-bold ring-1 ring-ink/40 ring-inset",
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => pick(today)} disabled={!allowed(today)}>
              วันนี้
            </button>
            {!required && current && (
              <button
                type="button"
                className="btn btn-ghost btn-sm text-muted"
                onClick={() => {
                  set("");
                  setOpen(false);
                }}
              >
                ล้าง
              </button>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}

/** ช่องเลือกเดือนภาษาไทย ปี พ.ศ. (ค่าเป็น YYYY-MM) */
export function MonthInput(props: BaseProps) {
  const { name, min, max, required, disabled, readOnly, className, id, placeholder = "ยังไม่ได้ระบุ" } = props;
  const { current, set, resetTo } = usePickerValue(props);
  const { open, setOpen, wrapRef } = usePopover();
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupId = useId();
  useClearInvalid(inputRef, current, setInvalid);
  useFormReset(inputRef, resetTo);
  const thisMonth = todayIso().slice(0, 7);
  const [year, setYear] = useState(() => Number((validMonth(current) ? current : thisMonth).slice(0, 4)));
  const allowed = (ym: string) => (!min || ym >= min.slice(0, 7)) && (!max || ym <= max.slice(0, 7));

  return (
    <div ref={wrapRef} className={clsx("relative", props.wrapperClassName)}>
      <Trigger
        buttonRef={buttonRef}
        text={thaiMonthText(current)}
        placeholder={placeholder}
        open={open}
        invalid={invalid}
        disabled={disabled}
        readOnly={readOnly}
        className={className}
        id={id}
        label={props["aria-label"]}
        popupId={popupId}
        word="ระบุเดือน"
        onClick={() => {
          setYear(Number((validMonth(current) ? current : thisMonth).slice(0, 4)));
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      />
      <HiddenField
        inputRef={inputRef}
        type="month"
        name={name}
        value={current}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        onInvalid={() => setInvalid(true)}
        focusTarget={buttonRef}
      />
      {open && (
        <Panel id={popupId} title={props["aria-label"] ?? "เลือกเดือน"} onClose={() => setOpen(false)}>
          <div className="mb-2 flex items-center justify-between" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
            <button type="button" className={navBtn} onClick={() => setYear((y) => y - 1)} aria-label="ปีก่อน">
              <ChevronLeft className="size-4" />
            </button>
            <span className="tabular text-sm font-semibold">พ.ศ. {year + 543}</span>
            <button type="button" className={navBtn} onClick={() => setYear((y) => y + 1)} aria-label="ปีถัดไป">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MONTHS.map((mn, i) => {
              const ym = `${year}-${pad(i + 1)}`;
              const sel = ym === current.slice(0, 7);
              const ok = allowed(ym);
              return (
                <button
                  key={mn}
                  type="button"
                  disabled={!ok}
                  onClick={() => {
                    set(ym);
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  aria-pressed={sel}
                  className={clsx(
                    "h-11 rounded-xl text-sm transition",
                    sel ? "bg-ink font-bold text-white" : ok ? "bg-canvas hover:bg-brand-soft" : "text-muted/40",
                    !sel && ym === thisMonth && "font-bold ring-1 ring-ink/40 ring-inset",
                  )}
                >
                  {MONTHS_SHORT[i]}
                </button>
              );
            })}
          </div>
          {!required && current && (
            <div className="mt-2 flex justify-end border-t border-line pt-2">
              <button
                type="button"
                className="btn btn-ghost btn-sm text-muted"
                onClick={() => {
                  set("");
                  setOpen(false);
                }}
              >
                ล้าง
              </button>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

/** เวลาให้เลือกทีละ 30 นาที */
const TIMES = Array.from({ length: 48 }, (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`);

/**
 * ช่องเลือกวันและเวลา ภาษาไทย ปี พ.ศ. ใช้แทน <input type="datetime-local"> (บนคอมขึ้นแบบอเมริกัน ค.ศ. AM/PM)
 * แบบควบคุมเท่านั้น (value + onChange) · ค่ายังเป็นรูปแบบเดิม "YYYY-MM-DDTHH:mm" ฝั่งเซิร์ฟเวอร์ไม่ต้องแก้
 * min / max ใช้รูปแบบเดียวกัน: เวลาที่เกินช่วงในวันเดียวกันจะเลือกไม่ได้
 */
export function DateTimeInput({
  name,
  value,
  onChange,
  min,
  max,
  required,
  className,
  "aria-label": ariaLabel,
}: Pick<BaseProps, "name" | "min" | "max" | "required" | "className" | "aria-label"> & {
  value: string;
  onChange: (e: ChangeLike) => void;
}) {
  const date = value.slice(0, 10);
  const time = value.slice(11, 16);
  const emit = (d: string, t: string) => onChange({ target: { value: d && t ? `${d}T${t}` : "" } });
  // เวลาเดิมที่ไม่ลงตัว 30 นาที (เช่น เวลาตอนนี้) ยังเลือกค้างไว้ได้
  const times = time && !TIMES.includes(time) ? [...TIMES, time].sort() : TIMES;
  const outOfRange = (t: string) =>
    Boolean((min && date === min.slice(0, 10) && t < min.slice(11, 16)) || (max && date === max.slice(0, 10) && t > max.slice(11, 16)));
  return (
    <div className={clsx("flex gap-2", className)}>
      {name && <input type="hidden" name={name} value={value} />}
      <DateInput
        value={date}
        onChange={(e) => emit(e.target.value, time || "09:00")}
        min={min?.slice(0, 10)}
        max={max?.slice(0, 10)}
        required={required}
        wrapperClassName="min-w-0 flex-1"
        aria-label={ariaLabel ? `${ariaLabel} วันที่` : "วันที่"}
      />
      <select
        className="input w-[7.75rem] shrink-0 max-sm:w-[6.5rem] max-sm:pr-7 max-sm:pl-2.5"
        value={time}
        required={required}
        onChange={(e) => emit(date, e.target.value)}
        aria-label={ariaLabel ? `${ariaLabel} เวลา` : "เวลา"}
      >
        {!time && <option value="">เวลา</option>}
        {times.map((t) => (
          <option key={t} value={t} disabled={outOfRange(t)}>
            {t} น.
          </option>
        ))}
      </select>
    </div>
  );
}
