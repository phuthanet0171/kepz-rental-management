import clsx from "clsx";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/brand-loader";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { AUDIT_GROUPS, AUDIT_TABLE_LABEL, auditChanges, auditSummary, recordName, refIds, type AuditLog } from "@/lib/audit-format";
import { thDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ประวัติการแก้ไข" };

const PAGE_SIZE = 50;

const ACTION: Record<AuditLog["action"], { label: string; cls: string }> = {
  insert: { label: "เพิ่ม", cls: "bg-ok-soft text-ok" },
  update: { label: "แก้ไข", cls: "bg-info-soft text-info" },
  delete: { label: "ลบ", cls: "bg-bad-soft text-bad" },
};

export default function AuditPage({ searchParams }: PageProps<"/settings/audit">) {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="ประวัติการแก้ไข" back={{ href: "/settings", label: "ตั้งค่า" }} />
      {/* ข้อมูลโหลดใน Suspense ให้หัวหน้าแสดงทันทีตอนเปลี่ยนหน้า */}
      <Suspense fallback={<PageLoader />}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AuditContent({ searchParams }: { searchParams: PageProps<"/settings/audit">["searchParams"] }) {
  await requireOwner();
  const sp = await searchParams;
  const group = AUDIT_GROUPS.find((g) => g.key === sp.type) ?? AUDIT_GROUPS[0];
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("*")
    .order("changed_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE); // ขอเกิน 1 แถวเพื่อรู้ว่ามีหน้าถัดไป
  if (group.tables.length) query = query.in("table_name", group.tables);

  const [{ data, error }, { data: users }] = await Promise.all([
    query,
    supabase.from("app_users").select("user_id, display_name, email"),
  ]);
  const rows = ((data ?? []) as AuditLog[]).slice(0, PAGE_SIZE);
  const hasNext = (data ?? []).length > PAGE_SIZE;
  // แปลงรหัสอ้างอิงเป็นชื่อที่อ่านได้ (รหัสห้อง ชื่อผู้เช่า เลขบิล เลขสัญญา ชื่อสาขา)
  const ids = refIds(rows);
  const none = ["00000000-0000-0000-0000-000000000000"];
  const [units, tenants, invoices, contracts, branches] = await Promise.all([
    supabase.from("units").select("id, code").in("id", ids.units.length ? ids.units : none),
    supabase.from("tenants").select("id, full_name").in("id", ids.tenants.length ? ids.tenants : none),
    supabase.from("invoices").select("id, invoice_no").in("id", ids.invoices.length ? ids.invoices : none),
    supabase.from("contracts").select("id, contract_no").in("id", ids.contracts.length ? ids.contracts : none),
    supabase.from("branches").select("id, name").in("id", ids.branches.length ? ids.branches : none),
  ]);
  const refs = new Map<string, string>();
  for (const r of (units.data ?? []) as { id: string; code: string }[]) refs.set(r.id, r.code);
  for (const r of (tenants.data ?? []) as { id: string; full_name: string }[]) refs.set(r.id, r.full_name);
  for (const r of (invoices.data ?? []) as { id: string; invoice_no: string }[]) refs.set(r.id, r.invoice_no);
  for (const r of (contracts.data ?? []) as { id: string; contract_no: string }[]) refs.set(r.id, r.contract_no);
  for (const r of (branches.data ?? []) as { id: string; name: string }[]) refs.set(r.id, r.name);
  const who = new Map((users ?? []).map((u) => [u.user_id as string, (u.display_name || u.email || "ผู้ใช้") as string]));
  const href = (p: { type?: string; page?: number }) => {
    const q = new URLSearchParams();
    const t = p.type ?? group.key;
    if (t !== "all") q.set("type", t);
    if ((p.page ?? 1) > 1) q.set("page", String(p.page));
    const s = q.toString();
    return `/settings/audit${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {AUDIT_GROUPS.map((g) => (
          <Link
            key={g.key}
            href={href({ type: g.key })}
            className={clsx(
              "inline-flex items-center min-h-10 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition",
              g.key === group.key ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
            )}
          >
            {g.label}
          </Link>
        ))}
      </div>

      {error ? (
        <Card className="p-5 text-sm text-bad">โหลดประวัติไม่สำเร็จ กรุณาลองใหม่</Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={<History className="size-6" />} title="ยังไม่มีประวัติในหมวดนี้" />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {rows.map((l) => {
              const diff = auditChanges(l, refs);
              const a = ACTION[l.action] ?? ACTION.update;
              const name = recordName(l, refs);
              const summary = auditSummary(l, refs);
              return (
                <li key={l.id} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", a.cls)}>{a.label}</span>
                    <span className="text-sm font-semibold">
                      {AUDIT_TABLE_LABEL[l.table_name] ?? "ข้อมูลอื่น"}
                      {name && <span className="font-normal text-ink-2"> · {name}</span>}
                    </span>
                  </div>
                  {summary && <div className="mt-0.5 text-sm text-ink-2">{summary}</div>}
                  <div className="mt-0.5 text-xs text-muted">
                    {thDateTime(l.changed_at)} · โดย {l.changed_by ? (who.get(l.changed_by) ?? "ผู้ใช้ที่ถูกลบแล้ว") : "ระบบ"}
                  </div>
                  {diff.list.length > 0 && (
                    <ul className="mt-2 space-y-1 rounded-xl bg-canvas px-3 py-2 text-xs">
                      {diff.list.slice(0, 6).map((d) => (
                        <li key={d.key} className="break-words">
                          <span className="text-muted">{d.label}:</span> <span className="text-muted line-through">{d.from}</span>{" "}
                          → <b>{d.to}</b>
                        </li>
                      ))}
                      {diff.list.length > 6 && <li className="text-muted">และอีก {diff.list.length - 6} ช่อง</li>}
                    </ul>
                  )}
                  {diff.list.length === 0 && diff.hidden > 0 && l.action === "update" && (
                    <div className="mt-1 text-xs text-muted">บันทึกข้อมูลระบบ (ไม่มีช่องที่ต้องตรวจ)</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {(page > 1 || hasNext) && (
        <div className="mt-4 flex items-center justify-between">
          {page > 1 ? (
            <Link href={href({ page: page - 1 })} className="btn btn-outline btn-sm">
              <ChevronLeft className="size-4" /> ใหม่กว่า
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-muted">หน้า {page}</span>
          {hasNext ? (
            <Link href={href({ page: page + 1 })} className="btn btn-outline btn-sm">
              เก่ากว่า <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </>
  );
}
