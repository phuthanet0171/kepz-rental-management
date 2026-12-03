import type { Metadata } from "next";
import { businessOf } from "@/components/print-kit";
import { getCurrentUser } from "@/lib/auth";
import { resolveContractTerms } from "@/lib/contract-template";
import { getSettings } from "@/lib/data";
import { Paper } from "../doc";
import { QuotationDoc } from "./quotation-doc";

export const metadata: Metadata = { title: "ใบเสนอราคา" };

/** ใบเสนอราคา: หัวกระดาษและผู้เสนอจากข้อมูลกิจการ เนื้อหาจากฟอร์มที่เพิ่งกรอก */
export default async function PrintQuotationPage() {
  const [settings, me] = await Promise.all([getSettings(), getCurrentUser()]);
  const terms = resolveContractTerms(settings);
  return (
    <Paper title="ใบเสนอราคา" tone="contract">
      <QuotationDoc business={businessOf(settings)} lessor={terms.lessor_name} userId={me?.id ?? ""} />
    </Paper>
  );
}
