import clsx from "clsx";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { pageBranch } from "@/lib/branch-scope";
import { isCategory } from "@/lib/categories";
import { fetchAll, getBranches, getUnitTypes } from "@/lib/data";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { toKnownTypes } from "@/lib/rental-entries";
import { createClient } from "@/lib/supabase/server";
import { AddRentalsForm } from "./add-rentals-form";

export const metadata: Metadata = { title: "เพิ่มสิ่งที่ให้เช่า" };

/** เพิ่มห้อง ช่องจอด แผง หรือสิ่งของ: เลือกหมวด ตั้งชื่อ จำนวน ราคาเอง · ?branch= สาขา · ?cat= เปิดหมวดนี้ให้เลย */
export default async function AddRentalsPage({ searchParams }: PageProps<"/units/add">) {
  await requireOwner();
  const sp = await searchParams;
  const [branches, picked, nav] = await Promise.all([getBranches({ activeOnly: true }), pageBranch(sp.branch), getNavContext()]);
  // ยังไม่มีสาขา: เพิ่มสาขาก่อน (มีขั้นตั้งค่าของให้เช่าอยู่ในนั้นแล้ว)
  if (!branches.length) redirect("/branches/new");
  const branch = branches.find((b) => b.id === picked) ?? (branches.length === 1 ? branches[0] : null);
  const cat = isCategory(sp.cat) ? sp.cat : null;
  const supabase = await createClient();
  const [types, units] = branch
    ? await Promise.all([
        getUnitTypes(branch.id),
        fetchAll<{ code: string }>((from, to) => supabase.from("units").select("code").eq("branch_id", branch.id).order("code").range(from, to)),
      ])
    : [[], []];
  const title = wordsOf(nav).units;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="เพิ่มสิ่งที่ให้เช่า"
        subtitle={branch && branches.length > 1 ? branch.name : undefined}
        back={{ href: branch ? `/units?branch=${branch.id}` : "/units", label: title }}
      />
      {/* หลายสาขาและยังไม่ได้เลือก: เลือกสาขาก่อน (ของแต่ละชิ้นอยู่ที่สาขาเดียว) */}
      {!branch ? (
        <section className="card p-4 sm:p-5">
          <h2 className="font-semibold">เพิ่มที่สาขาไหน</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {branches.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/units/add?${new URLSearchParams({ branch: b.id, ...(cat ? { cat } : {}) })}`}
                  className={clsx("btn btn-outline min-h-14 w-full justify-start text-base")}
                >
                  <span className="truncate">{b.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <AddRentalsForm key={branch.id} branchId={branch.id} types={toKnownTypes(types)} taken={units.map((u) => u.code)} startCategory={cat} />
      )}
    </div>
  );
}
