"use client";

import clsx from "clsx";
import { Eye, FileText, PencilLine, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { ClauseEditor } from "@/components/clause-editor";
import { PaperPreview } from "@/components/paper-preview";
import { ContractDocument, type ContractBusiness } from "@/components/contract-document";
import { Card } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import type { Category } from "@/lib/categories";
import {
  type ClauseDoc,
  composeContract,
  defaultDoc,
  isDefaultDoc,
  parseDoc,
  serializeDoc,
  withLibrary,
} from "@/lib/contract-clauses";
import { FIELD_GROUPS, parseTemplate, SHORT_FIELD_GROUPS, type TemplatePeriod } from "@/lib/contract-template";
import type { UnitKind } from "@/lib/types";
import { saveContractTemplate } from "../actions";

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
  /** เนื้อหาที่กิจการนี้บันทึกไว้ (null = ยังใช้สัญญาตั้งต้น) */
  saved: string | null;
  preview: PreviewSource;
};

/** สิ่งที่แก้อยู่ของแต่ละสัญญา: แบบเลือกข้อ หรือข้อความที่เขียนเองทั้งฉบับไว้แบบเดิม */
type Editing = { doc: ClauseDoc; legacy: null } | { doc: null; legacy: string };

function initial(t: TemplateTab): Editing {
  const doc = parseDoc(t.saved);
  if (doc) return { doc: withLibrary(doc, t.category, t.period), legacy: null };
  if (t.saved?.trim()) return { doc: null, legacy: t.saved };
  return { doc: defaultDoc(t.category, t.period), legacy: null };
}

const keyOf = (e: Editing) => (e.doc ? serializeDoc(e.doc) : e.legacy);

export function TemplateEditor({ tabs, business }: { tabs: TemplateTab[]; business: ContractBusiness }) {
  const [key, setKey] = useState(tabs[0].key);
  const [state, setState] = useState<Record<string, Editing>>(() => Object.fromEntries(tabs.map((t) => [t.key, initial(t)])));
  const [saved, setSaved] = useState<Record<string, string>>(() => Object.fromEntries(tabs.map((t) => [t.key, keyOf(initial(t))])));
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");

  const tab = tabs.find((t) => t.key === key) ?? tabs[0];
  const cur = state[tab.key];
  const dirty = (k: string) => keyOf(state[k]) !== saved[k];
  const isDefault = cur.doc ? isDefaultDoc(cur.doc, tab.category, tab.period) : false;
  const text = cur.doc ? composeContract(cur.doc, tab.category, tab.period) : cur.legacy;
  const blocks = useMemo(() => parseTemplate(text, tab.preview.fields), [text, tab.preview.fields]);
  const kind: UnitKind = tab.category === "parking" ? "parking" : "storage";
  const setDoc = (doc: ClauseDoc) => setState((s) => ({ ...s, [tab.key]: { doc, legacy: null } }));

  /** เปลี่ยนทันที กด "เลิกทำ" คืนของเดิมได้ (ยังไม่บันทึกจนกว่าจะกด “บันทึกสัญญา”) แทนกล่อง confirm */
  function resetToDefault() {
    const k = tab.key;
    const before = state[k];
    setDoc(defaultDoc(tab.category, tab.period));
    toast(before.doc ? `ใช้ข้อตกลงตั้งต้นของ${tab.label}แล้ว` : `เปลี่ยน${tab.label}เป็นแบบเลือกข้อแล้ว`, {
      undo: () => setState((s) => ({ ...s, [k]: before })),
    });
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

      {/* มือถือ: สลับแก้ไข / ดูสัญญา · แท็บเล็ตและจอไม่ถึง 1280px ก็สลับ (แบ่งครึ่งแล้วแคบทั้งสองฝั่ง) */}
      <div className="grid grid-cols-2 gap-2 xl:hidden">
        <button type="button" onClick={() => setMobileView("edit")} className={clsx("btn", mobileView === "edit" ? "btn-primary" : "btn-outline")}>
          <PencilLine className="size-4" /> เลือกข้อ
        </button>
        <button type="button" onClick={() => setMobileView("preview")} className={clsx("btn", mobileView === "preview" ? "btn-primary" : "btn-outline")}>
          <Eye className="size-4" /> ดูสัญญา
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={clsx("space-y-4", mobileView !== "edit" && "max-xl:hidden")}>
          <Card className="p-3 sm:p-5">
            <ActionForm
              action={saveContractTemplate}
              resetOnSuccess={false}
              onSuccess={() => setSaved((s) => ({ ...s, [tab.key]: keyOf(cur) }))}
            >
              <input type="hidden" name="category" value={tab.category} />
              <input type="hidden" name="period" value={tab.period} />
              <input type="hidden" name="template" value={cur.doc ? serializeDoc(cur.doc) : ""} />
              <input type="hidden" name="reset" value={isDefault ? "1" : "0"} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{tab.label}</span>
                <span className="text-xs text-muted">
                  {cur.doc ? (isDefault ? "ใช้ข้อตกลงตั้งต้น" : "ปรับข้อตกลงแล้ว") : "เขียนเองทั้งฉบับ (แบบเดิม)"}
                  {dirty(tab.key) && <span className="ml-2 font-medium text-warn">· ยังไม่บันทึก</span>}
                </span>
              </div>

              {cur.doc ? (
                <ClauseEditor
                  key={tab.key}
                  doc={cur.doc}
                  onChange={setDoc}
                  category={tab.category}
                  period={tab.period}
                  samples={tab.preview.fields}
                  groups={tab.period === "short" ? SHORT_FIELD_GROUPS : FIELD_GROUPS}
                />
              ) : (
                <div className="rounded-2xl border border-line bg-canvas/60 p-4 text-sm">
                  <p className="flex items-center gap-2 font-semibold">
                    <FileText className="size-4" /> สัญญานี้เขียนเองทั้งฉบับไว้
                  </p>
                  <p className="mt-1 text-muted">
                    ยังใช้พิมพ์ได้ตามเดิม (ดูได้ทางขวา) ถ้าอยากแก้ให้ง่ายขึ้น กด “เปลี่ยนเป็นแบบเลือกข้อ”
                    แล้วติ๊กข้อตกลงที่ต้องการ หรือเพิ่มข้อของคุณเอง
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <SubmitButton disabled={!cur.doc}>บันทึกสัญญา</SubmitButton>
                <button type="button" className="btn btn-outline" onClick={resetToDefault} disabled={isDefault}>
                  <RotateCcw className="size-4" /> {cur.doc ? "ใช้ข้อตกลงตั้งต้น" : "เปลี่ยนเป็นแบบเลือกข้อ"}
                </button>
              </div>
            </ActionForm>
          </Card>
        </div>

        <div className={clsx(mobileView !== "preview" && "max-xl:hidden")}>
          <div className="xl:sticky xl:top-4">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted">
              <Eye className="size-3.5" /> ตัวอย่าง: {tab.preview.label}
            </div>
            <PaperPreview key={tab.key} className="max-h-[calc(100dvh-7rem)]">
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
            </PaperPreview>
            <p className="mt-2 text-xs text-muted">
              <span className="rounded bg-brand-soft px-1">ไฮไลต์เหลือง</span> = ข้อมูลที่ระบบเติมให้ · จุดไข่ปลา = ยังไม่มีข้อมูล เว้นให้เขียนด้วยมือ
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
