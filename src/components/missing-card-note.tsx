import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { docOfUnit } from "@/lib/rental-doc-server";
import { docLabel, docsOf, docStatus } from "@/lib/rental-docs";
import { createClient } from "@/lib/supabase/server";
import { CARD } from "@/lib/tenant-id-card";
import type { Tenant } from "@/lib/types";

/** หน้าการจอง/สัญญาที่ยังเช่าอยู่: ผู้เช่ายังไม่มีบัตรที่ต้องแนบ (เช่น รายการเก่าก่อนบังคับ) → ลิงก์ไปแนบ */
export async function MissingCardNote({ tenantId, unitId, on }: { tenantId: string; unitId: string; on: string }) {
  const supabase = await createClient();
  const [kind, { data }] = await Promise.all([
    docOfUnit(supabase, unitId),
    supabase.from("tenants").select("*").eq("id", tenantId).maybeSingle(),
  ]);
  const t = data as Tenant | null;
  // undefined = ยังไม่ได้รัน SQL ของบัตรนี้ แนบไม่ได้อยู่แล้ว
  if (!kind || !t || t[CARD[kind].column] === undefined) return null;
  const docs = docsOf(t);
  const status = docStatus(kind, docs, on);
  if (status !== "missing" && status !== "expired") return null;
  const label = docLabel(kind, docs);
  return (
    <div className="flex items-center gap-3 rounded-card bg-warn-soft px-4 py-3 text-sm text-warn">
      <TriangleAlert className="size-4.5 shrink-0" />
      <span className="min-w-0 flex-1">
        {status === "expired" ? "ใบขับขี่ของผู้เช่าหมดอายุก่อนวันรับรถ" : `ยังไม่มีรูป${label}แนบท้ายสัญญา`}
      </span>
      <Link href={`/tenants/${tenantId}/info#cards`} className="btn btn-outline btn-sm min-h-10 shrink-0 text-ink">
        แนบรูป
      </Link>
    </div>
  );
}
