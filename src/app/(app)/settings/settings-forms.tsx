"use client";

import { BellRing, Building2, FilePen, FileSignature, Hash } from "lucide-react";
import Link from "next/link";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import type { Settings } from "@/lib/types";
import { saveAlerts, saveBusiness, saveContractSettings, saveDocuments, savePaymentAccount } from "./actions";
import { SAVE_CLASS, SaveBar, SettingsSection as Section } from "./settings-ui";

export function BusinessForm({ s, bare }: { s: Settings; bare?: boolean }) {
  return (
    <Section bare={bare} icon={Building2} title="ข้อมูลกิจการ" description="แสดงบนหัวใบวางบิล ใบเสร็จ และสัญญา">
      <ActionForm action={saveBusiness} resetOnSuccess={false}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="ชื่อกิจการ / บริษัท" required className="sm:col-span-2">
            <input name="business_name" required defaultValue={s.business_name} className="input" />
          </Field>
          <Field label="ที่อยู่" className="sm:col-span-2">
            <textarea name="business_address" rows={2} defaultValue={s.business_address ?? ""} className="input min-h-0" />
          </Field>
          <Field label="เบอร์โทร">
            <input name="business_phone" type="tel" defaultValue={s.business_phone ?? ""} className="input" />
          </Field>
          <Field label="อีเมล">
            <input
              name="business_email"
              type="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              defaultValue={s.business_email ?? ""}
              className="input"
            />
          </Field>
          <Field label="เลขประจำตัวผู้เสียภาษี" hint="ไม่บังคับ" help="เลข 13 หลักของร้านหรือเจ้าของ ใส่เฉพาะถ้าจดทะเบียนภาษีมูลค่าเพิ่ม (VAT) แล้ว จะพิมพ์บนใบเสร็จ">
            <input name="tax_id" inputMode="numeric" defaultValue={s.tax_id ?? ""} className="input tabular" />
          </Field>
        </div>
        <SaveBar>
          <SubmitButton className={SAVE_CLASS}>บันทึกข้อมูลกิจการ</SubmitButton>
        </SaveBar>
      </ActionForm>
    </Section>
  );
}

export function DocumentsForm({ s }: { s: Settings }) {
  return (
    <Section icon={Hash} title="เลขเอกสาร" description="ตัวอักษรนำหน้าเลขเอกสาร เลขจะรันต่อให้เอง และเริ่ม 0001 ใหม่ทุกปี">
      <ActionForm action={saveDocuments} resetOnSuccess={false}>
        <div className="grid grid-cols-3 gap-3">
          <Field label="ใบวางบิล" help="ตัวอักษรหน้าเลขบิล ใช้แยกเอกสารแต่ละแบบให้ดูออก" example="ใส่ INV บิลใบแรกปีนี้จะเป็น INV2569-0001">
            <input name="invoice_prefix" required defaultValue={s.invoice_prefix} className="input uppercase" />
          </Field>
          <Field label="ใบเสร็จ">
            <input name="receipt_prefix" required defaultValue={s.receipt_prefix} className="input uppercase" />
          </Field>
          <Field label="สัญญา">
            <input name="contract_prefix" required defaultValue={s.contract_prefix} className="input uppercase" />
          </Field>
        </div>
        <SaveBar>
          <SubmitButton className={SAVE_CLASS}>บันทึกเลขเอกสาร</SubmitButton>
        </SaveBar>
      </ActionForm>
    </Section>
  );
}

export function AlertsForm({ s, bare }: { s: Settings; bare?: boolean }) {
  return (
    <Section bare={bare} icon={BellRing} title="การแจ้งเตือน" description="เตือนที่รูปกระดิ่งและหน้าภาพรวม">
      <ActionForm action={saveAlerts} resetOnSuccess={false}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="เตือนก่อนถึงเวลาออกบิล (วัน)"
            help="ห้องไหนใกล้ถึงวันออกบิล จะขึ้นในรายการ “ถึงเวลาออกบิล” ก่อนกี่วัน ใส่ 0 = ขึ้นวันนั้นเลย"
            example="ใส่ 5 ห้องที่ออกบิลวันที่ 1 จะขึ้นให้เห็นตั้งแต่วันที่ 27 ของเดือนก่อน"
          >
            <input name="due_soon_days" type="number" min={0} max={90} defaultValue={s.due_soon_days} className="input tabular" />
          </Field>
          <Field
            label="เตือนก่อนสัญญาหมด (วัน)"
            help="เตือนให้คุยต่อสัญญาหรือเตรียมหาคนเช่าใหม่ ก่อนสัญญาหมดกี่วัน"
            example="ใส่ 30 สัญญาที่หมด 31 ม.ค. จะเริ่มเตือนวันที่ 1 ม.ค."
          >
            <input
              name="expiring_soon_days"
              type="number"
              min={1}
              max={180}
              defaultValue={s.expiring_soon_days}
              className="input tabular"
            />
          </Field>
        </div>
        <SaveBar>
          <SubmitButton className={SAVE_CLASS}>บันทึกการแจ้งเตือน</SubmitButton>
        </SaveBar>
      </ActionForm>
    </Section>
  );
}

/** ช่องข้อมูลที่ใช้ในสัญญา ใช้ร่วมกับหน้าแก้ไขสาขา (ค่าเฉพาะสาขา) */
export function ContractTermsFields({
  values,
  placeholders,
  required,
  hide,
}: {
  /** ช่องที่ไม่แสดง (ย้ายไปตั้งหน้าอื่น: วันชำระ/ค่าปรับ = การออกบิล · บัญชี = บัญชีรับเงิน) */
  hide?: ("rent_due_day" | "late_fee_per_day" | "bank_account")[];
  values: {
    lessor_name: string | null;
    bank_account: string | null;
    rent_due_day: number | null;
    late_fee_per_day: number | null;
    reclaim_day: number | null;
    overstay_fee_per_day: number | null;
  };
  placeholders?: Record<string, string>;
  required?: boolean;
}) {
  const ph = (k: string) => placeholders?.[k];
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="ชื่อผู้ให้เช่า (ลงนามในสัญญา)" className="sm:col-span-2">
        <input
          name="lessor_name"
          defaultValue={values.lessor_name ?? ""}
          placeholder={ph("lessor_name") ?? "เช่น นายสมชาย ใจดี"}
          className="input"
        />
      </Field>
      {!hide?.includes("bank_account") && (
      <Field
        label="บัญชีธนาคารสำหรับรับชำระ"
        hint="พิมพ์ในสัญญาเช่าและใบวางบิล · ใส่ “พร้อมเพย์ 08x-xxx-xxxx” ไว้ด้วย บิลจะมี QR ให้ผู้เช่าสแกนจ่ายพร้อมยอด"
        className="sm:col-span-2"
      >
        <textarea
          name="bank_account"
          rows={2}
          defaultValue={values.bank_account ?? ""}
          placeholder={ph("bank_account") ?? "เช่น กสิกรไทย 123-4-56789-0 ชื่อบัญชี ...\nพร้อมเพย์ 081-234-5678"}
          className="input min-h-20 py-2.5"
        />
      </Field>
      )}
      {!hide?.includes("rent_due_day") && (
        <Field label="ชำระค่าเช่าภายในวันที่" help="วันสุดท้ายของเดือนที่ผู้เช่าต้องจ่าย เลยวันนี้ถือว่าจ่ายช้า" example="ใส่ 5 = ต้องจ่ายภายในวันที่ 5 ทุกเดือน">
          <input
            name="rent_due_day"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required={required}
            defaultValue={values.rent_due_day ?? ""}
            placeholder={ph("rent_due_day")}
            className="input tabular"
          />
        </Field>
      )}
      {!hide?.includes("late_fee_per_day") && (
        <Field label="ค่าปรับชำระล่าช้า (บาท/วัน)" help="จ่ายเลยกำหนดกี่วัน คิดค่าปรับวันละเท่านี้ ไม่คิดใส่ 0" example="วันละ 50 บาท จ่ายช้า 3 วัน = ปรับ 150 บาท">
          <input
            name="late_fee_per_day"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            required={required}
            defaultValue={values.late_fee_per_day ?? ""}
            placeholder={ph("late_fee_per_day")}
            className="input tabular"
          />
        </Field>
      )}
      <Field
        label="ค้างจ่ายถึงวันที่ … ให้คนอื่นเช่าแทนได้"
        help="ข้อนี้พิมพ์ในสัญญา: ถ้าผู้เช่ายังไม่จ่ายถึงวันนี้ เจ้าของมีสิทธิ์เอาห้องไปให้คนอื่นเช่า"
        example="ใส่ 10 = ค่าเช่าเดือนไหนยังไม่จ่ายถึงวันที่ 10 ให้คนอื่นเช่าได้"
      >
        <input
          name="reclaim_day"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          required={required}
          defaultValue={values.reclaim_day ?? ""}
          placeholder={ph("reclaim_day")}
          className="input tabular"
        />
      </Field>
      <Field
        label="ค่าปรับอยู่เกินสัญญา (บาท/วัน)"
        help="สัญญาหมดแล้วแต่ยังไม่ย้ายของออก คิดวันละเท่านี้ (พิมพ์ในสัญญา)"
        example="วันละ 200 บาท อยู่เกิน 2 วัน = 400 บาท"
      >
        <input
          name="overstay_fee_per_day"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          required={required}
          defaultValue={values.overstay_fee_per_day ?? ""}
          placeholder={ph("overstay_fee_per_day")}
          className="input tabular"
        />
      </Field>
    </div>
  );
}

/** ร้านเช่ารายวัน: มีแค่บัญชีรับเงิน (ไม่มีเงื่อนไขสัญญารายเดือน) */
export function PaymentAccountForm({ s, bare }: { s: Settings; bare?: boolean }) {
  return (
    <Section bare={bare} icon={Building2} title="บัญชีรับเงิน" description="ขึ้นท้ายบิล ใบจอง และใบเสร็จ ให้ผู้เช่าโอนถูกบัญชี">
      <ActionForm action={savePaymentAccount} resetOnSuccess={false}>
        <Field
          label="บัญชีธนาคาร / พร้อมเพย์"
          hint="ตัวอย่าง: กสิกรไทย 123-4-56789-0 ชื่อบัญชี สมชาย · ใส่ “พร้อมเพย์ 081-234-5678” ด้วย บิลจะมี QR ให้สแกนจ่ายพร้อมยอด"
        >
          <textarea
            name="bank_account"
            rows={2}
            defaultValue={s.bank_account ?? ""}
            placeholder={"เช่น กสิกรไทย 123-4-56789-0 ชื่อบัญชี ...\nพร้อมเพย์ 081-234-5678"}
            className="input min-h-20 py-2.5"
          />
        </Field>
        <SaveBar>
          <SubmitButton className={SAVE_CLASS}>บันทึกบัญชีรับเงิน</SubmitButton>
        </SaveBar>
      </ActionForm>
    </Section>
  );
}

export function ContractSettingsForm({ s, bare }: { s: Settings; bare?: boolean }) {
  // รัน 0028 แล้ว: วันชำระและค่าปรับย้ายไปตั้งในหน้า "การออกบิล" (ใช้ทั้งออกบิลและพิมพ์ในสัญญา)
  const billingPage = s.bill_cycle_day !== undefined;
  return (
    <Section bare={bare} icon={FileSignature} title="ข้อตกลงในสัญญา">
      <ActionForm action={saveContractSettings} resetOnSuccess={false}>
        <p className="mb-4 rounded-xl bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-ink-2 sm:text-sm">
          ค่าเหล่านี้เติมลงในสัญญาใหม่ทุกสาขาให้เอง · สาขาไหนต่างไป ตั้งเฉพาะสาขาได้ที่หน้าสาขา
          {billingPage && (
            <>
              {" · "}วันจ่ายและค่าปรับจ่ายช้า ตั้งที่{" "}
              <Link href="/settings?section=billing" className="font-semibold underline underline-offset-2">
                การออกบิล
              </Link>
            </>
          )}
          {" · "}เลขบัญชีตั้งที่{" "}
          <Link href="/settings?section=payment" className="font-semibold underline underline-offset-2">
            บัญชีรับเงิน
          </Link>
        </p>
        <ContractTermsFields
          values={s}
          required
          hide={billingPage ? ["rent_due_day", "late_fee_per_day", "bank_account"] : ["bank_account"]}
        />
        {s.deposit_months !== undefined && (
          <Field
            label="เก็บเงินประกัน"
            help="ตอนทำสัญญาใหม่ Kepz คิดเงินประกันให้เอง = ค่าเช่า × จำนวนเดือน แก้เป็นรายสัญญาได้ คืนผู้เช่าตอนย้ายออก"
            example="ค่าเช่า 3,000 บาท เก็บ 2 เดือน = เงินประกัน 6,000 บาท"
          >
            <select name="deposit_months" defaultValue={String(s.deposit_months)} className="input sm:max-w-xs">
              <option value="0">ไม่เก็บเงินประกัน</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} เดือน
                </option>
              ))}
            </select>
          </Field>
        )}
        <SaveBar>
          <Link href="/settings/contract-template" className="btn btn-outline mr-auto w-full sm:w-auto">
            <FilePen className="size-4" /> แก้ไขเนื้อหาสัญญา
          </Link>
          <SubmitButton className={SAVE_CLASS}>บันทึกข้อตกลงในสัญญา</SubmitButton>
        </SaveBar>
      </ActionForm>
    </Section>
  );
}
