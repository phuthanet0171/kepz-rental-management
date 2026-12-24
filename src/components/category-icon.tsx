import clsx from "clsx";
import type { ComponentType } from "react";
import { CATEGORIES, type Category, type RentKind } from "@/lib/categories";
import { RentalToon } from "./toons";

type IconProps = { className?: string; strokeWidth?: number | string };

function toonIcon(category: Category): ComponentType<IconProps> {
  return function CategoryToon({ className }: IconProps) {
    return (
      <svg aria-hidden viewBox="-2 -2 68 68" className={clsx("cat-toon", className)}>
        <RentalToon category={category} />
      </svg>
    );
  };
}

/** สัญลักษณ์สีของแต่ละหมวดรายการเช่า (ตัวการ์ตูนชุดเดียวกับถนนหน้าตั้งค่าเสร็จ) ใช้แทนไอคอนได้เลย */
export const CATEGORY_ICON = Object.fromEntries(CATEGORIES.map((c) => [c.key, toonIcon(c.key)])) as Record<Category, ComponentType<IconProps>>;

/** สีพื้นหลังสัญลักษณ์ตามกลุ่ม: สถานที่ = เขียว · สิ่งของ = ชมพู · อื่นๆ = ฟ้า (ตรงกับภาพการ์ดในหน้าผังและของ) */
export const KIND_TINT: Record<RentKind, string> = {
  place: "bg-[#d9f2df]",
  thing: "bg-[#ffe1ea]",
  misc: "bg-[#d3edfb]",
};
