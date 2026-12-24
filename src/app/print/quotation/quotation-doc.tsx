"use client";

import { spanText } from "@/lib/date-span";

import { useEffect, useState, type ReactNode } from "react";
import { ItemsTable, TotalsBox } from "@/components/bill-parts";
import { BrandHeader, DocFooter, SectionLabel, SignatureBoxes, type DocBusiness } from "@/components/print-kit";
import { addMonths, money, thDateLong } from "@/lib/format";
import { QUOTE_KEY, quoteKey, type Quotation } from "@/lib/quotation";
import type { InvoiceItem } from "@/lib/types";

/** เนื้อหาใบเสนอราคา (อ่านจากฟอร์มที่เพิ่งกรอกในเครื่องนี้) */
export function QuotationDoc({ business, lessor, userId }: { business: DocBusiness; lessor: string | null; userId: string }) {
  const [q, setQ] = useState<Quotation | null | undefined>(undefined);
  useEffect(() => {
    let v: Quotation | null = null;
    try {
      v = JSON.parse(localStorage.getItem(quoteKey(userId)) ?? "null");
      localStorage.removeItem(QUOTE_KEY); // ที่เก็บแบบเก่า (ไม่แยกบัญชี)
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านที่เก็บในเครื่องได้หลัง mount เท่านั้น
    setQ(v);
  }, [userId]);

  if (q === undefined) return <div className="h-96" />;
  if (!q) return <p className="py-20 text-center text-muted">ไม่พบข้อมูลใบเสนอราคา กลับไปกรอกที่หน้าใบเสนอราคาอีกครั้ง</p>;

  const end = q.endDate ?? addMonths(q.startDate, q.months);
  const span = (q.endDate && spanText(q.startDate, q.endDate)) || `${q.months} เดือน`;
  // ใช้ตารางเอกสารชุดเดียวกับใบวางบิล: ยอดที่ต้องชำระวันทำสัญญา = ค่าเช่าเดือนแรก + เงินประกัน
  const items = [
    { id: "rent", description: `ค่าเช่า ${q.unitLabel} เดือนแรก`, quantity: 1, unit_price: q.monthlyRent, amount: q.monthlyRent, item_type: "rent" },
    ...(q.deposit > 0
      ? [{ id: "dep", description: "เงินประกัน (ได้คืนเมื่อสิ้นสุดสัญญา)", quantity: 1, unit_price: q.deposit, amount: q.deposit, item_type: "deposit" }]
      : []),
  ] as unknown as InvoiceItem[];
  const firstPay = q.monthlyRent + q.deposit;

  return (
    <>
      <BrandHeader
        business={business}
        badge="QUOTATION"
        title="ใบเสนอราคา"
        meta={[
          { label: "เลขที่", value: q.no },
          { label: "วันที่", value: thDateLong(q.issueDate) },
          { label: "ยืนราคาถึง", value: thDateLong(q.validUntil) },
        ]}
      />
      {/* ผู้เช่า | สิ่งที่เสนอ วางคู่กันแบบเดียวกับใบวางบิล */}
      <div className="mt-7 grid grid-cols-2 gap-10 text-[14.5px] leading-relaxed">
        <div>
          <SectionLabel>เสนอราคาให้</SectionLabel>
          <div className="text-[17px] font-bold">{q.customerName}</div>
          {q.customerPhone && <div>โทร {q.customerPhone}</div>}
        </div>
        <div>
          <SectionLabel>รายละเอียดการเช่า</SectionLabel>
          <Row label="ห้อง / ช่อง">
            <span className="text-[17px] font-bold">{q.unitLabel}</span>
          </Row>
          <Row label="สาขา">{q.branchName}</Row>
          <Row label="ระยะสัญญา">{span}</Row>
        </div>
      </div>
      <ItemsTable items={items} title="รายการที่ต้องชำระวันทำสัญญา" detailed={false} />
      <div className="mt-6 flex items-start justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1 text-[14.5px]">
          <SectionLabel>เงื่อนไข</SectionLabel>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              ค่าเช่าเดือนละ <b>{money(q.monthlyRent)}</b> บาท ระยะสัญญา {span}
            </li>
            <li>
              เริ่มเช่า {thDateLong(q.startDate)} {q.endDate ? "ถึง" : "ถึงประมาณ"} {thDateLong(end)}
            </li>
            <li>ราคานี้ยืนถึง {thDateLong(q.validUntil)}</li>
            {q.note && <li className="whitespace-pre-line">{q.note}</li>}
          </ul>
        </div>
        <TotalsBox rows={[]} totalLabel="ชำระวันทำสัญญา" total={firstPay} />
      </div>
      <SignatureBoxes
        items={[
          { role: "ผู้รับใบเสนอราคา", name: q.customerName },
          { role: "ผู้เสนอราคา", name: lessor },
        ]}
      />
      <DocFooter business={business} right={`ใบเสนอราคาเลขที่ ${q.no}`} />
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <span className="min-w-0 font-medium">{children}</span>
    </div>
  );
}
