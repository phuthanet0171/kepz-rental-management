import { requireOwner } from "@/lib/auth";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getUnitTypes } from "@/lib/data";
import { words } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { NewBranchForm } from "./branch-form";

export const metadata: Metadata = { title: "เพิ่มสาขา" };

export default async function NewBranchPage() {
  await requireOwner();
  const [unitTypes, { mode }] = await Promise.all([getUnitTypes(), getNavContext()]);
  // ร้านให้เช่าของ: เรียก "ชิ้น" และไม่แสดงรายได้ต่อเดือน (ของคิดราคารายวัน/ชั่วโมง)
  const unitWord = words(mode).unitsShort === "ห้อง" ? "ห้อง" : "ชิ้น";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="เพิ่มสาขา" back={{ href: "/branches", label: "สาขา" }} />
      <NewBranchForm unitTypes={unitTypes} unitWord={unitWord} />
    </div>
  );
}
