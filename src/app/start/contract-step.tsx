"use client";

import clsx from "clsx";
import {
  Eye,
  PencilLine,
  RotateCcw,
  BellRing,
  Check,
  FileText,
  ImagePlus,
  Loader2,
  Move,
  PenLine,
  Scale,
  Stamp,
  Trash2,
} from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { prepareImage } from "@/app/(app)/settings/watermark-form";
import { ClauseEditor } from "@/components/clause-editor";
import { ContractDocument } from "@/components/contract-document";
import { toast } from "@/components/ui/toast";
import { toneStyle } from "@/components/print-kit";
import { type Category, categoryInfo, sortCategories } from "@/lib/categories";
import {
  type ClauseDoc,
  defaultDoc,
  isDefaultDoc,
  parseDoc,
  serializeDoc,
  withLibrary,
} from "@/lib/contract-clauses";
import {
  buildBookingFields,
  buildContractFields,
  contractText,
  FIELD_GROUPS,
  parseTemplate,
  SHORT_FIELD_GROUPS,
  templateKey,
  type TemplatePeriod,
} from "@/lib/contract-template";
import { addDays, addMonths, thDateLong, todayTH } from "@/lib/format";
import { contractDueDay } from "@/lib/due-date";
import {
  branchNames,
  type Draft,
  draftFlows,
  draftMode,
  groupFlow,
  type LogoDraft,
  money,
  sampleCode,
  totalCount,
  unitWord,
} from "@/lib/onboarding";
import { bankLine } from "@/lib/banks";
import { SampleDocs } from "./preview";
import { Chips, Field, Head } from "./steps";

type Update = (fn: (d: Draft) => Draft) => void;
type HeadRef = RefObject<HTMLHeadingElement | null>;

/** สัญญาที่ระบบจะเตรียมให้: 1 ฉบับต่อหมวด และต่อชนิดการเช่า (รายเดือน / รายวัน) */
export function contractsFor(d: Draft) {
  const out: { category: Category; period: TemplatePeriod; name: string }[] =
    [];
  for (const category of sortCategories(d.groups.map((g) => g.category))) {
    const inCat = d.groups.filter((g) => g.category === category);
    const month = inCat.find((g) => g.period === "month");
    // สถานที่รายวัน (แผงตลาด) ไม่มีสัญญา: เก็บค่าเช่ารายวัน ได้ใบเสร็จ
    const short = inCat.find((g) => groupFlow(g) === "booking");
    if (month)
      out.push({
        category,
        period: "month",
        name: month.name || categoryInfo(category).thing,
      });
    if (short)
      out.push({
        category,
        period: "short",
        name: short.name || categoryInfo(category).thing,
      });
  }
  return out;
}

const contractTitle = (
  c: { category: Category; period: TemplatePeriod },
  many: boolean,
) =>
  `สัญญาเช่า${categoryInfo(c.category).thing}${many ? (c.period === "short" ? " (รายวัน)" : " (รายเดือน)") : ""}`;

/** ค่าที่ผู้ใช้เลือก ไฮไลต์ในประโยคตัวอย่าง */
const Val = ({ children }: { children: ReactNode }) => (
  <mark className="rounded bg-brand px-1 font-semibold text-ink">
    {children}
  </mark>
);

/** ประโยคที่จะไปอยู่ในสัญญา/การแจ้งเตือน ตามค่าที่เลือก */
function clauses(c: Draft["contract"]) {
  return {
    late:
      c.lateFee > 0 ? (
        <>
          ชำระค่าเช่าเกินกำหนด ผู้เช่ายินยอมเสียค่าปรับวันละ{" "}
          <Val>{money(c.lateFee)} บาท</Val>
        </>
      ) : (
        <>
          ชำระค่าเช่าเกินกำหนด <Val>ไม่มีค่าปรับ</Val>
        </>
      ),
    reclaim: (
      <>
        หากค้างชำระเกิน<Val>วันที่ {c.reclaimDay}</Val> ของเดือน
        ผู้ให้เช่ามีสิทธิ์ให้ผู้อื่นเช่าแทน
      </>
    ),
    overstay:
      c.overstayFee > 0 ? (
        <>
          หมดสัญญาแล้วยังไม่ย้ายออก/ไม่คืน ปรับวันละ{" "}
          <Val>{money(c.overstayFee)} บาท</Val>
        </>
      ) : (
        <>
          หมดสัญญาแล้วยังไม่ย้ายออก <Val>ไม่มีค่าปรับ</Val>
        </>
      ),
    due: (
      <>
        กระดิ่งเตือนให้ออกบิล <Val>{c.dueSoonDays} วัน</Val> ก่อนถึงรอบ
      </>
    ),
    expiring: (
      <>
        เตือนว่าสัญญาใกล้หมด ล่วงหน้า <Val>{c.expiringSoonDays} วัน</Val>
      </>
    ),
  };
}

/** คำอธิบายใต้ตัวเลือก: บอกว่าเอาไปใช้ตรงไหน + (มือถือ) ประโยคจริงที่จะขึ้นในสัญญา */
function Hint({ use, quote }: { use: string; quote: ReactNode }) {
  return (
    <>
      <span>{use}</span>
      <span className="mt-1.5 block rounded-xl bg-canvas px-3 py-2 text-ink-2 lg:hidden">
        “{quote}”
      </span>
    </>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Scale;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="mb-5 flex items-center gap-2.5 text-lg font-semibold">
        <span className="grid size-9 place-items-center rounded-full bg-brand-soft">
          <Icon className="size-5" />
        </span>
        {title}
      </h2>
      <div className="space-y-7">{children}</div>
    </section>
  );
}

/* ===== ขั้นที่ 4: เงื่อนไขในสัญญา (กรอกอย่างเดียว ตัวอย่างสัญญาดูในขั้นสุดท้าย) ===== */
export function TermsStep({
  draft,
  update,
  headRef,
}: {
  draft: Draft;
  update: Update;
  headRef: HeadRef;
}) {
  const c = draft.contract;
  const set = (patch: Partial<Draft["contract"]>) =>
    update((d) => ({ ...d, contract: { ...d.contract, ...patch } }));
  const mode = draftMode(draft);
  const monthly = mode !== "short";
  const q = clauses(c);
  const shortGroups = draft.groups.filter((g) => groupFlow(g) === "booking");

  return (
    <>
      <Head
        headRef={headRef}
        title="เงื่อนไขในสัญญา"
        sub="เลือกครั้งเดียว ใช้กับสัญญาทุกฉบับ"
      />
      <div className="space-y-5">
        <Section icon={PenLine} title="ใครเป็นผู้ให้เช่า">
          <Field
            label="ชื่อผู้ลงนามฝั่งผู้ให้เช่า"
            hint="ชื่อบุคคลหรือบริษัทที่เซ็นในสัญญา ว่างไว้ = ใช้ชื่อกิจการ"
          >
            <input
              value={c.lessor}
              onChange={(e) => set({ lessor: e.target.value })}
              maxLength={120}
              className="input h-12"
              placeholder={draft.business.name || "เช่น นายสมชาย ใจดี"}
            />
          </Field>
        </Section>

        {monthly && (
          <Section icon={Scale} title="ค่าปรับและสิทธิ์ของผู้ให้เช่า">
            <Chips
              label="จ่ายค่าเช่าช้า ปรับวันละ"
              hint={
                <Hint
                  use="ใส่ในสัญญา · เลยกำหนดแล้วยังไม่จ่าย ระบบใส่ค่าปรับในบิลเดือนถัดไปให้ (ลบออกได้ก่อนออกบิล)"
                  quote={q.late}
                />
              }
              value={c.lateFee}
              options={[0, 50, 100, 200]}
              unit="บาท"
              zero="ไม่ปรับ"
              onChange={(v) => set({ lateFee: v })}
            />
            <Chips
              label="ค้างจ่ายเกินวันที่เท่าไรของเดือน ให้คนอื่นเช่าแทนได้"
              hint={
                <Hint
                  use="เขียนไว้ในสัญญา เพื่อคุ้มครองผู้ให้เช่า"
                  quote={q.reclaim}
                />
              }
              value={c.reclaimDay}
              options={[10, 15, 20, 25]}
              unit=""
              onChange={(v) => set({ reclaimDay: v })}
            />
            <Chips
              label="หมดสัญญาแล้วไม่ย้ายออก ปรับวันละ"
              hint={<Hint use="เขียนไว้ในสัญญา" quote={q.overstay} />}
              value={c.overstayFee}
              options={[0, 100, 200, 500]}
              unit="บาท"
              zero="ไม่ปรับ"
              onChange={(v) => set({ overstayFee: v })}
            />
          </Section>
        )}

        {/* ร้านเช่ารายวันอย่างเดียว: ยืนยันว่าเงื่อนไขของแต่ละแบบจะอยู่ในสัญญา (ร้านแบบผสมตั้งไว้แล้วหน้าก่อน) */}
        {!monthly && shortGroups.length > 0 && (
          <Section icon={FileText} title="รายการเช่ารายวัน">
            <div>
              <p className="text-sm text-muted">
                ในสัญญาจะใส่มัดจำและค่าปรับคืนช้าตามที่ตั้งไว้ในหน้า
                “มัดจำและค่าปรับ”
              </p>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                {shortGroups.map((g) => (
                  <li
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm"
                  >
                    <span className="font-semibold">
                      {g.name || "ไม่มีชื่อ"}
                    </span>
                    <span className="text-muted">
                      มัดจำ {money(g.deposit ?? 0)} บาท · คืนช้าปรับ{" "}
                      {money(g.lateFee ?? 0)} บาท/วัน
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Section>
        )}
      </div>
    </>
  );
}

/* ===== การแจ้งเตือน (กิจการรายเดือน) ===== */
export function AlertsStep({
  draft,
  update,
  headRef,
}: {
  draft: Draft;
  update: Update;
  headRef: HeadRef;
}) {
  const c = draft.contract;
  const set = (patch: Partial<Draft["contract"]>) =>
    update((d) => ({ ...d, contract: { ...d.contract, ...patch } }));
  const q = clauses(c);
  return (
    <>
      <Head
        headRef={headRef}
        title="การแจ้งเตือน"
        sub="ขึ้นที่กระดิ่งมุมจอ ค่าที่แนะนำเหมาะกับกิจการส่วนใหญ่แล้ว"
      />
      <div className="space-y-5">
        <Section icon={BellRing} title="เตือนล่วงหน้ากี่วัน">
          <Chips
            label="เตือนให้ออกบิลล่วงหน้า"
            hint={
              <Hint use="ขึ้นที่กระดิ่งมุมจอ ก่อนถึงรอบบิล" quote={q.due} />
            }
            value={c.dueSoonDays}
            options={[3, 5, 7, 10]}
            unit="วัน"
            onChange={(v) => set({ dueSoonDays: v })}
          />
          <Chips
            label="เตือนสัญญาใกล้หมดก่อน"
            hint={
              <Hint use="จะได้ถามผู้เช่าว่าต่อสัญญาไหม" quote={q.expiring} />
            }
            value={c.expiringSoonDays}
            options={[15, 30, 45, 60]}
            unit="วัน"
            onChange={(v) => set({ expiringSoonDays: v })}
          />
        </Section>
      </div>
    </>
  );
}

/** ตัวอย่างข้อความในสัญญาจริง เปลี่ยนตามที่เลือก (อยู่ในแผงตัวอย่างของขั้นเงื่อนไข) */
export function ClausePreview({ draft }: { draft: Draft }) {
  const c = draft.contract;
  const q = clauses(c);
  const monthly = draftMode(draft) !== "short";
  const lessor = c.lessor.trim() || draft.business.name || "ชื่อกิจการ";
  return (
    <div className="rounded-2xl bg-white p-5 text-[15px] leading-relaxed text-ink shadow-[0_18px_40px_-30px_rgb(0_0_0/0.5)] ring-1 ring-line">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">สัญญาเช่า</p>
        <span className="rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-brand">ข้อตกลงสำคัญ</span>
      </div>
      <div aria-hidden className="mt-3 flex h-1 overflow-hidden rounded-full">
        <span className="w-1/3 bg-ink" />
        <span className="flex-1 bg-brand" />
      </div>
      <ol className="mt-4 list-decimal space-y-2.5 pl-5 marker:font-semibold marker:text-muted">
        <li>
          ผู้ให้เช่า <Val>{lessor}</Val>
        </li>
        {monthly && (
          <>
            <li>{q.late}</li>
            <li>{q.reclaim}</li>
            <li>{q.overstay}</li>
          </>
        )}
        {!monthly && <li>คืนของช้า คิดค่าปรับตามที่ตั้งไว้ในของแต่ละแบบ</li>}
      </ol>
      <div aria-hidden className="mt-5 flex items-end justify-between gap-6 border-t border-dashed border-line pt-4 text-xs text-ink/35">
        <span className="flex-1 border-b border-ink/20 pb-1">ลงชื่อ ผู้ให้เช่า</span>
        <span className="flex-1 border-b border-ink/20 pb-1">ลงชื่อ ผู้เช่า</span>
      </div>
    </div>
  );
}

/* ===== กระดาษ A4 ย่อส่วน: แสดงเอกสารจริงพร้อมลายน้ำ ===== */

const PAPER_W = 794; // 210 มม. ที่ 96 dpi
const PAPER_H = 1123; // 297 มม.

function WatermarkImg({ logo }: { logo: LogoDraft }) {
  if (!logo.image) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- รูปจากเครื่องผู้ใช้ (data URL)
    <img
      src={logo.image}
      alt=""
      draggable={false}
      className="pointer-events-none absolute max-h-[80%] -translate-x-1/2 -translate-y-1/2 object-contain select-none"
      style={{
        left: `${logo.x}%`,
        top: `${logo.y}%`,
        width: `${logo.size}%`,
        opacity: logo.opacity / 100,
      }}
    />
  );
}

/**
 * วางเอกสารขนาดจริง (กว้าง 210 มม.) แล้วย่อให้พอดีกรอบ: เห็นหน้าตาเหมือนตอนพิมพ์
 * onePage = ตัดแค่หน้าแรก · onPick = แตะ/ลากบนหน้าแรกเพื่อย้ายลายน้ำ
 */
function ScaledPaper({
  children,
  logo,
  onePage,
  onPick,
  placeholder,
}: {
  children: ReactNode;
  logo: LogoDraft;
  onePage?: boolean;
  onPick?: (p: { x: number; y: number }) => void;
  placeholder?: ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [height, setHeight] = useState(PAPER_H);
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      setScale(o.clientWidth / PAPER_W);
      setHeight(Math.max(PAPER_H, i.scrollHeight));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pageH = PAPER_H * scale;
    const x = Math.round(
      Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)),
    );
    const y = Math.round(
      Math.min(100, Math.max(0, ((e.clientY - r.top) / pageH) * 100)),
    );
    onPick?.({ x, y });
  };
  const canDrag = !!onPick && !!logo.image;

  return (
    <div
      ref={outer}
      className={clsx(
        "relative w-full overflow-hidden rounded-md border border-line bg-white shadow-[0_20px_40px_-24px_rgb(0_0_0/0.35)]",
        canDrag && "cursor-move touch-none select-none",
        dragging && "ring-2 ring-brand",
      )}
      style={{ height: (onePage ? PAPER_H : height) * scale }}
      onPointerDown={(e) => {
        if (!canDrag) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        pick(e);
      }}
      onPointerMove={(e) => dragging && pick(e)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <div
        ref={inner}
        aria-hidden={!!onPick}
        className="absolute top-0 left-0 p-[53px] text-[14.5px] leading-relaxed text-ink"
        style={{
          width: PAPER_W,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
          ...toneStyle("contract"),
        }}
      >
        {/* ลายน้ำอยู่หลังเนื้อหา เหมือนตอนพิมพ์จริง */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-0"
          style={{ height: PAPER_H }}
        >
          <WatermarkImg logo={logo} />
          {!logo.image && placeholder}
        </div>
        <div className="relative z-[1]">{children}</div>
      </div>
    </div>
  );
}

/** เนื้อหาสัญญาที่จะใช้: ที่แก้เองตอนตั้งค่า หรือแม่แบบตั้งต้นของหมวด */
export function bodyFor(
  draft: Draft,
  category: Category,
  period: TemplatePeriod,
) {
  return contractText(
    draft.templates?.[templateKey(category, period)],
    category,
    period,
  );
}

/** ข้อตกลงของสัญญาที่กำลังตั้งค่า (ยังไม่แก้ = ชุดตั้งต้น) */
function draftDoc(
  draft: Draft,
  category: Category,
  period: TemplatePeriod,
): ClauseDoc {
  const doc = parseDoc(draft.templates?.[templateKey(category, period)]);
  return doc
    ? withLibrary(doc, category, period)
    : defaultDoc(category, period);
}

/** ข้อมูลตัวอย่างของสัญญาแต่ละฉบับ จากค่าที่กรอกในขั้นตั้งค่า */
function sampleFields(
  draft: Draft,
  category: Category,
  period: TemplatePeriod,
  name: string,
) {
  const biz = draft.business.name || "กิจการของคุณ";
  const lessor = draft.contract.lessor.trim() || biz;
  const g = draft.groups.find(
    (x) =>
      x.category === category &&
      (period === "month" ? x.period === "month" : groupFlow(x) === "booking"),
  );
  const price = g?.price || 1000;
  const code = sampleCode(draft, g);
  const tenant = {
    full_name: "ผู้เช่า ตัวอย่าง",
    phone: "081-234-5678",
    address: "ที่อยู่ผู้เช่า",
    id_number: null,
    line_id: null,
  };
  const bank = bankLine(draft.billing) || null;
  const branchName = branchNames(draft)[0].trim() || "สาขาหลัก";
  const today = todayTH();
  const fields =
    period === "short"
      ? buildBookingFields({
          booking_no: "BK0000-0001",
          created_at: thDateLong(today),
          start_label: `${thDateLong(today)} 10:00 น.`,
          end_label: `${thDateLong(addDays(today, 2))} 10:00 น.`,
          duration: "2 วัน",
          period_unit: "วัน",
          rate: price,
          rent_amount: price * 2,
          deposit_amount: g?.deposit ?? 0,
          late_fee_rate: g?.lateFee ?? 0,
          out_condition: "สภาพดี",
          note: null,
          business_name: biz,
          branch_name: branchName,
          branch_address: draft.branch.address,
          unit_code: code,
          unit_type_name: name,
          category,
          tenant,
          lessor_name: lessor,
          bank_account: bank,
        })
      : buildContractFields({
          contract_no: "CT0000-0001",
          signed_on: today,
          start_date: today,
          end_date: addDays(addMonths(today, 12), -1),
          billing_cycle: "monthly",
          monthly_rent: price,
          deposit_amount: price * draft.billing.depositMonths,
          purpose: null,
          note: null,
          business_name: biz,
          branch_name: branchName,
          branch_address: draft.branch.address,
          unit_code: code,
          unit_type_name: name,
          size_label: g?.size || null,
          category,
          tenant,
          terms: {
            lessor_name: lessor,
            bank_account: bank,
            // วันตัดรอบ + จ่ายภายในกี่วัน (ตัดรอบตามวันเริ่มสัญญา: ตัวอย่างเริ่มวันที่ 1)
            rent_due_day: contractDueDay(
              { kind: "days", days: draft.billing.dueDays },
              typeof draft.billing.billDay === "number"
                ? draft.billing.billDay
                : 1,
              5,
            ),
            late_fee_per_day: draft.contract.lateFee,
            reclaim_day: draft.contract.reclaimDay,
            overstay_fee_per_day: draft.contract.overstayFee,
          },
        });
  return { fields, biz, lessor, tenantName: tenant.full_name };
}

function sampleDoc(
  draft: Draft,
  category: Category,
  period: TemplatePeriod,
  name: string,
  highlight: boolean,
  body = bodyFor(draft, category, period),
) {
  const { fields, biz, lessor, tenantName } = sampleFields(
    draft,
    category,
    period,
    name,
  );
  return (
    <ContractDocument
      blocks={parseTemplate(body, fields)}
      fields={fields}
      kind={category === "parking" ? "parking" : "storage"}
      category={category}
      short={period === "short"}
      business={{
        name: biz,
        address: draft.branch.address || null,
        phone: draft.business.phone || null,
        email: null,
        tax_id: draft.billing.taxId || null,
      }}
      lessorName={lessor}
      tenantName={tenantName}
      preview={highlight}
    />
  );
}

/* ===== ขั้นที่ 5: โลโก้บนเอกสาร ===== */

const SPOTS = [
  { x: 20, y: 15, label: "บนซ้าย" },
  { x: 50, y: 15, label: "บนกลาง" },
  { x: 80, y: 15, label: "บนขวา" },
  { x: 20, y: 50, label: "กลางซ้าย" },
  { x: 50, y: 50, label: "กลางหน้า" },
  { x: 80, y: 50, label: "กลางขวา" },
  { x: 20, y: 85, label: "ล่างซ้าย" },
  { x: 50, y: 85, label: "ล่างกลาง" },
  { x: 80, y: 85, label: "ล่างขวา" },
];

const STRENGTH = [
  { v: 5, label: "จางมาก" },
  { v: 10, label: "จาง" },
  { v: 18, label: "ชัด" },
];

const SIZES = [
  { v: 30, label: "เล็ก" },
  { v: 55, label: "กลาง" },
  { v: 85, label: "เต็มหน้า" },
];

function Range({
  label,
  value,
  min,
  max,
  presets,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  presets: { v: number; label: string }[];
  onChange: (v: number) => void;
}) {
  return (
    <fieldset>
      <legend className="label text-[15px]">{label}</legend>
      <div
        className="grid grid-cols-3 gap-2"
        role="radiogroup"
        aria-label={label}
      >
        {presets.map((p) => (
          <button
            key={p.v}
            type="button"
            role="radio"
            aria-checked={value === p.v}
            onClick={() => onChange(p.v)}
            className={clsx(
              "h-11 rounded-full border-2 font-semibold transition",
              value === p.v
                ? "border-ink bg-ink text-white"
                : "border-line bg-white text-ink-2 hover:border-ink/30",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} ปรับละเอียด`}
        className="mt-3 w-full accent-ink"
      />
    </fieldset>
  );
}

export function LogoStep({
  draft,
  headRef,
  logo,
  setLogo,
}: {
  draft: Draft;
  headRef: HeadRef;
  logo: LogoDraft;
  setLogo: (fn: (l: LogoDraft) => LogoDraft) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const first = contractsFor(draft)[0] ?? {
    category: "storage" as Category,
    period: "month" as TemplatePeriod,
    name: "ห้องเก็บของ",
  };
  const set = (patch: Partial<LogoDraft>) =>
    setLogo((l) => ({ ...l, ...patch }));

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setBusy(true);
    try {
      const image = await prepareImage(file);
      setLogo((l) => ({ ...l, image }));
    } catch (e) {
      setFileError(e instanceof Error ? e.message : "อ่านไฟล์รูปไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  const picker = (
    <label
      className={clsx(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed px-5 py-8 text-center transition",
        over
          ? "border-ink bg-brand-soft"
          : "border-line bg-white hover:border-ink/40",
        busy && "pointer-events-none opacity-60",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFile(e.dataTransfer.files?.[0]);
      }}
    >
      <span className="grid size-14 place-items-center rounded-full bg-brand">
        {busy ? (
          <Loader2 className="size-6 animate-spin" />
        ) : (
          <ImagePlus className="size-6" />
        )}
      </span>
      <span className="text-lg font-semibold">เลือกรูปโลโก้</span>
      <span className="text-sm text-muted">
        แตะเพื่อเลือก หรือลากไฟล์มาวาง · PNG พื้นใสสวยที่สุด
      </span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );

  return (
    <>
      <Head
        headRef={headRef}
        title="โลโก้บนเอกสาร"
        sub="ใส่โลโก้เป็นลายน้ำจางๆ บนสัญญา บิล และใบเสร็จ ช่วยให้เอกสารดูน่าเชื่อถือ ไม่มีก็ข้ามได้ เพิ่มทีหลังในหน้าตั้งค่า"
      />
      <div className="grid gap-8 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
        <div className="mx-auto w-full max-w-[18rem] md:max-w-none">
          <ScaledPaper
            logo={logo}
            onePage
            onPick={(p) => set(p)}
            placeholder={
              <span
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-3xl border-[6px] border-dashed border-ink/15 px-10 py-16 text-center text-5xl font-bold whitespace-nowrap text-ink/20"
                style={{ left: "50%", top: "50%" }}
              >
                โลโก้ของคุณ
              </span>
            }
          >
            {sampleDoc(draft, first.category, first.period, first.name, false)}
          </ScaledPaper>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-sm text-muted">
            {logo.image ? (
              <>
                <Move className="size-4" /> ลากบนกระดาษเพื่อย้ายโลโก้
              </>
            ) : (
              "ตัวอย่างหน้าแรกของสัญญา"
            )}
          </p>
        </div>

        <div className="space-y-7">
          {!logo.image ? (
            picker
          ) : (
            <div className="flex items-center gap-4 rounded-3xl border border-line bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากเครื่องผู้ใช้ (data URL) */}
              <img
                src={logo.image}
                alt="โลโก้ที่เลือก"
                className="size-16 shrink-0 rounded-xl border border-line object-contain p-1"
              />
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                <label
                  className={clsx(
                    "btn btn-outline min-h-11 cursor-pointer",
                    busy && "pointer-events-none opacity-60",
                  )}
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ImagePlus className="size-4" />
                  )}
                  เปลี่ยนรูป
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => {
                      onFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-ghost min-h-11 text-bad"
                  onClick={() => set({ image: null })}
                >
                  <Trash2 className="size-4" /> ไม่ใช้โลโก้
                </button>
              </div>
            </div>
          )}
          {fileError && (
            <p role="alert" className="text-sm font-medium text-bad">
              {fileError}
            </p>
          )}

          <div
            className={clsx(
              "space-y-7 transition-opacity",
              !logo.image && "pointer-events-none opacity-40",
            )}
            aria-disabled={!logo.image}
          >
            <fieldset>
              <legend className="label text-[15px]">ตำแหน่ง</legend>
              <div className="flex items-center gap-4">
                <div className="grid aspect-[210/297] w-24 shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-lg border-2 border-line bg-white p-1.5">
                  {SPOTS.map((s) => {
                    const on = logo.x === s.x && logo.y === s.y;
                    return (
                      <button
                        key={s.label}
                        type="button"
                        aria-label={s.label}
                        aria-pressed={on}
                        onClick={() => set({ x: s.x, y: s.y })}
                        className="grid place-items-center rounded hover:bg-ink/5"
                      >
                        <span
                          className={clsx(
                            "rounded-full transition-all",
                            on ? "size-3.5 bg-ink" : "size-2 bg-ink/20",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-sm text-muted">
                  แตะจุดเพื่อวางโลโก้ หรือลากบนกระดาษตัวอย่างได้เลย
                  ส่วนใหญ่วางไว้กลางหน้า
                </p>
              </div>
            </fieldset>
            <Range
              label="ความจาง"
              value={logo.opacity}
              min={3}
              max={25}
              presets={STRENGTH}
              onChange={(v) => set({ opacity: v })}
            />
            <Range
              label="ขนาด"
              value={logo.size}
              min={20}
              max={90}
              presets={SIZES}
              onChange={(v) => set({ size: v })}
            />
          </div>
        </div>
      </div>
    </>
  );
}

/* ===== หน้าสุดท้าย: ตรวจสัญญา แก้ข้อความได้ แล้วเปิดใช้ ===== */
export function ReviewStep({
  draft,
  update,
  headRef,
  logo,
  onAddAccount,
}: {
  draft: Draft;
  update: Update;
  headRef: HeadRef;
  logo: LogoDraft;
  /** ยังไม่ใส่บัญชีรับเงิน: พาไปหน้าใส่บัญชี */
  onAddAccount: () => void;
}) {
  const contracts = contractsFor(draft);
  const [sel, setSel] = useState(0);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const cur = contracts[Math.min(sel, contracts.length - 1)];
  const many = (c: Category) =>
    contracts.filter((x) => x.category === c).length > 1;
  const total = draft.groups.reduce((a, g) => a + totalCount(g, draft), 0);
  const cats = new Set(draft.groups.map((g) => g.category)).size;
  const monthly = draftFlows(draft).month;
  const isOwn = (c: { category: Category; period: TemplatePeriod }) => {
    const own = draft.templates?.[templateKey(c.category, c.period)];
    if (!own?.trim()) return false;
    const doc = parseDoc(own);
    return doc ? !isDefaultDoc(doc, c.category, c.period) : true;
  };
  const edited = contracts.filter(isOwn).length;

  const key = cur ? templateKey(cur.category, cur.period) : "";
  const body = cur ? bodyFor(draft, cur.category, cur.period) : "";
  const doc = cur ? draftDoc(draft, cur.category, cur.period) : null;
  const setDoc = (v: ClauseDoc) =>
    update((d) => ({
      ...d,
      templates: { ...d.templates, [key]: serializeDoc(v) },
    }));
  // ใช้ข้อตกลงตั้งต้นทันที กด "เลิกทำ" คืนที่แก้ไว้ได้ (แทนกล่อง confirm ของเบราว์เซอร์)
  const resetBody = () => {
    if (!cur) return;
    const before = draft.templates?.[key];
    update((d) => {
      const next = { ...d.templates };
      delete next[key];
      return { ...d, templates: next };
    });
    toast(`ใช้ข้อตกลงตั้งต้นของ${contractTitle(cur, false)}แล้ว`, {
      undo: before === undefined ? undefined : () => update((d) => ({ ...d, templates: { ...d.templates, [key]: before } })),
    });
  };

  const ready: { icon: typeof Check; text: ReactNode }[] = [
    {
      icon: Check,
      text: (
        <>
          รายการเช่า{" "}
          <b>
            {total} {unitWord(draft)}
          </b>
          {cats > 1 && <> แยก {cats} หมวด</>}
        </>
      ),
    },
    ...(contracts.length
      ? [
          {
            icon: Check,
            text: (
              <>
                สัญญาพร้อมพิมพ์ <b>{contracts.length} ฉบับ</b>
                {edited > 0 && (
                  <span className="text-muted"> · แก้ข้อความเอง {edited} ฉบับ</span>
                )}
              </>
            ),
          },
        ]
      : []),
    ...(monthly
      ? [{ icon: Check, text: <>แจ้งเตือนรอบบิลและสัญญาใกล้หมด</> }]
      : []),
    {
      icon: logo.image ? Check : Stamp,
      text: logo.image ? (
        <>โลโก้บนเอกสาร</>
      ) : (
        <span className="text-muted">ไม่ใส่โลโก้ (เพิ่มทีหลังได้)</span>
      ),
    },
  ];

  const paper = cur && (
    <ScaledPaper key={`${key}:${mode}`} logo={logo}>
      {sampleDoc(draft, cur.category, cur.period, cur.name, true, body)}
    </ScaledPaper>
  );

  return (
    <>
      <Head
        headRef={headRef}
        title="ผู้เช่าจะเห็นแบบนี้"
        sub="เอกสารจากข้อมูลจริงของคุณ พร้อมใช้ทันทีที่เปิดใช้งาน"
      />
      <SampleDocs draft={draft} onAddAccount={onAddAccount} />
      <ul className="mt-5 mb-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {ready.map(({ icon: Icon, text }, i) => (
          <li
            key={i}
            className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3"
          >
            <span
              className={clsx(
                "grid size-7 shrink-0 place-items-center rounded-full",
                Icon === Check ? "bg-ok text-white" : "bg-line text-muted",
              )}
            >
              <Icon className="size-4" strokeWidth={3} />
            </span>
            <span className="min-w-0">{text}</span>
          </li>
        ))}
      </ul>

      {cur && (
        <div className="mb-4">
          <h2 className="text-xl font-bold">สัญญาเช่า</h2>
          <p className="mt-1 text-sm text-muted">เพิ่มหรือตัดข้อตกลงได้ที่ “เลือกข้อตกลง” · ส่วนสีเหลือง ระบบเติมให้ตอนพิมพ์จริง</p>
        </div>
      )}
      {contracts.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div
            className="inline-flex gap-1 rounded-2xl bg-line/50 p-1"
            role="tablist"
            aria-label="เลือกสัญญา"
          >
            {contracts.map((c, i) => (
              <button
                key={`${c.category}:${c.period}`}
                type="button"
                role="tab"
                aria-selected={c === cur}
                onClick={() => setSel(i)}
                className={clsx(
                  "flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition",
                  c === cur
                    ? "bg-ink text-white shadow-sm"
                    : "text-ink-2 hover:bg-surface",
                )}
              >
                {contractTitle(c, many(c.category))}
                {isOwn(c) && (
                  <PenLine
                    className="size-3.5 opacity-70"
                    aria-label="แก้ข้อความแล้ว"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {cur && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {cur.period === "short"
                ? "พิมพ์จากหน้าการจอง ให้ผู้เช่าเซ็นตอนรับของ"
                : "พิมพ์จากหน้าสัญญาเช่า ตอนทำสัญญากับผู้เช่า"}
              {isOwn(cur) && (
                <span className="ml-1 font-medium text-ink">
                  {" "}
                  · แก้ข้อความแล้ว
                </span>
              )}
            </p>
            <div
              className="grid grid-cols-2 gap-1 rounded-2xl bg-line/50 p-1"
              role="radiogroup"
              aria-label="ดูหรือแก้สัญญา"
            >
              {(
                [
                  ["view", Eye, "ดูสัญญา"],
                  ["edit", PencilLine, "เลือกข้อตกลง"],
                ] as const
              ).map(([m, Icon, label]) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={clsx(
                    "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition",
                    mode === m
                      ? "bg-ink text-white shadow-sm"
                      : "text-ink-2 hover:bg-surface",
                  )}
                >
                  <Icon className="size-4" /> {label}
                </button>
              ))}
            </div>
          </div>

          {mode === "view" ? (
            <div className="max-h-[75dvh] overflow-y-auto rounded-2xl bg-line/40 p-3 sm:p-6">
              <div className="mx-auto max-w-2xl">{paper}</div>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3 rounded-3xl border border-line bg-surface p-3 sm:p-5">
                {doc && (
                  <ClauseEditor
                    key={key}
                    doc={doc}
                    onChange={setDoc}
                    category={cur.category}
                    period={cur.period}
                    samples={
                      sampleFields(draft, cur.category, cur.period, cur.name)
                        .fields
                    }
                    groups={
                      cur.period === "short" ? SHORT_FIELD_GROUPS : FIELD_GROUPS
                    }
                  />
                )}
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={resetBody}
                  disabled={!isOwn(cur)}
                >
                  <RotateCcw className="size-4" /> ใช้ข้อตกลงตั้งต้น
                </button>
              </div>
              {/* คอม: เห็นผลข้างๆ ทันที · มือถือ: กด “ดูสัญญา” */}
              <div className="hidden lg:block">
                <div className="sticky top-24 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-2xl bg-line/40 p-4">
                  {paper}
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {cur && (
        <p className="mt-4 rounded-2xl bg-brand-soft px-4 py-3 text-sm">
          แก้ข้อตกลงทีหลังได้ที่ <b>ตั้งค่า › สัญญาเช่า</b>
        </p>
      )}
    </>
  );
}
