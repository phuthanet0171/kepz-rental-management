import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BranchChip } from "@/components/branch-chip";
import { Chips, SearchBox } from "@/components/money-path";
import { RentalSwitch } from "@/components/money-switch";
import { CodeTile, isLongCode } from "@/components/code-tile";
import { ContractStatusBadge } from "@/components/status";
import { Badge, EmptyState } from "@/components/ui";
import { pageBranchInfo } from "@/lib/branch-scope";
import { fetchAll, getBranchName } from "@/lib/data";
import { bahtTrim, BILLING_CYCLE_LABEL, daysBetween, thDate, todayTH } from "@/lib/format";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { ContractView } from "@/lib/types";
import { RenewContractButton } from "./[id]/contract-actions";

export const metadata: Metadata = { title: "สัญญาเช่า" };

const TABS = ["active", "expiring", "owe", "ended"] as const;
type Tab = (typeof TABS)[number];

const expiring = (c: ContractView) => c.is_expiring;
const owing = (c: ContractView) => Number(c.outstanding) > 0;

/** การเช่า › รายเดือน: รายการเรียบ หมดสัญญาก่อนอยู่บน · บอกเวลาที่เหลือเป็นตัวหนังสือ (แถบสีเดิมเจ้าของดูแล้วงง) */
export default async function ContractsPage({ searchParams }: PageProps<"/contracts">) {
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "active";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  // โหลดพร้อมกันรอบเดียว: สาขาที่เลือกด้านบน (หรือที่ลิงก์ระบุ) · สัญญาทั้งหมด (กรองสาขาด้วยโค้ด) · เมนู
  const supabase = await createClient();
  const [{ branch, pinned }, everything, nav] = await Promise.all([
    pageBranchInfo(sp.branch),
    fetchAll<ContractView>((from, to) => supabase.from("v_contracts").select("*").order("end_date").order("id").range(from, to)),
    getNavContext(),
  ]);
  // ชื่อสาขาใช้เฉพาะป้าย "สาขา: … ✕" ตอนลิงก์ระบุสาขาอื่น
  const branchName = pinned && branch ? await getBranchName(branch) : null;
  const all = branch ? everything.filter((c) => c.branch_id === branch) : everything;
  // บอกชื่อสาขาในแถวเฉพาะตอนดูหลายสาขารวมกัน
  const showBranch = !branch && new Set(everything.map((c) => c.branch_id)).size > 1;
  const pin = pinned ? branch : null;
  const qs = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab === "active" ? null : tab, q: q || null, branch: pin, ...p })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/contracts?${s}` : "/contracts";
  };

  const needle = q.toLowerCase();
  const found = all.filter((c) => !needle || [c.contract_no, c.unit_code, c.tenant_name].some((t) => t.toLowerCase().includes(needle)));
  const active = found.filter((c) => c.status === "active");
  const ended = found.filter((c) => c.status !== "active").sort((a, b) => (b.ended_on ?? "").localeCompare(a.ended_on ?? ""));
  const list = tab === "ended" ? ended : tab === "expiring" ? active.filter(expiring) : tab === "owe" ? active.filter(owing) : active;
  const endedAll = all.filter((c) => c.status !== "active").length;

  // มีหลายวิธีเช่า: หน้านี้เป็นแท็บ "รายเดือน" ของเมนู "การเช่า"
  const flows = flowsOf(nav);
  const today = todayTH();

  return (
    <div className="overview">
      <header className="mb-3 flex items-center justify-between gap-3 lg:mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{flows.daily || flows.booking ? "การเช่า" : "สัญญาเช่า"}</h1>
        <Link href="/contracts/new" className="btn btn-brand shrink-0">
          <Plus className="size-4" /> ทำสัญญา
        </Link>
      </header>
      <RentalSwitch active="month" flows={flows} />
      {tab !== "ended" && (
        <div className="page-actions">
          {/* ใบเสนอราคา = ขั้นก่อนทำสัญญา (ที่เดียวนอกจากปุ่ม "ทำรายการใหม่") */}
          <Link href="/quotations" className="btn btn-outline">
            ใบเสนอราคา
          </Link>
          {endedAll > 0 && (
            <Link href={qs({ tab: "ended", q: null })} className="btn btn-outline">
              สัญญาที่จบแล้ว {endedAll}
            </Link>
          )}
        </div>
      )}
      {pinned && branch && <BranchChip id={branch} name={branchName ?? "สาขาที่เลือก"} clearHref={qs({ branch: null })} />}

      <section className="card overflow-clip p-4 lg:p-5" aria-label="สัญญารายเดือน">
        {everything.length === 0 ? (
          // ยังไม่เคยทำสัญญา: บอกว่าสัญญาใช้ทำอะไร พร้อมปุ่มเริ่ม
          <EmptyState
            scene="contract"
            title="ยังไม่มีสัญญาเช่า"
            description="ทำสัญญาเมื่อมีคนมาเช่าเป็นรายเดือน แล้ว Kepz จะออกบิลให้ทุกเดือน และเตือนก่อนสัญญาหมด"
            action={
              <Link href="/contracts/new" className="btn btn-primary">
                <Plus className="size-4" /> ทำสัญญาแรก
              </Link>
            }
          />
        ) : (
          <>
            <div className="mb-2 grid gap-2.5">
              <SearchBox action="/contracts" q={q} placeholder="ค้นหาห้อง ชื่อ หรือเลขสัญญา" keep={{ tab: tab === "active" ? null : tab, branch: pin }} />
              {tab === "ended" ? (
                <Chips
                  label="สลับรายการ"
                  items={[
                    { href: qs({ tab: null, q: null }), label: "สัญญาปัจจุบัน", active: false },
                    { href: qs({ tab: "ended" }), label: "จบแล้ว", n: ended.length, active: true },
                  ]}
                />
              ) : (
                <Chips
                  label="กรองสัญญา"
                  items={[
                    { href: qs({ tab: null }), label: "ทั้งหมด", n: active.length, active: tab === "active" },
                    { href: qs({ tab: "expiring" }), label: "ใกล้หมด", n: active.filter(expiring).length, active: tab === "expiring" },
                    { href: qs({ tab: "owe" }), label: "ค้างเงิน", n: active.filter(owing).length, active: tab === "owe" },
                  ]}
                />
              )}
            </div>
            {list.length === 0 ? (
              <EmptyState scene={q ? "find" : "contract"} title={q ? "ไม่พบสัญญาที่ค้นหา" : "ไม่มีสัญญาในรายการนี้"} />
            ) : (
              <ul className="divide-y divide-line">
                {list.map((c) => (
                  <ContractRow key={c.id} c={c} today={today} showBranch={showBranch} />
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/** สัญญา 1 แถว: ห้อง · ชื่อ · วันหมดสัญญา · ขวา = เรื่องที่ต้องรู้ (เหลือกี่วัน / ค้างเท่าไร) */
function ContractRow({ c, today, showBranch }: { c: ContractView; today: string; showBranch: boolean }) {
  const active = c.status === "active";
  const left = daysBetween(today, c.end_date);
  const renew = active && expiring(c);
  return (
    <li className="contract-row relative flex items-center gap-3 py-3">
      <CodeTile code={c.unit_code} className="self-start" />
      <div className="min-w-0 flex-1">
        <Link href={`/contracts/${c.id}`} className="line-clamp-2 font-semibold [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline">
          {c.tenant_name}
        </Link>
        <span className="block text-[13px] text-ink-2">{active ? `หมดสัญญา ${thDate(c.end_date)}` : `${thDate(c.start_date)} – ${thDate(c.ended_on ?? c.end_date)}`}</span>
        <span className="block text-[13px] text-muted">
          {isLongCode(c.unit_code) && `${c.unit_code} · `}
          {bahtTrim(c.monthly_rent)}/เดือน{c.billing_cycle !== "monthly" && ` · ${BILLING_CYCLE_LABEL[c.billing_cycle]}`}
          {showBranch && ` · ${c.branch_name}`}
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 md:flex-row md:items-center md:gap-3">
        {!active && <ContractStatusBadge status={c.status} />}
        {owing(c) && (
          <Badge tone="bad" className="tabular">
            ค้าง {bahtTrim(c.outstanding)}
          </Badge>
        )}
        {renew && <Badge tone={left < 0 ? "bad" : "warn"}>{left < 0 ? `เลยมา ${-left} วัน` : left === 0 ? "หมดวันนี้" : `เหลือ ${left} วัน`}</Badge>}
        {/* สัญญาใกล้หมด/หมดแล้วแต่ยังไม่ปิด: ต่อสัญญาได้จากรายการเลย */}
        {renew && (
          <div className="relative z-10">
            <RenewContractButton contract={c} triggerClassName="btn btn-brand btn-sm min-h-10 [&>svg]:hidden" />
          </div>
        )}
      </div>
    </li>
  );
}
