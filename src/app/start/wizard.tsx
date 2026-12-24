"use client";

import clsx from "clsx";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CloudCheck,
  Eye,
  LogOut,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { signOut } from "@/app/actions";
import { Sheet } from "@/components/ui/client";
import {
  BUSINESS_TYPES,
  type BusinessType,
  type Draft,
  EMPTY_LOGO,
  type LogoDraft,
  addMissingGroups,
  branchCounts,
  clearDraft,
  draftFlows,
  emptyDraft,
  hasMonthlyRooms,
  isMulti,
  loadDraft,
  loadLogo,
  parseRate,
  saveDraft,
  saveLogo,
} from "@/lib/onboarding";
import { bankAccountError } from "@/lib/banks";
import { hasFloorPlan } from "@/lib/categories";
import { promptpayError, thaiIdError } from "@/lib/thai-validate";
import { actionErrorText } from "@/lib/client-errors";
import { finishOnboarding } from "./actions";
import { AlertsStep, LogoStep, ReviewStep, TermsStep } from "./contract-step";
import { Done } from "./done";
import { Intro } from "./intro";
import { PHASES } from "./phases";
import { FloorPlanStep } from "./plan-step";
import { PreviewPanel, previewTitle } from "./preview";
import {
  BillingStep,
  BranchesStep,
  BusinessStep,
  ContactStep,
  PaymentStep,
  ShortFeesStep,
  UnitsStep,
  UtilitiesStep,
  type Errors,
} from "./steps";

/**
 * ขั้นตั้งค่าแบ่งเป็น 4 ช่วง แต่ละช่วงมีหลายหน้า หน้าละเรื่องเดียว ไม่ให้ข้อมูลเยอะจนงง
 * หน้าที่ไม่เกี่ยวกับกิจการจะไม่แสดง (เช่น ร้านเช่ารายวันไม่มีหน้ารอบบิลรายเดือน)
 * หน้าที่เปลี่ยนตามข้อมูลอยู่หลังหน้าที่กำหนดมันเสมอ ลำดับหน้าที่ผ่านมาแล้วจึงไม่เลื่อน
 *
 * หลักที่ใช้ (อ้างอิงแนวทาง onboarding ที่ได้ผล เช่น Airbnb, Shopify):
 * - หน้าต้อนรับบอกว่ามีกี่ขั้น ใช้เวลาเท่าไร ได้อะไรเมื่อเสร็จ
 * - ตัวอย่างจริงจากสิ่งที่กรอก เปลี่ยนทันที (คอม: ด้านขวา · มือถือ: ปุ่ม "ตัวอย่าง")
 * - ปุ่มไปต่อติดล่างจอเสมอ ไม่ต้องเลื่อนหา · ร่างบันทึกเอง ออกกลางทางแล้วกลับมาทำต่อได้
 */

type Page = {
  key: string;
  phase: number;
  /** ชื่อสั้นๆ บนปุ่ม "ต่อไป: …" */
  title: string;
  category?: BusinessType;
  /** หน้าไม่บังคับ: ยังไม่กรอก ปุ่มเป็น "ข้ามไปก่อน" */
  empty?: (d: Draft) => boolean;
  /** กว้างเต็มจอ ไม่มีตัวอย่างด้านข้าง */
  wide?: boolean;
};

function categoriesOf(d: Draft): BusinessType[] {
  const set = new Set<BusinessType>([...d.business.types, ...d.groups.map((g) => g.category)]);
  const list = BUSINESS_TYPES.map((t) => t.key).filter((k) => set.has(k));
  return list.length ? list : ["other"];
}

function buildPages(d: Draft): Page[] {
  const flows = draftFlows(d);
  // มีสัญญา (รายเดือน หรือจองสิ่งของ) · สถานที่รายวันอย่างเดียว = ไม่มีสัญญา ข้ามขั้นสัญญา
  const contracts = flows.month || flows.booking;
  const cats = categoriesOf(d);
  const pages: Page[] = [
    { key: "business", phase: 0, title: "ชื่อกิจการ" },
    {
      key: "contact",
      phase: 0,
      title: "เบอร์โทรและที่อยู่",
      empty: (x) => !x.business.phone.trim() && !x.branch.address.trim(),
    },
    // หลายสาขาเท่านั้น: ตั้งชื่อแต่ละสาขา · ที่เดียวใช้ชื่อกิจการเลย ไม่ถามซ้ำ
    ...(isMulti(d) ? [{ key: "branches", phase: 0, title: "สาขา" }] : []),
    ...cats.map((c) => ({
      key: `units:${c}`,
      phase: 1,
      category: c,
      title: cats.length > 1 ? (BUSINESS_TYPES.find((t) => t.key === c)?.label ?? "อื่นๆ") : "รายการเช่า",
    })),
  ];
  // มีสถานที่ (หอพัก ห้องเก็บของ ที่จอดรถ แผงตลาด): ถามว่าจะจัดผังเองไหม (ระบบไม่จัดให้อัตโนมัติ) · ตัวอย่างอยู่ในหน้าเอง
  if (d.groups.some((g) => hasFloorPlan(g.category))) pages.push({ key: "floor-plan", phase: 1, title: "ผังสถานที่", wide: true });
  if (flows.month) pages.push({ key: "billing", phase: 2, title: "รอบบิล" });
  // ห้องรายเดือน (หอพัก ห้องเช่า) เท่านั้นที่คิดตามมิเตอร์
  if (hasMonthlyRooms(d))
    pages.push({
      key: "utilities",
      phase: 2,
      title: "ค่าน้ำ ค่าไฟ",
      empty: (x) => !x.billing.waterRate.trim() && !x.billing.electricRate.trim(),
    });
  if (flows.booking) pages.push({ key: "short-fees", phase: 2, title: "มัดจำและค่าปรับ" });
  pages.push(
    {
      key: "payment",
      phase: 2,
      title: "บัญชีรับเงิน",
      empty: ({ billing: b }) => ![b.promptpay, b.bank, b.bankAccount, b.bankAccountName, b.taxId].some((v) => v.trim()),
    },
  );
  if (contracts) pages.push({ key: "terms", phase: 3, title: "เงื่อนไขสัญญา" });
  if (flows.month) pages.push({ key: "alerts", phase: 3, title: "การแจ้งเตือน" });
  pages.push({ key: "logo", phase: 3, title: "โลโก้บนเอกสาร", wide: true });
  // หน้าสุดท้ายเสมอ: เห็นบิล/ใบจองที่มีชื่อร้าน ราคา และบัญชีจริง ก่อนเปิดใช้งาน
  pages.push({ key: "review", phase: 3, title: "ดูบิลตัวอย่าง", wide: true });
  return pages;
}

function validate(page: Page | undefined, d: Draft): Errors {
  const e: Errors = {};
  if (page?.key === "business") {
    if (!d.business.name.trim()) e["business.name"] = "ใส่ชื่อกิจการ ชื่อนี้จะขึ้นบนบิลและใบเสร็จ";
    if (!d.business.types.length) e["business.types"] = "เลือกอย่างน้อย 1 อย่าง เราจะเตรียมตัวอย่างให้ตรงกับกิจการ";
  }
  if (page?.key === "branches") {
    const names = new Map<string, string>();
    const check = (key: string, name: string) => {
      const n = name.trim();
      if (!n) e[key] = "ตั้งชื่อสาขา ชื่อนี้ใช้เลือกสาขาในแอป และขึ้นบนเอกสารของสาขานั้น";
      else if (names.has(n)) e[key] = `ชื่อซ้ำกับสาขาที่ ${names.get(n)} เปลี่ยนเป็นชื่ออื่น`;
      else names.set(n, String(names.size + 1));
    };
    check("branch.name", d.branch.name);
    for (const b of d.branches ?? []) check(`b.${b.id}.name`, b.name);
  }
  if (page?.key === "floor-plan" && !d.floorPlan) e.floorPlan = "เลือก 1 แบบ (เปลี่ยนใจได้ภายหลัง)";
  if (page?.key === "utilities")
    for (const k of ["waterRate", "electricRate"] as const)
      if ((parseRate(d.billing[k]) ?? 0) > 1000) e[`billing.${k}`] = "ใส่ราคาต่อ 1 หน่วย (ไม่เกิน 1,000 บาท)";
  if (page?.key === "payment") {
    const b = d.billing;
    // ใส่บัญชีแล้วต้องครบ: ผู้เช่าโอนผิดธนาคารหรือเช็กชื่อไม่ได้
    if (b.bank.trim() || b.bankAccount.trim() || b.bankAccountName.trim()) {
      if (!b.bank.trim()) e["billing.bank"] = "เลือกธนาคาร";
      const no = b.bankAccount.trim() ? bankAccountError(b.bankAccount) : "ใส่เลขบัญชี";
      if (no) e["billing.bankAccount"] = no;
      if (!b.bankAccountName.trim()) e["billing.bankAccountName"] = "ใส่ชื่อบัญชี ให้ผู้เช่าเช็กก่อนโอน";
    }
    const pp = promptpayError(d.billing.promptpay);
    if (pp) e["billing.promptpay"] = pp;
    if (d.billing.taxId.trim()) {
      const t = thaiIdError(d.billing.taxId, "เลขประจำตัวผู้เสียภาษี");
      if (t) e["billing.taxId"] = t;
    }
  }
  if (page?.category) {
    const list = d.groups.filter((g) => g.category === page.category);
    if (!list.length) e.groups = "เพิ่มอย่างน้อย 1 แบบ (ถ้าไม่ได้ให้เช่าหมวดนี้ ย้อนกลับไปเอาออกที่หน้าแรก)";
    for (const g of list) {
      if (!g.name.trim()) e[`g.${g.id}.name`] = "ใส่ชื่อ";
      if (!g.prefix.trim()) e[`g.${g.id}.prefix`] = "ใส่อักษรหน้ารหัส";
      else if (!/^[A-Z0-9]{1,6}$/.test(g.prefix)) e[`g.${g.id}.prefix`] = "ใช้ได้เฉพาะ A–Z และตัวเลข";
      else if (d.groups.some((o) => o.id !== g.id && o.prefix === g.prefix)) e[`g.${g.id}.prefix`] = "ซ้ำกับแบบอื่น เปลี่ยนเป็นอักษรอื่น";
      const counts = branchCounts(g, d);
      if (counts.reduce((a, n) => a + n, 0) < 1)
        e[`g.${g.id}.count`] = counts.length > 1 ? "ใส่จำนวนอย่างน้อย 1 สาขา" : "ใส่จำนวน";
      else if (counts.some((n) => n > 500)) e[`g.${g.id}.count`] = "สาขาละไม่เกิน 500";
      if (!(g.price > 0)) e[`g.${g.id}.price`] = "ใส่ราคา";
    }
  }
  return e;
}

export function Wizard({ ownerId, ownerName }: { ownerId?: string; ownerName?: string }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [ready, setReady] = useState(false);
  // ครั้งแรกที่เข้ามา (ยังไม่มีร่าง): แสดงหน้าต้อนรับก่อน
  const [intro, setIntro] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const [finishing, startFinish] = useTransition();
  const [finishError, setFinishError] = useState<string | null>(null);
  // สาขาแรกที่บันทึกแล้ว: หน้าเสร็จลิงก์ไปหน้าจัดผังของสาขานี้
  const [firstBranch, setFirstBranch] = useState<string>();
  const [note, setNote] = useState<string>();
  // โลโก้เก็บแยกจากร่าง (รูปใหญ่) ส่งไปพร้อมตอนกดเสร็จ
  const [logo, setLogo] = useState<LogoDraft>(EMPTY_LOGO);
  const headRef = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const step = draft.step;
  const pages = buildPages(draft);
  const page = pages[step];

  // โหลดร่างที่ค้างไว้ (กลับมาทำต่อจากขั้นเดิมได้)
  useEffect(() => {
    const d = loadDraft(ownerId);
    // ชื่อกิจการ ชื่อสาขา และรายการเช่า เจ้าของต้องพิมพ์เองเสมอ (ไม่เติมให้ กันเข้าใจผิดว่าเป็นของตัวเอง)
    // ร่างเก่าอาจค้างที่หน้า "เสร็จ" (จากรุ่นทดลอง): กลับมาที่ขั้นสุดท้ายเสมอ
    // หน้าเสร็จแสดงได้เฉพาะหลังบันทึกเข้าระบบสำเร็จในครั้งนี้เท่านั้น
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านร่างจาก localStorage ได้หลัง mount เท่านั้น
    if (d) setDraft({ ...d, step: Math.min(d.step, buildPages(d).length - 1) });
    else setIntro(true);
    const l = loadLogo(ownerId);
    if (l) setLogo(l);
    setReady(true);
  }, [ownerId]);

  // เก็บโลโก้ไว้ในเครื่อง (รีโหลดหน้าแล้วไม่หาย)
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => saveLogo(logo, ownerId), 400);
    return () => clearTimeout(t);
  }, [logo, ready, ownerId]);

  // บันทึกร่างอัตโนมัติทุกครั้งที่แก้
  useEffect(() => {
    // ตั้งค่าเสร็จ (บันทึกเข้าระบบแล้ว) หรือยังอยู่หน้าต้อนรับ: ไม่เก็บร่าง
    if (!ready || intro || draft.step >= buildPages(draft).length) return;
    const t = setTimeout(() => {
      saveDraft(draft, ownerId);
      setSaved(true);
    }, 400);
    return () => clearTimeout(t);
  }, [draft, ready, intro, ownerId]);

  const update = (fn: (d: Draft) => Draft) => {
    setSaved(false);
    setDraft((d) => fn(d));
  };

  const focusHead = () => requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }));

  const go = (to: number) => {
    update((d) => {
      // ออกจากหน้าแรก: เอาหมวดที่ไม่ได้เลือกออก แล้วใส่ตัวอย่างของหมวดที่เลือกแต่ยังไม่มี (ของเดิมไม่แตะ)
      if (d.step === 0 && to > 0 && d.business.types.length) {
        const kept = { ...d, groups: d.groups.filter((g) => d.business.types.includes(g.category)) };
        return { ...kept, step: to, groups: addMissingGroups(kept) };
      }
      return { ...d, step: to };
    });
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
    focusHead();
  };

  function next(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(page, draft);
    setErrors(errs);
    if (Object.keys(errs).length) {
      // พาไปที่ช่องแรกที่ต้องแก้ (หรือข้อความแจ้งของหน้าที่เป็นตัวเลือกใหญ่ data-step-error)
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>("[data-step-error], [aria-invalid='true']");
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        el?.focus({ preventScroll: true });
      });
      return;
    }
    if (step < pages.length - 1) return go(step + 1);
    if (allValid()) finish();
  }

  /** ตรวจทุกหน้า ถ้าหน้าไหนยังกรอกไม่ถูก พาไปหน้านั้น */
  function allValid() {
    for (const [i, pg] of pages.entries()) {
      const errs = validate(pg, draft);
      if (Object.keys(errs).length) {
        go(i);
        setErrors(errs);
        return false;
      }
    }
    return true;
  }

  // บันทึกเข้าระบบจริง สำเร็จแล้วค่อยแสดงหน้าเสร็จ
  function finish() {
    setFinishError(null);
    startFinish(async () => {
      let res;
      try {
        res = await finishOnboarding(draft, logo);
      } catch (err) {
        // เน็ตหลุดระหว่างบันทึก: แจ้งในหน้าเดิม ร่างยังอยู่ กดอีกครั้งได้
        // (ถ้าบันทึกสำเร็จไปแล้วแต่คำตอบหาย กดซ้ำจะได้ "ตั้งค่าไปแล้ว" แล้วพาไปหน้าภาพรวม)
        setFinishError(actionErrorText(err, "บันทึกการตั้งค่าไม่สำเร็จ"));
        return;
      }
      if (res?.error) {
        if (res.error.startsWith("กิจการนี้ตั้งค่าไปแล้ว")) {
          clearDraft(ownerId);
          router.push("/");
          return;
        }
        setFinishError(res.error);
        return;
      }
      setFirstBranch(res?.id);
      setNote(res?.message);
      go(pages.length);
      clearDraft(ownerId);
    });
  }

  if (step >= pages.length) return <Done draft={draft} branchId={firstBranch} note={note} />;

  // ชื่อเจ้าของ (ถ้าผู้ดูแลระบบใส่ไว้ ไม่ใช่อีเมล) ใช้ทักทาย
  const first = ownerName && !ownerName.includes("@") ? ownerName.trim().split(/\s+/)[0] : "";

  if (ready && intro)
    return (
      <Intro
        name={first}
        cancel={<CancelSetup ownerId={ownerId} />}
        onStart={() => {
          setIntro(false);
          window.scrollTo({ top: 0 });
          focusHead();
        }}
      />
    );

  const props = { draft, update, errors, headRef };
  const nextPage = pages[step + 1];
  const skip = !!nextPage && (page?.empty?.(draft) || (page?.key === "logo" && !logo.image));
  // กรอกส่วนสำคัญครบแล้ว (กิจการ สาขา รายการเช่า) = หน้าที่เหลือข้ามได้ ใช้ค่าแนะนำ
  // (หน้าก่อนสุดท้ายไม่ต้องมี: ปุ่มต่อไปก็พาไปหน้าสุดท้ายอยู่แล้ว)
  const canFinishEarly = (page?.phase ?? 0) >= 2 && step < pages.length - 2;
  const phase = page?.phase ?? 0;
  const wide = !!page?.wide;
  const progress = ((step + 1) / pages.length) * 100;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6 md:h-16">
          <span className="text-2xl font-bold tracking-tight">
            kepz<span className="text-brand-strong">.</span>
          </span>
          <div className="flex min-w-0 flex-1 justify-center">
            <Stepper phase={phase} onJump={(ph) => ph < phase && go(pages.findIndex((p) => p.phase === ph))} />
          </div>
          <span
            className={clsx("flex items-center gap-1.5 text-sm text-muted transition-opacity max-md:hidden", saved && ready ? "opacity-100" : "opacity-0")}
            aria-live="polite"
          >
            <CloudCheck className="size-4" />
            <span className="max-xl:sr-only">บันทึกร่างแล้ว</span>
          </span>
          <CancelSetup ownerId={ownerId} />
        </div>
        {/* มือถือ/แท็บเล็ต: แถบความคืบหน้าใต้หัว */}
        <div
          className="h-1.5 bg-line md:hidden"
          role="progressbar"
          aria-label="ความคืบหน้าการตั้งค่า"
          aria-valuemin={1}
          aria-valuemax={pages.length}
          aria-valuenow={step + 1}
          aria-valuetext={`หน้า ${step + 1} จาก ${pages.length}`}
        >
          <div className="h-full rounded-r-full bg-brand-strong transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <form onSubmit={next} noValidate className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:px-6 sm:pt-9 sm:pb-40">
        <div className={clsx("grid gap-10", !wide && "lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12 xl:gap-16")}>
          <div key={step} className={clsx("step-in min-w-0", !ready && "invisible")}>
            {page?.key === "business" && <BusinessStep {...props} />}
            {page?.key === "contact" && <ContactStep {...props} />}
            {page?.key === "branches" && <BranchesStep {...props} />}
            {page?.category && <UnitsStep {...props} category={page.category} />}
            {page?.key === "floor-plan" && <FloorPlanStep draft={draft} update={update} error={errors.floorPlan} headRef={headRef} />}
            {page?.key === "billing" && <BillingStep {...props} />}
            {page?.key === "utilities" && <UtilitiesStep {...props} />}
            {page?.key === "short-fees" && <ShortFeesStep {...props} />}
            {page?.key === "payment" && <PaymentStep {...props} />}
            {page?.key === "terms" && <TermsStep draft={draft} update={update} headRef={headRef} />}
            {page?.key === "alerts" && <AlertsStep draft={draft} update={update} headRef={headRef} />}
            {page?.key === "logo" && <LogoStep draft={draft} headRef={headRef} logo={logo} setLogo={setLogo} />}
            {page?.key === "review" && <ReviewStep draft={draft} update={update} headRef={headRef} logo={logo} onAddAccount={() => go(pages.findIndex((p) => p.key === "payment"))} />}
            {canFinishEarly && (
              <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-dashed border-ink/20 bg-white/70 p-4 sm:flex-row sm:items-center">
                <p className="min-w-0 flex-1 text-sm text-ink-2">
                  <span className="font-semibold text-ink">ส่วนสำคัญครบแล้ว</span> · ที่เหลือใช้ค่าแนะนำ แก้ทีหลังได้
                </p>
                <button type="button" onClick={() => allValid() && go(pages.length - 1)} className="btn btn-outline shrink-0">
                  ข้ามไปหน้าสุดท้าย
                </button>
              </div>
            )}
            {finishError && (
              <p role="alert" className="mt-6 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
                {finishError}
              </p>
            )}
          </div>
          {!wide && page && (
            <aside className="hidden lg:block">
              {/* ตัวอย่างสูงเกินจอ: เลื่อนในกรอบเองได้ ไม่จมใต้แถบปุ่มล่าง */}
              <div className="sticky top-24 max-h-[calc(100dvh-12rem)] overflow-y-auto overscroll-contain rounded-[1.75rem] [scrollbar-width:thin]">
                <PreviewPanel draft={draft} pageKey={page.key} />
              </div>
            </aside>
          )}
        </div>

        {/* แถบปุ่มติดล่างจอ (ทุกขนาดจอ): ไม่ต้องเลื่อนหาปุ่มไปต่อ อยู่ใกล้นิ้วบนมือถือ */}
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 shadow-[0_-12px_30px_-24px_rgb(0_0_0/0.35)] backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
            {step > 0 && (
              <button
                type="button"
                onClick={() => go(step - 1)}
                className="btn btn-outline h-12 w-12 shrink-0 px-0 text-base md:w-auto md:px-4"
                aria-label="ย้อนกลับ"
              >
                <ArrowLeft className="size-5" />
                <span className="max-md:hidden">ย้อนกลับ</span>
              </button>
            )}
            {!wide && page && (
              <Sheet
                trigger={
                  <>
                    <Eye className="size-5" />
                    <span>ตัวอย่าง</span>
                  </>
                }
                triggerClassName="btn btn-outline h-12 shrink-0 px-3.5 text-base lg:hidden"
                title={previewTitle(draft, page.key)}
                description="ตัวอย่าง · เปลี่ยนตามที่คุณกรอก"
              >
                {() => <PreviewPanel draft={draft} pageKey={page.key} bare />}
              </Sheet>
            )}
            <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
              <div className="h-2 w-full max-w-56 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-ink transition-[width] duration-500" style={{ width: `${progress}%` }} />
              </div>
              <span className="tabular shrink-0 text-sm text-muted">
                หน้า {step + 1} จาก {pages.length}
              </span>
            </div>
            <button
              type="submit"
              disabled={finishing}
              className={clsx("btn h-12 min-w-0 flex-1 px-5 text-base md:flex-none md:px-6", nextPage ? "btn-primary" : "btn-brand")}
            >
              {finishing ? (
                "กำลังบันทึก…"
              ) : !nextPage ? (
                <>
                  <Check className="size-5" strokeWidth={2.5} /> เสร็จแล้ว เปิดใช้งาน
                </>
              ) : skip ? (
                <>
                  ข้ามไปก่อน <ArrowRight className="size-5" />
                </>
              ) : (
                <>
                  <span>
                    ต่อไป<span className="max-md:hidden">: {nextPage.title}</span>
                  </span>
                  <ArrowRight className="size-5 shrink-0" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** ปุ่ม "ออก ทำต่อทีหลัง": บอกว่าร่างไม่หาย แล้วออกจากระบบกลับหน้าเข้าสู่ระบบ (ร่างเก็บไว้ในเครื่องนี้) */
export function CancelSetup({ ownerId }: { ownerId?: string }) {
  const router = useRouter();
  const [leaving, startLeave] = useTransition();
  const leave = () =>
    startLeave(async () => {
      try {
        // ออกจากระบบแล้ว server action พาไปหน้าเข้าสู่ระบบเอง
        if (ownerId) return await signOut();
      } catch {
        // เน็ตหลุด/ยังไม่ต่อฐานข้อมูล: พาไปหน้าเข้าสู่ระบบเหมือนกัน
      }
      router.replace("/login");
    });
  return (
    <Sheet
      trigger={
        <>
          <LogOut className="size-4" />
          <span>ออก ทำต่อทีหลัง</span>
        </>
      }
      triggerClassName="btn btn-outline h-10 min-h-10 shrink-0 rounded-full px-3.5"
      title="ออกก่อน แล้วทำต่อทีหลัง"
      description="ข้อมูลที่กรอกไว้ไม่หาย"
    >
      {(close) => (
        <div>
          <ul className="space-y-2.5 text-[15px] leading-relaxed">
            <li className="flex gap-2.5">
              <CloudCheck className="mt-0.5 size-5 shrink-0 text-ok" />
              <span>บันทึกร่างไว้ในเครื่องนี้แล้ว</span>
            </li>
            <li className="flex gap-2.5">
              <ArrowRight className="mt-0.5 size-5 shrink-0 text-muted" />
              <span>เข้าสู่ระบบอีกครั้งด้วยเครื่องนี้ แล้วทำต่อจากหน้าเดิมได้เลย</span>
            </li>
          </ul>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className="btn btn-outline h-12 text-base">
              ตั้งค่าต่อ
            </button>
            <button type="button" onClick={leave} disabled={leaving} className="btn btn-primary h-12 text-base">
              <LogOut className="size-5" />
              {leaving ? "กำลังออก…" : "ออก ทำต่อทีหลัง"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** แถบขั้นตอน (แท็บเล็ตขึ้นไป): 4 ช่วง กดย้อนไปช่วงที่ทำแล้วได้ · จอกลางแสดงชื่อเฉพาะช่วงปัจจุบัน */
function Stepper({ phase, onJump }: { phase: number; onJump: (i: number) => void }) {
  return (
    <ol className="hidden items-center gap-1 md:flex" aria-label="ขั้นตอนการตั้งค่า">
      {PHASES.map(({ label }, i) => {
        const done = i < phase;
        const current = i === phase;
        return (
          <li key={label} className="flex items-center gap-1">
            {i > 0 && <span className={clsx("h-0.5 w-5 rounded-full xl:w-7", i <= phase ? "bg-ink" : "bg-line")} />}
            <button
              type="button"
              onClick={() => onJump(i)}
              disabled={!done}
              aria-current={current ? "step" : undefined}
              aria-label={`ขั้นที่ ${i + 1} ${label}${done ? " (เสร็จแล้ว กดเพื่อกลับไปแก้)" : ""}`}
              className={clsx(
                "flex items-center gap-2 rounded-full py-1 pr-1 pl-1 text-sm font-medium transition lg:pr-3",
                current && "pr-3",
                done && "hover:bg-ink/5",
                current ? "text-ink" : done ? "text-ink-2" : "text-muted",
              )}
            >
              <span
                className={clsx(
                  "grid size-7 place-items-center rounded-full text-xs font-bold",
                  done && "bg-ink text-brand",
                  current && "bg-brand text-ink ring-2 ring-ink",
                  !done && !current && "border-2 border-line text-muted",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={clsx(!current && "max-lg:hidden")}>{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
