import { Phrases } from "./phrases";

/**
 * เวลาที่ได้คืน: งานเดียวกับส่วน "ทำอะไรได้บ้าง" (ลำดับเดียวกัน) จดสมุดเองกับใช้ Kepz
 * ค่าประมาณของหอพักตัวอย่าง 12 ห้อง (บอกไว้ใต้หัวข้อ) · ตัวเลขชุดเดิมจากส่วนเทียบแบบเดิมที่ถูกแทนที่
 * - มือถือ: แต่ละงานแถวเดียว ชื่องาน + เวลาแบบเดิม (จาง) ด้านซ้าย · เวลาบน Kepz (เหลือง) ชิดขวา
 * - คอม: ตาราง 3 คอลัมน์ มีหัวคอลัมน์
 */
const ROWS: { task: string; old: string; kepz: string }[] = [
  { task: "หาว่าห้องไหนว่าง", old: "20 นาที", kepz: "ไม่ถึง 1 นาที" },
  { task: "ออกบิลครบ 12 ห้อง", old: "2 ชั่วโมง", kepz: "5 นาที" },
  { task: "รับเงินและออกใบเสร็จ", old: "15 นาที ต่อราย", kepz: "30 วินาที ต่อราย" },
  { task: "สรุปรายได้สิ้นเดือน", old: "1 ชั่วโมง", kepz: "เปิดดูได้ทันที" },
];

export function SavedTime() {
  return (
    <section
      aria-labelledby="time-title"
      className="relative z-20 -mt-8 rounded-t-[2rem] bg-ink text-white sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-4xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-28">
        <h2 id="time-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
          <Phrases text="งานที่เคยใช้เป็นชั่วโมง เหลือไม่กี่นาที" />
        </h2>
        <p className="mt-3 text-base text-white/60 sm:text-lg">
          <Phrases text="ประมาณจากหอพัก 12 ห้อง เทียบจดสมุดเองกับใช้ Kepz" />
        </p>

        <table className="mt-8 w-full text-left sm:mt-10">
          <thead className="max-sm:sr-only">
            <tr className="text-sm text-white/50">
              <th scope="col" className="pb-3 font-medium">งาน</th>
              <th scope="col" className="pb-3 font-medium">จดสมุดเอง</th>
              <th scope="col" className="pb-3 font-medium text-brand">ใช้ Kepz</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr
                key={r.task}
                className="border-t border-white/15 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-4 max-sm:py-3.5"
              >
                <th scope="row" className="py-5 pr-4 text-lg font-semibold max-sm:py-0 max-sm:text-base">
                  {r.task}
                </th>
                <td className="py-5 pr-4 text-white/55 max-sm:col-start-1 max-sm:row-start-2 max-sm:py-0 max-sm:text-sm">
                  <span className="sm:hidden">จดสมุด </span>
                  {r.old}
                </td>
                <td className="py-5 text-lg font-bold text-brand max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 max-sm:py-0 max-sm:text-right max-sm:text-base">
                  {r.kepz}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
