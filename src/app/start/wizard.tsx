"use client";

import clsx from "clsx";
import { ArrowLeft, Check, CloudCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  BUSINESS_TYPES,
  type BusinessType,
  type Draft,
  EMPTY_LOGO,
  type LogoDraft,
  addMissingGroups,
  clearDraft,
  draftMode,
  emptyDraft,
  loadDraft,
  saveDraft,
} from "@/lib/onboarding";
import { actionErrorText } from "@/lib/client-errors";
import { finishOnboarding } from "./actions";
import {
  ClausePreview,
  LogoStep,
  ReviewStep,
  TermsStep,
  AlertsStep,
} from "./contract-step";
import { Done } from "./done";
import { Preview } from "./preview";
import {
  BillingStep,
  BusinessStep,
  ContactStep,
  PaymentStep,
  ShortFeesStep,
  UnitsStep,
  type Errors,
} from "./steps";

/**
 * ขั้นตั้งค่าแบ่งเป็น 4 ช่วง แต่ละช่วงมีหลายหน้า หน้าละเรื่องเดียว ไม่ให้ข้อมูลเยอะจนงง
 * หน้าที่ไม่เกี่ยวกับกิจการจะไม่แสดง (เช่น ร้านเช่ารายวันไม่มีหน้ารอบบิลรายเดือน)
 * หน้าที่เปลี่ยนตามข้อมูลอยู่หลังหน้าที่กำหนดมันเสมอ ลำดับหน้าที่ผ่านมาแล้วจึงไม่เลื่อน
 */
const PHASES = ["กิจการ", "ทรัพย์สิน", "การเก็บเงิน", "สัญญาและเอกสาร"];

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
  const set = new Set<BusinessType>([
    ...d.business.types,
    ...d.groups.map((g) => g.category),
  ]);
  const list = BUSINESS_TYPES.map((t) => t.key).filter((k) => set.has(k));
  return list.length ? list : ["other"];
}

function buildPages(d: Draft): Page[] {
  const mode = draftMode(d);
  const cats = categoriesOf(d);
  const pages: Page[] = [
    { key: "business", phase: 0, title: "ชื่อกิจการ" },
    {
      key: "contact",
      phase: 0,
      title: "เบอร์โทรและที่อยู่",
      empty: (x) => !x.business.phone.trim() && !x.branch.address.trim(),
    },
    ...cats.map((c) => ({
      key: `units:${c}`,
      phase: 1,
      category: c,
      title:
        cats.length > 1
          ? (BUSINESS_TYPES.find((t) => t.key === c)?.label ?? "อื่นๆ")
          : "ทรัพย์สินที่ให้เช่า",
    })),
  ];
  if (mode !== "short")
    pages.push({ key: "billing", phase: 2, title: "รอบบิล" });
  if (mode !== "month")
    pages.push({ key: "short-fees", phase: 2, title: "มัดจำและค่าปรับ" });
  pages.push(
    {
      key: "payment",
      phase: 2,
      title: "ช่องทางรับเงิน",
      empty: (x) =>
        !x.billing.promptpay.trim() &&
        !x.billing.bank.trim() &&
        !x.billing.bankAccount.trim() &&
        !x.billing.taxId.trim(),
    },
    { key: "terms", phase: 3, title: "เงื่อนไขสัญญา" },
  );
  if (mode !== "short")
    pages.push({ key: "alerts", phase: 3, title: "การแจ้งเตือน" });
  pages.push(
    { key: "logo", phase: 3, title: "โลโก้บนเอกสาร", wide: true },
    { key: "review", phase: 3, title: "ตรวจสัญญา", wide: true },
  );
  return pages;
}

function validate(page: Page | undefined, d: Draft): Errors {
  const e: Errors = {};
  if (page?.key === "business") {
    if (!d.business.name.trim())
      e["business.name"] = "ใส่ชื่อกิจการ ชื่อนี้จะขึ้นบนบิลและใบเสร็จ";
    if (!d.business.types.length)
      e["business.types"] =
        "เลือกอย่างน้อย 1 อย่าง เราจะเตรียมตัวอย่างให้ตรงกับกิจการ";
  }
  if (page?.category) {
    const list = d.groups.filter((g) => g.category === page.category);
    if (!list.length)
      e.groups =
        "เพิ่มอย่างน้อย 1 แบบ (ถ้าไม่ได้ให้เช่าหมวดนี้ ย้อนกลับไปเอาออกที่หน้าแรก)";
    for (const g of list) {
      if (!g.name.trim()) e[`g.${g.id}.name`] = "ใส่ชื่อ";
      if (!g.prefix.trim()) e[`g.${g.id}.prefix`] = "ใส่อักษรหน้ารหัส";
      else if (!/^[A-Z0-9]{1,6}$/.test(g.prefix))
        e[`g.${g.id}.prefix`] = "ใช้ได้เฉพาะ A–Z และตัวเลข";
      else if (d.groups.some((o) => o.id !== g.id && o.prefix === g.prefix))
        e[`g.${g.id}.prefix`] = "ซ้ำกับแบบอื่น เปลี่ยนเป็นอักษรอื่น";
      if (g.count < 1) e[`g.${g.id}.count`] = "อย่างน้อย 1";
      if (!(g.price > 0)) e[`g.${g.id}.price`] = "ใส่ราคา";
    }
  }
  return e;
}

export function Wizard({ ownerId }: { ownerId?: string }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const [finishing, startFinish] = useTransition();
  const [finishError, setFinishError] = useState<string | null>(null);
  // โลโก้เก็บแค่ในหน้านี้ (รูปใหญ่เกินจะเก็บในร่าง) ส่งไปพร้อมตอนกดเสร็จ
  const [logo, setLogo] = useState<LogoDraft>(EMPTY_LOGO);
  const headRef = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const step = draft.step;
  const pages = buildPages(draft);
  const page = pages[step];

  // โหลดร่างที่ค้างไว้ (กลับมาทำต่อจากขั้นเดิมได้)
  useEffect(() => {
    const d = loadDraft(ownerId);
    // ร่างเก่าอาจค้างที่หน้า "เสร็จ" (จากรุ่นทดลอง): กลับมาที่ขั้นสุดท้ายเสมอ
    // หน้าเสร็จแสดงได้เฉพาะหลังบันทึกเข้าระบบสำเร็จในครั้งนี้เท่านั้น
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านร่างจาก localStorage ได้หลัง mount เท่านั้น
    if (d) setDraft({ ...d, step: Math.min(d.step, buildPages(d).length - 1) });
    setReady(true);
  }, [ownerId]);

  // บันทึกร่างอัตโนมัติทุกครั้งที่แก้
  useEffect(() => {
    // ตั้งค่าเสร็จ (บันทึกเข้าระบบแล้ว): ไม่เก็บร่างอีก
    if (!ready || draft.step >= buildPages(draft).length) return;
    const t = setTimeout(() => {
      saveDraft(draft, ownerId);
      setSaved(true);
    }, 400);
    return () => clearTimeout(t);
  }, [draft, ready, ownerId]);

  const update = (fn: (d: Draft) => Draft) => {
    setSaved(false);
    setDraft((d) => fn(d));
  };

  const go = (to: number) => {
    update((d) => {
      // ออกจากหน้าแรก: เอาหมวดที่ไม่ได้เลือกออก แล้วใส่ตัวอย่างของหมวดที่เลือกแต่ยังไม่มี (ของเดิมไม่แตะ)
      if (d.step === 0 && to > 0 && d.business.types.length) {
        const kept = {
          ...d,
          groups: d.groups.filter((g) => d.business.types.includes(g.category)),
        };
        return { ...kept, step: to, groups: addMissingGroups(kept) };
      }
      return { ...d, step: to };
    });
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() =>
      headRef.current?.focus({ preventScroll: true }),
    );
  };

  function next(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(page, draft);
    setErrors(errs);
    if (Object.keys(errs).length) {
      // พาไปที่ช่องแรกที่ต้องแก้
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
      );
      return;
    }
    if (step < pages.length - 1) return go(step + 1);
    // ขั้นสุดท้าย: บันทึกเข้าระบบจริง สำเร็จแล้วค่อยแสดงหน้าเสร็จ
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
      go(step + 1);
      clearDraft(ownerId);
    });
  }

  if (step >= pages.length) return <Done draft={draft} />;

  const props = { draft, update, errors, headRef };
  const nextPage = pages[step + 1];
  const nextLabel = !nextPage
    ? "เสร็จแล้ว เปิดใช้งาน"
    : page?.empty?.(draft) || (page?.key === "logo" && !logo.image)
      ? "ข้ามไปก่อน"
      : `ต่อไป: ${nextPage.title}`;
  const phase = page?.phase ?? 0;
  const inPhase = pages.filter((p) => p.phase === phase);
  const wide = !!page?.wide;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/welcome" className="text-2xl font-bold tracking-tight">
            kepz<span className="text-brand-strong">.</span>
          </Link>
          <Stepper
            phase={phase}
            onJump={(ph) =>
              ph < phase && go(pages.findIndex((p) => p.phase === ph))
            }
          />
          <span
            className={clsx(
              "flex items-center gap-1.5 text-sm text-muted transition-opacity",
              saved && ready ? "opacity-100" : "opacity-0",
            )}
            aria-live="polite"
          >
            <CloudCheck className="size-4" />
            <span className="max-sm:sr-only">บันทึกร่างแล้ว</span>
          </span>
        </div>
        {/* มือถือ: แถบความคืบหน้า */}
        <div className="h-1 bg-line md:hidden">
          <div
            className="h-full bg-ink transition-[width] duration-500"
            style={{ width: `${((step + 1) / pages.length) * 100}%` }}
          />
        </div>
      </header>

      <form
        onSubmit={next}
        noValidate
        className="mx-auto max-w-6xl px-4 pt-6 pb-36 sm:px-6 sm:pt-10 lg:pb-16"
      >
        <p className="mb-2 text-sm font-medium text-muted md:hidden">
          ขั้นที่ {phase + 1} จาก {PHASES.length} · {PHASES[phase]}
          {inPhase.length > 1 &&
            ` (${inPhase.indexOf(page!) + 1}/${inPhase.length})`}
        </p>
        <div
          className={clsx(
            "grid gap-10",
            !wide && "lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14",
          )}
        >
          <div
            key={step}
            className={clsx("step-in min-w-0", !ready && "invisible")}
          >
            {/* ช่วงนี้มีหลายหน้า: บอกว่าอยู่หน้าไหน (คอม) */}
            {inPhase.length > 1 && (
              <p className="mb-3 hidden text-sm font-semibold text-muted md:block">
                {PHASES[phase]} · หน้า {inPhase.indexOf(page!) + 1} จาก{" "}
                {inPhase.length}
              </p>
            )}
            {page?.key === "business" && <BusinessStep {...props} />}
            {page?.key === "contact" && <ContactStep {...props} />}
            {page?.category && (
              <UnitsStep {...props} category={page.category} />
            )}
            {page?.key === "billing" && <BillingStep {...props} />}
            {page?.key === "short-fees" && <ShortFeesStep {...props} />}
            {page?.key === "payment" && <PaymentStep {...props} />}
            {page?.key === "terms" && (
              <TermsStep draft={draft} update={update} headRef={headRef} />
            )}
            {page?.key === "alerts" && (
              <AlertsStep draft={draft} update={update} headRef={headRef} />
            )}
            {page?.key === "logo" && (
              <LogoStep
                draft={draft}
                headRef={headRef}
                logo={logo}
                setLogo={setLogo}
              />
            )}
            {page?.key === "review" && (
              <ReviewStep
                draft={draft}
                update={update}
                headRef={headRef}
                logo={logo}
              />
            )}
            {finishError && (
              <p
                role="alert"
                className="mt-6 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad"
              >
                {finishError}
              </p>
            )}

            {/* ปุ่มบนคอม: อยู่ท้ายฟอร์ม */}
            <div className="mt-10 hidden items-center justify-between gap-3 lg:flex">
              <BackButton step={step} onBack={() => go(step - 1)} />
              <button
                type="submit"
                disabled={finishing}
                className="btn btn-primary h-12 px-6 text-base"
              >
                {finishing ? "กำลังบันทึก…" : nextLabel}
              </button>
            </div>
          </div>
          {!wide && (
            <aside className="hidden lg:block">
              <div className="sticky top-24">
                {page?.key === "terms" || page?.key === "alerts" ? (
                  <ClausePreview draft={draft} />
                ) : (
                  <Preview draft={draft} step={phase} />
                )}
              </div>
            </aside>
          )}
        </div>

        {/* ปุ่มบนมือถือ: ติดล่างจอ ใกล้นิ้ว */}
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 pb-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <BackButton step={step} onBack={() => go(step - 1)} compact />
            <button
              type="submit"
              disabled={finishing}
              className="btn btn-primary h-12 flex-1 text-base"
            >
              {finishing ? "กำลังบันทึก…" : nextLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function BackButton({
  step,
  onBack,
  compact,
}: {
  step: number;
  onBack: () => void;
  compact?: boolean;
}) {
  if (step === 0) return compact ? null : <span />;
  return (
    <button
      type="button"
      onClick={onBack}
      className={clsx("btn btn-ghost h-12", compact && "w-12 px-0")}
      aria-label="ย้อนกลับ"
    >
      <ArrowLeft className="size-5" />
      {!compact && "ย้อนกลับ"}
    </button>
  );
}

/** แถบขั้นตอน (คอม/แท็บเล็ต): 4 ช่วง กดย้อนไปช่วงที่ทำแล้วได้ */
function Stepper({
  phase,
  onJump,
}: {
  phase: number;
  onJump: (i: number) => void;
}) {
  return (
    <ol
      className="hidden items-center gap-1 md:flex"
      aria-label="ขั้นตอนการตั้งค่า"
    >
      {PHASES.map((label, i) => {
        const done = i < phase;
        const current = i === phase;
        return (
          <li key={label} className="flex items-center gap-1">
            {i > 0 && (
              <span
                className={clsx(
                  "h-0.5 w-6 rounded-full",
                  i <= phase ? "bg-ink" : "bg-line",
                )}
              />
            )}
            <button
              type="button"
              onClick={() => onJump(i)}
              disabled={!done}
              aria-current={current ? "step" : undefined}
              className={clsx(
                "flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-medium transition",
                done && "hover:bg-ink/5",
                current ? "text-ink" : done ? "text-ink-2" : "text-muted",
              )}
            >
              <span
                className={clsx(
                  "grid size-6 place-items-center rounded-full text-xs font-bold",
                  done && "bg-ink text-brand",
                  current && "bg-brand text-ink ring-2 ring-ink",
                  !done && !current && "border-2 border-line text-muted",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
