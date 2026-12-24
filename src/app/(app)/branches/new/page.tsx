import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { fetchAll, getBranches, getUnitTypes } from "@/lib/data";
import { toKnownTypes } from "@/lib/rental-entries";
import { createClient } from "@/lib/supabase/server";
import { NewBranchForm, type BranchSetup } from "./branch-form";

export const metadata: Metadata = { title: "เพิ่มสาขา" };

export default async function NewBranchPage() {
  await requireOwner();
  const supabase = await createClient();
  const [types, branches, units] = await Promise.all([
    getUnitTypes(),
    getBranches({ activeOnly: true }),
    fetchAll<{ branch_id: string; unit_type_code: string }>((from, to) =>
      supabase.from("units").select("branch_id, unit_type_code").eq("is_active", true).order("id").range(from, to),
    ),
  ]);
  // ตั้งค่าของสาขาที่มีอยู่ ให้กดใช้เหมือนกันได้เลย (จำนวนแต่ละแบบ)
  const setups: BranchSetup[] = branches
    .map((b) => {
      const counts: Record<string, number> = {};
      for (const u of units) if (u.branch_id === b.id) counts[u.unit_type_code] = (counts[u.unit_type_code] ?? 0) + 1;
      return { id: b.id, name: b.name, counts };
    })
    .filter((s) => Object.keys(s.counts).length > 0);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="เพิ่มสาขา" back={{ href: "/branches", label: "สาขา" }} />
      <NewBranchForm types={toKnownTypes(types)} setups={setups} />
    </div>
  );
}
