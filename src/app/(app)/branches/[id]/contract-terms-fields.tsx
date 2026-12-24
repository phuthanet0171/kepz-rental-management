import { Field } from "@/components/ui";

/** ข้อมูลในสัญญาเฉพาะสาขา · เว้นว่าง = ใช้ค่ากลางจากหน้าตั้งค่า */
export function ContractTermsFields({
  values,
  placeholders,
}: {
  values: {
    lessor_name: string | null;
    bank_account: string | null;
    rent_due_day: number | null;
    late_fee_per_day: number | null;
    reclaim_day: number | null;
    overstay_fee_per_day: number | null;
  };
  placeholders?: Record<string, string>;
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
      <Field label="ชำระค่าเช่าภายในวันที่" help="วันสุดท้ายของเดือนที่ผู้เช่าต้องจ่าย เลยวันนี้ถือว่าจ่ายช้า" example="ใส่ 5 = ต้องจ่ายภายในวันที่ 5 ทุกเดือน">
        <input
          name="rent_due_day"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          defaultValue={values.rent_due_day ?? ""}
          placeholder={ph("rent_due_day")}
          className="input tabular"
        />
      </Field>
      <Field label="ค่าปรับชำระล่าช้า (บาท/วัน)" help="จ่ายเลยกำหนดกี่วัน คิดค่าปรับวันละเท่านี้ ไม่คิดใส่ 0" example="วันละ 50 บาท จ่ายช้า 3 วัน = ปรับ 150 บาท">
        <input
          name="late_fee_per_day"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          defaultValue={values.late_fee_per_day ?? ""}
          placeholder={ph("late_fee_per_day")}
          className="input tabular"
        />
      </Field>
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
          defaultValue={values.overstay_fee_per_day ?? ""}
          placeholder={ph("overstay_fee_per_day")}
          className="input tabular"
        />
      </Field>
    </div>
  );
}
