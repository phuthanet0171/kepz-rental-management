"use client";

import { Check, ChevronDown, IdCard, TriangleAlert, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui";
import { formatThaiId, isPassportNo, isThaiId, passportError, showIdNumber, thaiIdError } from "@/lib/thai-validate";
import type { Tenant } from "@/lib/types";
import { tenantsWithIdNumber, tenantsWithName, tenantsWithPhone } from "./actions";
import { IdCardPicker } from "@/components/id-card-picker";

export type BranchOption = { id: string; name: string };

/**
 * ฟอร์มผู้เช่า 3 ส่วน: ใครเช่า → บัตร → ข้อมูลเพิ่มเติม (พับไว้ ไม่บังคับ)
 * - เพิ่มใหม่ (ไม่มี tenant): เลขบัตรบังคับ · photo = มีช่องแนบรูปบัตร (บุคคลบังคับ นิติบุคคลไม่บังคับ)
 * - แก้ไข: เลขบัตรไม่บังคับ (ผู้เช่าเก่าที่ยังไม่มีเลขยังแก้อย่างอื่นได้) · รูปบัตรจัดการที่หน้าผู้เช่า
 * branches = สาขาให้เลือก (มีสาขาเดียวเลือกให้แล้ว) · defaultBranch = สาขาที่เลือกไว้ด้านบน
 */
export function TenantFields({
  tenant,
  branches = [],
  defaultBranch = null,
  photo = false,
}: {
  tenant?: Tenant;
  branches?: BranchOption[];
  defaultBranch?: string | null;
  photo?: boolean;
}) {
  const [type, setType] = useState(tenant?.tenant_type ?? "individual");
  const [passport, setPassport] = useState(isPassportNo(tenant?.id_number) && tenant?.tenant_type !== "company");
  const company = type === "company";
  const hasOptional = Boolean(
    tenant &&
      (tenant.line_id || tenant.email || tenant.address || tenant.emergency_contact_name || tenant.emergency_contact_phone || tenant.note),
  );

  return (
    <div className="space-y-4">
      <Section icon={<UserRound className="size-4.5" />} title="ผู้เช่า">
        <Choice
          name="tenant_type"
          value={type}
          onChange={setType}
          options={[
            ["individual", "บุคคลธรรมดา"],
            ["company", "นิติบุคคล"],
          ]}
        />
        <Field label={company ? "ชื่อบริษัท" : "ชื่อ-นามสกุล"} required>
          <NameInput tenant={tenant} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="เบอร์โทร" required>
            <PhoneInput tenant={tenant} />
          </Field>
          {branches.length > 1 && (
            <Field label="สาขา" required>
              <select name="branch_id" required defaultValue={tenant?.branch_id ?? defaultBranch ?? ""} className="input">
                <option value="" disabled>
                  เลือกสาขา
                </option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {/* สาขาเดียว: ไม่ต้องให้เลือก */}
          {branches.length === 1 && <input type="hidden" name="branch_id" value={tenant?.branch_id ?? branches[0].id} />}
        </div>
      </Section>

      <Section
        icon={<IdCard className="size-4.5" />}
        title={company ? "เลขผู้เสียภาษี" : "บัตรประจำตัว"}
        hint={company ? "ใช้พิมพ์ในใบกำกับภาษีและสัญญา" : "ใช้พิมพ์ในสัญญา และยืนยันตัวผู้เช่า"}
      >
        {!company && (
          <Choice
            name="id_doc"
            value={passport ? "passport" : "thai"}
            onChange={(v) => setPassport(v === "passport")}
            options={[
              ["thai", "บัตรประชาชน"],
              ["passport", "พาสปอร์ต"],
            ]}
          />
        )}
        <IdNumberInput
          key={company ? "tax" : passport ? "passport" : "thai"}
          tenant={tenant}
          kind={company ? "tax" : passport ? "passport" : "thai"}
          required={!tenant}
        />
        {photo && (
          <IdCardPicker
            key={company ? "company" : "person"}
            label={company ? "รูปหนังสือรับรอง (ถ้ามี)" : passport ? "รูปพาสปอร์ต" : "รูปบัตรประชาชน"}
            required={!company}
          />
        )}
      </Section>

      {/* ข้อมูลไม่บังคับ: ซ่อนไว้ก่อน ฟอร์มสั้น กรอกเร็ว (มีข้อมูลอยู่แล้วเปิดให้เห็นเลย) */}
      <details open={hasOptional || undefined} className="group card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 select-none sm:px-5 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-semibold">ข้อมูลเพิ่มเติม</span>
            <span className="block text-sm text-muted">LINE อีเมล ที่อยู่ ผู้ติดต่อ · ไม่บังคับ ใส่ไว้สัญญาจะพิมพ์ได้ครบ</span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-1 gap-4 border-t border-line p-4 sm:grid-cols-2 sm:p-5">
          <Field label="LINE ID">
            <input name="line_id" autoCapitalize="none" defaultValue={tenant?.line_id ?? ""} className="input" />
          </Field>
          <Field label="อีเมล">
            <input
              name="email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              defaultValue={tenant?.email ?? ""}
              className="input"
            />
          </Field>
          <Field label={company ? "ที่อยู่บริษัท" : "ที่อยู่ตามบัตร"} className="sm:col-span-2">
            <textarea name="address" rows={2} defaultValue={tenant?.address ?? ""} className="input min-h-0" />
          </Field>
          <Field label={company ? "ผู้ติดต่อ" : "ผู้ติดต่อฉุกเฉิน"}>
            <input name="emergency_contact_name" defaultValue={tenant?.emergency_contact_name ?? ""} className="input" />
          </Field>
          <Field label="เบอร์ผู้ติดต่อ">
            <input
              name="emergency_contact_phone"
              type="tel"
              inputMode="tel"
              defaultValue={tenant?.emergency_contact_phone ?? ""}
              className="input"
            />
          </Field>
          <Field label="หมายเหตุ" className="sm:col-span-2">
            <textarea name="note" rows={2} defaultValue={tenant?.note ?? ""} className="input min-h-0" />
          </Field>
        </div>
      </details>
    </div>
  );
}

function Section({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand">{icon}</span>
        <div className="min-w-0">
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** ปุ่มเลือก 2 แบบ (แถบเดียว) */
export function Choice<T extends string>({ name, value, onChange, options }: { name: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-line/60 p-1">
      {options.map(([v, label]) => (
        <label
          key={v}
          className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-medium transition has-focus-visible:ring-2 has-focus-visible:ring-ink ${value === v ? "bg-surface shadow-sm" : "text-muted"}`}
        >
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {label}
        </label>
      ))}
    </div>
  );
}

const ID_LABEL = { thai: "เลขบัตรประชาชน", tax: "เลขผู้เสียภาษี", passport: "เลขพาสปอร์ต" } as const;

/** เลขบัตร: ใส่ขีดให้เองระหว่างพิมพ์ บอกทันทีว่าครบและถูกไหม · เลขซ้ำกับผู้เช่าเดิม = เตือนพร้อมลิงก์ */
export function IdNumberInput({
  tenant,
  kind,
  required,
  name = "id_number",
}: {
  tenant?: Tenant;
  kind: keyof typeof ID_LABEL;
  required: boolean;
  name?: string;
}) {
  const saved = tenant?.id_number ?? "";
  // สลับชนิดบัตร: ไม่เอาเลขของอีกชนิดมาใส่ให้
  const fits = saved && (kind === "passport") === isPassportNo(saved);
  const [value, setValue] = useState(fits ? showIdNumber(saved) : "");
  const [same, setSame] = useState<{ id: string; full_name: string }[]>([]);
  const label = ID_LABEL[kind];
  const passport = kind === "passport";
  const digits = value.replace(/\D/g, "").length;
  const ok = passport ? value !== "" && !passportError(value) : isThaiId(value);
  const problem = (v: string) => (v ? (passport ? passportError(v) : thaiIdError(v, label)) : null);

  const change = (el: HTMLInputElement) => {
    const raw = el.value;
    // แก้กลางตัวเลข: ไม่จัดขีดใหม่ เคอร์เซอร์จะได้ไม่กระโดดไปท้าย (จัดให้ตอนออกจากช่อง)
    const atEnd = el.selectionStart === raw.length;
    const next = passport ? raw.toUpperCase() : atEnd ? formatThaiId(raw) : raw;
    setValue(next);
    el.setCustomValidity(problem(next) ?? "");
    if (same.length) setSame([]);
  };

  return (
    <div>
      <Field label={label} required={required}>
        <span className="relative block">
          <input
            name={name}
            required={required}
            inputMode={passport ? "text" : "numeric"}
            autoComplete="off"
            autoCapitalize={passport ? "characters" : undefined}
            maxLength={passport ? 20 : 17}
            placeholder={passport ? "เช่น AA1234567" : kind === "tax" ? "0-0000-00000-00-0" : "1-2345-67890-12-3"}
            value={value}
            onChange={(e) => change(e.target)}
            onBlur={async (e) => {
              const el = e.target;
              if (!passport && value) setValue(formatThaiId(value));
              const now = problem(value);
              el.setCustomValidity(now ?? "");
              if (!now && value && value.replace(/[\s-]/g, "") !== saved) setSame(await tenantsWithIdNumber(value, tenant?.id).catch(() => []));
            }}
            aria-describedby={same.length ? "idno-dup" : undefined}
            className="input tabular pr-20 font-medium tracking-wide"
          />
          <span className="pointer-events-none absolute top-0 right-3.5 flex h-12 items-center text-xs sm:h-[2.625rem]" aria-hidden>
            {ok ? (
              <span className="grid size-6 place-items-center rounded-full bg-ok text-white">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            ) : (
              !passport && digits > 0 && <span className="tabular text-muted">{digits}/13</span>
            )}
          </span>
        </span>
      </Field>
      {same.length > 0 && (
        <DupNote id="idno-dup" lead="เลขนี้มีผู้เช่าใช้อยู่แล้ว:" tail="เลขบัตรไม่ซ้ำกัน น่าจะเป็นคนเดียวกัน เปิดข้อมูลเดิมแทนการเพิ่มใหม่" items={same} />
      )}
    </div>
  );
}

/** เตือนว่าซ้ำกับผู้เช่าเดิม พร้อมลิงก์ (บันทึกต่อได้) */
function DupNote({ id, lead, tail, items }: { id: string; lead: string; tail: string; items: { id: string; full_name: string; phone?: string }[] }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-xs text-warn" role="status">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {lead}{" "}
        {items.map((t, i) => (
          <span key={t.id}>
            {i > 0 && ", "}
            <Link href={`/tenants/${t.id}`} target="_blank" className="font-medium underline underline-offset-2">
              {t.full_name}
            </Link>
            {t.phone && ` (${t.phone})`}
          </span>
        ))}{" "}
        {tail}
      </span>
    </p>
  );
}

/** ชื่อ: กรอกเสร็จ (ออกจากช่อง) แล้วตรวจว่ามีผู้เช่าชื่อนี้อยู่แล้วไหม ถ้ามีเตือนพร้อมเบอร์และลิงก์ (บันทึกต่อได้ ถ้าเป็นคนละคน) */
function NameInput({ tenant }: { tenant?: Tenant }) {
  const [same, setSame] = useState<{ id: string; full_name: string; phone: string }[]>([]);
  const check = async (v: string) => {
    if (tenant && v.trim() === tenant.full_name) return setSame([]);
    setSame(await tenantsWithName(v, tenant?.id).catch(() => []));
  };
  return (
    <>
      <input
        name="full_name"
        required
        maxLength={200}
        defaultValue={tenant?.full_name}
        className="input"
        onBlur={(e) => check(e.target.value)}
        aria-describedby={same.length ? "name-dup" : undefined}
      />
      {same.length > 0 && (
        <DupNote id="name-dup" lead="มีผู้เช่าชื่อนี้อยู่แล้ว:" tail="ถ้าเป็นคนเดียวกัน เปิดข้อมูลเดิมแทนการเพิ่มใหม่ · ถ้าเป็นคนละคน บันทึกต่อได้เลย" items={same} />
      )}
    </>
  );
}

/** เบอร์โทร: กรอกเสร็จ (ออกจากช่อง) แล้วตรวจว่าซ้ำกับผู้เช่าที่มีอยู่ไหม ถ้าซ้ำเตือนพร้อมลิงก์ไปคนเดิม (บันทึกต่อได้) */
function PhoneInput({ tenant }: { tenant?: Tenant }) {
  const [same, setSame] = useState<{ id: string; full_name: string }[]>([]);
  const check = async (v: string) => {
    if (tenant && v.trim() === tenant.phone) return setSame([]);
    setSame(await tenantsWithPhone(v, tenant?.id).catch(() => []));
  };
  return (
    <>
      <input
        name="phone"
        type="tel"
        inputMode="tel"
        required
        placeholder="เช่น 081-234-5678"
        defaultValue={tenant?.phone}
        className="input"
        onBlur={(e) => check(e.target.value)}
        aria-describedby={same.length ? "phone-dup" : undefined}
      />
      {same.length > 0 && (
        <DupNote id="phone-dup" lead="เบอร์นี้มีอยู่แล้ว:" tail="ถ้าเป็นคนเดียวกันใช้ข้อมูลเดิมได้เลย ไม่ต้องเพิ่มใหม่" items={same} />
      )}
    </>
  );
}
