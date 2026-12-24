"use client";

import { Check, Map as MapIcon, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RentalsEditor } from "@/components/rentals-editor";
import { FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { type Category, kindOf, RENT_KINDS, type RentKind } from "@/lib/categories";
import { entryCount, type KnownType, newEntry, type RentalEntry } from "@/lib/rental-entries";
import { addRentals } from "../actions";

export function AddRentalsForm({
  branchId,
  types,
  taken,
  startCategory,
}: {
  branchId: string;
  types: KnownType[];
  taken: string[];
  startCategory: Category | null;
}) {
  const [entries, setEntries] = useState<RentalEntry[]>(() =>
    // มาจากการ์ดหมวดที่ยังว่าง (เช่น อื่นๆ): เปิดช่องกรอกของหมวดนั้นให้เลย
    startCategory && !types.some((t) => t.category === startCategory)
      ? [newEntry(startCategory, types.flatMap((t) => [t.prefix, t.code]), "start")]
      : [],
  );
  const [done, setDone] = useState<{ message: string; kind: RentKind } | null>(null);
  const total = entries.reduce((a, e) => a + entryCount(e), 0);

  if (done)
    return (
      <section className="card px-5 py-8 text-center" role="status">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok text-white">
          <Check className="size-7" strokeWidth={3} />
        </span>
        <h2 className="mt-4 text-xl font-bold">เพิ่มแล้ว</h2>
        <p className="mt-1 text-sm text-muted">{done.message}</p>
        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2">
          <Link href={`/units?${new URLSearchParams({ branch: branchId, cat: done.kind, view: "list" })}`} className="btn btn-primary">
            ดูรายการ
          </Link>
          {done.kind === "place" && (
            <Link href={`/branches/${branchId}/floor-plan`} className="btn btn-outline">
              <MapIcon className="size-4" /> วางบนผังสถานที่
            </Link>
          )}
          <button type="button" className="btn btn-outline" onClick={() => setDone(null)}>
            <Plus className="size-4" /> เพิ่มอย่างอื่นอีก
          </button>
        </div>
      </section>
    );

  return (
    <ActionForm
      action={addRentals}
      resetOnSuccess={false}
      onSuccess={(s) => {
        setDone({
          message: s.message ?? "",
          kind: RENT_KINDS.find((k) => entries.some((e) => kindOf(e.category) === k)) ?? "place",
        });
        setEntries([]);
        window.scrollTo({ top: 0 });
      }}
    >
      <input type="hidden" name="branch_id" value={branchId} />
      <RentalsEditor types={types} taken={taken} entries={entries} onChange={setEntries} startCategory={startCategory} />
      {entries.length > 0 && (
        <FormActions>
          <SubmitButton pendingText="กำลังเพิ่ม…" className="btn btn-primary sm:min-w-48">
            เพิ่ม{total > 0 && ` ${total} รายการ`}
          </SubmitButton>
        </FormActions>
      )}
    </ActionForm>
  );
}
