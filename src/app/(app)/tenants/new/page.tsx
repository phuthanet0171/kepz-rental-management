import type { Metadata } from "next";
import { words } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { PageHeader } from "@/components/ui";
import { getBranches } from "@/lib/data";
import { NewTenantForm } from "./new-tenant-form";

export const metadata: Metadata = { title: "เพิ่มลูกค้า" };

export default async function NewTenantPage({ searchParams }: PageProps<"/tenants/new">) {
  const sp = await searchParams;
  const returnTo = typeof sp.return === "string" && sp.return.startsWith("/contracts/new") ? sp.return : null;
  const branches = (await getBranches({ activeOnly: true })).map((b) => ({ id: b.id, name: b.name }));
  // ทำสัญญาอยู่ = ผู้เช่า · อย่างอื่นตามประเภทกิจการ (ลูกค้า/ผู้เช่า)
  const who = returnTo ? "ผู้เช่า" : words((await getNavContext()).mode).people;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`เพิ่ม${who}`}
        back={returnTo ? { href: returnTo, label: "กลับไปทำสัญญา" } : { href: "/tenants", label: who }}
      />
      <NewTenantForm returnTo={returnTo} branches={branches} />
    </div>
  );
}
