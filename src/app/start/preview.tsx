"use client";

import clsx from "clsx";
import {
  BellRing,
  Building2,
  ChevronDown,
  FileClock,
  Info,
  LayoutGrid,
  MapPin,
  ReceiptText,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { bankLine } from "@/lib/banks";
import { Phrases } from "@/app/welcome/phrases";
import { CATEGORY_ICON } from "@/components/category-icon";
import { type Category, categoryInfo, hasFloorPlan } from "@/lib/categories";
import {
  BUSINESS_TYPES,
  type Draft,
  branchCounts,
  branchNames,
  draftFlows,
  draftMode,
  groupCodes,
  groupFlow,
  hasMonthlyRooms,
  money,
  NO_FLOORS,
  parseRate,
  PERIOD_LABEL,
  sampleCode,
  unitWord,
} from "@/lib/onboarding";
import { ClausePreview } from "./contract-step";
import { FloorRows } from "./floor-rows";
import { toneOf } from "./tones";

const MAX_TILES = 40;

/* =====================================================================
 * แผงตัวอย่าง (คอม: ด้านขวา · มือถือ: กด "ดูตัวอย่าง" เปิดจากด้านล่าง)
 * ทุกหน้าใช้กรอบเดียวกัน: หัวบอกว่ากำลังดูอะไร · ภาพที่หน้าตาเหมือนในแอป/เอกสารจริง ·
 * คำอธิบายสั้นๆ ว่าเอาไปใช้ตรงไหน · ส่วนที่มาจากหน้านี้ไฮไลต์เหลือง
 * ===================================================================== */

// note: เว้นวรรคระหว่างวลี ตัดบรรทัดได้เฉพาะตรงช่องว่าง (ไม่ขาดกลางคำ เช่น ผู้|เช่า)
type View = { title: string; icon: LucideIcon; note: string; body: ReactNode };

function viewOf(draft: Draft, key: string): View {
  const short = draftMode(draft) === "short";
  const docName = short ? "ใบจอง" : "บิล";
  if (key === "business" || key === "contact")
    return {
      title: `หัว${docName}และใบเสร็จของคุณ`,
      icon: ReceiptText,
      note:
        key === "business"
          ? "ชื่อกิจการขึ้นหัวบิล ใบจอง ใบเสร็จ และสัญญาทุกใบ ที่ส่งให้ผู้เช่า"
          : "เบอร์โทรและที่อยู่ขึ้นใต้ชื่อกิจการ ผู้เช่าเห็นแล้ว ติดต่อกลับได้ทันที",
      body: <DocHead draft={draft} pageKey={key} />,
    };
  if (key === "branches")
    return {
      title: "เลือกสาขาในแอป",
      icon: Building2,
      note:
        (draft.branches ?? []).length > 0
          ? "กดชื่อสาขาที่มุมบนของแอป เลือกสาขาที่จะทำงาน ทุกหน้าจะแสดงเฉพาะของสาขานั้น หรือเลือก “ภาพรวมทุกสาขา” ดูรวมกัน"
          : "ชื่อสาขาขึ้นที่มุมบนของแอป ภายหลังเพิ่มสาขาได้ในหน้า “สาขา”",
      body: <BranchesPreview draft={draft} />,
    };
  if (key.startsWith("units:")) {
    const category = key.slice(6) as Category;
    // ของให้เช่า (ชุด อุปกรณ์ รถ) ไม่มีผัง: ในแอปเป็นรายการ เพิ่มของด้วยฟอร์ม
    const plan = hasFloorPlan(category);
    return {
      title: plan ? "ผังรายการเช่าในแอป" : "รายการของให้เช่าในแอป",
      icon: LayoutGrid,
      note: plan
        ? "ทุกรายการเริ่มเป็น “ว่าง” พอทำสัญญาหรือรับจองแล้ว ผังจะเปลี่ยนสี ให้เห็นทันทีว่าอันไหนมีคนเช่า"
        : "ทุกชิ้นเริ่มเป็น “ว่าง” พอรับจองแล้วจะเปลี่ยนสี เพิ่มของภายหลังได้ด้วยปุ่ม “เพิ่ม” ไม่ต้องจัดผัง",
      body: <UnitsMap draft={draft} category={category} />,
    };
  }
  if (key === "short-fees")
    return {
      title: "ใบจองที่ผู้เช่าจะได้รับ",
      icon: ReceiptText,
      note: "ตอนคืนของ Kepz คิดค่าปรับ จากเวลาที่คืนช้า แล้วบอกยอดมัดจำ ที่ต้องคืนให้เอง",
      body: <BookingPreview draft={draft} mark="fees" />,
    };
  if (key === "billing" || key === "payment" || key === "utilities")
    return {
      title: `${docName}ที่ผู้เช่าจะได้รับ`,
      icon: ReceiptText,
      note:
        key === "billing"
          ? "Kepz ออกบิลตามรอบนี้ให้ทุกสัญญา และเตือนเมื่อเลยวันที่ต้องจ่าย"
          : key === "utilities"
            ? "จดเลขมิเตอร์ในแอป Kepz คิดค่าน้ำค่าไฟ ใส่บิลให้เอง"
            : "บัญชีรับเงินขึ้นท้ายบิล ผู้เช่าเช็กชื่อบัญชี ก่อนโอนได้",
      body: <BillPreview draft={draft} mark={key} />,
    };
  if (key === "alerts")
    return {
      title: "Kepz จะเตือนคุณแบบนี้",
      icon: BellRing,
      note: "แจ้งเตือนขึ้นที่รูปกระดิ่ง มุมบนของแอป ทั้งบนคอมและมือถือ",
      body: <AlertsPreview draft={draft} />,
    };
  return {
    title: "ข้อความในสัญญาเช่า",
    icon: ScrollText,
    note: "ข้อความนี้อยู่ในสัญญาจริง ที่พิมพ์ให้ผู้เช่าเซ็น ตรวจทั้งฉบับได้อีกครั้ง ในหน้าสุดท้าย",
    body: <ClausePreview draft={draft} />,
  };
}

/** ชื่อตัวอย่างของหน้านี้ (ใช้บนปุ่ม "ดูตัวอย่าง" ในมือถือ) */
export function previewTitle(draft: Draft, key: string) {
  return viewOf(draft, key).title;
}

/** bare = ไม่มีหัวและกรอบ (ใช้ในหน้าต่างจากด้านล่างบนมือถือ ซึ่งมีหัวของตัวเองแล้ว) */
export function PreviewPanel({ draft, pageKey, bare }: { draft: Draft; pageKey: string; bare?: boolean }) {
  const v = viewOf(draft, pageKey);
  const Icon = v.icon;
  const foot = (
    <div className={clsx("space-y-2 text-sm leading-relaxed text-muted", bare ? "pt-4" : "border-t border-line px-5 py-4")}>
      <p className="flex gap-2">
        <Info className="mt-0.5 size-4 shrink-0" />
        <span>
          <Phrases text={v.note} />
        </span>
      </p>
      <p className="flex items-center gap-2 text-xs">
        <span className="h-3 w-5 shrink-0 rounded-[3px] bg-brand" /> ไฮไลต์เหลือง = ส่วนที่มาจากหน้านี้
      </p>
    </div>
  );
  if (bare)
    return (
      <div>
        <div className="rounded-2xl bg-canvas p-4">{v.body}</div>
        {foot}
      </div>
    );
  return (
    <section
      aria-label={`ตัวอย่าง: ${v.title}`}
      className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_60px_-42px_rgb(0_0_0/0.45)] ring-1 ring-line"
    >
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-ok/60 motion-reduce:hidden" />
              <span className="relative size-2 rounded-full bg-ok" />
            </span>
            ตัวอย่าง · เปลี่ยนตามที่คุณกรอก
          </p>
          <p className="truncate text-[17px] leading-snug font-bold">{v.title}</p>
        </div>
      </header>
      <div className="bg-canvas px-4 py-5 sm:px-5">{v.body}</div>
      {foot}
    </section>
  );
}

/** ไฮไลต์ส่วนที่มาจากหน้าที่กำลังกรอก */
function Mark({ on, children }: { on?: boolean; children: ReactNode }) {
  return (
    <span className={clsx("rounded-[4px] [box-decoration-break:clone] transition-colors duration-300", on && "-mx-1 bg-brand px-1")}>
      {children}
    </span>
  );
}

/* ===== หัวเอกสาร (ชื่อกิจการ เบอร์ ที่อยู่) แบบเดียวกับบิลและใบเสร็จจริง ===== */

function Letterhead({ draft, label, mark }: { draft: Draft; label: string; mark?: "business" | "contact" | string }) {
  const name = draft.business.name.trim();
  const phone = draft.business.phone.trim();
  const address = draft.branch.address.trim();
  const showContact = mark === "contact";
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={clsx("text-lg leading-tight font-bold break-words", !name && "text-ink/30")}>
            <Mark on={mark === "business"}>{name || "ชื่อกิจการของคุณ"}</Mark>
          </p>
          {(phone || showContact) && (
            <p className={clsx("mt-1.5 text-xs", phone ? "text-ink-2" : "text-ink/30")}>
              <Mark on={showContact}>โทร {phone || "08x-xxx-xxxx"}</Mark>
            </p>
          )}
          {(address || showContact) && (
            <p className={clsx("mt-1 flex gap-1 text-xs leading-snug", address ? "text-muted" : "text-ink/30")}>
              <MapPin className="mt-px size-3 shrink-0" />
              <span className="line-clamp-2">
                <Mark on={showContact}>{address || "ที่อยู่ร้าน"}</Mark>
              </span>
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-brand">{label}</span>
      </div>
      <div aria-hidden className="mt-4 flex h-1 overflow-hidden rounded-full">
        <span className="w-1/3 bg-ink" />
        <span className="flex-1 bg-brand" />
      </div>
    </>
  );
}

const PAPER = "rounded-2xl bg-white p-5 text-ink shadow-[0_18px_40px_-30px_rgb(0_0_0/0.5)] ring-1 ring-line";

function DocHead({ draft, pageKey }: { draft: Draft; pageKey: string }) {
  const short = draftMode(draft) === "short";
  const types = BUSINESS_TYPES.filter((t) => draft.business.types.includes(t.key));
  return (
    <div className="space-y-4">
      <div className={PAPER}>
        <Letterhead draft={draft} label={short ? "ใบจอง" : "ใบวางบิล"} mark={pageKey} />
        {/* เนื้อบิล (จางไว้ ให้รู้ว่าเป็นเอกสาร) */}
        <div aria-hidden className="mt-4 space-y-2.5 text-xs text-ink/30">
          {[
            ["ผู้เช่า", "w-28"],
            ["รายการ", "w-36"],
            ["จ่ายภายใน", "w-20"],
          ].map(([l, w]) => (
            <div key={l} className="flex items-center justify-between gap-3">
              <span>{l}</span>
              <i className={clsx("h-2 rounded-full bg-line", w)} />
            </div>
          ))}
          <div className="flex items-end justify-between border-t border-dashed border-line pt-3">
            <span className="font-semibold">รวม</span>
            <i className="h-4 w-20 rounded-md bg-line" />
          </div>
        </div>
      </div>
      {pageKey === "business" && (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
          <p className="text-xs font-semibold text-muted">ขั้นต่อไป Kepz จะเตรียมตัวอย่างให้</p>
          {types.length ? (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {types.map((t) => {
                const Icon = CATEGORY_ICON[t.key];
                return (
                  <li key={t.key} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-2.5 py-1 text-[13px] font-semibold">
                    <Icon className="size-3.5" /> {t.label}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-ink/40">เลือก “ให้เช่าอะไรบ้าง” แล้วจะขึ้นตรงนี้</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ===== สาขา: เมนูเลือกสาขาที่มุมบนของแอป ===== */

function BranchesPreview({ draft }: { draft: Draft }) {
  const names = branchNames(draft);
  const multi = names.length > 1;
  const first = names[0].trim();
  return (
    <div className={clsx(PAPER, "p-0")}>
      <div className="flex items-center gap-2 rounded-t-2xl bg-ink px-4 py-3 text-white">
        <span className="text-lg font-bold">
          kepz<span className="text-brand">.</span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
          <span className={clsx("truncate", !first && "text-white/40")}>{multi ? "ทุกสาขา" : first || "ชื่อสาขา"}</span>
          <ChevronDown className="size-4 shrink-0" />
        </span>
      </div>
      <ul className="space-y-1 p-3 text-sm">
        {multi && (
          <li className="flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 font-semibold">
            <LayoutGrid className="size-4" /> ภาพรวมทุกสาขา
          </li>
        )}
        {names.map((n, i) => (
          <li key={i} className="flex items-center gap-2 rounded-lg px-3 py-2">
            <Building2 className="size-4 shrink-0 text-muted" />
            <span className={clsx("truncate", !n.trim() && "text-ink/30")}>{n.trim() || `ชื่อสาขาที่ ${i + 1}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ===== ผังรายการเช่า: หน้าตาแบบผังในแอป (ช่องสีตามแบบ) ===== */

function UnitsMap({ draft, category }: { draft: Draft; category: Category }) {
  const info = categoryInfo(category);
  const Icon = CATEGORY_ICON[category];
  const groups = draft.groups.filter((g) => g.category === category);
  // หลายสาขา: ช่องในผังแสดงของสาขาแรก (ทุกสาขารหัสเริ่ม 01) · ตัวเลขรวมนับทุกสาขา
  const sum = (g: Draft["groups"][number]) => branchCounts(g, draft).reduce((a, n) => a + n, 0);
  const multi = (draft.branches ?? []).length > 0;
  const firstName = draft.branch.name.trim() || "สาขาที่ 1";
  const total = groups.reduce((a, g) => a + sum(g), 0);
  const monthly = groups.filter((g) => g.period === "month").reduce((a, g) => a + sum(g) * g.price, 0);
  const shortOnes = groups.filter((g) => g.period !== "month" && g.price > 0);
  // แสดงช่องรวมไม่เกิน MAX_TILES (แบบแรกๆ ได้ก่อน)
  const limits = groups.reduce<number[]>((acc, g) => {
    const used = acc.reduce((a, n) => a + n, 0);
    return [...acc, Math.min(g.count, Math.max(0, MAX_TILES - used))];
  }, []);
  return (
    <div className="space-y-3">
      <div className={clsx(PAPER, "p-4")}>
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 font-bold">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-soft">
              <Icon className="size-4" />
            </span>
            <span className="truncate">
              {info.label}
              {multi && <span className="font-normal text-muted"> · {firstName}</span>}
            </span>
          </p>
          <span className="shrink-0 rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok">
            ว่าง {total} {info.unit}
          </span>
        </div>
        <div className="mt-3 space-y-3">
          {groups.map((g, gi) => {
            const codes = groupCodes(draft, g, limits[gi]);
            const tone = toneOf(draft, g.id);
            return (
              <div key={g.id}>
                <p className="mb-1.5 flex min-w-0 items-center gap-1.5 text-xs">
                  <i className={clsx("size-3 shrink-0 rounded-[4px] border-2", tone)} />
                  <b className="truncate">{g.name || "ยังไม่ตั้งชื่อ"}</b>
                  <span className="shrink-0 text-muted">
                    · ฿{money(g.price)} {PERIOD_LABEL[g.period]}
                  </span>
                </p>
                {g.floors && <FloorRows spec={g.floors[""] ?? NO_FLOORS} codes={groupCodes(draft, g)} tone={tone} maxFloors={6} />}
                <div className={clsx("grid grid-cols-5 gap-1 sm:grid-cols-6", g.floors && "hidden")}>
                  {codes.map((c, i) => (
                    <span
                      key={c}
                      className={clsx("unit-pop truncate rounded-md border-2 px-0.5 py-1.5 text-center text-[10px] leading-none font-bold", tone)}
                      style={{ ["--i" as string]: i }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
                {multi && (
                  <p className="mt-1 text-[11px] text-muted">
                    {branchNames(draft)
                      .map((n, i) => `${n.trim() || `สาขาที่ ${i + 1}`} ${branchCounts(g, draft)[i]}`)
                      .join(" · ")}
                  </p>
                )}
                {!g.floors && g.count > codes.length && (
                  <p className="mt-1 text-[11px] text-muted">
                    และอีก {g.count - codes.length} {info.unit}
                  </p>
                )}
              </div>
            );
          })}
          {!groups.length && <p className="py-6 text-center text-sm text-ink/40">เพิ่มแบบแรกทางซ้าย แล้วช่องจะขึ้นตรงนี้</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label={multi ? "ทั้งหมดทุกสาขา" : "ทั้งหมด"} value={`${total} ${info.unit}`} />
        {monthly > 0 ? (
          <Stat label="ถ้าเช่าเต็ม" value={`฿${money(monthly)}`} sub="ต่อเดือน" strong />
        ) : shortOnes.length ? (
          <Stat
            label="ราคาเริ่มต้น"
            value={`฿${money(Math.min(...shortOnes.map((g) => g.price)))}`}
            sub={PERIOD_LABEL[shortOnes[0].period]}
            strong
          />
        ) : (
          <Stat label="รวมทุกหมวด" value={`${draft.groups.reduce((a, g) => a + sum(g), 0)} ${unitWord(draft)}`} />
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={clsx("rounded-2xl px-3.5 py-3", strong ? "bg-ink text-white" : "bg-white ring-1 ring-line")}>
      <p className={clsx("text-xs", strong ? "text-white/60" : "text-muted")}>{label}</p>
      <p className={clsx("tabular mt-0.5 text-lg leading-tight font-bold", strong && "text-brand")}>
        {value}
        {sub && <span className={clsx("ml-1 text-xs font-medium", strong ? "text-white/60" : "text-muted")}>{sub}</span>}
      </p>
    </div>
  );
}

/* ===== บิล / ใบจองตัวอย่าง ===== */

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className={clsx("text-right", strong && "font-semibold")}>{children}</span>
    </div>
  );
}

function PayBox({ draft, mark }: { draft: Draft; mark: boolean }) {
  const b = draft.billing;
  const has = b.promptpay || b.bankAccount;
  if (!has && !mark) return null;
  return (
    <div className={clsx("mt-4 rounded-xl px-3.5 py-3 text-sm transition-colors", mark ? "bg-brand" : "bg-canvas")}>
      <p className="font-semibold">โอนเงินได้ที่</p>
      {has ? (
        <>
          {b.promptpay && <p>พร้อมเพย์ {b.promptpay}</p>}
          {b.bankAccount && (
            <p>
              {bankLine({ ...b, bank: b.bank || "ธนาคาร", bankAccountName: "" })}
              {b.bankAccountName.trim() && (
                <>
                  <br />
                  ชื่อบัญชี {b.bankAccountName.trim()}
                </>
              )}
            </p>
          )}
        </>
      ) : (
        <p className="text-ink/45">พร้อมเพย์ หรือเลขบัญชีที่กรอก</p>
      )}
      {b.taxId && <p className="mt-1 text-xs text-ink/60">เลขผู้เสียภาษี {b.taxId}</p>}
    </div>
  );
}

function BillPreview({ draft, mark }: { draft: Draft; mark?: string }) {
  const g = draft.groups.find((x) => x.period === "month");
  if (!g && draftFlows(draft).daily && !draftFlows(draft).booking) return <DailyReceipt draft={draft} mark={mark === "payment"} />;
  if (!g && draft.groups.length) return <BookingPreview draft={draft} mark={mark === "payment" ? "payment" : undefined} />;
  const code = sampleCode(draft, g);
  const price = g?.price || 0;
  // ค่าน้ำค่าไฟตามมิเตอร์ (เฉพาะห้องรายเดือน) ใส่หน่วยตัวอย่างให้เห็นว่าคิดอย่างไร
  const meters = hasMonthlyRooms(draft)
    ? (
        [
          ["ค่าน้ำ", 10, draft.billing.waterRate],
          ["ค่าไฟ", 100, draft.billing.electricRate],
        ] as const
      ).flatMap(([label, used, r]) => {
        const rate = parseRate(r);
        return rate || mark === "utilities" ? [{ label, used, rate, amount: (rate ?? 0) * used }] : [];
      })
    : [];
  const sum = price + meters.reduce((a, m) => a + m.amount, 0);
  const b = draft.billing;
  const billing = mark === "billing";
  const day = typeof b.billDay === "number" ? b.billDay : 15;
  // วันครบกำหนด = วันตัดรอบ + จ่ายภายในกี่วัน (ข้ามเดือนได้)
  const due = new Date(Date.UTC(2027, 0, day + b.dueDays));
  const dueText = `${due.getUTCDate()} ${due.getUTCMonth() === 0 ? "ม.ค." : "ก.พ."} 70`;
  return (
    <div className={PAPER}>
      <Letterhead draft={draft} label="ใบวางบิล" />
      <div className="mt-4 space-y-1.5">
        <Row label="ผู้เช่า">คุณสมชาย · {code}</Row>
        <Row label="ออกบิล">
          <Mark on={billing}>
            {day} ม.ค. 70{b.billDay === "start" && " (ตามวันเริ่มสัญญา)"}
          </Mark>
        </Row>
        <Row label="จ่ายภายใน" strong>
          <Mark on={billing}>{dueText}</Mark>
        </Row>
      </div>
      <div className="mt-4 border-t border-dashed border-line pt-3">
        <div className="flex justify-between gap-3 text-sm">
          <span className="min-w-0 truncate">
            ค่าเช่า {g?.name || ""} {PERIOD_LABEL[g?.period ?? "month"]}
          </span>
          <span className="tabular">{money(price)}</span>
        </div>
        {meters.map((m) => (
          <div key={m.label} className="mt-1 flex justify-between gap-3 text-sm">
            <span className="min-w-0">
              <Mark on={mark === "utilities"}>
                {m.label} {m.used} หน่วย{m.rate ? ` × ${m.rate}` : ""}
              </Mark>
            </span>
            <span className={clsx("tabular", !m.rate && "text-ink/30")}>
              <Mark on={mark === "utilities"}>{money(m.amount)}</Mark>
            </span>
          </div>
        ))}
        <div className="mt-3 flex items-end justify-between">
          <span className="font-semibold">รวม</span>
          <span className="tabular text-2xl font-bold">฿{money(sum)}</span>
        </div>
      </div>
      <PayBox draft={draft} mark={mark === "payment"} />
      {(b.depositMonths > 0 || billing) && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          <Mark on={billing}>
            {b.depositMonths > 0
              ? `ตอนทำสัญญาเก็บเงินประกัน ${b.depositMonths} เดือน (฿${money(price * b.depositMonths)}) แยกจากรายได้`
              : "ไม่เก็บเงินประกันตอนทำสัญญา"}
          </Mark>
        </p>
      )}
    </div>
  );
}

/** ใบจองตัวอย่าง (ของเช่ารายวัน) */
function BookingPreview({ draft, mark }: { draft: Draft; mark?: "fees" | "payment" }) {
  const g = draft.groups.find((x) => groupFlow(x) === "booking") ?? draft.groups.find((x) => x.period !== "month") ?? draft.groups[0];
  const code = sampleCode(draft, g);
  const n = 2;
  const rent = (g?.price || 0) * n;
  const deposit = g?.deposit || 0;
  const fees = mark === "fees";
  return (
    <div className={PAPER}>
      <Letterhead draft={draft} label="ใบจอง" />
      <div className="mt-4 space-y-1.5">
        <Row label="ผู้เช่า">คุณสมชาย · {code}</Row>
        <Row label="รับของ">5 ม.ค. 70</Row>
        <Row label="คืนของ" strong>
          7 ม.ค. 70
        </Row>
      </div>
      <div className="mt-4 space-y-1 border-t border-dashed border-line pt-3 text-sm">
        <div className="flex justify-between gap-3">
          <span className="min-w-0 truncate">
            ค่าเช่า {g?.name || ""} {n} วัน
          </span>
          <span className="tabular">{money(rent)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span>
            <Mark on={fees}>มัดจำ</Mark> (ได้คืนตอนคืนของ)
          </span>
          <span className="tabular">
            <Mark on={fees}>{money(deposit)}</Mark>
          </span>
        </div>
        <div className="flex items-end justify-between pt-2">
          <span className="font-semibold">รวม</span>
          <span className="tabular text-2xl font-bold">฿{money(rent + deposit)}</span>
        </div>
      </div>
      <PayBox draft={draft} mark={mark === "payment"} />
      {((g?.lateFee ?? 0) > 0 || fees) && (
        <p className="mt-3 text-xs text-muted">
          <Mark on={fees}>
            {(g?.lateFee ?? 0) > 0 ? `คืนช้า ปรับ ฿${money(g!.lateFee!)} ต่อวัน หักจากมัดจำ` : "คืนช้า ไม่มีค่าปรับ"}
          </Mark>
        </p>
      )}
    </div>
  );
}

/** ใบเสร็จค่าเช่ารายวันตัวอย่าง (แผงตลาด ที่จอดรถรายวัน) */
function DailyReceipt({ draft, mark = false }: { draft: Draft; mark?: boolean }) {
  const g = draft.groups.find((x) => groupFlow(x) === "daily");
  return (
    <div className={PAPER}>
      <Letterhead draft={draft} label="ใบเสร็จ" />
      <div className="mt-4 space-y-1.5">
        <Row label="ผู้เช่า">คุณสมชาย · {sampleCode(draft, g)}</Row>
        <Row label="วันที่">5 ม.ค. 70</Row>
      </div>
      <div className="mt-4 border-t border-dashed border-line pt-3">
        <div className="flex justify-between gap-3 text-sm">
          <span className="min-w-0 truncate">ค่าเช่า {g?.name || ""} 1 วัน</span>
          <span className="tabular">{money(g?.price || 0)}</span>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <span className="font-semibold">รับเงินแล้ว</span>
          <span className="tabular text-2xl font-bold">฿{money(g?.price || 0)}</span>
        </div>
      </div>
      {mark && <PayBox draft={draft} mark />}
    </div>
  );
}

/** หน้าสุดท้าย: เอกสารที่ผู้เช่าจะได้รับ จากชื่อร้าน ราคา และบัญชีจริง (มีหลายวิธีเช่า = หลายใบ) */
export function SampleDocs({ draft, onAddAccount }: { draft: Draft; onAddAccount: () => void }) {
  const flows = draftFlows(draft);
  const docs: [string, ReactNode][] = [
    ...(flows.month ? [["บิลรายเดือน", <BillPreview key="m" draft={draft} />] as [string, ReactNode]] : []),
    ...(flows.booking ? [["ใบจอง", <BookingPreview key="b" draft={draft} />] as [string, ReactNode]] : []),
    ...(flows.daily ? [["ใบเสร็จรายวัน", <DailyReceipt key="d" draft={draft} />] as [string, ReactNode]] : []),
  ];
  const paid = draft.billing.promptpay.trim() || draft.billing.bankAccount.trim();
  return (
    <section aria-label="ตัวอย่างเอกสาร" className="rounded-3xl bg-brand p-4 sm:p-7">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-center sm:gap-6">
        {docs.map(([label, body]) => (
          <figure key={label} className="w-full max-w-sm sm:min-w-72 sm:flex-1">
            {docs.length > 1 && <figcaption className="mb-2 font-semibold">{label}</figcaption>}
            {body}
          </figure>
        ))}
      </div>
      {!paid && (flows.month || flows.booking) && (
        <div className="mx-auto mt-4 flex max-w-sm flex-col gap-2 text-center sm:mt-5">
          <p className="text-sm font-medium">บิลยังไม่มีบัญชีให้ผู้เช่าโอน</p>
          <button type="button" onClick={onAddAccount} className="btn btn-primary">
            ใส่บัญชีรับเงิน
          </button>
        </div>
      )}
    </section>
  );
}

/* ===== การแจ้งเตือน: หน้าตาแบบรายการแจ้งเตือนในแอป ===== */

function AlertsPreview({ draft }: { draft: Draft }) {
  const c = draft.contract;
  const g = draft.groups.find((x) => x.period === "month") ?? draft.groups[0];
  const real = g ? groupCodes(draft, g, 3) : [];
  const codes = real.length ? real : g ? [sampleCode(draft, g)] : ["A-01", "A-02", "A-03"];
  return (
    <div className={clsx(PAPER, "p-0")}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="flex items-center gap-2 font-bold">
          <BellRing className="size-4" /> แจ้งเตือน
        </p>
        <span className="grid size-5 place-items-center rounded-full bg-bad text-[11px] font-bold text-white">2</span>
      </div>
      <ul className="divide-y divide-line">
        <Notice
          icon={ReceiptText}
          tone="bg-brand"
          title={
            <>
              อีก <Mark on>{c.dueSoonDays} วัน</Mark> ถึงเวลาออกบิล
            </>
          }
          body={`${codes.join(", ")} · กดเพื่อออกบิลทั้งหมดในครั้งเดียว`}
        />
        <Notice
          icon={FileClock}
          tone="bg-warn-soft text-warn"
          title={
            <>
              สัญญา {codes[0]} จะหมดใน <Mark on>{c.expiringSoonDays} วัน</Mark>
            </>
          }
          body="คุณสมชาย · ชวนต่อสัญญา หรือเตรียมหาผู้เช่าใหม่"
        />
      </ul>
    </div>
  );
}

function Notice({ icon: Icon, tone, title, body }: { icon: LucideIcon; tone: string; title: ReactNode; body: string }) {
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <span className={clsx("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-sm leading-snug font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-snug text-muted">{body}</p>
      </div>
    </li>
  );
}

/* ===== ป้ายกิจการ (ใช้ในหน้าตั้งค่าเสร็จ) ===== */

export function BusinessTag({ draft }: { draft: Draft }) {
  const types = BUSINESS_TYPES.filter((t) => draft.business.types.includes(t.key));
  const all = draft.groups.flatMap((g) => groupCodes(draft, g).map((c) => ({ c, g: g.id })));
  const sum = (g: Draft["groups"][number]) => branchCounts(g, draft).reduce((a, n) => a + n, 0);
  const total = draft.groups.reduce((a, g) => a + sum(g), 0);
  const monthly = draft.groups.filter((g) => g.period === "month").reduce((a, g) => a + sum(g) * g.price, 0);
  const others = draft.groups.filter((g) => g.period !== "month" && g.count > 0 && g.price > 0);

  return (
    <div className="tag-idle">
      <svg aria-hidden className="mx-auto block h-12 w-6 overflow-visible" viewBox="0 0 24 48">
        <path d="M12 0 C 5 16, 19 32, 12 48" fill="none" stroke="#1b1a17" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <div className="big-tag relative -mt-2 bg-[#1b1a17] px-6 pt-14 pb-7 text-white">
        <span aria-hidden className="absolute top-5 left-1/2 size-5 -translate-x-1/2 rounded-full bg-brand" />
        <p className={clsx("text-2xl leading-snug font-bold break-words", !draft.business.name && "text-white/30")}>
          {draft.business.name || "ชื่อกิจการของคุณ"}
        </p>
        {types.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1.5">
            {types.map((t) => (
              <span key={t.key} className="rounded-full bg-white/10 px-2.5 py-0.5 text-sm text-white/80">
                {t.label}
              </span>
            ))}
          </p>
        )}
        {draft.business.name && (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-white/60">
            <MapPin className="size-4" />
            <span className="line-clamp-2">
              {(draft.branches ?? []).length ? `${branchNames(draft).length} สาขา` : draft.branch.address.trim() || "ยังไม่ใส่ที่อยู่"}
            </span>
          </p>
        )}

        {total > 0 && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="grid grid-cols-5 gap-1">
              {all.slice(0, MAX_TILES).map(({ c, g }, i) => (
                <span
                  key={c}
                  className={clsx("unit-pop truncate rounded-md border-2 px-1 py-1 text-center text-[10px] leading-none font-bold text-ink", toneOf(draft, g))}
                  style={{ ["--i" as string]: i }}
                >
                  {c}
                </span>
              ))}
            </div>
            {total > MAX_TILES && (
              <p className="mt-1.5 text-xs text-white/50">
                และอีก {total - MAX_TILES} {unitWord(draft)}
              </p>
            )}
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-white/60">ทั้งหมด</dt>
                <dd className="tabular font-semibold">
                  {total} {unitWord(draft)} · ว่างพร้อมให้เช่า
                </dd>
              </div>
              {monthly > 0 && (
                <div className="flex justify-between">
                  <dt className="text-white/60">ถ้าเช่าเต็ม</dt>
                  <dd className="tabular font-semibold text-brand">฿{money(monthly)} ต่อเดือน</dd>
                </div>
              )}
              {others.map((g) => (
                <div key={g.id} className="flex justify-between">
                  <dt className="truncate text-white/60">{g.name || "ไม่มีชื่อ"}</dt>
                  <dd className="tabular font-semibold">
                    ฿{money(g.price)} {PERIOD_LABEL[g.period]}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
