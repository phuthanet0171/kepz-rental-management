import { FileSignature, FileText, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BranchChip } from "@/components/branch-chip";
import { pageBranchInfo } from "@/lib/branch-scope";
import { RentalSwitch } from "@/components/money-switch";
import { ContractStatusBadge } from "@/components/status";
import { Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { fetchAll, getBranchName } from "@/lib/data";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { BILLING_CYCLE_LABEL, money, thDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ContractView } from "@/lib/types";
import { RenewContractButton } from "./[id]/contract-actions";

export const metadata: Metadata = { title: "สัญญาเช่า" };

const TABS = [
  { key: "active", label: "ใช้งานอยู่" },
  { key: "expiring", label: "ใกล้หมดสัญญา" },
  { key: "ended", label: "สิ้นสุด/ยกเลิก" },
] as const;

export default async function ContractsPage({ searchParams }: PageProps<"/contracts">) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]["key"]) : "active";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";

  // โหลดพร้อมกันรอบเดียว: สาขาที่เลือกด้านบน (หรือที่ลิงก์ระบุ) · สัญญาทั้งหมด (กรองสาขาด้วยโค้ด) · เมนู
  const supabase = await createClient();
  const [{ branch, pinned }, everything, nav] = await Promise.all([
    pageBranchInfo(sp.branch),
    fetchAll<ContractView>((from, to) => supabase.from("v_contracts").select("*").order("end_date").range(from, to)),
    getNavContext(),
  ]);
  // ชื่อสาขาใช้เฉพาะป้าย "สาขา: … ✕" ตอนลิงก์ระบุสาขาอื่น
  const branchName = pinned && branch ? await getBranchName(branch) : null;
  // เปิดจากหน้าจัดการสาขา: เฉพาะสาขานั้น
  const all = branch ? everything.filter((c) => c.branch_id === branch) : everything;
  // บอกชื่อสาขาในแถวเฉพาะตอนดูหลายสาขารวมกัน
  const showBranch = !branch && new Set(everything.map((c) => c.branch_id)).size > 1;
  const qs = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab, q: q || null, branch, ...p })) if (v) u.set(k, v);
    return `/contracts?${u}`;
  };

  const counts = {
    active: all.filter((c) => c.status === "active").length,
    expiring: all.filter((c) => c.status === "active" && c.is_expiring).length,
    ended: all.filter((c) => c.status !== "active").length,
  };

  const list = all
    .filter((c) =>
      tab === "active" ? c.status === "active" : tab === "expiring" ? c.status === "active" && c.is_expiring : c.status !== "active",
    )
    .filter(
      (c) =>
        !q ||
        c.contract_no.toLowerCase().includes(q) ||
        c.unit_code.toLowerCase().includes(q) ||
        c.tenant_name.toLowerCase().includes(q),
    );
  // มีทั้งรายเดือนและรายวัน: หน้านี้เป็นแท็บแรกของเมนู "การเช่า"
  // มีหลายวิธีเช่า: หน้านี้เป็นแท็บ "สถานที่ · รายเดือน" ของเมนู "การเช่า"
  const flows = flowsOf(nav);
  const both = flows.daily || flows.booking;
  if (tab === "ended") list.sort((a, b) => (b.ended_on ?? "").localeCompare(a.ended_on ?? ""));

  return (
    <>
      <PageHeader
        title={both ? "การเช่า" : "สัญญาเช่า"}
        actions={
          <>
            {/* ใบเสนอราคา = ขั้นก่อนทำสัญญา (ที่เดียวนอกจากปุ่ม "ทำรายการใหม่") */}
            <Link href="/quotations" className="btn btn-outline">
              <FileText className="size-4" /> ใบเสนอราคา
            </Link>
            <Link href="/contracts/new" className="btn btn-primary">
              <Plus className="size-4" /> ทำสัญญาใหม่
            </Link>
          </>
        }
      />
      <RentalSwitch active="month" flows={flows} />

      <Tabs
        items={TABS.map((t) => ({
          href: qs({ tab: t.key }),
          label: t.label,
          active: tab === t.key,
          count: counts[t.key],
        }))}
      />

      {pinned && branch && <BranchChip id={branch} name={branchName ?? "สาขาที่เลือก"} clearHref={qs({ branch: null })} />}

      <form className="relative mb-4" action="/contracts">
        <input type="hidden" name="tab" value={tab} />
        {branch && <input type="hidden" name="branch" value={branch} />}
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <input
          name="q"
          defaultValue={q}
          placeholder="ค้นหาเลขสัญญา รหัสห้อง หรือชื่อผู้เช่า"
          className="input pl-10"
          type="search"
                aria-label="ค้นหาเลขสัญญา รหัสห้อง หรือชื่อผู้เช่า"
          enterKeyHint="search"
        />
      </form>

      <Card className="overflow-hidden">
        {list.length === 0 ? (
          everything.length === 0 ? (
            // ยังไม่เคยทำสัญญา: บอกว่าสัญญาใช้ทำอะไร พร้อมปุ่มเริ่ม
            <EmptyState
              icon={<FileSignature className="size-6" />}
              title="ยังไม่มีสัญญาเช่า"
              description="ทำสัญญาเมื่อมีคนมาเช่าเป็นรายเดือน แล้ว Kepz จะออกบิลให้ทุกเดือน และเตือนก่อนสัญญาหมด"
              action={
                <Link href="/contracts/new" className="btn btn-primary">
                  <Plus className="size-4" /> ทำสัญญาแรก
                </Link>
              }
            />
          ) : (
            <EmptyState icon={<FileSignature className="size-6" />} title={q ? "ไม่พบสัญญาที่ค้นหา" : "ไม่มีสัญญาในรายการนี้"} />
          )
        ) : (
          <>
            {/* แถวเดียวต่อสัญญา ทั้งมือถือและคอม: ห้อง · ผู้เช่า · ระยะ · ค่าเช่า/ค้าง · สถานะ (ไม่ใช้ตาราง 8 ช่องที่ตัวหนังสือขาดบรรทัด) */}
            <ul className="divide-y divide-line">
              {list.map((c) => {
                const owe = Number(c.outstanding) > 0;
                return (
                  <li key={c.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-canvas/60 sm:px-5 sm:py-4">
                    <span className="grid h-11 min-w-14 shrink-0 place-items-center rounded-xl bg-canvas px-2 text-[15px] font-bold whitespace-nowrap">
                      {c.unit_code}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/contracts/${c.id}`} className="line-clamp-2 font-semibold break-words after:absolute after:inset-0 hover:underline">
                        {c.tenant_name}
                      </Link>
                      <div className="mt-0.5 text-xs text-muted sm:text-sm">
                        {/* {" "} นอก span: ขึ้นบรรทัดใหม่ระหว่างข้อมูลได้ (ไม่มี = ทั้งแถวเป็นบรรทัดเดียว ล้นไปทับราคา) */}
                        <span className="whitespace-nowrap">{thDate(c.start_date)} –</span>{" "}
                        <span className="whitespace-nowrap">{thDate(c.ended_on ?? c.end_date)}</span>
                        {c.billing_cycle !== "monthly" && <> <span className="whitespace-nowrap">· {BILLING_CYCLE_LABEL[c.billing_cycle]}</span></>}
                        {showBranch && <> <span className="whitespace-nowrap">· {c.branch_name}</span></>}{" "}
                        <span className="whitespace-nowrap max-sm:hidden">· {c.contract_no}</span>
                      </div>
                    </div>
                    <div className="text-right max-sm:ml-auto">
                      <div className="tabular text-sm font-semibold whitespace-nowrap sm:text-base">
                        {money(c.monthly_rent)}
                        <span className="text-xs font-normal text-muted">/เดือน</span>
                      </div>
                      {owe && <div className="tabular text-xs font-medium whitespace-nowrap text-bad">ค้าง {money(c.outstanding)}</div>}
                    </div>
                    {/* จอแคบกว่า 768: สถานะ (และปุ่มต่อสัญญา) อยู่บรรทัดล่างเสมอ ชื่อผู้เช่าไม่ถูกตัด และทุกแถวหน้าตาเหมือนกัน */}
                    <div className="relative z-10 flex items-center gap-2 max-md:w-full max-md:justify-between md:w-60 md:justify-end">
                      <ContractStatusBadge status={c.status} expiring={c.is_expiring} />
                      {renewable(c) && <RenewContractButton contract={c} triggerClassName="btn btn-outline btn-sm" />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}

/** สัญญาใกล้หมด/หมดแล้วแต่ยังไม่ปิด → ต่อสัญญาได้จากรายการเลย */
const renewable = (c: ContractView) => c.status === "active" && c.is_expiring;
