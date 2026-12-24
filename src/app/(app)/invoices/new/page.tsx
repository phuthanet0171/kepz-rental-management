import { ChevronRight, FileSignature, Printer, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getBranchScope } from "@/lib/branch-scope";
import { getSettings } from "@/lib/data";
import { extrasFor, lateFeeItem } from "@/lib/bill-extras";
import { rentLine } from "@/lib/due-date";
import { dueRulesFor } from "@/lib/due-day";
import { EXTRA_BILL_LABEL, money, todayTH } from "@/lib/format";
import { defaultTax } from "@/lib/tax";
import { createClient } from "@/lib/supabase/server";
import type { BillingDue, ContractView } from "@/lib/types";
import { InvoiceForm } from "./invoice-form";

export const metadata: Metadata = { title: "ออกใบวางบิล" };

export default async function NewInvoicePage({ searchParams }: PageProps<"/invoices/new">) {
  const sp = await searchParams;
  const contractId = typeof sp.contract === "string" ? sp.contract : null;

  if (!contractId) {
    // ยังไม่ได้เลือกสัญญา: ให้เลือกสัญญาที่ใช้งานอยู่จากหน้านี้ได้เลย (ไม่ต้องย้อนไปหน้าสัญญา)
    const q = typeof sp.q === "string" ? sp.q.trim() : "";
    // เลือกสาขาไว้ด้านบน: เห็นเฉพาะสัญญาของสาขานั้น (รหัสห้องซ้ำกันข้ามสาขาได้ กันออกบิลผิดคน)
    const [supabase, { id: branch, branch: picked }] = await Promise.all([createClient(), getBranchScope()]);
    let query = supabase
      .from("v_contracts")
      .select("id, contract_no, unit_code, tenant_name, branch_name, monthly_rent")
      .eq("status", "active")
      .order("unit_code")
      .limit(100);
    if (branch) query = query.eq("branch_id", branch);
    if (q) {
      const like = `%${q.replace(/[%,()]/g, " ")}%`;
      query = query.or(`unit_code.ilike.${like},tenant_name.ilike.${like},contract_no.ilike.${like}`);
    }
    const { data } = await query;
    const list = (data ?? []) as Pick<ContractView, "id" | "contract_no" | "unit_code" | "tenant_name" | "branch_name" | "monthly_rent">[];
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="ออกใบวางบิล" subtitle={branch && picked ? `เลือกสัญญาที่ต้องการออกบิล · ${picked.name}` : "เลือกสัญญาที่ต้องการออกบิล"} back={{ href: "/invoices", label: "การเงิน" }} />
        <form action="/invoices/new" className="relative mb-3">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input
            name="q"
            type="search"
            defaultValue={q}
            enterKeyHint="search"
            aria-label="ค้นหาสัญญา"
            placeholder="ค้นหารหัสห้อง ชื่อผู้เช่า หรือเลขสัญญา"
            className="input pl-10"
          />
        </form>
        <Card className="overflow-hidden">
          {list.length === 0 ? (
            <EmptyState
              icon={<FileSignature className="size-6" />}
              title={q ? "ไม่พบสัญญาที่ค้นหา" : branch ? "สาขานี้ยังไม่มีสัญญาที่ใช้งานอยู่" : "ยังไม่มีสัญญาที่ใช้งานอยู่"}
              description={q ? `ลองค้นหาด้วยรหัสห้องหรือชื่อผู้เช่า${branch ? " หรือเปลี่ยนสาขาด้านบน" : ""}` : "ทำสัญญาเช่าก่อน แล้วจึงออกใบวางบิลได้"}
              action={
                q ? undefined : (
                  <Link href="/contracts/new" className="btn btn-primary">
                    ทำสัญญาเช่า
                  </Link>
                )
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {list.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/invoices/new?contract=${c.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/50 sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-semibold break-words">
                        {c.unit_code} <span className="font-normal text-ink-2">· {c.tenant_name}</span>
                      </span>
                      {/* ค่าเช่าอยู่บรรทัดของตัวเอง (มือถือเคยถูกตัดเป็น "ค่าเช่า 3,900.00 บาท/เ…") */}
                      <span className="block text-xs text-ink-2">ค่าเช่า {money(c.monthly_rent)} บาท/เดือน</span>
                      <span className="block truncate text-xs text-muted">
                        {c.contract_no} · {c.branch_name}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <p className="mt-3 text-xs text-muted">
          ออกบิลหลายห้องพร้อมกันได้ที่{" "}
          <Link href="/invoices?tab=due" className="font-medium text-ink underline underline-offset-2">
            การเงิน → ถึงเวลาออกบิล
          </Link>
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: cData }, { data: due }, settings, { data: lastInv }, { data: openData }] = await Promise.all([
    supabase.from("v_contracts").select("*").eq("id", contractId).maybeSingle(),
    supabase.from("v_billing_due").select("*").eq("contract_id", contractId).maybeSingle(),
    getSettings(),
    // ภาษีตั้งต้น = แบบเดียวกับใบล่าสุดของสัญญานี้ (ยังไม่มีใบ = ตามหน้าตั้งค่า)
    supabase
      .from("invoices")
      .select("vat_rate, vat_inclusive, wht_rate")
      .eq("contract_id", contractId)
      .neq("status", "void")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // ใบที่ยังค้างชำระ เผื่อผู้ใช้ตั้งใจจะมาพิมพ์ใบเดิม
    supabase
      .from("invoices")
      .select("id, invoice_no, total, period_start")
      .eq("contract_id", contractId)
      .in("status", ["unpaid", "partial"])
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  if (!cData) notFound();
  const c = cData as ContractView;
  const today = todayTH();
  const [rules, extras] = await Promise.all([
    dueRulesFor(supabase, [c.id]),
    extrasFor(supabase, [{ contract_id: c.id, unit_id: c.unit_id, branch_id: c.branch_id, start_date: c.start_date }], today),
  ]);
  const next = due as BillingDue | null;
  const hasRentCycle = Boolean(next && c.status === "active");
  // ค่าเช่ารอบถัดไป (รอบรายเดือนที่ไม่เต็มเดือน = คิดตามจำนวนวัน)
  const rent = next && c.status === "active" ? rentLine(next) : null;
  const ex = extras.get(c.id);
  const suggestions = {
    utilities: (ex?.utilities ?? [])
      .filter((u) => u.item && !u.problem)
      .map((u) => ({ ...u.item!, meter_ids: u.reading_ids })),
    // ใช้ 0 หน่วยและไม่มีขั้นต่ำ: ไม่มีรายการ แต่บันทึกว่าเลขมิเตอร์นี้คิดแล้วไปพร้อมบิลนี้
    meterIdsNoCharge: (ex?.utilities ?? []).filter((u) => !u.item && !u.problem).flatMap((u) => u.reading_ids),
    late: (ex?.late ?? []).map((f) => ({
      ...lateFeeItem(f),
      late_ref: { invoice_id: f.invoice_id, until: f.until, days: f.days },
      label: `${f.invoice_no} เลยกำหนด ${f.days} วัน`,
    })),
    problems: (ex?.utilities ?? []).filter((u) => u.problem).map((u) => u.problem!),
  };
  const openInvoices = (openData ?? []) as {
    id: string;
    invoice_no: string;
    total: number;
    period_start: string | null;
  }[];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={hasRentCycle ? "ออกใบวางบิล" : `ออกบิล${EXTRA_BILL_LABEL}`}
        back={{ href: `/contracts/${c.id}`, label: c.contract_no }}
        subtitle={
          <>
            {c.unit_code} · {c.tenant_name} · ค่าเช่า {money(c.monthly_rent)} บาท/เดือน
          </>
        }
      />
      {c.status === "cancelled" ? (
        <Card>
          <EmptyState title="สัญญานี้ถูกยกเลิกแล้ว" description="ไม่สามารถออกใบวางบิลให้สัญญาที่ยกเลิกได้" />
        </Card>
      ) : (
        <>
          {!hasRentCycle && openInvoices.length > 0 && (
            <Card className="mb-4 border-ink/20 bg-brand-soft p-4 sm:p-5">
              <div className="font-semibold">ต้องการพิมพ์ใบวางบิลค่าเช่าที่ออกไปแล้ว?</div>
              <p className="mt-0.5 text-sm text-muted">หน้านี้สำหรับออกบิลใหม่เท่านั้น กดที่ใบด้านล่างเพื่อเปิดดูและพิมพ์</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {openInvoices.map((i) => (
                  <Link key={i.id} href={`/invoices/${i.id}`} className="btn btn-primary btn-sm">
                    <Printer className="size-3.5" /> {i.invoice_no} · {money(i.total)} บาท
                  </Link>
                ))}
              </div>
            </Card>
          )}
          <InvoiceForm
            key={`${c.id}|${next?.period_start ?? ""}`}
            dueRule={rules.get(c.id) ?? null}
            rent={rent}
            suggestions={suggestions}
            contractId={c.id}
            unitCode={c.unit_code}
            monthlyRent={Number(c.monthly_rent)}
            nextPeriod={
              next && c.status === "active"
                ? {
                    start: next.period_start,
                    end: next.period_end,
                    months: next.months,
                    partial: next.is_partial,
                  }
                : null
            }
            contractStart={c.start_date}
            contractEnd={c.end_date}
            today={today}
            defaultTax={
              lastInv
                ? { vat: Number(lastInv.vat_rate) > 0, inclusive: lastInv.vat_inclusive, wht: Number(lastInv.wht_rate ?? 0) > 0 }
                : defaultTax(settings)
            }
            hasTaxId={Boolean(settings.tax_id)}
          />
        </>
      )}
    </div>
  );
}
