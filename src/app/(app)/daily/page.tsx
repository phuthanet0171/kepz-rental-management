import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StepArrow } from "@/components/money-path";
import { RentalSwitch } from "@/components/money-switch";
import { Alert, EmptyState } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { pageBranchInfo } from "@/lib/branch-scope";
import { DAILY_MISSING_TEXT, getDailyFees, getDailyUnits } from "@/lib/daily-fees";
import { getBranches } from "@/lib/data";
import { isDate } from "@/lib/form";
import { addDays, bahtTrim, shortDay, todayTH } from "@/lib/format";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { StallGrid, type Stall } from "./collect";

export const metadata: Metadata = { title: "เก็บค่าที่รายวัน" };

const METHOD: Record<string, string> = { transfer: "โอน", cash: "เงินสด", credit_card: "บัตร" };

function dayLabel(d: string, today: string) {
  if (d === today) return "วันนี้";
  if (d === addDays(today, -1)) return "เมื่อวาน";
  return new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { weekday: "short" });
}

/**
 * เก็บค่าเช่ารายวันของสถานที่ (แผงตลาด ที่จอดรายวัน ...)
 * กดแผงว่าง → ใส่ชื่อคนเช่า → รับเงิน → ได้ใบเสร็จ · ไม่มีส่งของ รับคืน หรือค่าปรับ
 */
export default async function DailyFeesPage({ searchParams }: PageProps<"/daily">) {
  const sp = await searchParams;
  // อ่านข้อมูลก่อน (เริ่มคำขอจริง) แล้วค่อยใช้เวลาปัจจุบัน
  const nav = await getNavContext();
  const today = todayTH();
  const raw = typeof sp.date === "string" ? sp.date : "";
  const date = isDate(raw) && raw >= addDays(today, -60) && raw <= addDays(today, 30) ? raw : today;
  const isToday = date === today;

  const flows = flowsOf(nav);
  const { branch } = await pageBranchInfo(sp.branch);
  const [owner, units, fees, recent, branches] = await Promise.all([
    isOwner(),
    getDailyUnits(branch),
    getDailyFees({ from: date, to: addDays(date, 1), branch }),
    // ชื่อคนเช่าที่เคยมา 30 วันล่าสุด (เลือกเร็วตอนพิมพ์)
    getDailyFees({ from: addDays(today, -30), to: addDays(today, 1), branch }),
    getBranches({ activeOnly: true }),
  ]);

  const link = (d: string) => (d === today ? "/daily" : `/daily?date=${d}`);
  // เลือกวัน: เก็บย้อนหลังได้ (ลืมบันทึกเมื่อวาน) เก็บล่วงหน้าได้ 30 วัน
  const header = (
    <>
      <header className="mb-3 flex items-center justify-between gap-2 lg:mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{flows.month || flows.booking ? "การเช่า" : "เก็บค่าที่รายวัน"}</h1>
        <div className="flex items-center gap-1 sm:gap-2">
          <StepArrow dir="prev" href={date > addDays(today, -60) ? link(addDays(date, -1)) : null} label="วันก่อนหน้า" />
          <b className="min-w-14 text-center whitespace-nowrap">{shortDay(date).join(" ")}</b>
          <StepArrow dir="next" href={date < addDays(today, 30) ? link(addDays(date, 1)) : null} label="วันถัดไป" />
        </div>
      </header>
      <RentalSwitch active="daily" flows={flows} />
    </>
  );

  if (fees.missing) {
    return (
      <div className="overview">
        {header}
        <Alert tone="warn">{DAILY_MISSING_TEXT}</Alert>
      </div>
    );
  }

  if (!units.length) {
    return (
      <div className="overview">
        {header}
        <section className="card">
          <EmptyState
            scene="box"
            title="ยังไม่มีสถานที่ที่ให้เช่ารายวัน"
            description="เพิ่มแผงหรือที่จอดที่คิดราคาต่อวัน ในหน้าสถานที่ให้เช่า แล้วกลับมาเก็บค่าเช่าที่นี่"
            action={
              <Link href="/units" className="btn btn-primary">
                ไปหน้าสถานที่ให้เช่า
              </Link>
            }
          />
        </section>
      </div>
    );
  }

  const byUnit = new Map<string, Stall["fees"]>();
  for (const f of [...fees.rows].reverse()) {
    const list = byUnit.get(f.unit_id) ?? [];
    list.push({ id: f.id, receipt_no: f.receipt_no, payer_name: f.payer_name, payer_phone: f.payer_phone, amount: f.amount, method: f.method, note: f.note });
    byUnit.set(f.unit_id, list);
  }
  const stalls = (list: typeof units): Stall[] =>
    list.map((u) => ({ id: u.id, code: u.code, typeName: u.unit_type_name, price: u.effective_price, fees: byUnit.get(u.id) ?? [] }));
  const names = [...new Set(recent.rows.map((f) => f.payer_name))].slice(0, 200);

  const total = fees.rows.reduce((a, f) => a + f.amount, 0);
  const paidUnits = new Set(fees.rows.map((f) => f.unit_id)).size;

  // ทุกสาขา (ภาพรวม): แยกกลุ่มตามสาขา · เลือกสาขาแล้ว: กลุ่มเดียว
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const groups = [...new Set(units.map((u) => u.branch_id))].map((id) => ({ id, name: branchName.get(id) ?? "สาขา", units: units.filter((u) => u.branch_id === id) }));

  return (
    <div className="overview">
      {header}
      <section className="card overflow-clip p-4 lg:p-5" aria-label="ค่าที่รายวัน">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg leading-tight font-bold">{dayLabel(date, today)}</h2>
            {isToday ? (
              <p className="text-[13px] text-muted">แตะที่ว่างเพื่อเก็บเงิน</p>
            ) : (
              <Link href="/daily" className="-my-2 inline-flex min-h-10 items-center text-[13px] text-muted underline underline-offset-2">
                กลับไปวันนี้
              </Link>
            )}
          </div>
          <p className="text-right text-[13px] text-muted">
            <b className="tabular block text-lg leading-tight text-ink">{bahtTrim(total)}</b>
            เก็บแล้ว {paidUnits} จาก {units.length} ที่
          </p>
        </div>

        {groups.map((g) => (
          <div key={g.id} className="mb-4">
            {groups.length > 1 && <h3 className="mb-2 font-bold">{g.name}</h3>}
            <StallGrid
              stalls={stalls(g.units)}
              date={date}
              isToday={isToday}
              owner={owner}
              names={names}
              openId={typeof sp.stall === "string" ? sp.stall : undefined}
            />
          </div>
        ))}

        {fees.rows.length > 0 && (
          <details className="group border-t border-line">
            <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              ใบเสร็จ {fees.rows.length} ใบ
              <ChevronDown className="size-4.5 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <ul>
              {fees.rows.map((f) => (
                <li key={f.id}>
                  <Link href={`/print/daily/${f.id}`} className="got-row">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 [overflow-wrap:anywhere]">
                        <b>{units.find((u) => u.id === f.unit_id)?.code ?? "-"}</b> {f.payer_name}
                      </span>
                      <span className="block text-[13px] text-muted">
                        {METHOD[f.method] ?? f.method} · {f.receipt_no}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-bold">{bahtTrim(f.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
