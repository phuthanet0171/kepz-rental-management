import { FileSignature, LayoutGrid, type LucideIcon, Store, Wallet } from "lucide-react";

/** 4 ช่วงของการตั้งค่ากิจการ (ใช้ทั้งหน้าต้อนรับ แถบขั้นตอน และป้ายบอกขั้น) */
export const PHASES: { label: string; icon: LucideIcon; desc: string }[] = [
  { label: "กิจการ", icon: Store, desc: "ชื่อร้าน เบอร์โทร และที่อยู่ที่จะขึ้นบนบิล" },
  { label: "รายการเช่า", icon: LayoutGrid, desc: "มีอะไรให้เช่า กี่ห้อง กี่ชิ้น ราคาเท่าไร" },
  { label: "การเก็บเงิน", icon: Wallet, desc: "รอบบิล เงินประกัน และช่องทางรับเงิน" },
  { label: "สัญญาและเอกสาร", icon: FileSignature, desc: "เงื่อนไขสัญญา การแจ้งเตือน และโลโก้" },
];

