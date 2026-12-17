"use client";

import { ChevronDown, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui";
import type { Tenant } from "@/lib/types";
import { tenantsWithName, tenantsWithPhone } from "./actions";

export type BranchOption = { id: string; name: string };

/** branches = สาขาให้เลือกว่าผู้เช่าอยู่สาขาไหน (มีสาขาเดียวเลือกไว้ให้แล้ว) */
export function TenantFields({
  tenant,
  branches = [],
}: {
  tenant?: Tenant;
  branches?: BranchOption[];
}) {
  const [type, setType] = useState(tenant?.tenant_type ?? "individual");
  const company = type === "company";
  const hasOptional = Boolean(
    tenant &&
    (tenant.line_id ||
      tenant.email ||
      tenant.id_number ||
      tenant.address ||
      tenant.emergency_contact_name ||
      tenant.emergency_contact_phone ||
      tenant.note),
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-line/50 p-1">
        {(
          [
            ["individual", "บุคคลธรรมดา"],
            ["company", "นิติบุคคล"],
          ] as const
        ).map(([v, label]) => (
          <label
            key={v}
            className={`cursor-pointer rounded-lg py-2 text-center text-sm font-medium transition ${type === v ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            <input
              type="radio"
              name="tenant_type"
              value={v}
              checked={type === v}
              onChange={() => setType(v)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>

      {branches.length > 0 && (
        <Field label="สาขา" required>
          <select
            name="branch_id"
            required
            defaultValue={
              tenant?.branch_id ?? (branches.length === 1 ? branches[0].id : "")
            }
            className="input"
          >
            <option value="" disabled>
              เลือกสาขาที่จะเพิ่มผู้เช่า
            </option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label={company ? "ชื่อบริษัท" : "ชื่อ-นามสกุล"}
          required
          className="sm:col-span-2"
        >
          <NameInput tenant={tenant} />
        </Field>
        <Field label="เบอร์โทร" required>
          <PhoneInput tenant={tenant} />
        </Field>
      </div>

      {/* ข้อมูลไม่บังคับ: ซ่อนไว้ก่อน ฟอร์มสั้น กรอกเร็ว (มีข้อมูลอยู่แล้วเปิดให้เห็นเลย) */}
      <details
        open={hasOptional || undefined}
        className="group rounded-2xl border border-line bg-canvas/50"
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 select-none [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-medium">ข้อมูลเพิ่มเติม</span>
            <span className="block text-sm text-muted">
              LINE อีเมล {company ? "เลขผู้เสียภาษี" : "เลขบัตร"} ที่อยู่
              ผู้ติดต่อ · ใส่ไว้ สัญญาจะพิมพ์ได้ครบ
            </span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-1 gap-4 border-t border-line px-4 py-4 sm:grid-cols-2">
          <Field label="LINE ID">
            <input
              name="line_id"
              defaultValue={tenant?.line_id ?? ""}
              className="input"
            />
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
          <Field
            label={company ? "เลขประจำตัวผู้เสียภาษี" : "เลขบัตรประชาชน"}
            hint="13 หลัก ใช้พิมพ์ในใบกำกับภาษีและสัญญา (ไม่บังคับ)"
          >
            <input
              name="id_number"
              inputMode="numeric"
              maxLength={17}
              placeholder={
                company ? "เช่น 0-1055-12345-67-8" : "เช่น 1-2345-67890-12-3"
              }
              defaultValue={tenant?.id_number ?? ""}
              className="input tabular"
            />
          </Field>
          <Field label="ที่อยู่" className="sm:col-span-2">
            <textarea
              name="address"
              rows={2}
              defaultValue={tenant?.address ?? ""}
              className="input min-h-0"
            />
          </Field>
          <Field label={company ? "ผู้ติดต่อ" : "ผู้ติดต่อฉุกเฉิน"}>
            <input
              name="emergency_contact_name"
              defaultValue={tenant?.emergency_contact_name ?? ""}
              className="input"
            />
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
            <textarea
              name="note"
              rows={2}
              defaultValue={tenant?.note ?? ""}
              className="input min-h-0"
            />
          </Field>
        </div>
      </details>
    </div>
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
        <p id="name-dup" className="mt-1.5 flex items-start gap-1.5 text-xs text-warn" role="status">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            มีผู้เช่าชื่อนี้อยู่แล้ว:{" "}
            {same.map((t, i) => (
              <span key={t.id}>
                {i > 0 && ", "}
                <Link href={`/tenants/${t.id}`} target="_blank" className="font-medium underline underline-offset-2">
                  {t.full_name}
                </Link>
                {t.phone && ` (${t.phone})`}
              </span>
            ))}{" "}
            ถ้าเป็นคนเดียวกัน เปิดข้อมูลเดิมแทนการเพิ่มใหม่ · ถ้าเป็นคนละคน บันทึกต่อได้เลย
          </span>
        </p>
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
        <p id="phone-dup" className="mt-1.5 flex items-start gap-1.5 text-xs text-warn" role="status">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            เบอร์นี้มีอยู่แล้ว:{" "}
            {same.map((t, i) => (
              <span key={t.id}>
                {i > 0 && ", "}
                <Link href={`/tenants/${t.id}`} target="_blank" className="font-medium underline underline-offset-2">
                  {t.full_name}
                </Link>
              </span>
            ))}{" "}
            ถ้าเป็นคนเดียวกันใช้ข้อมูลเดิมได้เลย ไม่ต้องเพิ่มใหม่
          </span>
        </p>
      )}
    </>
  );
}
