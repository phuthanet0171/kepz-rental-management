"use client";

import clsx from "clsx";
import { AlertTriangle, Eye, PencilLine, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { ContractDocument, type ContractBusiness } from "@/components/contract-document";
import { Card } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import type { Category } from "@/lib/categories";
import { FIELD_GROUPS, parseTemplate, SHORT_FIELD_GROUPS, type TemplatePeriod, unknownFields } from "@/lib/contract-template";
import type { UnitKind } from "@/lib/types";
import { saveContractTemplate } from "../actions";
import { ContractBlockEditor } from "./block-editor";

export type PreviewSource = {
  label: string;
  fields: Record<string, string>;
  lessorName: string | null;
  tenantName: string;
};

export type TemplateTab = {
  key: string;
  label: string;
  hint: string;
  category: Category;
  period: TemplatePeriod;
  /** เนื้อหาที่กิจการนี้บันทึกไว้ (null = ยังใช้แม่แบบตั้งต้น) */
  saved: string | null;
  fallback: string;
  preview: PreviewSource;
};

export function TemplateEditor({ tabs, business }: { tabs: TemplateTab[]; business: ContractBusiness }) {
  const start = (t: TemplateTab) => (t.saved?.trim() ? t.saved : t.fallback);
  const [key, setKey] = useState(tabs[0].key);
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(tabs.map((t) => [t.key, start(t)])));
  const [saved, setSaved] = useState<Record<string, string>>(() => Object.fromEntries(tabs.map((t) => [t.key, start(t)])));
  const [resets, setResets] = useState(0);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");

  const tab = tabs.find((t) => t.key === key) ?? tabs[0];
  const value = text[tab.key];
  const isDefault = value.trim() === tab.fallback.trim();
  const dirty = (k: string) => text[k] !== saved[k];
  const blocks = useMemo(() => parseTemplate(value, tab.preview.fields), [value, tab.preview.fields]);
  const unknown = useMemo(() => unknownFields(value), [value]);
  const kind: UnitKind = tab.category === "parking" ? "parking" : "storage";

  function resetToDefault() {
    if (!confirm(`แทนที่เนื้อหา${tab.label}ด้วยแม่แบบตั้งต้น? (ยังไม่บันทึกจนกว่าจะกด “บันทึกสัญญา”)`)) return;
    setText((t) => ({ ...t, [tab.key]: tab.fallback }));
    setResets((n) => n + 1);
  }

  return (
    <div className="space-y-4">
      {/* เลือกสัญญา: 1 ฉบับต่อหมวดและชนิดการเช่า */}
      {tabs.length > 1 && (
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="inline-flex gap-1 rounded-2xl bg-line/50 p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setKey(t.key)}
                aria-pressed={t.key === tab.key}
                className={clsx(
                  "flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition",
                  t.key === tab.key ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:bg-surface",
                )}
              >
                {t.label}
                {dirty(t.key) && <span className="size-2 rounded-full bg-warn" title="ยังไม่บันทึก" />}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="text-sm text-muted">{tab.hint}</p>

      {/* มือถือ: สลับแก้ไข / ตัวอย่าง */}
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        <button type="button" onClick={() => setMobileView("edit")} className={clsx("btn", mobileView === "edit" ? "btn-primary" : "btn-outline")}>
          <PencilLine className="size-4" /> แก้ไข
        </button>
        <button type="button" onClick={() => setMobileView("preview")} className={clsx("btn", mobileView === "preview" ? "btn-primary" : "btn-outline")}>
          <Eye className="size-4" /> ดูตัวอย่าง
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={clsx("space-y-4", mobileView !== "edit" && "max-lg:hidden")}>
          <Card className="p-3 sm:p-5">
            <ActionForm
              action={saveContractTemplate}
              resetOnSuccess={false}
              onSuccess={() => setSaved((s) => ({ ...s, [tab.key]: value }))}
            >
              <input type="hidden" name="category" value={tab.category} />
              <input type="hidden" name="period" value={tab.period} />
              <input type="hidden" name="template" value={value} />
              <input type="hidden" name="reset" value={isDefault ? "1" : "0"} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{tab.label}</span>
                <span className="text-xs text-muted">
                  {isDefault ? "ใช้แม่แบบตั้งต้น" : "แก้ไขเองแล้ว"}
                  {dirty(tab.key) && <span className="ml-2 font-medium text-warn">· ยังไม่บันทึก</span>}
                </span>
              </div>
              <ContractBlockEditor
                key={tab.key}
                value={value}
                version={`${tab.key}:${resets}`}
                onChange={(v) => setText((t) => ({ ...t, [tab.key]: v }))}
                samples={tab.preview.fields}
                groups={tab.period === "short" ? SHORT_FIELD_GROUPS : FIELD_GROUPS}
              />
              {unknown.length > 0 && (
                <div className="flex gap-2 rounded-xl bg-bad-soft px-3.5 py-2.5 text-sm text-bad">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>ป้ายสีแดง ({unknown.join(", ")}) ระบบไม่รู้จัก ลบออกแล้วกด “ใส่ข้อมูลอัตโนมัติ” เพื่อเลือกใหม่</span>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <SubmitButton>บันทึกสัญญา</SubmitButton>
                <button type="button" className="btn btn-outline" onClick={resetToDefault} disabled={isDefault}>
                  <RotateCcw className="size-4" /> คืนค่าแม่แบบตั้งต้น
                </button>
              </div>
            </ActionForm>
          </Card>
        </div>

        <div className={clsx(mobileView !== "preview" && "max-lg:hidden")}>
          <div className="lg:sticky lg:top-4">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted">
              <Eye className="size-3.5" /> ตัวอย่าง: {tab.preview.label}
            </div>
            <div className="max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-xl border border-line bg-white p-4 text-ink shadow-sm sm:p-8">
              <ContractDocument
                blocks={blocks}
                fields={tab.preview.fields}
                kind={kind}
                category={tab.category}
                short={tab.period === "short"}
                business={business}
                lessorName={tab.preview.lessorName}
                tenantName={tab.preview.tenantName}
                preview
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              <span className="rounded bg-brand-soft px-1">ไฮไลต์เหลือง</span> = ข้อมูลที่ระบบเติมให้ · จุดไข่ปลา = ยังไม่มีข้อมูล เว้นให้เขียนด้วยมือ
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
