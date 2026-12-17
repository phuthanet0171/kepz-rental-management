import { BedDouble, CarFront, Gem, Shapes, Shirt, SquareParking, Store, Tent, Warehouse, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/categories";

/** ไอคอนของแต่ละหมวดรายการเช่า (ชุดเดียวกับหน้าตั้งค่ากิจการ) */
export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  storage: Warehouse,
  dorm: BedDouble,
  parking: SquareParking,
  market: Store,
  vehicle: CarFront,
  clothing: Shirt,
  jewelry: Gem,
  equipment: Tent,
  other: Shapes,
};
