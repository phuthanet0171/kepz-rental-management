import { BedDouble, CarFront, Gem, Shapes, Shirt, SquareParking, Store, Tent, Warehouse, type LucideIcon } from "lucide-react";
import { PetsIcon } from "./pets";
import type { Category } from "@/lib/categories";

/** ไอคอนเส้นปกติ หรือรูปหมาแมว (หมวดอื่นๆ) */
export type CategoryIcon = LucideIcon | typeof PetsIcon;

/** ไอคอนของแต่ละหมวดรายการเช่า (ชุดเดียวกับหน้าตั้งค่ากิจการ) */
export const CATEGORY_ICON: Record<Category, CategoryIcon> = {
  storage: Warehouse,
  dorm: BedDouble,
  parking: SquareParking,
  market: Store,
  vehicle: CarFront,
  clothing: Shirt,
  jewelry: Gem,
  equipment: Tent,
  other: Shapes,
  misc: PetsIcon,
};
