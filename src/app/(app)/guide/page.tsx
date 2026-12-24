import { ArrowRight, Bell, CalendarDays, FileSignature, Plus, Store, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { NAV_ICON } from "@/components/shell/nav-icons";
import { buildNav, flowsOf, NAV_GROUP_LABEL, wordsOf, type Flows, type NavItem, type RentalMode } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";

export const metadata: Metadata = { title: "วิธีใช้งาน" };

type Step = { title: string; desc: string; href?: string; cta?: string };

/** ขั้นตอนของเช่ารายเดือน: ตั้งแต่ผู้เช่าเข้าจนย้ายออก */
function monthSteps(mode: RentalMode): Step[] {
  const where = mode === "both" ? "การเช่า › รายเดือน" : "สัญญาเช่า";
  return [
    { title: "เพิ่มผู้เช่า", desc: "ชื่อ เบอร์โทร เลขบัตรประชาชน และรูปบัตร (ใช้ซ้ำได้ทุกสัญญา) · เช่ารถแนบใบขับขี่ด้วย", href: "/tenants/new", cta: "เพิ่มผู้เช่า" },
    {
      title: "ทำสัญญาเช่า",
      desc: `เลือกห้อง/ของ ค่าเช่า เงินประกัน และวันเริ่ม · พิมพ์สัญญาให้เซ็นได้เลย (เมนู ${where})`,
      href: "/contracts/new",
      cta: "ทำสัญญา",
    },
    {
      title: "ทุกรอบบิล: จดมิเตอร์ แล้วออกใบวางบิล",
      desc: "ระบบรวมค่าเช่า ค่าน้ำไฟ และค่าใช้จ่ายอื่นให้ · ส่งให้ผู้เช่าทาง LINE หรือพิมพ์ (เมนู การเงิน › ใบวางบิล)",
      href: "/invoices?tab=due",
      cta: "ดูบิลที่ถึงรอบ",
    },
    {
      title: "รับเงิน",
      desc: "บันทึกเงินที่ได้รับ ระบบออกใบเสร็จให้ · บิลที่เลยกำหนดขึ้นในกระดิ่งพร้อมปุ่มโทร/ส่งเตือน",
      href: "/invoices?tab=unpaid",
      cta: "ดูบิลค้างชำระ",
    },
    {
      title: "ใกล้หมดสัญญา: ต่อสัญญา หรือ ย้ายออก",
      desc: "ย้ายออกจะคิดค่าเช่าค้าง หักค่าเสียหาย แล้วคืนเงินประกันในขั้นเดียว",
      href: "/contracts?tab=expiring",
      cta: "ดูสัญญาใกล้หมด",
    },
  ];
}

/** สถานที่รายวัน (แผงตลาด): เลือกแผง → ชื่อคนเช่า → รับเงิน → ใบเสร็จ */
function dailySteps(): Step[] {
  return [
    {
      title: "เลือกแผง/ที่ ที่ว่างวันนี้",
      desc: "หน้าเก็บค่าที่รายวันแสดงทุกแผงของสาขา · สีเขียว = เก็บแล้ว",
      href: "/daily",
      cta: "เก็บค่าเช่า",
    },
    {
      title: "ใส่ชื่อคนเช่า แล้วรับเงิน",
      desc: "ราคาใส่ให้แล้วตามแผง · เลือกเงินสด/โอน ระบบออกใบเสร็จให้ทันที ส่งทาง LINE หรือพิมพ์ได้",
    },
    {
      title: "ดูยอดรวม",
      desc: "ยอดรายวันรวมในรายรับของสาขาและรายงาน · ย้อนดูวันก่อนๆ ได้จากปุ่มเลื่อนวัน",
      href: "/payments",
      cta: "ดูรับเงิน",
    },
  ];
}

/** ขั้นตอนของสิ่งของที่เช่า: จอง → ส่งของ → รับคืน */
function daySteps(owner: boolean): Step[] {
  return [
    ...(owner
      ? [
          {
            title: "ตั้งของที่เช่ารายวัน",
            desc: "เลือกว่าประเภทไหนเช่ารายวัน แล้วใส่มัดจำและค่าปรับคืนช้า (ตั้งค่า › สาขาและแบบเช่า) · ราคาต่อวันแก้ในหน้าสาขา",
            href: "/settings?section=places#rental-period",
            cta: "ไปตั้งค่า",
          },
        ]
      : []),
    {
      title: "จอง",
      desc: "เลือกของ วันเวลารับ-คืน และผู้เช่า · รับเงินจองหรือมัดจำได้เลย ของชิ้นนั้นจะไม่ว่างในช่วงนั้น",
      href: "/bookings/new",
      cta: "จองใหม่",
    },
    {
      title: "ส่งของ",
      desc: "ถึงวันรับ กด “ส่งของ” ถ่ายรูปสภาพ และรับเงินส่วนที่เหลือ",
      href: "/bookings",
      cta: "งานวันนี้",
    },
    {
      title: "รับคืน",
      desc: "เช็กสภาพเทียบกับตอนส่ง คิดค่าปรับคืนช้า/ค่าเสียหาย แล้วคืนมัดจำ · คืนช้าจะขึ้นสีแดงและเข้ากระดิ่ง",
      href: "/bookings",
      cta: "งานวันนี้",
    },
  ];
}

/** สิ่งที่แต่ละเมนูไว้ทำ (อธิบายเมนูจริงที่ผู้ใช้คนนี้เห็น) */
const MENU_DESC: Record<string, (mode: RentalMode, flows: Flows) => string> = {
  "/": () => "งานวันนี้ ยอดเงินเดือนนี้ และห้อง/ของที่ว่าง ดูได้ในหน้าเดียว",
  "/contracts": (mode, flows) => {
    const place = flows.month && flows.daily;
    const month = "สัญญาที่ยังเช่าอยู่ ใกล้หมด และสิ้นสุดแล้ว";
    // ชื่อแท็บต้องตรงกับที่เห็นจริงในหน้าการเช่า (RentalSwitch)
    if (mode === "month") return place ? `แท็บ “สัญญารายเดือน” = ${month} · แท็บ “เก็บค่าที่รายวัน” = เก็บเงินแล้วออกใบเสร็จ` : month;
    return place
      ? "แท็บ “รายเดือน” = สัญญา · “ค่าที่รายวัน” = เก็บเงินรายวัน · “สิ่งของ” = จอง ส่งของ รับคืน"
      : `แท็บ “สถานที่” = ${flows.month ? "สัญญารายเดือน" : "เก็บค่าที่รายวัน"} · แท็บ “สิ่งของ” = จอง ส่งของ รับคืน`;
  },
  "/bookings": () => "เช่าสิ่งของ: จอง ส่งของ รับคืน และปฏิทินว่างของแต่ละชิ้น",
  "/daily": () => "เก็บค่าเช่าสถานที่รายวัน (แผงตลาด ฯลฯ) ออกใบเสร็จทันที",
  "/payments": () => "เงินที่รับเข้าทั้งหมด แยกตามวิธีรับเงิน รวมค่าเช่ารายวัน",
  "/invoices": () => "ใบวางบิล ใบเสร็จ และรายจ่าย · ใครค้างเท่าไร รับเงินตรงนี้",
  "/tenants": () => "รายชื่อผู้เช่า ใครเช่าอะไรอยู่ ใครค้างชำระ",
  "/units": () => "ห้อง/ของทั้งหมด ผังห้อง ราคา และสถานะว่าง/ไม่ว่าง",
  "/branches": () => "แต่ละสาขา: ห้อง ราคา รายจ่าย และยอดของสาขานั้น",
  "/expenses": () => "เงินที่จ่ายออก เช่น ค่าซ่อม ค่าน้ำไฟส่วนกลาง เงินเดือน",
  "/reports": () => "รายรับ รายจ่าย ยอดค้าง ดูตามช่วงเวลาและสาขา พิมพ์ได้",
  "/staff": () => "ข้อมูลพนักงาน ตำแหน่ง และค่าจ้าง",
  "/settings": () => "ข้อมูลกิจการ สาขา บัญชีรับเงิน รอบบิล ค่าน้ำค่าไฟ สัญญา โลโก้ และการแจ้งเตือน",
};

export default async function GuidePage() {
  const ctx = await getNavContext();
  const { mode } = ctx;
  const owner = ctx.role === "owner";
  const nav = buildNav(ctx);
  const flows = flowsOf(ctx);
  const count = [flows.month, flows.daily, flows.booking].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="วิธีใช้งาน"
        subtitle={
          count > 1
            ? `กิจการของคุณมี ${count} แบบการเช่า · แต่ละแบบทำตามขั้นจากบนลงล่าง`
            : flows.booking
              ? "เช่าสิ่งของ: จอง → ส่งของ → รับคืน · ทำตามขั้นจากบนลงล่าง"
              : flows.daily
                ? "สถานที่รายวัน: เลือกแผง → ชื่อคนเช่า → รับเงิน → ใบเสร็จ"
                : "เช่ารายเดือน: ทำสัญญา → ออกบิลทุกรอบ → รับเงิน · ทำตามขั้นจากบนลงล่าง"
        }
      />

      <div className="space-y-4">
        {flows.month && (
          <Flow
            icon={FileSignature}
            title="สถานที่ · เช่ารายเดือน"
            desc={`${wordsOf(ctx).units}ที่ให้เช่าเป็นเดือน มีสัญญา และบิลทุกรอบ`}
            steps={monthSteps(mode)}
          />
        )}
        {flows.daily && (
          <Flow
            icon={Store}
            title="สถานที่ · เช่ารายวัน"
            desc="แผงตลาด ที่จอดรายวัน ฯลฯ ไม่มีสัญญา ไม่มีส่งของ/รับคืน เก็บเงินแล้วออกใบเสร็จจบในครั้งเดียว"
            steps={dailySteps()}
          />
        )}
        {flows.booking && (
          <Flow
            icon={CalendarDays}
            title="สิ่งของ · เช่ารายวัน"
            desc="รถ ชุด เครื่องประดับ อุปกรณ์ ให้เช่าเป็นวัน มีจอง ส่งของ รับคืน (พิมพ์ใบสัญญาให้เซ็นได้จากหน้าการจอง)"
            steps={daySteps(owner)}
          />
        )}

        <Card>
          <CardHeader title="เมนูแต่ละอันไว้ทำอะไร" description="งานของสาขา = ใช้ทุกวัน (เฉพาะสาขาที่เลือกด้านบน) · ทั้งกิจการ = ภาพรวม รายงาน และตั้งค่า" />
          <div className="grid gap-x-6 px-4 pb-4 sm:grid-cols-2 sm:px-5">
            <MenuGroup title={NAV_GROUP_LABEL.work} items={nav.work} mode={mode} flows={flows} />
            {nav.manage.length > 0 && <MenuGroup title={NAV_GROUP_LABEL.manage} items={nav.manage} mode={mode} flows={flows} />}
          </div>
        </Card>

        <Card className="px-4 py-4 sm:px-5">
          <h2 className="mb-2 font-semibold">ทางลัด</h2>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2">
              <Plus className="mt-0.5 size-4 shrink-0" />
              <span>
                <b>ทำรายการใหม่</b> — ปุ่มเหลืองบนสุดของเมนูซ้าย (มือถือ: ปุ่ม + มุมขวาล่าง) ทำสัญญา จอง ออกบิล รับเงิน ได้จากทุกหน้า
              </span>
            </li>
            <li className="flex gap-2">
              <Bell className="mt-0.5 size-4 shrink-0" />
              <span>
                <b>กระดิ่ง</b> — งานที่ต้องทำวันนี้: ค้างชำระ คืนช้า ถึงวันวางบิล สัญญาใกล้หมด กดโทรหรือรับเงินได้ในแถวเลย
              </span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Flow({ icon: Icon, title, desc, steps }: { icon: LucideIcon; title: string; desc: string; steps: Step[] }) {
  return (
    <Card>
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-muted">{desc}</p>
        </div>
      </div>
      <ol className="px-4 pt-3 pb-2 sm:px-5">
        {steps.map((s, i) => (
          <li key={s.title} className="relative flex gap-3 pb-4 last:pb-2">
            {/* เส้นเชื่อมขั้น */}
            {i < steps.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[0.9rem] w-px bg-line" />}
            <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-white">{i + 1}</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="font-semibold">{s.title}</div>
              <p className="text-sm text-muted">{s.desc}</p>
              {s.href && (
                <Link
                  href={s.href}
                  className="mt-2 inline-flex min-h-10 items-center gap-1 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition hover:border-ink/30"
                >
                  {s.cta} <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function MenuGroup({ title, items, mode, flows }: { title: string; items: NavItem[]; mode: RentalMode; flows: Flows }) {
  return (
    <section className="mt-2">
      <h3 className="mb-1 text-xs font-semibold text-muted">{title}</h3>
      <ul className="divide-y divide-line">
        {items.map(({ href, label, icon }) => {
          const Icon = NAV_ICON[icon];
          return (
            <li key={href}>
              <Link href={href} className="flex gap-3 py-2.5 hover:opacity-80">
                <Icon className="mt-0.5 size-[18px] shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs text-muted">{MENU_DESC[href]?.(mode, flows)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
