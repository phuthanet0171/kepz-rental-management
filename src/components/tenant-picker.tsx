"use client";

import clsx from "clsx";
import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { initialOf } from "@/lib/format";
import { formatPhone } from "@/lib/thai-validate";

export type PickerTenant = { id: string; full_name: string; phone: string };

const MAX_SHOWN = 8;

/**
 * ช่องเลือกผู้เช่าช่องเดียว: พิมพ์ชื่อหรือเบอร์ แล้วเลือกจากรายการที่ขึ้นมา (แทนช่องค้นหา + รายการเลือกยาวๆ)
 * ส่งค่าเป็น <input type="hidden" name={name}> · ยังไม่ได้เลือก = ช่องไม่ผ่าน (ฟอร์มขึ้นกรอบแดง "กรุณาเลือกผู้เช่า")
 */
export function TenantPicker({
  tenants,
  value,
  onChange,
  name = "tenant_id",
  id,
  inline = false,
  action,
}: {
  tenants: PickerTenant[];
  value: string;
  onChange: (id: string) => void;
  name?: string;
  /** id ของช่องพิมพ์ (ให้ <label> ของ Field ชี้มาได้) */
  id?: string;
  /** แสดงรายชื่อไว้ใต้ช่องค้นหาตลอด (ไม่ลอยทับ) แตะชื่อได้เลยไม่ต้องพิมพ์ก่อน */
  inline?: boolean;
  /** ปุ่มข้างช่องค้นหา เช่น ผู้เช่าใหม่ */
  action?: ReactNode;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = tenants.find((t) => t.id === value) ?? null;
  const [query, setQuery] = useState("");
  const [dropped, setOpen] = useState(false);
  const open = inline || dropped;
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    const list = q
      ? tenants.filter((t) => t.full_name.toLowerCase().includes(q) || (digits.length >= 2 && t.phone.replace(/\D/g, "").includes(digits)))
      : tenants;
    return list.slice(0, MAX_SHOWN);
  }, [tenants, query]);

  // ยังไม่ได้เลือก = ช่องไม่ผ่าน ให้ฟอร์มบอกเหมือนช่องบังคับอื่น
  useEffect(() => {
    inputRef.current?.setCustomValidity(selected ? "" : "กรุณาเลือกผู้เช่า");
  }, [selected]);

  const pick = (t: PickerTenant) => {
    onChange(t.id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      <div className={clsx(action && "flex gap-2")}>
        <div data-field-box className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            ref={inputRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            className="input pr-10 pl-9"
            placeholder={tenants.length ? (inline ? "ชื่อหรือเบอร์โทร" : "พิมพ์ชื่อหรือเบอร์โทร แล้วเลือก") : "ยังไม่มีผู้เช่า กด “ผู้เช่าใหม่”"}
            value={open || !selected ? query : `${selected.full_name} · ${formatPhone(selected.phone)}`}
            onFocus={() => {
              setOpen(true);
              setActive(0);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(0);
              // แบบแสดงรายชื่อตลอด: ค้นหาอยู่ก็ยังถือคนเดิมไว้จนกว่าจะแตะคนใหม่
              if (selected && !inline) onChange("");
            }}
            onKeyDown={(e) => {
              if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
                setOpen(true);
                return;
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, matches.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && open && matches[active]) {
                // Enter เลือกรายการ ไม่ส่งฟอร์ม
                e.preventDefault();
                pick(matches[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {selected && !open && (
            <button
              type="button"
              aria-label="ล้างผู้เช่าที่เลือก"
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-canvas"
              onClick={() => {
                onChange("");
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        {action}
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          className={
            inline
              ? "mt-2.5 space-y-2"
              : "absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
          }
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">
              {tenants.length ? `ไม่พบ “${query}” · ` : ""}กด “ผู้เช่าใหม่” เพื่อเพิ่ม
            </li>
          ) : (
            matches.map((t, i) => (
              <li
                key={t.id}
                role="option"
                aria-selected={t.id === value}
                // mousedown: เลือกก่อนช่องพิมพ์เสีย focus
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(t);
                }}
                onMouseEnter={() => setActive(i)}
                className={clsx(
                  "flex cursor-pointer items-center text-sm",
                  inline ? "gap-3 rounded-2xl border-2 px-3 py-2" : "gap-2 rounded-lg px-3 py-2",
                  inline && (t.id === value ? "border-ink bg-brand-soft" : "border-line"),
                  i === active && (inline ? query && t.id !== value && "bg-canvas" : "bg-canvas"),
                )}
              >
                {inline && (
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-semibold">
                    {initialOf(t.full_name)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.full_name}</span>
                  <span className="block text-xs text-muted">{formatPhone(t.phone)}</span>
                </span>
                {t.id === value && <Check className="size-4 shrink-0" />}
              </li>
            ))
          )}
          {!query && tenants.length > MAX_SHOWN && (
            <li className="px-3 py-1.5 text-xs text-muted">ผู้เช่าทั้งหมด {tenants.length} ราย · พิมพ์เพื่อค้นหา</li>
          )}
        </ul>
      )}
    </div>
  );
}
