import type { Metadata } from "next";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { Alert, PageHeader } from "@/components/ui";
import { getBranchScope } from "@/lib/branch-scope";
import { getBranches } from "@/lib/data";
import { cardReady } from "@/lib/tenant-id-card";
import { isOwner } from "@/lib/auth";
import { NewTenantForm } from "./new-tenant-form";

export const metadata: Metadata = { title: "เพิ่มผู้เช่า" };

export default async function NewTenantPage({ searchParams }: PageProps<"/tenants/new">) {
  const sp = await searchParams;
  const returnTo = typeof sp.return === "string" && sp.return.startsWith("/contracts/new") ? sp.return : null;
  const [all, scope, photoReady, owner] = await Promise.all([getBranches({ activeOnly: true }), getBranchScope(), cardReady("id"), isOwner()]);
  const branches = all.map((b) => ({ id: b.id, name: b.name }));
  // เรียกผู้เช่าทุกประเภทกิจการ
  const who = returnTo ? "ผู้เช่า" : wordsOf(await getNavContext()).people;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`เพิ่ม${who}`}
        back={returnTo ? { href: returnTo, label: "กลับไปทำสัญญา" } : { href: "/tenants", label: who }}
      />
      {/* ยังไม่ได้รัน 0039: เพิ่มผู้เช่าได้ แต่ยังแนบรูปบัตรไม่ได้ (บอกเฉพาะเจ้าของ ซึ่งเป็นคนรัน SQL) */}
      {!photoReady && owner && (
        <Alert tone="warn" className="mb-4">
          ยังแนบรูปบัตรไม่ได้ · รันไฟล์ 0039_tenant_id_card.sql ใน Supabase ก่อน แล้วช่องแนบรูปจะขึ้นเอง
        </Alert>
      )}
      <NewTenantForm returnTo={returnTo} branches={branches} defaultBranch={scope.id} photo={photoReady} />
    </div>
  );
}
