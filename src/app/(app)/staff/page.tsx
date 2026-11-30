import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { StaffApp } from "./staff-app";

export const metadata: Metadata = { title: "พนักงาน" };

/** ข้อมูลพนักงาน: มีรูปบัตรประชาชน ที่อยู่ เงินเดือน จึงเปิดได้เฉพาะเจ้าของ */
export default async function StaffPage() {
  await requireOwner();
  return <StaffApp />;
}
