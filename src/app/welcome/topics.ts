import { ChartColumn, HandCoins, LayoutGrid, ReceiptText, type LucideIcon } from "lucide-react";

/** งานแต่ละเรื่อง (หน้าเข้าสู่ระบบใช้เลือกภาพประกอบ) */
export type Screen = "bills" | "paid" | "map" | "night";

/**
 * งานหลัก 4 เรื่องของการปล่อยเช่า เรียงตามที่เกิดจริงในหนึ่งเดือน
 * ใช้ในหน้าเข้าสู่ระบบ/สมัคร (auth-showcase) · หน้าแรกเลิกใช้แล้ว (รอบ 36 เปลี่ยนเป็นส่วน features.tsx)
 */
export const TOPICS: { key: Screen; label: string; icon: LucideIcon }[] = [
  { key: "map", label: "ดูห้องว่าง", icon: LayoutGrid },
  { key: "bills", label: "ออกบิล", icon: ReceiptText },
  { key: "paid", label: "รับเงิน", icon: HandCoins },
  { key: "night", label: "สรุปรายได้", icon: ChartColumn },
];
