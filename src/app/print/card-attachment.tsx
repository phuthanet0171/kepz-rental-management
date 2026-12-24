import { ContractAttachment } from "@/components/contract-attachment";
import type { Category } from "@/lib/categories";
import { thDate } from "@/lib/format";
import { docFor, docLabel, docsOf } from "@/lib/rental-docs";
import { createClient } from "@/lib/supabase/server";
import { CARD, embedCard } from "@/lib/tenant-id-card";
import type { Tenant } from "@/lib/types";

/** สำเนาบัตรแนบท้ายสัญญาเช่าสิ่งของ (รถ = ใบขับขี่ · ของอื่น = บัตรประชาชน · สถานที่ = ไม่มี) */
export async function CardAttachment({ tenant, category, typeName, docNo }: { tenant: Tenant; category: Category; typeName: string; docNo: string }) {
  const kind = docFor(category, typeName);
  if (!kind) return null;
  const docs = docsOf(tenant);
  const label = docLabel(kind, docs);
  const path = tenant[CARD[kind].column];
  const image = path ? await embedCard(await createClient(), path, kind) : null;
  return (
    <ContractAttachment
      kind={kind}
      label={label}
      image={image}
      empty={path ? `เปิดรูป${label}ไม่ได้ · ติดสำเนาที่นี่` : `ติดสำเนา${label}ที่นี่`}
      tenantName={tenant.full_name}
      docNo={docNo}
      expires={docs.expires ? thDate(docs.expires) : null}
    />
  );
}
