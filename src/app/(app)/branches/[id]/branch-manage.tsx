import { ChevronRight, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BranchScene } from "@/components/overview-parts";
import { PurgeButton, type PurgePreview } from "@/components/purge-button";
import { Badge, Card, EmptyState } from "@/components/ui";
import { BackLink } from "@/components/ui/back-link";
import { periodSuffix } from "@/lib/bookings";
import { hasFloorPlan } from "@/lib/categories";
import type { TypeCategory } from "@/lib/data";
import { baht } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/thai-validate";
import type { UnitType } from "@/lib/types";
import { statusToday, typeSlots } from "@/lib/unit-doors";
import { AddExpenseButton } from "../../expenses/expense-forms";
import { DueList, ExpenseList } from "../../expenses/parts";
import { AddBranchStaffButton } from "../../staff/add-staff";
import { EditBranchButton, EditPricesButton } from "./branch-actions";
import { busyToday, flowByCode, loadBranch } from "./branch-data";
import { BranchPhoto } from "./branch-photo";
import { BranchStaffCard, getBranchStaff } from "./branch-staff";
import { BranchTabs, type BranchTab } from "./branch-tabs";

type Slots = { total: number; taken: number; free: number; shut: number };
type TypeRow = { t: UnitType; category: TypeCategory["category"] | null; monthly: boolean; slots: Slots | undefined };

/**
 * หน้าจัดการสาขา (จากเมนูสาขา · เจ้าของเลือกแบบ "แท็บ" 26 ธ.ค. 2569)
 * การ์ดดำ = ชื่อ รูป จำนวน · แท็บ ที่ให้เช่า / ราคา / พนักงาน / รายจ่าย · ปุ่มหลักของแต่ละแท็บติดล่างจอ · งานและเงินรวมอยู่หน้าแรกของสาขา ไม่ซ้ำที่นี่
 */
export async function BranchManage({ id }: { id: string }) {
  const supabase = await createClient();
  const [d, { data: preview }, staff] = await Promise.all([
    loadBranch(id),
    supabase.rpc("purge_preview", { p_kind: "branch", p_id: id }).single<PurgePreview>(),
    getBranchStaff(id),
  ]);
  const { branch: b, units, unitTypes, typeCats, summary, expensesReady, due, ctx, names, month, today } = d;

  const flow = flowByCode(typeCats);
  const [busy, photo] = await Promise.all([
    busyToday(id, units, flow),
    // รูปสาขา (ต้องรัน 0018 ก่อน · ยังไม่รัน = ไม่มีคอลัมน์ photo_path)
    b.photo_path
      ? supabase.storage
          .from("branch-photos")
          .createSignedUrl(b.photo_path, 60 * 60)
          .then(({ data }) => data?.signedUrl ?? null)
      : null,
  ]);

  const now = units.map((u) => ({
    type: u.unit_type_code,
    status: statusToday(u.status, flow(u.unit_type_code) === "month", busy.has(u.id)),
  }));
  const slots = typeSlots(now);
  const taken = now.filter((u) => u.status === "occupied").length;
  const free = now.filter((u) => u.status === "available").length;
  const catOf = new Map(typeCats.map((t) => [t.code, t.category]));
  const rows: TypeRow[] = unitTypes.map((t) => ({ t, category: catOf.get(t.code) ?? null, monthly: flow(t.code) === "month", slots: slots.get(t.code) }));
  const groups = [
    { title: "รายเดือน", rows: rows.filter((r) => r.monthly) },
    { title: "รายวัน", rows: rows.filter((r) => !r.monthly) },
  ];
  const planLink = rows.some((r) => r.slots && hasFloorPlan(r.category)) && (
    <Link href={`/branches/${id}/floor-plan`} className={PILL}>
      จัดผัง
    </Link>
  );

  const here = groups.map((g) => ({ ...g, rows: g.rows.filter((r) => r.slots) })).filter((g) => g.rows.length);
  const tabs: BranchTab[] = [
    {
      key: "units",
      label: "ที่ให้เช่า",
      action: (
        <Link href={`/units/add?branch=${id}`} className="btn btn-brand">
          <Plus className="size-4" /> เพิ่มสิ่งที่ให้เช่า
        </Link>
      ),
      panel: here.length ? (
        here.map((g, i) => (
          <Box key={g.title} title={`ให้เช่า${g.title} ${g.rows.reduce((a, r) => a + r.slots!.total, 0)}`} action={i === 0 && planLink}>
            <ul className="divide-y divide-line">
              {g.rows.map((r) => (
                <li key={r.t.code}>
                  <SlotRow branchId={id} row={r} />
                </li>
              ))}
            </ul>
          </Box>
        ))
      ) : (
        <Card>
          <EmptyState scene="vacant" title="สาขานี้ยังไม่มีที่ให้เช่า" description="กด “เพิ่มสิ่งที่ให้เช่า” เพื่อเริ่ม" />
        </Card>
      ),
    },
    {
      key: "prices",
      label: "ราคา",
      action: (
        <EditPricesButton branchId={id} unitTypes={unitTypes} triggerClassName="btn btn-brand">
          <Pencil className="size-4" /> แก้ราคา
        </EditPricesButton>
      ),
      panel: groups
        .filter((g) => g.rows.length)
        .map((g) => (
          <Box key={g.title} title={`ราคา${g.title}`}>
            <ul className="divide-y divide-line">
              {g.rows.map(({ t }) => (
                <li key={t.code}>
                  <EditPricesButton
                    branchId={id}
                    unitTypes={[t]}
                    triggerClassName="-mx-2 flex min-h-[54px] w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[15px] transition hover:bg-canvas active:bg-canvas"
                  >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t.name}</span>
                    {t.size_label && <span className="block text-[13px] text-muted">{t.size_label}</span>}
                  </span>
                  <span className="tabular shrink-0 font-bold">
                    {baht(t.default_monthly_price)}
                    <span className="text-[13px] font-normal text-muted">{periodSuffix(t.rate_period)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </EditPricesButton>
                </li>
              ))}
            </ul>
          </Box>
        )),
    },
    ...(staff ? [{ key: "staff", label: "พนักงาน", action: <AddBranchStaffButton branchId={id} />, panel: <BranchStaffCard staff={staff} branchId={id} month={month} /> }] : []),
    ...(expensesReady
      ? [
          {
            key: "expenses",
            label: "รายจ่าย",
            action: <AddExpenseButton ctx={ctx} branchId={id} triggerClassName="btn btn-brand" />,
            alert: due.length ? `ถึงกำหนดจ่าย ${due.length} รายการ` : undefined,
            panel: (
              <>
                <DueList ctx={ctx} due={due} names={names} month={month} today={today} showBranch={false} />
                <div>
                  <ExpenseList
                    ctx={ctx}
                    rows={summary.expenses.slice(0, 5)}
                    names={names}
                    showBranch={false}
                    title={`รายจ่ายเดือนนี้ ${baht(summary.expense)}`}
                    empty="เดือนนี้ยังไม่มีรายจ่ายของสาขานี้"
                  />
                  <Link href={`/expenses?branch=${id}`} className="btn btn-outline mt-3 w-full">
                    ดูรายจ่ายทั้งหมด
                  </Link>
                </div>
              </>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="branch-manage">
      <BackLink href="/branches" label="สาขา" />
      <div className="overview">
        <header className="branch-head card card-dark p-4 sm:p-5">
          <BranchPhoto branchId={id} url={photo}>
            <span className="branch-thumb">
              <BranchScene index={0} rate={units.length ? taken / units.length : 0} />
            </span>
          </BranchPhoto>
          <div className="min-w-0">
            <h1 className="text-[22px] leading-tight text-balance max-[359px]:text-lg font-bold tracking-tight [overflow-wrap:anywhere] sm:text-[1.75rem]">
              {b.name} {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
            </h1>
            {b.address && <p className="mt-1 text-[13px] text-muted">{b.address}</p>}
            {b.phone && <p className="tabular text-[13px] whitespace-nowrap text-muted">{formatPhone(b.phone)}</p>}
          </div>
          <dl className="branch-facts">
            <Fact n={units.length} label="ที่ให้เช่า" />
            <Fact n={free} label="ว่างวันนี้" />
            {staff && <Fact n={staff.length} label="พนักงาน" />}
          </dl>
          <EditBranchButton
            branch={b}
            unitTypes={unitTypes}
            iconOnly
            triggerClassName="branch-edit grid size-11 place-items-center rounded-full bg-white/10 transition hover:bg-white/16"
            remove={preview && <PurgeButton kind="branch" id={id} name={b.name} preview={preview} />}
          />
        </header>

        <BranchTabs tabs={tabs} />
      </div>
    </div>
  );
}

const PILL = "-my-2 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-canvas px-3.5 text-[13px] font-semibold transition hover:bg-line";

function Box({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h2 className="tabular text-[15px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Fact({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex flex-col-reverse rounded-2xl bg-white/7 px-3 py-2.5">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className="tabular text-[22px] leading-tight font-bold">{n}</dd>
    </div>
  );
}

/** ประเภทละแถว: ช่องเหลือง = มีคนเช่า · เส้นประ = ว่าง · เทา = ปิดปรับปรุง · เกิน 24 = แท่งยาวตามสัดส่วน */
function SlotRow({ branchId, row: { t, category, slots } }: { branchId: string; row: TypeRow }) {
  const { total, taken, free, shut } = slots!;
  const parts = [
    { n: taken, cls: "is-taken" },
    { n: free, cls: "is-free" },
    { n: shut, cls: "is-shut" },
  ];
  const href = `/units?branch=${branchId}${category ? `&cat=${category}` : ""}`;
  return (
    <Link href={href} className="-mx-2 block rounded-xl px-2 py-2.5 transition hover:bg-canvas active:bg-canvas">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-[15px] font-semibold">
          {t.name}{" "}
          <span className="tabular text-[13px] font-normal whitespace-nowrap text-muted">
            {baht(t.default_monthly_price)}
            {periodSuffix(t.rate_period)}
          </span>
        </span>
        <span className="tabular shrink-0 text-[13px] font-semibold">
          <span className={free ? "text-ok" : "text-muted"}>{free ? `ว่าง ${free}` : shut ? "ไม่ว่าง" : "เต็ม"}</span>
          {shut > 0 && <span className="text-muted"> · ปิด {shut}</span>}
        </span>
      </span>
      <span aria-hidden className="unit-slots">
        {total <= 24
          ? parts.flatMap((p) => Array.from({ length: p.n }, (_, i) => <i key={`${p.cls}${i}`} className={p.cls} />))
          : parts.filter((p) => p.n).map((p) => <i key={p.cls} className={p.cls} style={{ flexGrow: p.n, maxWidth: "none" }} />)}
      </span>
    </Link>
  );
}
