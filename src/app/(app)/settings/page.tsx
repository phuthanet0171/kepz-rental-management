import clsx from "clsx";
import {
  Bell,
  CalendarRange,
  ChevronRight,
  FileSignature,
  History,
  Landmark,
  ReceiptText,
  Stamp,
  Store,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { parsePayText } from "@/lib/banks";
import { toRatePeriod } from "@/lib/bookings";
import { getSettings, getWatermark } from "@/lib/data";
import { flowsOf, type Flows, type RentalMode } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { createClient } from "@/lib/supabase/server";
import type { Settings } from "@/lib/types";
import type { RentalTypeRow } from "../bookings/rental-types";
import { BillingForm } from "./billing-form";
import { DocumentsForm } from "./documents-form";
import { PaymentAccountForm } from "./payment-form";
import { PlacesSection } from "./places-section";
import { AlertsForm, BusinessForm, ContractSettingsForm } from "./settings-forms";
import type { SceneKey } from "./settings-scene";
import { Panel, SettingsHero, TONE, type Tone } from "./settings-ui";
import { UtilitiesForm } from "./utilities-form";

export const metadata: Metadata = { title: "ตั้งค่า" };

type Ctx = { s: Settings; mode: RentalMode; flows: Flows };
/** ค่าที่ตั้งไว้ตอนนี้ · missing = ยังขาดของที่ต้องมี (ตัวส้ม) */
type Value = { text: string; missing?: boolean };

/** หัวข้อตั้งค่า (?section=key) · value = ค่าที่แสดงทางขวาของแถว ยาวไม่เกินราว 18 ตัวอักษร */
type Section = {
  key: SceneKey;
  label: string;
  icon: LucideIcon;
  tone: Tone;
  /** ใช้เฉพาะกิจการที่มีสัญญารายเดือน */
  monthly?: boolean;
  value: (c: Ctx) => Value;
};

const set = (v: number | null | undefined) => v !== null && v !== undefined;

const GROUPS: { title: string; sections: Section[] }[] = [
  {
    title: "กิจการของคุณ",
    sections: [
      {
        key: "business",
        label: "ข้อมูลกิจการ",
        icon: Store,
        tone: "blue",
        value: ({ s }) => (s.business_name ? { text: s.business_name } : { text: "ยังไม่ใส่ชื่อ", missing: true }),
      },
      // สาขาอยู่ที่เมนู "สาขา" (งานประจำ) · ที่นี่เหลือว่าแต่ละประเภทให้เช่ารายเดือนหรือรายวัน
      {
        key: "places",
        label: "แบบเช่า",
        icon: CalendarRange,
        tone: "blue",
        value: ({ flows: f }) => ({ text: [f.month && "รายเดือน", (f.daily || f.booking) && "รายวัน"].filter(Boolean).join(" · ") }),
      },
    ],
  },
  {
    title: "เก็บเงิน",
    sections: [
      {
        key: "payment",
        label: "บัญชีรับเงิน",
        icon: Landmark,
        tone: "green",
        value: ({ s }) => {
          const text = s.bank_account || s.payment_instructions;
          if (!text) return { text: "ยังไม่ใส่", missing: true };
          const p = parsePayText(text);
          return { text: [p.bank, p.promptpay && "พร้อมเพย์"].filter(Boolean).join(" · ") || "ใส่แล้ว" };
        },
      },
      {
        key: "billing",
        label: "การออกบิล",
        icon: ReceiptText,
        tone: "green",
        monthly: true,
        value: ({ s }) =>
          s.bill_cycle_day === undefined
            ? { text: "ต้องรันไฟล์ 0028", missing: true }
            : { text: s.bill_cycle_day ? `ทุกวันที่ ${s.bill_cycle_day}` : "ตามวันเริ่มเช่า" },
      },
      {
        key: "utilities",
        label: "ค่าน้ำ ค่าไฟ",
        icon: Zap,
        tone: "green",
        monthly: true,
        value: ({ s }) => {
          if (s.bill_cycle_day === undefined) return { text: "ต้องรันไฟล์ 0028", missing: true };
          const on = [set(s.water_rate) && `น้ำ ${Number(s.water_rate)}`, set(s.electric_rate) && `ไฟ ${Number(s.electric_rate)}`];
          return { text: on.filter(Boolean).join(" · ") || "ไม่คิด" };
        },
      },
    ],
  },
  {
    title: "เอกสารและการเตือน",
    sections: [
      {
        key: "contract",
        label: "สัญญาเช่า",
        icon: FileSignature,
        tone: "violet",
        value: ({ s, mode }) => {
          if (!s.lessor_name) return { text: "ยังไม่ใส่ผู้ให้เช่า", missing: true };
          if (mode === "short" || s.deposit_months === undefined) return { text: s.lessor_name };
          return { text: Number(s.deposit_months) > 0 ? `ประกัน ${s.deposit_months} เดือน` : "ไม่เก็บประกัน" };
        },
      },
      {
        key: "documents",
        label: "เลขและโลโก้เอกสาร",
        icon: Stamp,
        tone: "violet",
        value: ({ s }) => ({ text: [s.invoice_prefix, s.receipt_prefix, s.contract_prefix].join(" · ") }),
      },
      {
        key: "alerts",
        label: "การแจ้งเตือน",
        icon: Bell,
        tone: "amber",
        monthly: true,
        value: ({ s }) => ({ text: `ก่อน ${s.due_soon_days} และ ${s.expiring_soon_days} วัน` }),
      },
    ],
  },
];

/**
 * ตั้งค่า (เจ้าของเลือกแบบ 25 ธ.ค. 2569): รายการสั้น ชื่อซ้าย ค่าปัจจุบันขวา
 * จอกว้าง (xl ขึ้นไป) รายการอยู่ซ้าย แก้ทางขวาในหน้าเดียว · จอเล็กกว่านั้นเห็นทีละหน้า
 */
export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireOwner();
  const sp = await searchParams;
  const [nav, s] = await Promise.all([getNavContext(), getSettings()]);
  const { mode } = nav;
  const ctx: Ctx = { s, mode, flows: flowsOf(nav) };
  const groups = GROUPS.map((g) => ({ ...g, sections: g.sections.filter((x) => mode !== "short" || !x.monthly) })).filter(
    (g) => g.sections.length > 0,
  );
  const all = groups.flatMap((g) => g.sections);
  const picked = all.find((x) => x.key === sp.section);
  // ยังไม่ได้เลือกหัวข้อ: จอกว้างเปิดหัวข้อแรกไว้ทางขวา จอเล็กเห็นแค่รายการ
  const current = picked ?? all[0];
  const Title = picked ? "h2" : "h1";

  return (
    <div className="mx-auto max-w-xl xl:grid xl:max-w-none xl:grid-cols-[20rem_minmax(0,1fr)] xl:items-start xl:gap-7">
      <div className={clsx("xl:sticky xl:top-8", picked && "max-xl:hidden")}>
        <Title className="mb-4 text-2xl font-bold tracking-tight">ตั้งค่า</Title>
        <nav aria-label="หัวข้อตั้งค่า" className="space-y-4">
          {groups.map((g) => (
            <section key={g.title}>
              <h3 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">{g.title}</h3>
              <ul className="card divide-y divide-line overflow-hidden">
                {g.sections.map((x) => {
                  const v = x.value(ctx);
                  const on = x === current;
                  return (
                    <li key={x.key}>
                      <Link
                        href={`/settings?section=${x.key}`}
                        aria-current={picked && on ? "page" : undefined}
                        className={clsx(
                          "flex min-h-14 items-center gap-3 px-3 py-2 transition hover:bg-canvas/70 active:bg-canvas",
                          on && "xl:bg-brand-soft xl:hover:bg-brand-soft",
                        )}
                      >
                        <span className={clsx("grid size-9 shrink-0 place-items-center rounded-[10px]", TONE[x.tone])}>
                          <x.icon className="size-[18px]" />
                        </span>
                        <span className="shrink-0 text-[15px] font-medium">{x.label}</span>
                        <span
                          className={clsx(
                            "min-w-0 flex-1 truncate text-right text-[13px]",
                            v.missing ? "font-semibold text-warn" : "text-muted",
                          )}
                        >
                          {v.text}
                        </span>
                        <ChevronRight className="-ml-1.5 size-4 shrink-0 text-muted xl:hidden" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Link href="/account" className="btn btn-outline px-2">
            <UserRound className="size-4" /> บัญชีของฉัน
          </Link>
          <Link href="/settings/audit" className="btn btn-outline px-2">
            <History className="size-4" /> ประวัติการแก้ไข
          </Link>
        </div>
      </div>

      <div className={clsx("min-w-0", !picked && "max-xl:hidden")}>
        <SettingsHero scene={current.key} title={current.label} titleAs={picked ? "h1" : "h2"} />
        <Detail k={current.key} ctx={ctx} />
      </div>
    </div>
  );
}

async function Detail({ k, ctx: { s, mode } }: { k: SceneKey; ctx: Ctx }) {
  const monthly = mode !== "short";
  if ((k === "billing" || k === "utilities") && s.bill_cycle_day === undefined) {
    return (
      <Panel>
        <p className="text-sm">
          ยังตั้งค่าส่วนนี้ไม่ได้ กรุณารันไฟล์ <b>0028_billing_meters_moveout.sql</b> ใน Supabase &gt; SQL Editor ก่อน
        </p>
      </Panel>
    );
  }
  switch (k) {
    case "business":
      return <BusinessForm s={s} bills={monthly} />;
    case "places":
      return <PlacesSection types={await rentalTypes()} daily={mode !== "month"} />;
    case "payment":
      return <PaymentAccountForm s={s} />;
    case "billing":
      return <BillingForm s={s} />;
    case "utilities":
      return <UtilitiesForm s={s} />;
    case "contract":
      return <ContractSettingsForm s={s} monthly={monthly} />;
    case "documents":
      return <DocumentsForm s={s} wm={await getWatermark()} />;
    case "alerts":
      return <AlertsForm s={s} />;
  }
}

async function rentalTypes(): Promise<RentalTypeRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("unit_types").select("code, name, rate_period, default_deposit, late_fee").order("sort_order");
  return ((data ?? []) as RentalTypeRow[]).map((t) => ({
    ...t,
    rate_period: toRatePeriod(t.rate_period),
    default_deposit: Number(t.default_deposit),
    late_fee: Number(t.late_fee),
  }));
}
