"use client";

import { Check, Eye, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { type RefObject, useState } from "react";
import { prepareImage } from "@/app/(app)/settings/watermark-form";
import { ContractDocument } from "@/components/contract-document";
import { Sheet } from "@/components/ui/client";
import { type Category, categoryInfo, sortCategories } from "@/lib/categories";
import {
  buildBookingFields,
  buildContractFields,
  defaultTemplateFor,
  parseTemplate,
  type TemplatePeriod,
} from "@/lib/contract-template";
import { addDays, addMonths, thDateLong, todayTH } from "@/lib/format";
import { type Draft, draftMode } from "@/lib/onboarding";
import { Chips, Field, Head } from "./steps";

type Props = {
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  headRef: RefObject<HTMLHeadingElement | null>;
  logo: string | null;
  setLogo: (v: string | null) => void;
};

/** สัญญาที่ระบบจะเตรียมให้: 1 ฉบับต่อหมวด และต่อชนิดการเช่า (รายเดือน / รายวัน-ชั่วโมง) */
export function contractsFor(d: Draft) {
  const out: { category: Category; period: TemplatePeriod; name: string }[] = [];
  for (const category of sortCategories(d.groups.map((g) => g.category))) {
    const inCat = d.groups.filter((g) => g.category === category);
    const month = inCat.find((g) => g.period === "month");
    const short = inCat.find((g) => g.period !== "month");
    if (month) out.push({ category, period: "month", name: month.name || categoryInfo(category).thing });
    if (short) out.push({ category, period: "short", name: short.name || categoryInfo(category).thing });
  }
  return out;
}

/* ===== ขั้นที่ 4: สัญญาและเอกสาร ===== */
export function ContractStep({ draft, update, headRef, logo, setLogo }: Props) {
  const c = draft.contract;
  const set = (patch: Partial<Draft["contract"]>) => update((d) => ({ ...d, contract: { ...d.contract, ...patch } }));
  const mode = draftMode(draft);
  const monthly = mode !== "short";
  const contracts = contractsFor(draft);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setBusy(true);
    try {
      setLogo(await prepareImage(file));
    } catch (e) {
      setFileError(e instanceof Error ? e.message : "อ่านไฟล์รูปไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Head
        headRef={headRef}
        title={monthly ? "สัญญาและการแจ้งเตือน" : "สัญญาเช่าและเอกสาร"}
        sub="Kepz เตรียมสัญญาของแต่ละหมวดให้พร้อมพิมพ์แล้ว ตั้งค่าด้านล่างครั้งเดียว ใช้กับทุกสัญญา แก้ข้อความได้ทีหลังในหน้าตั้งค่า"
      />
      <div className="space-y-9">
        <section aria-label="สัญญาที่เตรียมไว้ให้">
          <h2 className="label text-[15px]">สัญญาที่เตรียมไว้ให้</h2>
          <ul className="space-y-2">
            {contracts.map((k) => (
              <li key={`${k.category}:${k.period}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ok text-white">
                  <Check className="size-5" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">สัญญาเช่า{categoryInfo(k.category).thing}</span>
                  <span className="block text-sm text-muted">
                    {k.period === "short" ? "เช่ารายวัน/ชั่วโมง · พิมพ์จากหน้าการจอง" : "เช่ารายเดือน · พิมพ์จากหน้าสัญญา"}
                  </span>
                </span>
                <Sheet
                  title={`สัญญาเช่า${categoryInfo(k.category).thing}`}
                  description="ตัวอย่างเมื่อพิมพ์ ข้อมูลลูกค้าและการเช่าระบบเติมให้เอง"
                  triggerClassName="btn btn-outline btn-sm min-h-10 shrink-0"
                  trigger={
                    <>
                      <Eye className="size-4" /> ดูตัวอย่าง
                    </>
                  }
                >
                  {() => <SamplePreview draft={draft} category={k.category} period={k.period} name={k.name} />}
                </Sheet>
              </li>
            ))}
          </ul>
        </section>

        <Field label={<>ชื่อผู้ให้เช่า (ลงนามในสัญญา)</>} hint="ชื่อบุคคลหรือบริษัทที่เซ็นสัญญา ว่างไว้ = ใช้ชื่อกิจการ">
          <input
            value={c.lessor}
            onChange={(e) => set({ lessor: e.target.value })}
            maxLength={120}
            className="input h-12"
            placeholder={draft.business.name || "เช่น นายสมชาย ใจดี"}
          />
        </Field>

        {monthly && (
          <>
            <Chips
              label="จ่ายค่าเช่าช้า ปรับวันละ"
              hint="ใส่ในสัญญา และคิดในบิลเมื่อเลยกำหนด"
              value={c.lateFee}
              options={[0, 50, 100, 200]}
              unit="บาท"
              zero="ไม่ปรับ"
              onChange={(v) => set({ lateFee: v })}
            />
            <Chips
              label="ค้างเกินวันที่ … ของเดือน มีสิทธิ์ให้ผู้อื่นเช่า"
              hint="ข้อความในสัญญา เพื่อคุ้มครองผู้ให้เช่า"
              value={c.reclaimDay}
              options={[10, 15, 20, 25]}
              unit=""
              onChange={(v) => set({ reclaimDay: v })}
            />
            <Chips
              label="หมดสัญญาแล้วไม่ย้ายออก / ไม่คืน ปรับวันละ"
              hint="ใส่ในสัญญา"
              value={c.overstayFee}
              options={[0, 100, 200, 500]}
              unit="บาท"
              zero="ไม่ปรับ"
              onChange={(v) => set({ overstayFee: v })}
            />
            <Chips
              label="เตือนให้ออกบิลล่วงหน้า"
              hint="กระดิ่งแจ้งเตือนก่อนถึงรอบบิล"
              value={c.dueSoonDays}
              options={[3, 5, 7, 10]}
              unit="วัน"
              onChange={(v) => set({ dueSoonDays: v })}
            />
            <Chips
              label="เตือนสัญญาใกล้หมดก่อน"
              hint="จะได้ถามผู้เช่าว่าต่อสัญญาไหม"
              value={c.expiringSoonDays}
              options={[15, 30, 45, 60]}
              unit="วัน"
              onChange={(v) => set({ expiringSoonDays: v })}
            />
          </>
        )}

        <fieldset>
          <legend className="label text-[15px]">
            โลโก้บนเอกสาร <span className="font-normal text-muted">(ไม่บังคับ)</span>
          </legend>
          <p className="mb-3 text-sm text-muted">ขึ้นเป็นลายน้ำจางๆ บนสัญญา บิล และใบเสร็จของกิจการคุณเท่านั้น</p>
          <div className="flex flex-wrap items-center gap-3">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element -- รูปจากเครื่องผู้ใช้ (data URL)
              <img src={logo} alt="โลโก้" className="size-16 rounded-xl border border-line bg-white object-contain p-1" />
            )}
            <label className="btn btn-outline min-h-11 cursor-pointer">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              {logo ? "เปลี่ยนรูป" : "เลือกรูปโลโก้"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                onChange={(e) => {
                  onFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {logo && (
              <button type="button" className="btn btn-ghost min-h-11 text-bad" onClick={() => setLogo(null)}>
                <Trash2 className="size-4" /> เอาออก
              </button>
            )}
          </div>
          {fileError && <p className="mt-2 text-sm font-medium text-bad">{fileError}</p>}
        </fieldset>
      </div>
    </>
  );
}

/** ตัวอย่างสัญญาจากข้อมูลที่กรอกในขั้นตั้งค่า */
function SamplePreview({ draft, category, period, name }: { draft: Draft; category: Category; period: TemplatePeriod; name: string }) {
  const biz = draft.business.name || "กิจการของคุณ";
  const lessor = draft.contract.lessor.trim() || biz;
  const g = draft.groups.find((x) => x.category === category && (period === "month" ? x.period === "month" : x.period !== "month"));
  const price = g?.price || 1000;
  const code = g ? `${g.prefix}-01` : "A-01";
  const tenant = { full_name: "ลูกค้า ตัวอย่าง", phone: "081-234-5678", address: "ที่อยู่ลูกค้า", id_number: null, line_id: null };
  const bank = [draft.billing.bank, draft.billing.bankAccount].filter(Boolean).join(" ") || null;
  const today = todayTH();
  const fields =
    period === "short"
      ? buildBookingFields({
          booking_no: "BK0000-0001",
          created_at: thDateLong(today),
          start_label: `${thDateLong(today)} 10:00 น.`,
          end_label: `${thDateLong(addDays(today, 2))} 10:00 น.`,
          duration: g?.period === "hour" ? "4 ชั่วโมง" : "2 วัน",
          period_unit: g?.period === "hour" ? "ชั่วโมง" : "วัน",
          rate: price,
          rent_amount: price * (g?.period === "hour" ? 4 : 2),
          deposit_amount: g?.deposit ?? 0,
          late_fee_rate: g?.lateFee ?? 0,
          out_condition: "สภาพดี",
          note: null,
          business_name: biz,
          branch_name: "สาขาหลัก",
          branch_address: draft.branch.address,
          unit_code: code,
          unit_type_name: name,
          category,
          tenant,
          lessor_name: lessor,
          bank_account: bank,
        })
      : buildContractFields({
          contract_no: "CT0000-0001",
          signed_on: today,
          start_date: today,
          end_date: addDays(addMonths(today, 12), -1),
          billing_cycle: "monthly",
          monthly_rent: price,
          deposit_amount: price * draft.billing.depositMonths,
          purpose: null,
          note: null,
          business_name: biz,
          branch_name: "สาขาหลัก",
          branch_address: draft.branch.address,
          unit_code: code,
          unit_type_name: name,
          size_label: g?.size || null,
          category,
          tenant,
          terms: {
            lessor_name: lessor,
            bank_account: bank,
            rent_due_day: typeof draft.billing.billDay === "number" ? draft.billing.billDay : 5,
            late_fee_per_day: draft.contract.lateFee,
            reclaim_day: draft.contract.reclaimDay,
            overstay_fee_per_day: draft.contract.overstayFee,
          },
        });
  return (
    <div className="max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-white p-4 text-ink">
      <ContractDocument
        blocks={parseTemplate(defaultTemplateFor(category, period), fields)}
        fields={fields}
        kind={category === "parking" ? "parking" : "storage"}
        category={category}
        short={period === "short"}
        business={{ name: biz, address: draft.branch.address || null, phone: draft.business.phone || null, email: null, tax_id: draft.billing.taxId || null }}
        lessorName={lessor}
        tenantName={tenant.full_name}
        preview
      />
    </div>
  );
}
