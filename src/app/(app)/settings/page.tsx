import clsx from "clsx";
import {
  ArrowRight,
  Bell,
  Building2,
  FilePen,
  FileText,
  History,
  ReceiptText,
  Settings as SettingsIcon,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { toRatePeriod } from "@/lib/bookings";
import { getSettings, getWatermark } from "@/lib/data";
import type { DocWatermark, Settings } from "@/lib/types";
import { BillingForm } from "./billing-form";
import { AlertsForm, BusinessForm, ContractSettingsForm, DocumentsForm, PaymentAccountForm } from "./settings-forms";
import { RentalTypesButton, type RentalTypeRow } from "../bookings/rental-types";
import type { RentalMode } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import { SettingsHero } from "./settings-ui";
import { WatermarkForm } from "./watermark-form";

export const metadata: Metadata = { title: "ตั้งค่า" };

type Status = { text: string; missing?: boolean };

const SECTIONS: {
  key: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  status: (s: Settings, wm: DocWatermark | null) => Status[];
}[] = [
  {
    key: "business",
    label: "ข้อมูลกิจการ",
    desc: "ชื่อ ที่อยู่ เลขผู้เสียภาษี แสดงบนหัวใบวางบิล ใบเสร็จ และสัญญา",
    icon: Building2,
    status: (s) => [
      { text: s.business_name || "ยังไม่ได้ตั้งชื่อกิจการ", missing: !s.business_name },
      // เลขผู้เสียภาษีไม่บังคับ (ใส่เมื่อจดภาษีมูลค่าเพิ่ม) ไม่นับเป็น "ยังขาด"
      s.tax_id ? { text: `เลขผู้เสียภาษี ${s.tax_id}` } : { text: "ไม่มีเลขผู้เสียภาษี (ไม่บังคับ)" },
    ],
  },
  {
    key: "documents",
    label: "สัญญาเช่าและเอกสาร",
    desc: "เงื่อนไขสัญญา บัญชีรับชำระ แม่แบบสัญญา เลขเอกสาร และลายน้ำบนเอกสาร",
    icon: FileText,
    status: (s, wm) => [
      s.lessor_name ? { text: `ผู้ให้เช่า ${s.lessor_name}` } : { text: "ยังไม่ได้ใส่ชื่อผู้ให้เช่า", missing: true },
      s.bank_account || s.payment_instructions
        ? { text: "มีบัญชีรับชำระแล้ว" }
        : { text: "ยังไม่ได้ใส่บัญชีธนาคารสำหรับรับชำระ", missing: true },
      { text: wm?.image && wm.enabled ? "ลายน้ำ: เปิดอยู่" : "ลายน้ำ: ยังไม่ใช้" },
    ],
  },
  {
    key: "billing",
    label: "การออกบิล",
    desc: "วันตัดรอบ กำหนดชำระ ค่าปรับจ่ายช้า และค่าน้ำค่าไฟ ใช้ตอนออกบิลทุกห้อง",
    icon: ReceiptText,
    status: (s) => {
      if (s.bill_cycle_day === undefined) return [{ text: "ต้องรันไฟล์ 0028 ใน Supabase ก่อน", missing: true }];
      const rate = (r: number | null | undefined) => (r === null || r === undefined ? null : Number(r));
      const w = rate(s.water_rate);
      const e = rate(s.electric_rate);
      return [
        { text: s.bill_cycle_day ? `ตัดรอบบิลทุกวันที่ ${s.bill_cycle_day}` : "ออกบิลทุกเดือน ตรงกับวันที่เริ่มเช่า" },
        {
          text:
            s.payment_due_days !== null && s.payment_due_days !== undefined
              ? `ชำระภายใน ${s.payment_due_days} วันหลังตัดรอบ`
              : `ชำระภายในวันที่ ${s.rent_due_day} ของเดือน`,
        },
        { text: Number(s.late_fee_per_day) > 0 ? `ค่าปรับจ่ายช้า ${Number(s.late_fee_per_day)} บาท/วัน` : "ไม่คิดค่าปรับจ่ายช้า" },
        {
          text:
            w === null && e === null
              ? "ยังไม่ได้ตั้งค่าน้ำค่าไฟ"
              : [w !== null && `ค่าน้ำ ${w} บาท/หน่วย`, e !== null && `ค่าไฟ ${e} บาท/หน่วย`].filter(Boolean).join(" · "),
        },
      ];
    },
  },
  {
    key: "alerts",
    label: "การแจ้งเตือน",
    desc: "แจ้งออกใบวางบิลล่วงหน้า และสัญญาใกล้หมด",
    icon: Bell,
    status: (s) => [{ text: `ออกใบวางบิลล่วงหน้า ${s.due_soon_days} วัน` }, { text: `สัญญาใกล้หมด แจ้งก่อน ${s.expiring_soon_days} วัน` }],
  },
];

/** หัวข้อตามประเภทกิจการ: ร้านเช่ารายวันไม่มีสัญญารายเดือนและการแจ้งเตือนบิล */
function sectionsFor(mode: RentalMode) {
  if (mode !== "short") return SECTIONS;
  return SECTIONS.filter((x) => x.key !== "alerts" && x.key !== "billing").map((x) =>
    x.key === "business"
      ? { ...x, desc: "ชื่อ ที่อยู่ เลขผู้เสียภาษี แสดงบนหัวใบจองและใบเสร็จ" }
      : x.key === "documents"
      ? {
          ...x,
          label: "เอกสารและบัญชีรับเงิน",
          desc: "บัญชีรับเงิน เลขเอกสาร และลายน้ำบนเอกสาร",
          status: (st: Settings, wm: DocWatermark | null) =>
            x.status(st, wm).filter((i) => !i.text.startsWith("ผู้ให้เช่า") && !i.text.includes("ชื่อผู้ให้เช่า")),
        }
      : x,
  );
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireOwner();
  const sp = await searchParams;
  const { mode } = await getNavContext();
  const sections = sectionsFor(mode);
  const section = sections.find((x) => x.key === sp.section);
  const needWm = !section || section.key === "documents";
  const [s, wm] = await Promise.all([getSettings(), needWm ? getWatermark() : Promise.resolve(null)]);

  // หน้าแรก: เมนูให้เลือกหัวข้อ พร้อมสถานะสั้นๆ ว่าตั้งค่าอะไรไว้แล้ว/ยังขาดอะไร
  if (!section) {
    return (
      <div className="mx-auto max-w-5xl">
        <SettingsHero icon={SettingsIcon} title="ตั้งค่า" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sections.map(({ key, label, desc, icon: Icon, status }) => {
            const items = status(s, wm);
            const missing = items.filter((i) => i.missing).length;
            return (
              <Link
                key={key}
                href={`/settings?section=${key}`}
                className="group card flex flex-col overflow-hidden border-2 border-transparent transition hover:-translate-y-0.5 hover:border-ink hover:shadow-lg active:translate-y-0"
              >
                <div className="flex items-center justify-between bg-brand px-4 py-4 sm:px-5">
                  <span className="grid size-12 place-items-center rounded-2xl bg-ink text-brand">
                    <Icon className="size-6" />
                  </span>
                  {missing > 0 && (
                    <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-brand">
                      ยังขาด {missing} รายการ
                    </span>
                  )}
                </div>
                <div className="flex-1 px-4 pt-4 pb-3 sm:px-5">
                  <h2 className="text-lg font-bold">{label}</h2>
                  <p className="mt-1 text-sm text-muted">{desc}</p>
                  <ul className="mt-3 space-y-1.5">
                    {items.map((it) => (
                      <li key={it.text} className="flex items-start gap-2 text-sm">
                        <span className={clsx("mt-1.5 size-2 shrink-0 rounded-full", it.missing ? "bg-warn" : "bg-ok")} />
                        <span className={clsx("min-w-0 break-words", it.missing ? "text-warn" : "text-ink-2")}>{it.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center justify-between border-t border-line px-4 py-3 font-semibold sm:px-5">
                  ตั้งค่า{label}
                  <span className="grid size-8 place-items-center rounded-full bg-ink text-brand transition group-hover:translate-x-1">
                    <ArrowRight className="size-4" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
        <Link
          href="/settings/contract-template"
          className="card mt-4 flex items-center gap-3 px-4 py-3.5 transition hover:border-ink/25 hover:shadow-sm sm:px-5"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-brand">
            <FilePen className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">เนื้อหาสัญญาเช่า</span>
            <span className="block text-xs text-muted">แก้ข้อความสัญญาของแต่ละหมวด เหมือนพิมพ์เอกสาร</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>
        {/* ทุกกิจการเห็น: กิจการรายเดือนจะเริ่มให้เช่ารายวันก็เปิดจากตรงนี้ */}
        <RentalPricesCard daily={mode !== "month"} />
        <Link
          href="/branches"
          className="card mt-4 flex items-center gap-3 px-4 py-3.5 transition hover:border-ink/25 hover:shadow-sm sm:px-5"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-brand">
            <Building2 className="size-5" />
          </span>
          <span className="min-w-0 flex-1 font-semibold">สาขา</span>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>
        <Link
          href="/settings/audit"
          className="card mt-4 flex items-center gap-3 px-4 py-3.5 transition hover:border-ink/25 hover:shadow-sm sm:px-5"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-brand">
            <History className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">ประวัติการแก้ไข</span>
            <span className="block text-xs text-muted">ดูว่าใครเพิ่ม แก้ หรือลบข้อมูลอะไร เมื่อไหร่</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SettingsHero
        icon={section.icon}
        title={section.label}
        description={section.desc}
        back={{ href: "/settings", label: "ตั้งค่า" }}
      />
      <div className="space-y-5">
        {section.key === "business" && <BusinessForm s={s} bare />}
        {section.key === "documents" && (
          <>
            {mode === "short" ? <PaymentAccountForm s={s} /> : <ContractSettingsForm s={s} />}
            <DocumentsForm s={s} />
            <WatermarkForm wm={wm} />
          </>
        )}
        {section.key === "billing" &&
          (s.bill_cycle_day === undefined ? (
            <div className="card border-t-4 border-t-warn p-5 text-sm">
              ยังตั้งค่าการออกบิลไม่ได้ กรุณารันไฟล์ <span className="font-semibold">0028_billing_meters_moveout.sql</span> ใน Supabase &gt;
              SQL Editor ก่อน
            </div>
          ) : (
            <div className="card overflow-hidden border-t-4 border-t-brand p-4 sm:p-5">
              <BillingForm s={s} />
            </div>
          ))}
        {section.key === "alerts" && <AlertsForm s={s} bare />}
      </div>
    </div>
  );
}

/** รายการเช่ารายวัน: วิธีคิดราคา มัดจำต่อชิ้น และค่าปรับคืนช้า (แก้ได้ที่นี่ หรือปุ่มในหน้าการจอง) */
async function RentalPricesCard({ daily }: { daily: boolean }) {
  const supabase = await createClient();
  const { data } = await supabase.from("unit_types").select("code, name, rate_period, default_deposit, late_fee").order("sort_order");
  const types = ((data ?? []) as RentalTypeRow[]).map((t) => ({
    ...t,
    rate_period: toRatePeriod(t.rate_period),
    default_deposit: Number(t.default_deposit),
    late_fee: Number(t.late_fee),
  }));
  if (!types.length) return null;
  const dayCount = types.filter((t) => t.rate_period === "day").length;
  return (
    <div id="rental-period" className="card mt-4 flex scroll-mt-20 flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-brand">
        <Tag className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">รายเดือนหรือรายวัน</span>
        <span className="block text-xs text-muted">
          {dayCount ? `เช่ารายวัน ${dayCount} ประเภท · ที่เหลือรายเดือน` : "ตอนนี้ทุกประเภทเช่ารายเดือน · เปิดให้เช่ารายวันได้ที่นี่"}
        </span>
      </span>
      <div className="flex flex-wrap gap-2">
        <RentalTypesButton variant="period" types={types} triggerClassName="btn btn-outline btn-sm" />
        {daily && <RentalTypesButton variant="fees" types={types} triggerClassName="btn btn-outline btn-sm" />}
      </div>
    </div>
  );
}
