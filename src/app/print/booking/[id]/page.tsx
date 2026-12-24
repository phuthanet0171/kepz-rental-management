import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContractDocument } from "@/components/contract-document";
import { durationText, PERIOD_UNIT, type BookingView } from "@/lib/bookings";
import { categoryOf } from "@/lib/categories";
import { buildBookingFields, parseTemplate, templateFor } from "@/lib/contract-template";
import { getContractTemplates, getSettings } from "@/lib/data";
import { dateOfTH, thDateLong, thDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, Tenant, UnitKind } from "@/lib/types";
import { CardAttachment } from "../../card-attachment";
import { Paper } from "../../doc";

export const metadata: Metadata = { title: "สัญญาเช่า" };

/** สัญญาเช่ารายวัน พิมพ์จากการจอง (ใช้แม่แบบ "สัญญาเช่ารายวัน" ของหมวดนั้น) */
export default async function PrintBookingContractPage({ params }: PageProps<"/print/booking/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data }, settings, saved] = await Promise.all([
    supabase.from("v_bookings").select("*").eq("id", id).maybeSingle(),
    getSettings(),
    getContractTemplates(),
  ]);
  if (!data) notFound();
  const b = data as BookingView;

  const [{ data: tenantData }, { data: unitRow }, { data: branchData }] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", b.tenant_id).single(),
    supabase.from("units").select("unit_type_code").eq("id", b.unit_id).maybeSingle(),
    supabase.from("branches").select("*").eq("id", b.branch_id).maybeSingle(),
  ]);
  const { data: typeRow } = unitRow
    ? await supabase.from("unit_types").select("*").eq("code", unitRow.unit_type_code).maybeSingle()
    : { data: null };
  const t = tenantData as Tenant;
  const branch = branchData as Branch | null;
  const category = categoryOf(typeRow ?? { rate_period: b.rate_period });
  const kind = ((typeRow as { kind?: UnitKind } | null)?.kind ?? "storage") as UnitKind;

  const fields = buildBookingFields({
    booking_no: b.booking_no,
    created_at: thDateLong(dateOfTH(b.created_at)),
    start_label: thDateTime(b.start_at),
    end_label: thDateTime(b.end_at),
    duration: durationText(b.start_at, b.end_at, b.rate_period),
    period_unit: PERIOD_UNIT[b.rate_period],
    rate: Number(b.rate),
    rent_amount: Number(b.rent_amount),
    deposit_amount: Number(b.deposit_amount),
    late_fee_rate: Number(b.late_fee_rate),
    out_condition: b.out_condition,
    note: b.note,
    business_name: settings.business_name,
    branch_name: b.branch_name,
    branch_address: branch?.address ?? null,
    unit_code: b.unit_code,
    unit_type_name: b.unit_type_name,
    category,
    tenant: t,
    lessor_name: branch?.lessor_name || settings.lessor_name,
    bank_account: branch?.bank_account || settings.bank_account,
  });
  const blocks = parseTemplate(templateFor(saved, settings, category, "short"), fields);

  return (
    <Paper title={`สัญญาเช่า ${b.booking_no}`}>
      <ContractDocument
        blocks={blocks}
        fields={fields}
        kind={kind}
        category={category}
        short
        business={{
          name: settings.business_name,
          address: settings.business_address,
          phone: settings.business_phone,
          email: settings.business_email,
          tax_id: settings.tax_id,
        }}
        lessorName={fields["ชื่อผู้ให้เช่า"]}
        tenantName={t.full_name}
        attachment={<CardAttachment tenant={t} category={category} typeName={b.unit_type_name} docNo={b.booking_no} />}
      />
    </Paper>
  );
}
