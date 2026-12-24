"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { RentalsEditor } from "@/components/rentals-editor";
import { Field, FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { entryCount, entryFromType, MAX_PER_ENTRY, type KnownType, type RentalEntry } from "@/lib/rental-entries";
import { createBranch } from "../actions";

export type BranchSetup = { id: string; name: string; counts: Record<string, number> };

const STEPS = ["รายละเอียดสาขา", "สิ่งที่ให้เช่า"];

/** เพิ่มสาขา 2 ขั้น: รายละเอียด → เลือกและตั้งค่าสิ่งที่ให้เช่าของสาขานี้เอง · กดบันทึกครั้งเดียวตอนท้าย */
export function NewBranchForm({ types, setups }: { types: KnownType[]; setups: BranchSetup[] }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<RentalEntry[]>([]);
  const first = useRef<HTMLDivElement>(null);
  const total = entries.reduce((a, e) => a + entryCount(e), 0);

  const go = (n: number) => {
    // ช่องที่ไม่ครบ: ฟอร์มทำกรอบแดงและเลื่อนไปให้ (onInvalid ของ ActionForm)
    if (n === 1 && [...(first.current?.querySelectorAll<HTMLInputElement>("input, textarea") ?? [])].some((el) => !el.checkValidity())) return;
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  return (
    <ActionForm action={createBranch} className="space-y-4">
      <ol className="flex gap-2" aria-label="ขั้นตอน">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1" aria-current={step === i ? "step" : undefined}>
            <button
              type="button"
              onClick={() => go(i)}
              className={clsx(
                "flex min-h-12 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium transition",
                step === i ? "bg-ink text-white" : "border border-line bg-surface text-muted",
              )}
            >
              <span className={clsx("grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold", step === i ? "bg-brand text-ink" : i < step ? "bg-ok text-white" : "bg-line text-ink-2")}>
                {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className="truncate">{s}</span>
            </button>
          </li>
        ))}
      </ol>

      <div
        ref={first}
        className={clsx("card space-y-4 p-4 sm:p-5", step !== 0 && "hidden")}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || (e.target as HTMLElement).tagName !== "INPUT") return;
          e.preventDefault();
          go(1);
        }}
      >
        <Field label="ชื่อสาขา" required>
          <input name="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="เช่น สาขารามอินทรา" />
        </Field>
        <Field label="ที่อยู่">
          <textarea name="address" rows={2} className="input min-h-0" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="เบอร์โทรสาขา">
            <input name="phone" type="tel" inputMode="tel" className="input" />
          </Field>
          <Field label="หมายเหตุ">
            <input name="note" className="input" />
          </Field>
        </div>
      </div>

      {step === 1 && (
        <>
          {entries.length === 0 && setups.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="font-semibold">ใช้เหมือนสาขาเดิม</h2>
              <p className="text-xs text-muted">ได้แบบ ราคา และจำนวนเท่ากัน แล้วแก้ต่อได้</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {setups.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="btn btn-outline max-w-full"
                    onClick={() =>
                      setEntries(
                        types
                          .filter((t) => s.counts[t.code])
                          .map((t) => entryFromType(t, `copy-${t.code}`, Math.min(MAX_PER_ENTRY, s.counts[t.code]))),
                      )
                    }
                  >
                    <Copy className="size-4 shrink-0" /> <span className="truncate">{s.name}</span>
                    <span className="tabular shrink-0 font-normal text-muted">{Object.values(s.counts).reduce((a, n) => a + n, 0)} รายการ</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <RentalsEditor types={types} entries={entries} onChange={setEntries} branchPrice />
        </>
      )}

      <FormActions>
        {step === 0 ? (
          <button type="button" onClick={() => go(1)} className="btn btn-primary sm:min-w-48">
            ต่อไป: สิ่งที่ให้เช่า <ArrowRight className="size-4" />
          </button>
        ) : (
          <>
            <button type="button" onClick={() => go(0)} className="btn btn-outline max-lg:!flex-none" aria-label="กลับไปรายละเอียดสาขา">
              <ArrowLeft className="size-4" />
            </button>
            <SubmitButton pendingText="กำลังสร้างสาขา…" className="btn btn-primary sm:min-w-48" disabled={entries.length === 0}>
              สร้างสาขา{total > 0 && ` (${total} รายการ)`}
            </SubmitButton>
          </>
        )}
      </FormActions>
    </ActionForm>
  );
}
