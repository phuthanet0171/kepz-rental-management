import { getBranchScope } from "@/lib/branch-scope";
import { Building2, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { fetchAll, getBranches, getMonthlyTypeCodes, getSettings, getTypeCategories } from "@/lib/data";
import { isOwner } from "@/lib/auth";
import { todayTH } from "@/lib/format";
import { defaultTax } from "@/lib/tax";
import { rentalsLabel } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import { toPicker } from "@/lib/rental-doc-server";
import { cardReady } from "@/lib/tenant-id-card";
import type { Tenant } from "@/lib/types";
import { ContractForm, type ContractDraft, type UnitOption } from "./contract-form";

/** ค่าที่กรอกไว้ก่อนไปเพิ่มผู้เช่าใหม่ (อยู่ในที่อยู่เว็บ ตรวจรูปแบบก่อนใช้) */
function readDraft(sp: Record<string, string | string[] | undefined>): ContractDraft {
  const pick = (key: string, re: RegExp) => {
    const v = sp[key];
    return typeof v === "string" && re.test(v) ? v : undefined;
  };
  const day = (key: string) => {
    const v = pick(key, /^\d{4}-\d{2}-\d{2}$/);
    return v && !Number.isNaN(Date.parse(v)) ? v : undefined;
  };
  const money = /^\d{1,9}(\.\d{1,2})?$/;
  const cut = pick("cut", /^\d{1,2}$/);
  return {
    start: day("start"),
    end: day("end"),
    rent: pick("rent", money),
    deposit: pick("deposit", money),
    cycle: pick("cycle", /^(monthly|semiannual|annual)$/) as ContractDraft["cycle"],
    cut: cut === undefined || Number(cut) > 28 ? undefined : cut === "0" ? "" : cut,
    due: day("due"),
  };
}

export const metadata: Metadata = { title: "ทำสัญญาเช่า" };

export default async function NewContractPage({ searchParams }: PageProps<"/contracts/new">) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [allBranches, units, tenants, monthly, settings, types, scope, owner, idReady, licenseReady] = await Promise.all([
    getBranches({ activeOnly: true }),
    fetchAll<UnitOption & { type_sort: number; unit_type_code: string }>((from, to) =>
      supabase
        .from("v_units")
        .select("id, code, branch_id, branch_name, unit_type_code, unit_type_name, kind, effective_price, type_sort")
        .eq("status", "available")
        .order("type_sort")
        .order("code")
        .range(from, to),
    ),
    // select * : คอลัมน์รูปบัตรมีหลังรัน 0039/0040 (ส่งไปหน้าเว็บแค่ว่ามีบัตรแล้วหรือยัง)
    fetchAll<Tenant>((from, to) => supabase.from("tenants").select("*").order("full_name").range(from, to)),
    getMonthlyTypeCodes(),
    getSettings(),
    getTypeCategories(),
    getBranchScope(),
    isOwner(),
    cardReady("id"),
    cardReady("license"),
  ]);
  const categoryOfType = new Map(types.map((t) => [t.code, t.category]));

  // เลือกสาขาไว้ด้านบน = ทำสัญญาได้เฉพาะห้องของสาขานั้น
  const branches = scope.id ? allBranches.filter((b) => b.id === scope.id) : allBranches;
  const activeBranchIds = new Set(branches.map((b) => b.id));
  const collator = new Intl.Collator("th", { numeric: true });
  const availableUnits = units
    // สัญญารายเดือนเท่านั้น: ของรายวันใช้การจอง
    .filter((u) => activeBranchIds.has(u.branch_id) && (!monthly || monthly.has(u.unit_type_code)))
    .sort((a, b) => a.type_sort - b.type_sort || collator.compare(a.code, b.code))
    .map((u) => ({ ...u, category: categoryOfType.get(u.unit_type_code) }));

  const back = typeof sp.unit === "string" ? { href: `/units/${sp.unit}`, label: "ห้อง" } : { href: "/contracts", label: rentalsLabel((await getNavContext()).mode) };

  if (branches.length === 0) {
    return (
      <>
        <PageHeader title="ทำสัญญาเช่า" back={back} />
        <Card>
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="ยังไม่มีสาขาที่เปิดใช้งาน"
            action={
              <Link href="/branches/new" className="btn btn-primary">
                <Plus className="size-4" /> เพิ่มสาขา
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="ทำสัญญาเช่า" back={back} />
      {/* key ใหม่ทุกครั้งที่เปิดหน้า: Next 16 เก็บ state หน้าเดิมไว้ ฟอร์มจะค้างห้อง/ผู้เช่าที่เลือกครั้งก่อน */}
      <ContractForm
        key={crypto.randomUUID()}
        units={availableUnits}
        tenants={tenants.map(toPicker)}
        owner={owner}
        ready={{ id: idReady, license: licenseReady }}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        defaultUnitId={typeof sp.unit === "string" ? sp.unit : null}
        defaultTenantId={typeof sp.tenant === "string" ? sp.tenant : null}
        today={todayTH()}
        depositMonths={settings.deposit_months ?? 1}
        // ยังไม่ได้รัน 0028 = undefined (ไม่แสดงช่องวันตัดรอบ)
        cycleDay={settings.bill_cycle_day}
        hasTaxId={Boolean(settings.tax_id)}
        defaultTax={defaultTax(settings)}
        draft={readDraft(sp)}
      />
    </div>
  );
}
