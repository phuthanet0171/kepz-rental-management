import { FileSignature, FileText, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BranchChip } from "@/components/branch-chip";
import { pageBranchInfo } from "@/lib/branch-scope";
import { RentalSwitch } from "@/components/money-switch";
import { ContractStatusBadge } from "@/components/status";
import { CodeTile, isLongCode } from "@/components/code-tile";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { fetchAll, getBranchName } from "@/lib/data";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { baht, BILLING_CYCLE_LABEL, daysBetween, thDate, todayTH } from "@/lib/format";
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
  const today = todayTH();
  if (tab === "ended") list.sort((a, b) => (b.ended_on ?? "").localeCompare(a.ended_on ?? ""));

  return (
    <>
      <PageHeader
        title={both ? "การเช่า" : "สัญญาเช่า"}
        inlineActions
        actions={
          <>
            {/* ใบเสนอราคา = ขั้นก่อนทำสัญญา (ที่เดียวนอกจากปุ่ม "ทำรายการใหม่") */}
            <Link href="/quotations" className="btn btn-outline max-sm:px-3">
              <FileText className="size-4 max-sm:hidden" /> ใบเสนอราคา
            </Link>
            <Link href="/contracts/new" className="btn btn-primary max-sm:px-3" aria-label="ทำสัญญาใหม่">
              <Plus className="size-4" /> ทำสัญญา<span className="-ml-2 max-sm:hidden">ใหม่</span>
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
            {/*
              มือถือ: ชื่อ + สถานะ / ระยะสัญญา / ค่าเช่า + ค้าง + ปุ่มต่อสัญญา (ทุกแถวหน้าตาเหมือนกัน)
              จอ 768 ขึ้นไป: ห้อง · ผู้เช่า · ค่าเช่า · สถานะ · ปุ่ม ในแถวเดียว
            */}
            <ul className="divide-y divide-line">
              {list.map((c) => {
                const owe = Number(c.outstanding) > 0;
                const left = daysBetween(today, c.end_date);
                return (
                  <li
                    key={c.id}
                    className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 hover:bg-canvas/60 sm:px-5 md:grid-cols-[auto_minmax(0,1fr)_8.5rem_7rem_6.5rem] md:gap-x-4 md:py-3.5"
                  >
                    <CodeTile code={c.unit_code} className="row-span-3 self-start max-md:mt-0.5 md:col-start-1 md:row-span-2 md:row-start-1 md:self-center" />
                    <Link
                      href={`/contracts/${c.id}`}
                      className="line-clamp-2 font-semibold break-words after:absolute after:inset-0 hover:underline md:col-start-2 md:row-start-1 md:self-end"
                    >
                      {c.tenant_name}
                    </Link>
                    <div className="self-start justify-self-end md:col-start-4 md:row-span-2 md:row-start-1 md:self-center">
                      {c.status !== "active" ? (
                        <ContractStatusBadge status={c.status} />
                      ) : c.is_expiring ? (
                        // บอกจำนวนวันเลย: รู้ว่าต้องคุยต่อสัญญากับใครก่อน
                        <Badge tone={left < 0 ? "bad" : "warn"}>{left < 0 ? `เลยกำหนด ${-left} วัน` : left === 0 ? "หมดวันนี้" : `เหลือ ${left} วัน`}</Badge>
                      ) : null /* แท็บ "ใช้งานอยู่" บอกแล้ว ไม่ติดป้ายซ้ำทุกแถว: เหลือป้ายเฉพาะที่ต้องสนใจ */}
                    </div>
                    {/* md:col-start-2 ต้องระบุซ้ำ: md:col-span-1 ล้างคอลัมน์เริ่มเดิม วันที่จะไปอยู่คอลัมน์รหัสและบังชื่อผู้เช่า */}
                    <div className="col-span-2 col-start-2 text-xs text-muted md:col-span-1 md:col-start-2 md:row-start-2 md:self-start md:text-sm">
                      {isLongCode(c.unit_code) && <span className="block truncate">{c.unit_code}</span>}
                      {/* {" "} นอก span: ขึ้นบรรทัดใหม่ระหว่างข้อมูลได้ */}
                      <span className="whitespace-nowrap">
                        {thDate(c.start_date)} – {thDate(c.ended_on ?? c.end_date)}
                      </span>
                      {c.billing_cycle !== "monthly" && <> <span className="whitespace-nowrap">· {BILLING_CYCLE_LABEL[c.billing_cycle]}</span></>}
                      {showBranch && <> <span className="whitespace-nowrap">· {c.branch_name}</span></>}{" "}
                      <span className="whitespace-nowrap max-md:hidden">· {c.contract_no}</span>
                    </div>
                    <div className="tabular col-start-2 flex flex-wrap items-baseline gap-x-2 text-sm md:col-start-3 md:row-span-2 md:row-start-1 md:flex-col md:items-end">
                      <span className="font-semibold whitespace-nowrap md:text-base">
                        {baht(c.monthly_rent)}
                        <span className="text-xs font-normal text-muted">/เดือน</span>
                      </span>
                      {owe && <span className="text-xs font-semibold whitespace-nowrap text-bad">ค้าง {baht(c.outstanding)}</span>}
                    </div>
                    {renewable(c) && (
                      <div className="relative z-10 justify-self-end max-md:mt-1.5 md:col-start-5 md:row-span-2 md:row-start-1">
                        <RenewContractButton contract={c} triggerClassName="btn btn-outline btn-sm" />
                      </div>
                    )}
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
