import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { type Category, categoryInfo, flowOf, sortCategories } from "@/lib/categories";
import {
  buildBookingFields,
  buildContractFields,
  resolveContractTerms,
  templateKey,
  type ContractTemplateInput,
  type TemplatePeriod,
} from "@/lib/contract-template";
import { isRetiredDefault } from "@/lib/contract-retired";
import { getContractTemplates, getSettings, getTypeCategories } from "@/lib/data";
import { addDays, addMonths, dateOfTH, thDateLong, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Branch, ContractView, Settings, Tenant } from "@/lib/types";
import { TemplateEditor, type PreviewSource, type TemplateTab } from "./template-editor";

export const metadata: Metadata = { title: "สัญญาเช่า" };

const SAMPLE_TENANT = { full_name: "ผู้เช่า ตัวอย่าง", phone: "081-234-5678", address: "ที่อยู่ตัวอย่าง", id_number: null, line_id: null };

/** ข้อมูลตัวอย่างเมื่อยังไม่มีสัญญาจริงของหมวดนั้น */
function sampleMonth(s: Settings, category: Category, typeName: string): PreviewSource {
  const start = todayTH();
  const input: ContractTemplateInput = {
    contract_no: `${s.contract_prefix}0000-0000`,
    signed_on: start,
    start_date: start,
    end_date: addDays(addMonths(start, 6), -1),
    billing_cycle: "monthly",
    monthly_rent: 3000,
    deposit_amount: 3000 * (s.deposit_months ?? 1),
    purpose: category === "parking" ? "กข 1234 กรุงเทพมหานคร" : null,
    note: null,
    business_name: s.business_name,
    branch_name: "สาขาหลัก",
    branch_address: s.business_address,
    unit_code: "A-01",
    unit_type_name: typeName,
    size_label: null,
    category,
    tenant: SAMPLE_TENANT,
    terms: resolveContractTerms(s),
  };
  return {
    label: "ข้อมูลตัวอย่าง (ยังไม่มีสัญญาจริงของหมวดนี้)",
    fields: buildContractFields(input),
    lessorName: input.terms.lessor_name,
    tenantName: SAMPLE_TENANT.full_name,
  };
}

function sampleShort(s: Settings, category: Category, typeName: string): PreviewSource {
  const today = thDateLong(todayTH());
  const fields = buildBookingFields({
    booking_no: "BK0000-0000",
    created_at: today,
    start_label: `${today} 10:00 น.`,
    end_label: `${thDateLong(addDays(todayTH(), 2))} 10:00 น.`,
    duration: "2 วัน",
    period_unit: "วัน",
    rate: 500,
    rent_amount: 1000,
    deposit_amount: 1000,
    late_fee_rate: 200,
    out_condition: "สภาพดี ครบชุด",
    note: null,
    business_name: s.business_name,
    branch_name: "สาขาหลัก",
    branch_address: s.business_address,
    unit_code: "A-01",
    unit_type_name: typeName,
    category,
    tenant: SAMPLE_TENANT,
    lessor_name: s.lessor_name,
    bank_account: s.bank_account,
  });
  return { label: "ข้อมูลตัวอย่าง", fields, lessorName: fields["ชื่อผู้ให้เช่า"], tenantName: SAMPLE_TENANT.full_name };
}

/** สัญญาล่าสุดของหมวดนี้ (ดูตัวอย่างกับข้อมูลจริง) */
async function latestContract(s: Settings, category: Category, codes: string[]): Promise<PreviewSource | null> {
  if (!codes.length) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_contracts")
    .select("*")
    .in("unit_type_code", codes)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const c = data as ContractView;
  const [{ data: tenant }, { data: branch }, { data: extra }] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", c.tenant_id).single(),
    supabase.from("branches").select("*").eq("id", c.branch_id).single(),
    supabase.from("contracts").select("purpose").eq("id", c.id).single(),
  ]);
  if (!tenant) return null;
  const b = branch as Branch | null;
  const terms = resolveContractTerms(s, b);
  return {
    label: `สัญญาล่าสุด ${c.contract_no} · ${c.unit_code} · ${c.tenant_name}`,
    fields: buildContractFields({
      contract_no: c.contract_no,
      signed_on: dateOfTH(c.created_at),
      start_date: c.start_date,
      end_date: c.end_date,
      billing_cycle: c.billing_cycle,
      monthly_rent: Number(c.monthly_rent),
      deposit_amount: Number(c.deposit_amount),
      purpose: extra?.purpose ?? null,
      note: c.note,
      business_name: s.business_name,
      branch_name: c.branch_name,
      branch_address: b?.address ?? null,
      unit_code: c.unit_code,
      unit_type_name: c.unit_type_name,
      size_label: null,
      category,
      tenant: tenant as Tenant,
      terms,
    }),
    lessorName: terms.lessor_name,
    tenantName: c.tenant_name,
  };
}

export default async function ContractTemplatePage() {
  await requireOwner();
  const [s, types, saved] = await Promise.all([getSettings(), getTypeCategories(), getContractTemplates()]);

  // สัญญา 1 ฉบับต่อหมวด และต่อชนิดการเช่า (รายเดือน = สัญญาเช่า · รายวัน = สัญญาตอนจอง)
  const wanted: { category: Category; period: TemplatePeriod; names: string[]; codes: string[] }[] = [];
  for (const category of sortCategories(types.map((t) => t.category))) {
    const inCat = types.filter((t) => t.category === category);
    for (const period of ["month", "short"] as const) {
      // สถานที่รายวัน (แผงตลาด) ไม่มีสัญญา: เก็บค่าเช่ารายวัน ได้ใบเสร็จ
      const list = inCat.filter((t) => flowOf(t) === (period === "month" ? "month" : "booking"));
      if (list.length) wanted.push({ category, period, names: list.map((t) => t.name), codes: list.map((t) => t.code) });
    }
  }
  // อ่านประเภทไม่ได้: แสดงแบบเดิม
  if (!wanted.length) {
    wanted.push({ category: "storage", period: "month", names: ["ห้องเก็บของ"], codes: [] });
    wanted.push({ category: "parking", period: "month", names: ["ที่จอดรถ"], codes: [] });
  }
  const multiPeriod = (c: Category) => wanted.filter((w) => w.category === c).length > 1;

  const tabs: TemplateTab[] = await Promise.all(
    wanted.map(async (w) => {
      const info = categoryInfo(w.category);
      const key = templateKey(w.category, w.period);
      const legacy =
        w.period === "month" ? (w.category === "parking" ? s.contract_template_parking : w.category === "storage" ? s.contract_template_storage : null) : null;
      const real = w.period === "month" ? await latestContract(s, w.category, w.codes) : null;
      const body = saved?.get(key) ?? legacy ?? null;
      return {
        key,
        label: `สัญญา${info.label}${multiPeriod(w.category) ? (w.period === "short" ? " (รายวัน)" : " (รายเดือน)") : ""}`,
        hint:
          w.period === "short"
            ? `ใช้กับ: ${w.names.join(", ")} · พิมพ์ได้จากหน้าการจอง ให้ผู้เช่าเซ็นตอนรับของ`
            : `ใช้กับ: ${w.names.join(", ")} · พิมพ์ได้จากหน้าสัญญาเช่า`,
        category: w.category,
        period: w.period,
        // สัญญาตั้งต้นรุ่นเก่าที่บันทึกไว้โดยไม่ได้แก้ = ยังไม่ได้แก้
        saved: body && !isRetiredDefault(body) ? body : null,
        preview: real ?? (w.period === "short" ? sampleShort(s, w.category, w.names[0]) : sampleMonth(s, w.category, w.names[0])),
      };
    }),
  );

  return (
    <>
      <PageHeader
        title="สัญญาเช่า"
        subtitle="ติ๊กเลือกข้อตกลงที่ต้องการ แก้ข้อความทีละข้อ หรือเพิ่มข้อของคุณเอง · ชื่อผู้เช่า ค่าเช่า และวันที่ ระบบเติมให้ตอนพิมพ์"
        back={{ href: "/settings?section=documents", label: "ตั้งค่า" }}
      />
      <TemplateEditor
        tabs={tabs}
        business={{
          name: s.business_name,
          address: s.business_address,
          phone: s.business_phone,
          email: s.business_email,
          tax_id: s.tax_id,
        }}
      />
    </>
  );
}
