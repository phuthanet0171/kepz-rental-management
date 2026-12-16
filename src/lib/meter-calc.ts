/** ค่าน้ำ/ค่าไฟจากหน่วยที่ใช้ · ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ (หน้าจดมิเตอร์คำนวณให้ดูทันทีที่พิมพ์) */
import { roundMoney } from "./money";

export type MeterKind = "water" | "electric";
export const METER_LABEL: Record<MeterKind, string> = { water: "ค่าน้ำ", electric: "ค่าไฟ" };

export type Rates = { water_rate: number; water_min: number; electric_rate: number; electric_min: number };

export function usesMeter(r: Rates, kind: MeterKind) {
  return kind === "water" ? r.water_rate > 0 || r.water_min > 0 : r.electric_rate > 0 || r.electric_min > 0;
}

export const fmtMeter = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });

/** รายการค่าน้ำ/ค่าไฟจากหน่วยที่ใช้: ตามอัตรา หรือขั้นต่ำ (ถ้าตามอัตราต่ำกว่าขั้นต่ำ) · ใช้ 0 หน่วยและไม่มีขั้นต่ำ = ไม่มีรายการ */
export function utilityItem(kind: MeterKind, usage: number, fromValue: number, toValue: number, rates: Rates) {
  const label = METER_LABEL[kind];
  const rate = kind === "water" ? rates.water_rate : rates.electric_rate;
  const min = kind === "water" ? rates.water_min : rates.electric_min;
  const byRate = roundMoney(usage * rate);
  const meter = `เลขมิเตอร์ ${fmtMeter(fromValue)} → ${fmtMeter(toValue)}`;
  if (byRate >= min && byRate > 0) {
    return {
      amount: byRate,
      item: { item_type: "other" as const, description: `${label} ${fmtMeter(usage)} หน่วย (${meter})`, quantity: usage, unit_price: rate },
    };
  }
  if (min > 0) {
    return {
      amount: min,
      item: { item_type: "other" as const, description: `${label} ขั้นต่ำ (ใช้ ${fmtMeter(usage)} หน่วย · ${meter})`, quantity: 1, unit_price: min },
    };
  }
  return { amount: 0, item: null };
}
