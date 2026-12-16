import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { BranchHome } from "./branch-home";

export const metadata: Metadata = { title: "จัดการสาขา" };

/** หน้าจัดการสาขา (จากหน้ารายชื่อสาขา) · เนื้อหาเดียวกับหน้าแรกเมื่อเลือกสาขาไว้ด้านบน */
export default async function BranchPage({ params }: PageProps<"/branches/[id]">) {
  await requireOwner();
  const { id } = await params;
  return <BranchHome id={id} />;
}
