import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getBranchScope } from "@/lib/branch-scope";
import { fetchAll, getBranches, getMonthlyTypeCodes } from "@/lib/data";
import { rentalsLabel } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { UnitView } from "@/lib/types";
import { QuotationForm, QuoteHistory } from "./quotation-form";

export const metadata: Metadata = { title: "ใบเสนอราคา" };

/** ทำใบเสนอราคาค่าเช่าให้ผู้เช่าใหม่ (ยังไม่ทำสัญญา) */
export default async function QuotationsPage() {
  const supabase = await createClient();
  const [me, branches, allUnits, monthly, scope] = await Promise.all([
    getCurrentUser(),
    getBranches({ activeOnly: true }),
    fetchAll<Pick<UnitView, "id" | "code" | "branch_id" | "unit_type_code" | "unit_type_name" | "effective_price">>((a, b) =>
      supabase
        .from("v_units")
        .select("id, code, branch_id, unit_type_code, unit_type_name, effective_price")
        .eq("status", "available")
        .order("code")
        .range(a, b),
    ),
    getMonthlyTypeCodes(),
    getBranchScope(),
  ]);
  // ใบเสนอราคาค่าเช่ารายเดือน: ของรายวันใช้การจองแทน
  const units = allUnits.filter((u) => !monthly || monthly.has(u.unit_type_code));
  const contractsLabel = rentalsLabel((await getNavContext()).mode);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        back={{ href: "/contracts", label: contractsLabel }}
        title="ใบเสนอราคา"
        inlineActions
        actions={<QuoteHistory userId={me?.id ?? ""} />}
      />
      {/* เปิดมาเป็นสาขาที่ทำงานอยู่ (ด้านบน) ไม่ใช่สาขาแรกในรายการ */}
      <QuotationForm
        key={scope.id ?? "all"}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        defaultBranchId={scope.id}
        units={units}
        userId={me?.id ?? ""}
      />
    </div>
  );
}
