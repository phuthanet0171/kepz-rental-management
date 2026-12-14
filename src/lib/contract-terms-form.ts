import { isMoney, num, str } from "./form";

type Part = { v: number | null } | { err: string } | { skip: true };

/**
 * ตรวจค่ากำหนดชำระ/ค่าปรับ ใช้ทั้งตั้งค่ากลางและค่าเฉพาะสาขา (allowBlank = เว้นว่างได้)
 * อ่านเฉพาะช่องที่มีในฟอร์ม: ช่องที่ย้ายไปอยู่หน้าอื่น (เช่น วันชำระ/ค่าปรับ ในหน้าการออกบิล) จะไม่ถูกล้างค่า
 */
export function readContractTerms(fd: FormData, allowBlank: boolean) {
  const day = (key: string, label: string): Part => {
    if (!fd.has(key)) return { skip: true };
    const v = num(fd, key);
    if (v === null) return allowBlank ? { v: null } : { err: `กรุณากรอก${label}` };
    if (!Number.isInteger(v) || v < 1 || v > 31) return { err: `${label}ต้องเป็นวันที่ 1–31` };
    return { v };
  };
  const fee = (key: string, label: string): Part => {
    if (!fd.has(key)) return { skip: true };
    const v = num(fd, key);
    if (v === null) return allowBlank ? { v: null } : { err: `กรุณากรอก${label}` };
    if (!isMoney(v)) return { err: `${label}ไม่ถูกต้อง` };
    return { v };
  };
  const parts: Record<string, Part> = {
    rent_due_day: day("rent_due_day", "วันครบกำหนดชำระ"),
    late_fee_per_day: fee("late_fee_per_day", "ค่าปรับชำระล่าช้า"),
    reclaim_day: day("reclaim_day", "วันที่มีสิทธิ์ยึดพื้นที่คืน"),
    overstay_fee_per_day: fee("overstay_fee_per_day", "ค่าปรับหลังหมดสัญญา"),
  };
  const patch: Record<string, string | number | null> = {};
  for (const k of ["lessor_name", "bank_account"]) if (fd.has(k)) patch[k] = str(fd, k);
  for (const [k, p] of Object.entries(parts)) {
    if ("err" in p) return { error: p.err };
    if ("v" in p) patch[k] = p.v;
  }
  return { patch };
}

/**
 * อัตราค่าน้ำ/ค่าไฟ (บาทต่อหน่วย) และขั้นต่ำต่อเดือน · เว้นว่าง = ไม่คิด (ค่ากลาง) หรือใช้ค่ากลาง (สาขา)
 * อ่านเฉพาะช่องที่มีในฟอร์ม
 */
export function readUtilityRates(fd: FormData) {
  const fields: [string, string][] = [
    ["water_rate", "ค่าน้ำต่อหน่วย"],
    ["water_min", "ค่าน้ำขั้นต่ำ"],
    ["electric_rate", "ค่าไฟต่อหน่วย"],
    ["electric_min", "ค่าไฟขั้นต่ำ"],
  ];
  const patch: Record<string, number | null> = {};
  for (const [k, label] of fields) {
    if (!fd.has(k)) continue;
    const v = num(fd, k);
    if (v !== null && (!isMoney(v) || v > 100_000)) return { error: `${label}ไม่ถูกต้อง` };
    patch[k] = v;
  }
  return { patch };
}
