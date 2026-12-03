import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { fetchAll, getBranches } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { UnitView } from "@/lib/types";
import { QuotationForm } from "./quotation-form";

export const metadata: Metadata = { title: "ใบเสนอราคา" };

/** ทำใบเสนอราคาค่าเช่าให้ลูกค้าใหม่ (ยังไม่ทำสัญญา) */
export default async function QuotationsPage() {
  const supabase = await createClient();
  const [me, branches, units] = await Promise.all([
    getCurrentUser(),
    getBranches({ activeOnly: true }),
    fetchAll<Pick<UnitView, "id" | "code" | "branch_id" | "unit_type_name" | "effective_price">>((a, b) =>
      supabase
        .from("v_units")
        .select("id, code, branch_id, unit_type_name, effective_price")
        .eq("status", "available")
        .order("code")
        .range(a, b),
    ),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="ใบเสนอราคา" subtitle="เสนอราคาค่าเช่าให้ลูกค้าใหม่ แล้วบันทึกเป็นรูป PDF หรือพิมพ์ส่งได้ทันที" />
      <QuotationForm branches={branches.map((b) => ({ id: b.id, name: b.name }))} units={units} userId={me?.id ?? ""} />
    </div>
  );
}
