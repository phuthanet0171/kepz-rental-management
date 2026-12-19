import { ChevronLeft, ChevronRight, ReceiptText, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RentalSwitch } from "@/components/money-switch";
import { Alert, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { isOwner } from "@/lib/auth";
import { pageBranchInfo } from "@/lib/branch-scope";
import { DAILY_MISSING_TEXT, getDailyFees, getDailyUnits } from "@/lib/daily-fees";
import { getBranches } from "@/lib/data";
import { isDate } from "@/lib/form";
import { addDays, baht, todayTH } from "@/lib/format";
import { flowsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { StallGrid, type Stall } from "./collect";

export const metadata: Metadata = { title: "เก็บค่าที่รายวัน" };

const METHOD: Record<string, string> = { transfer: "โอน", cash: "เงินสด", credit_card: "บัตร" };

function dayLabel(d: string, today: string) {
  if (d === today) return "วันนี้";
  if (d === addDays(today, -1)) return "เมื่อวาน";
  return new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short", year: "2-digit" });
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

  const header = (
    <>
      <PageHeader
        title={flows.month || flows.booking ? "การเช่า" : "เก็บค่าที่รายวัน"}
        subtitle="สถานที่รายวัน: กดแผงว่าง → ใส่ชื่อคนเช่า → รับเงิน → ได้ใบเสร็จ"
      />
      <RentalSwitch active="daily" flows={flows} />
    </>
  );

  if (fees.missing) {
    return (
      <>
        {header}
        <Alert tone="warn">{DAILY_MISSING_TEXT}</Alert>
      </>
    );
  }

  if (!units.length) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<Store className="size-6" />}
            title="ยังไม่มีสถานที่ที่ให้เช่ารายวัน"
            description="เพิ่มแผงหรือที่จอดที่คิดราคาต่อวัน ในหน้าสถานที่ให้เช่า แล้วกลับมาเก็บค่าเช่าที่นี่"
            action={
              <Link href="/units" className="btn btn-primary">
                ไปหน้าสถานที่ให้เช่า
              </Link>
            }
          />
        </Card>
      </>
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
  const free = units.length - paidUnits;

  // ทุกสาขา (ภาพรวม): แยกกลุ่มตามสาขา · เลือกสาขาแล้ว: กลุ่มเดียว
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const groups = [...new Set(units.map((u) => u.branch_id))].map((id) => ({ id, name: branchName.get(id) ?? "สาขา", units: units.filter((u) => u.branch_id === id) }));
  const link = (d: string) => (d === today ? "/daily" : `/daily?date=${d}`);

  return (
    <>
      {header}

      {/* เลือกวัน: เก็บย้อนหลังได้ (ลืมบันทึกเมื่อวาน) */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={link(addDays(date, -1))} className="btn btn-outline size-11 min-h-0 p-0" aria-label="วันก่อนหน้า">
          <ChevronLeft className="size-5" />
        </Link>
        <div className="text-center">
          <div className="text-lg font-bold">{dayLabel(date, today)}</div>
          {!isToday && (
            <Link href="/daily" className="text-sm font-medium text-muted underline">
              กลับไปวันนี้
            </Link>
          )}
        </div>
        {date < addDays(today, 30) ? (
          <Link href={link(addDays(date, 1))} className="btn btn-outline size-11 min-h-0 p-0" aria-label="วันถัดไป">
            <ChevronRight className="size-5" />
          </Link>
        ) : (
          <span className="size-11" />
        )}
      </div>

      <div className="mb-5 grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-ink p-3 text-white">
          <div className="text-xs text-white/70">เก็บแล้ว</div>
          <div className="text-[15px] leading-tight font-bold text-brand tabular-nums [overflow-wrap:anywhere] sm:text-xl">{baht(total)}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3">
          <div className="text-xs text-muted">มีคนเช่า</div>
          <div className="text-xl font-bold tabular-nums">{paidUnits}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3">
          <div className="text-xs text-muted">ว่าง</div>
          <div className="text-xl font-bold tabular-nums">{free}</div>
        </div>
      </div>

      {groups.map((g) => (
        <section key={g.id} className="mb-6">
          {groups.length > 1 && <h2 className="mb-2 font-bold">{g.name}</h2>}
          <StallGrid
            stalls={stalls(g.units)}
            date={date}
            isToday={isToday}
            owner={owner}
            names={names}
            openId={typeof sp.stall === "string" ? sp.stall : undefined}
          />
        </section>
      ))}

      {fees.rows.length > 0 && (
        <Card className="mt-2">
          <CardHeader title={`ใบเสร็จ${dayLabel(date, today)}`} description={`${fees.rows.length} ใบ · รวม ${baht(total)}`} />
          <ul className="divide-y divide-line">
            {fees.rows.map((f) => (
              <li key={f.id}>
                <Link href={`/print/daily/${f.id}`} target="_blank" className="flex items-center gap-3 px-4 py-3 hover:bg-canvas sm:px-5">
                  <ReceiptText className="size-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {units.find((u) => u.id === f.unit_id)?.code ?? "—"} · {f.payer_name}
                    </span>
                    <span className="block text-xs text-muted">
                      {f.receipt_no} · {METHOD[f.method] ?? f.method}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{baht(f.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
