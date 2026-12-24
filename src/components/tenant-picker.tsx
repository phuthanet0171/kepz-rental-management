"use client";

import clsx from "clsx";
import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
}: {
  tenants: PickerTenant[];
  value: string;
  onChange: (id: string) => void;
  name?: string;
  /** id ของช่องพิมพ์ (ให้ <label> ของ Field ชี้มาได้) */
  id?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = tenants.find((t) => t.id === value) ?? null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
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
      <div data-field-box className="relative">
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
          placeholder={tenants.length ? "พิมพ์ชื่อหรือเบอร์โทร แล้วเลือก" : "ยังไม่มีผู้เช่า กด “ผู้เช่าใหม่”"}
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
            if (selected) onChange("");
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
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">ไม่พบ “{query}” · กด “ผู้เช่าใหม่” ด้านบนเพื่อเพิ่ม</li>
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
                className={clsx("flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm", i === active && "bg-canvas")}
              >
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
