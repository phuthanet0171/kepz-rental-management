import clsx from "clsx";
import {
  Bell,
  Building2,
  ChevronRight,
  FilePen,
  FileSignature,
  FileText,
  Hash,
  History,
  Landmark,
  ReceiptText,
  Tag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui";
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
import { SettingsHero, TONE, type Tone } from "./settings-ui";
import { WatermarkForm } from "./watermark-form";

export const metadata: Metadata = { title: "ตั้งค่า" };

type Status = { text: string; missing?: boolean };
type Ctx = { s: Settings; wm: DocWatermark | null; mode: RentalMode };

/** หัวข้อที่กดเข้าไปแก้ได้ (?section=key) · คำอธิบายเป็นภาษาพูด บอกว่าตั้งแล้วเอาไปใช้ตรงไหน */
type Section = {
  key: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  show?: (c: Ctx) => boolean;
  status?: (c: Ctx) => Status[];
};

const monthly = (c: Ctx) => c.mode !== "short";

const SECTIONS: Record<string, Section> = {
  business: {
    key: "business",
    label: "ข้อมูลกิจการ",
    desc: "ชื่อร้าน ที่อยู่ เบอร์โทร ที่พิมพ์บนหัวบิลและใบเสร็จ",
    icon: Building2,
    status: ({ s }) => [
      { text: s.business_name || "ยังไม่ได้ตั้งชื่อกิจการ", missing: !s.business_name },
      // เลขผู้เสียภาษีไม่บังคับ (ใส่เมื่อจดภาษีมูลค่าเพิ่ม) ไม่นับเป็น "ยังขาด"
      ...(s.tax_id ? [{ text: `เลขผู้เสียภาษี ${s.tax_id}` }] : []),
    ],
  },
  payment: {
    key: "payment",
    label: "บัญชีรับเงิน",
    desc: "เลขบัญชีหรือพร้อมเพย์ ที่ให้ผู้เช่าโอนเข้า (ขึ้นท้ายบิลพร้อม QR)",
    icon: Landmark,
    status: ({ s }) => [
      s.bank_account || s.payment_instructions ? { text: "ใส่บัญชีแล้ว" } : { text: "ยังไม่ได้ใส่บัญชีรับเงิน", missing: true },
    ],
  },
  billing: {
    key: "billing",
    label: "การออกบิล",
    desc: "ออกบิลวันไหน ให้จ่ายภายในกี่วัน ค่าปรับจ่ายช้า และค่าน้ำค่าไฟ",
    icon: ReceiptText,
    show: monthly,
    status: ({ s }) => {
      if (s.bill_cycle_day === undefined) return [{ text: "ต้องรันไฟล์ 0028 ใน Supabase ก่อน", missing: true }];
      const rate = (r: number | null | undefined) => (r === null || r === undefined ? null : Number(r));
      const w = rate(s.water_rate);
      const e = rate(s.electric_rate);
      return [
        { text: s.bill_cycle_day ? `ออกบิลทุกวันที่ ${s.bill_cycle_day}` : "ออกบิลทุกเดือน ตรงกับวันที่เริ่มเช่า" },
        {
          text:
            s.payment_due_days !== null && s.payment_due_days !== undefined
              ? `จ่ายภายใน ${s.payment_due_days} วัน`
              : `จ่ายภายในวันที่ ${s.rent_due_day}`,
        },
        { text: Number(s.late_fee_per_day) > 0 ? `จ่ายช้าปรับ ${Number(s.late_fee_per_day)} บาท/วัน` : "ไม่คิดค่าปรับจ่ายช้า" },
        { text: w === null && e === null ? "ยังไม่คิดค่าน้ำค่าไฟ" : "คิดค่าน้ำค่าไฟแล้ว" },
      ];
    },
  },
  contract: {
    key: "contract",
    label: "ข้อตกลงในสัญญา",
    desc: "ชื่อผู้ให้เช่า เก็บเงินประกันกี่เดือน และค่าปรับเมื่อไม่ย้ายออก",
    icon: FileSignature,
    show: monthly,
    status: ({ s }) => [
      s.lessor_name ? { text: `ผู้ให้เช่า ${s.lessor_name}` } : { text: "ยังไม่ได้ใส่ชื่อผู้ให้เช่า", missing: true },
      ...(s.deposit_months !== undefined
        ? [{ text: Number(s.deposit_months) > 0 ? `เงินประกัน ${s.deposit_months} เดือน` : "ไม่เก็บเงินประกัน" }]
        : []),
    ],
  },
  documents: {
    key: "documents",
    label: "เลขเอกสารและลายน้ำ",
    desc: "ตัวอักษรหน้าเลขบิล ใบเสร็จ สัญญา (เช่น INV2569-0001) และโลโก้จางๆ บนเอกสาร",
    icon: Hash,
    status: ({ wm }) => [{ text: wm?.image && wm.enabled ? "ใส่ลายน้ำแล้ว" : "ยังไม่ใส่ลายน้ำ (ไม่บังคับ)" }],
  },
  alerts: {
    key: "alerts",
    label: "การแจ้งเตือน",
    desc: "ให้เตือนก่อนถึงเวลาออกบิล และก่อนสัญญาหมด ล่วงหน้ากี่วัน",
    icon: Bell,
    show: monthly,
    status: ({ s }) => [{ text: `เตือนออกบิลก่อน ${s.due_soon_days} วัน` }, { text: `เตือนสัญญาหมดก่อน ${s.expiring_soon_days} วัน` }],
  },
};

/** แถวในกลุ่ม: หัวข้อในหน้านี้ (section) หรือลิงก์ไปหน้าอื่น (link) หรือแถวพิเศษ (node) */
type Row = { section: string } | { href: string; label: string; desc: string; icon: LucideIcon } | { node: ReactNode };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireOwner();
  const sp = await searchParams;
  const { mode } = await getNavContext();
  const [s, wm] = await Promise.all([getSettings(), getWatermark()]);
  const ctx: Ctx = { s, wm, mode };
  const visible = (k: string) => SECTIONS[k].show?.(ctx) ?? true;
  const section = typeof sp.section === "string" && SECTIONS[sp.section] && visible(sp.section) ? SECTIONS[sp.section] : null;

  // 4 กลุ่ม: กิจการและสาขา · การเก็บเงิน · สัญญาและเอกสาร · การแจ้งเตือน
  const allGroups: { key: string; title: string; desc: string; icon: LucideIcon; tone: Tone; rows: Row[] }[] = [
    {
      key: "biz",
      title: "กิจการและสาขา",
      desc: "ร้านของคุณคือใคร มีกี่สาขา ให้เช่าแบบไหน",
      icon: Building2,
      tone: "blue",
      rows: [
        { section: "business" },
        { href: "/branches", label: "สาขา", desc: "เพิ่มสาขา แก้ชื่อ หรือปิดสาขาที่เลิกใช้", icon: Building2 },
        { node: <RentalPricesRow key="period" daily={mode !== "month"} /> },
        { href: "/settings/audit", label: "ประวัติการแก้ไข", desc: "ดูว่าใครเพิ่ม แก้ หรือลบอะไร เมื่อไหร่", icon: History },
      ],
    },
    {
      key: "money",
      title: "การเก็บเงิน",
      desc: "ผู้เช่าจ่ายเข้าบัญชีไหน และบิลออกเมื่อไหร่",
      icon: Wallet,
      tone: "green",
      rows: [{ section: "payment" }, { section: "billing" }],
    },
    {
      key: "docs",
      title: "สัญญาและเอกสาร",
      desc: "ข้อความในสัญญา และหน้าตาเอกสารที่ส่งให้ผู้เช่า",
      icon: FileText,
      tone: "violet",
      rows: [
        { section: "contract" },
        {
          href: "/settings/contract-template",
          label: "เนื้อหาสัญญา",
          desc: "แก้ข้อความในสัญญาแต่ละหมวด เหมือนพิมพ์เอกสาร",
          icon: FilePen,
        },
        { section: "documents" },
      ],
    },
    {
      key: "alerts",
      title: "การแจ้งเตือน",
      desc: "ให้ Kepz เตือนอะไร ล่วงหน้ากี่วัน (ดูที่รูปกระดิ่ง)",
      icon: Bell,
      tone: "amber",
      rows: [{ section: "alerts" }],
    },
  ];
  const groups = allGroups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => !("section" in r) || visible(r.section)) }))
    .filter((g) => g.rows.length > 0);

  // หน้าแรก: 4 กลุ่ม แต่ละกลุ่มเป็นรายการให้กดเข้าไปแก้ พร้อมบอกว่าตั้งอะไรไว้แล้ว/ยังขาดอะไร
  if (!section) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title="ตั้งค่า" subtitle="ตั้งครั้งเดียว ใช้กับทุกสาขา · กดหัวข้อที่ต้องการแก้" />
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`g-${g.key}`}>
              <div className="mb-2.5 flex items-center gap-3 px-1">
                <span className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", TONE[g.tone].tile)}>
                  <g.icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 id={`g-${g.key}`} className="font-bold">
                    {g.title}
                  </h2>
                  <p className="text-xs text-muted sm:text-sm">{g.desc}</p>
                </div>
              </div>
              <ul className={clsx("card divide-y divide-line overflow-hidden border-l-4", TONE[g.tone].edge)}>
                {g.rows.map((r, i) =>
                  "node" in r ? (
                    <li key={i}>{r.node}</li>
                  ) : "section" in r ? (
                    <li key={r.section}>
                      <SettingRow
                        href={`/settings?section=${r.section}`}
                        icon={SECTIONS[r.section].icon}
                        label={SECTIONS[r.section].label}
                        desc={SECTIONS[r.section].desc}
                        status={SECTIONS[r.section].status?.(ctx)}
                      />
                    </li>
                  ) : (
                    <li key={r.href}>
                      <SettingRow href={r.href} icon={r.icon} label={r.label} desc={r.desc} />
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const group = groups.find((g) => g.rows.some((r) => "section" in r && r.section === section.key));
  return (
    <div className="mx-auto max-w-3xl">
      <SettingsHero
        icon={section.icon}
        title={section.label}
        description={section.desc}
        tone={group?.tone}
        group={group?.title}
        back={{ href: "/settings", label: "ตั้งค่า" }}
      />
      <div className="space-y-5">
        {section.key === "business" && <BusinessForm s={s} bare />}
        {section.key === "payment" && <PaymentAccountForm s={s} bare />}
        {section.key === "contract" && <ContractSettingsForm s={s} bare />}
        {section.key === "documents" && (
          <>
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
            <div className="card overflow-hidden p-4 sm:p-5">
              <BillingForm s={s} />
            </div>
          ))}
        {section.key === "alerts" && <AlertsForm s={s} bare />}
      </div>
    </div>
  );
}

/** แถวหนึ่งในกลุ่มตั้งค่า: ไอคอน · ชื่อ · คำอธิบายภาษาพูด · สถานะสั้นๆ (เขียว = ตั้งแล้ว, ส้ม = ยังขาด) */
function SettingRow({
  href,
  icon: Icon,
  label,
  desc,
  status,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  desc: string;
  status?: Status[];
}) {
  const missing = status?.filter((x) => x.missing).length ?? 0;
  return (
    <Link href={href} className="group flex items-start gap-3 px-4 py-3.5 transition hover:bg-canvas/70 active:bg-canvas sm:px-5">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-ink-2">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{label}</span>
          {missing > 0 && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">ยังขาด {missing}</span>}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted sm:text-[13px]">{desc}</span>
        {status && status.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {status.map((it) => (
              <span
                key={it.text}
                className={clsx(
                  "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                  it.missing ? "bg-warn-soft text-warn" : "bg-ok-soft/70 text-ok",
                )}
              >
                {it.text}
              </span>
            ))}
          </span>
        )}
      </span>
      <ChevronRight className="mt-2 size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
    </Link>
  );
}

/** เช่ารายเดือนหรือรายวัน ของแต่ละประเภท + มัดจำ/ค่าปรับคืนช้า (แก้ได้ที่นี่ หรือปุ่มในหน้าการจอง) */
async function RentalPricesRow({ daily }: { daily: boolean }) {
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
    <div id="rental-period" className="flex scroll-mt-20 flex-wrap items-start gap-3 px-4 py-3.5 sm:px-5">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-ink-2">
        <Tag className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1 basis-48">
        <span className="block font-semibold">เช่ารายเดือนหรือรายวัน</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted sm:text-[13px]">
          {dayCount ? `ให้เช่ารายวัน ${dayCount} แบบ · ที่เหลือรายเดือน` : "ตอนนี้ทุกแบบให้เช่ารายเดือน · เปลี่ยนเป็นรายวันได้ที่นี่"}
        </span>
      </span>
      <div className="flex w-full flex-wrap gap-2 pl-12 sm:w-auto sm:pl-0">
        <RentalTypesButton variant="period" types={types} triggerClassName="btn btn-outline btn-sm" />
        {daily && <RentalTypesButton variant="fees" types={types} triggerClassName="btn btn-outline btn-sm" />}
      </div>
    </div>
  );
}
