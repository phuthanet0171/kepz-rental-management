"use client";

import clsx from "clsx";
import { CalendarDays, Droplets, FileText, Save, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { money, thDate } from "@/lib/format";
import { fmtMeter, METER_LABEL, type MeterKind, type Rates, usesMeter, utilityItem } from "@/lib/meter-calc";
import { createInvoicesBulk } from "../actions";
import { type MeterEntry, saveMeterReadings } from "./actions";

type Point = { value: number; date: string };
export type MeterRow = {
  contract_id: string;
  unit_id: string;
  unit_code: string;
  tenant_name: string;
  start_date: string;
  kinds: Partial<
    Record<
      MeterKind,
      {
        /** เลขครั้งก่อน (ก่อนวันที่จด) */
        prev: Point | null;
        /** ถ้าใส่เลขวันนี้ คิดหน่วยตั้งแต่เลขนี้ (null = เลขวันนี้เป็นเลขตั้งต้น) */
        base: Point | null;
        /** เลขของวันที่จดที่บันทึกไว้แล้ว */
        cur: { value: number; billed: boolean } | null;
        /** มีเลขที่จดหลังวันนี้แล้ว */
        later: boolean;
      }
    >
  >;
  /** ค่าน้ำไฟที่รอออกบิล (จากเลขที่บันทึกแล้ว) */
  pending: { kind: MeterKind; usage: number; amount: number; problem: string | null }[];
};

const ICON: Record<MeterKind, typeof Droplets> = { water: Droplets, electric: Zap };
const UNIT_WORD: Record<MeterKind, string> = { water: "มิเตอร์น้ำ", electric: "มิเตอร์ไฟ" };
const key = (unitId: string, kind: MeterKind) => `${unitId}:${kind}`;

export function MeterSheet({
  date,
  today,
  branches,
  branchId,
  kinds,
  rates,
  hasRates,
  owner,
  rows,
}: {
  date: string;
  today: string;
  branches: { id: string; name: string }[];
  branchId: string | null;
  kinds: MeterKind[];
  rates: Rates;
  hasRates: boolean;
  owner: boolean;
  rows: MeterRow[];
}) {
  const router = useRouter();
  const [navPending, startNav] = useTransition();
  const [saving, startSave] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const initial = useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of rows) for (const k of kinds) m[key(r.unit_id, k)] = r.kinds[k]?.cur ? String(r.kinds[k]!.cur!.value) : "";
    return m;
  }, [rows, kinds]);
  const [values, setValues] = useState(initial);
  const changed = Object.keys(values).filter((k) => values[k].trim() !== initial[k].trim());
  const filled = rows.reduce((a, r) => a + kinds.filter((k) => values[key(r.unit_id, k)].trim() !== "").length, 0);

  const go = (patch: { date?: string; branch?: string | null }) => {
    const d = patch.date ?? date;
    const b = patch.branch === undefined ? branchId : patch.branch;
    const q = new URLSearchParams();
    if (d !== today) q.set("date", d);
    if (b) q.set("branch", b);
    startNav(() => router.push(`/invoices/meters${q.size ? `?${q}` : ""}`));
  };

  function save() {
    const entries: MeterEntry[] = changed.map((k) => {
      const [unit_id, kind] = k.split(":") as [string, MeterKind];
      return { unit_id, kind, value: values[k] };
    });
    setResult(null);
    startSave(async () => {
      try {
        const res = await saveMeterReadings(date, entries);
        if (res?.error) setResult({ ok: false, text: res.error });
        else {
          setResult({ ok: true, text: res?.message ?? "บันทึกแล้ว" });
          router.refresh();
        }
      } catch {
        setResult({ ok: false, text: "บันทึกไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองอีกครั้ง" });
      }
    });
  }

  // กด Enter ในช่องเลขมิเตอร์ = ไปช่องถัดไป (จดไล่ห้องได้เร็ว)
  function nextField(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const all = [...document.querySelectorAll<HTMLInputElement>("input[data-meter]:not(:disabled)")];
    const i = all.indexOf(e.currentTarget);
    all[i + 1]?.focus();
    all[i + 1]?.select();
  }

  const billable = rows.filter((r) => r.pending.some((p) => p.amount > 0));
  const problems = rows.flatMap((r) => r.pending.filter((p) => p.problem).map((p) => `${r.unit_code} ${p.problem}`));

  return (
    <div className={clsx(navPending && "opacity-60 transition-opacity")}>
      {/* วันที่จด + สาขา + ราคา */}
      <div className="card mb-3 space-y-3 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">วันที่จด</span>
            <span className="relative inline-flex items-center">
              <CalendarDays className="pointer-events-none absolute left-3 size-4 text-ink-2" />
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => e.target.value && go({ date: e.target.value })}
                className="input tabular h-11 pl-9"
                aria-label="วันที่จดมิเตอร์"
              />
            </span>
          </label>
          <p className="min-w-0 flex-1 pb-2 text-sm text-ink-2">{thDate(date)}{date === today ? " (วันนี้)" : ""}</p>
        </div>
        {branches.length > 1 && (
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="สาขา">
            {branches.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={b.id === branchId}
                onClick={() => go({ branch: b.id })}
                className={clsx(
                  "min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition",
                  b.id === branchId ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink/40",
                )}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {(["water", "electric"] as MeterKind[]).map((k) => {
            const Icon = ICON[k];
            const rate = k === "water" ? rates.water_rate : rates.electric_rate;
            const min = k === "water" ? rates.water_min : rates.electric_min;
            return (
              <span key={k} className="inline-flex items-center gap-1.5 text-ink-2">
                <Icon className="size-4 text-muted" />
                {METER_LABEL[k]}{" "}
                {usesMeter(rates, k) ? (
                  <b className="tabular">
                    {rate > 0 ? `${fmtMeter(rate)} บาท/หน่วย` : ""}
                    {min > 0 ? `${rate > 0 ? " · " : ""}ขั้นต่ำ ${fmtMeter(min)} บาท/เดือน` : ""}
                  </b>
                ) : (
                  <span className="text-muted">ไม่คิด</span>
                )}
              </span>
            );
          })}
          {owner && (
            <Link href="/settings?section=billing" className="text-sm font-semibold underline underline-offset-2">
              แก้ราคา
            </Link>
          )}
        </div>
      </div>

      {!hasRates && (
        <Alert tone="warn" className="mb-3">
          ยังไม่ได้ตั้งราคาค่าน้ำค่าไฟ จดเลขเก็บไว้ได้เลย แต่ระบบจะยังไม่คิดเงิน
          {owner ? (
            <>
              {" "}
              ตั้งได้ที่{" "}
              <Link href="/settings?section=billing" className="font-semibold underline underline-offset-2">
                ตั้งค่า → การออกบิล
              </Link>
            </>
          ) : (
            " ให้เจ้าของกิจการตั้งราคาในหน้าตั้งค่า"
          )}
        </Alert>
      )}
      {problems.length > 0 && (
        <Alert tone="bad" className="mb-3">
          ตรวจเลขมิเตอร์: {problems.join(" · ")} (มิเตอร์วนรอบหรือเปลี่ยนมิเตอร์ใหม่ แก้เลขให้ถูก หรือออกบิลทีละห้อง)
        </Alert>
      )}

      {/* รายการห้อง */}
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.contract_id} className="card p-3 sm:p-3.5">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="font-bold">{r.unit_code}</span> <span className="text-sm text-muted">{r.tenant_name}</span>
              </span>
              {r.pending.some((p) => p.amount > 0) && (
                <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-ink">
                  รอออกบิล {money(r.pending.reduce((a, p) => a + p.amount, 0))}
                </span>
              )}
            </div>
            <div className={clsx("grid gap-2", kinds.length > 1 && "sm:grid-cols-2")}>
              {kinds.map((k) => {
                const info = r.kinds[k];
                if (!info) return null;
                const id = key(r.unit_id, k);
                const v = values[id];
                const Icon = ICON[k];
                const locked = Boolean(info.cur?.billed);
                const num = v.trim() === "" ? null : Number(v.replace(/,/g, ""));
                const bad = num !== null && (!Number.isFinite(num) || num < 0);
                const usage = num !== null && !bad && info.base ? Math.round((num - info.base.value) * 100) / 100 : null;
                const est = usage !== null && usage >= 0 && usesMeter(rates, k) ? utilityItem(k, usage, info.base!.value, num!, rates) : null;
                return (
                  <div key={k} className={clsx("rounded-xl border p-2.5", locked ? "border-line bg-canvas" : "border-line")}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-ink-2">
                        <Icon className="size-3.5" /> {UNIT_WORD[k]}
                      </span>
                      <span className="tabular truncate">
                        {info.prev ? `ครั้งก่อน ${fmtMeter(info.prev.value)} · ${thDate(info.prev.date)}` : "ยังไม่เคยจด"}
                      </span>
                    </div>
                    <input
                      data-meter
                      value={v}
                      onChange={(e) => setValues((s) => ({ ...s, [id]: e.target.value }))}
                      onKeyDown={nextField}
                      onFocus={(e) => e.currentTarget.select()}
                      disabled={locked}
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      aria-label={`${UNIT_WORD[k]} ห้อง ${r.unit_code}`}
                      aria-invalid={bad || (usage !== null && usage < 0) || undefined}
                      placeholder={info.base ? "เลขวันนี้" : "เลขตั้งต้น"}
                      className={clsx("input tabular h-11 text-lg font-semibold", (bad || (usage !== null && usage < 0)) && "border-bad")}
                    />
                    <p className={clsx("mt-1 min-h-4 text-xs", usage !== null && usage < 0 ? "font-medium text-bad" : "text-muted")}>
                      {locked
                        ? "ออกบิลแล้ว แก้ไม่ได้ (ยกเลิกใบวางบิลก่อน)"
                        : bad
                          ? "ใส่เป็นตัวเลข"
                          : num === null
                            ? info.later
                              ? "มีเลขที่จดหลังวันนี้แล้ว"
                              : ""
                            : !info.base
                              ? "เลขตั้งต้นของผู้เช่าคนนี้ ยังไม่คิดเงิน"
                              : usage! < 0
                                ? `น้อยกว่าเลขเดิม (${fmtMeter(info.base.value)}) ตรวจเลขอีกครั้ง`
                                : `ใช้ ${fmtMeter(usage!)} หน่วย${est?.item ? ` ≈ ${money(est.amount)} บาท${est.item.description.includes("ขั้นต่ำ") ? " (ขั้นต่ำ)" : ""}` : ""}${info.base.date !== info.prev?.date ? ` (นับจาก ${thDate(info.base.date)})` : ""}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      {/* แถบล่าง: บันทึก / ออกบิล (มือถือติดเหนือแถบเมนู · คอมติดล่างจอ) */}
      <div className="sticky bottom-[calc(3.875rem+env(safe-area-inset-bottom))] z-30 -mx-4 mt-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:mx-0 lg:rounded-t-2xl lg:border-x lg:bg-surface/95 lg:shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.3)]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            {result ? (
              <span className={result.ok ? "font-medium text-ok" : "font-medium text-bad"}>{result.text}</span>
            ) : changed.length ? (
              <span className="font-medium">แก้ไข {changed.length} ช่อง ยังไม่บันทึก</span>
            ) : (
              <span className="text-muted">
                จดแล้ว {filled} จาก {rows.length * kinds.length} ช่อง
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={save}
            disabled={!changed.length || saving}
            className={clsx("btn sm:min-w-44", changed.length || !(owner && billable.length) ? "btn-primary" : "btn-outline")}
          >
            <Save className="size-4" /> {saving ? "กำลังบันทึก…" : "บันทึกเลขมิเตอร์"}
          </button>
        </div>
        {owner && (
          <ActionForm action={createInvoicesBulk} className="mt-2 !space-y-2 empty:hidden">
            {billable.length > 0 && (
              <>
                {billable.map((r) => (
                  <input key={r.contract_id} type="hidden" name="contract_id" value={r.contract_id} />
                ))}
                <div className="flex flex-col gap-2 border-t border-line pt-2 sm:flex-row sm:items-center">
                  <p className="min-w-0 flex-1 text-xs text-muted">
                    {changed.length > 0
                      ? "บันทึกเลขก่อน แล้วค่อยออกบิล"
                      : `มีค่าน้ำไฟรอเก็บ ${billable.length} ห้อง · ออกบิลรวมค่าเช่าที่ถึงรอบและค่าปรับจ่ายช้า (ถ้ามี) ในใบเดียว`}
                  </p>
                  <SubmitButton
                    className={clsx("btn sm:min-w-44", changed.length ? "btn-outline" : "btn-primary")}
                    pendingText="กำลังออกบิล…"
                    disabled={changed.length > 0}
                  >
                    <FileText className="size-4" /> ออกบิล {billable.length} ห้อง
                  </SubmitButton>
                </div>
              </>
            )}
          </ActionForm>
        )}
      </div>
    </div>
  );
}
