import { ChartColumn, HandCoins, LayoutGrid, ReceiptText, type LucideIcon } from "lucide-react";
import type { Screen } from "./app-screens";

/**
 * งานหลัก 4 เรื่องของการปล่อยเช่า เรียงตามที่เกิดจริงในหนึ่งเดือน
 * ใช้ทั้งส่วน "Kepz คืออะไร" และ "ต่างจากแบบเดิมยังไง" (ลำดับ ชื่อ และไอคอนตรงกัน ผู้อ่านจะได้โยงกันได้)
 */
export const TOPICS: { key: Screen; label: string; icon: LucideIcon }[] = [
  { key: "map", label: "ดูห้องว่าง", icon: LayoutGrid },
  { key: "bills", label: "ออกบิล", icon: ReceiptText },
  { key: "paid", label: "รับเงิน", icon: HandCoins },
  { key: "night", label: "สรุปรายได้", icon: ChartColumn },
];
