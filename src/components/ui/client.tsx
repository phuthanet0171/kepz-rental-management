"use client";

import clsx from "clsx";
import { signalNavigation } from "@/components/shell/nav-pending";
import { X } from "lucide-react";
import {
  createContext,
  startTransition,
  useCallback,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { createPortal, useFormStatus } from "react-dom";
import { safeAction } from "@/lib/client-errors";
import type { ActionState } from "@/lib/types";

const PendingContext = createContext(false);

export function SubmitButton({
  children,
  pendingText = "กำลังบันทึก…",
  className = "btn btn-primary",
  name,
  value,
  formNoValidate,
  disabled,
  form,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
  name?: string;
  value?: string;
  formNoValidate?: boolean;
  disabled?: boolean;
  /** id ของฟอร์ม เมื่อปุ่มอยู่ในหน้าต่าง Sheet (อยู่นอกฟอร์มใน DOM) */
  form?: string;
}) {
  const status = useFormStatus();
  const pending = useContext(PendingContext) || status.pending;
  return (
    <button type="submit" form={form} className={className} disabled={pending || disabled} name={name} value={value} formNoValidate={formNoValidate}>
      {pending ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current/25 border-t-current in-[.btn-primary]:border-t-brand" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function FormError({ state }: { state: ActionState }) {
  if (!state?.error) return null;
  return (
    <div role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-sm text-bad">
      {state.error}
    </div>
  );
}

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** ข้อความเตือนภาษาไทยของช่องที่กรอกไม่ถูก (ใช้ชื่อช่องจาก label) */
function invalidMessage(el: Control) {
  const raw = el.closest("label")?.querySelector(".label")?.textContent ?? el.getAttribute("aria-label") ?? "";
  const name = raw.replace(/\*/g, "").trim();
  const v = el.validity;
  const choose = el.tagName === "SELECT" || (el as HTMLInputElement).type === "checkbox" || (el as HTMLInputElement).type === "radio" || name.startsWith("เลือก");
  if (v.valueMissing) {
    const verb = choose ? "เลือก" : (el as HTMLInputElement).type === "file" ? "แนบ" : "กรอก";
    // ชื่อช่องที่ขึ้นต้นด้วยคำกริยาอยู่แล้ว เช่น "เลือกผู้เช่า" ไม่ต้องเติมซ้ำ
    const what = name.replace(/^(เลือก|กรอก|ระบุ|แนบ)/, "");
    return what ? `กรุณา${verb}${what}` : `กรุณา${verb}ช่องนี้`;
  }
  // ช่องที่มีการตรวจของตัวเอง (setCustomValidity) เช่น เลขบัตร 13 หลัก
  if (v.customError) return el.validationMessage;
  if (v.badInput) return "กรุณากรอกเป็นตัวเลข";
  if (v.rangeUnderflow) return limitMessage(name, "ต้องไม่น้อยกว่า", (el as HTMLInputElement).min);
  if (v.rangeOverflow) return limitMessage(name, "ต้องไม่เกิน", (el as HTMLInputElement).max);
  if (v.stepMismatch) return "ตัวเลขไม่ถูกต้อง (ทศนิยมได้ไม่เกิน 2 ตำแหน่ง)";
  if (v.typeMismatch) return (el as HTMLInputElement).type === "email" ? "รูปแบบอีเมลไม่ถูกต้อง" : "รูปแบบไม่ถูกต้อง";
  if (v.tooLong) return `ยาวเกิน ${(el as HTMLInputElement).maxLength} ตัวอักษร`;
  if (v.tooShort) return `สั้นเกินไป ต้องมีอย่างน้อย ${(el as HTMLInputElement).minLength} ตัวอักษร`;
  if (v.patternMismatch) return "รูปแบบไม่ถูกต้อง";
  return el.validationMessage;
}

/** "ยอดที่ได้รับ (บาท)" + 3900 → "ยอดที่ได้รับ ต้องไม่เกิน 3,900 บาท" (หน่วยในวงเล็บย้ายไปหลังตัวเลข ตัวเลขมีลูกน้ำ) */
function limitMessage(name: string, rule: string, limit: string) {
  const unit = name.match(/\s*\(([^)]+)\)$/);
  const base = (unit ? name.slice(0, unit.index) : name) || "ค่านี้";
  const n = Number(limit);
  const value = limit !== "" && Number.isFinite(n) ? n.toLocaleString("th-TH", { maximumFractionDigits: 2 }) : limit;
  return `${base} ${rule} ${value}${unit ? ` ${unit[1]}` : ""}`;
}

/** ทำเครื่องหมายช่องที่ผิดด้วยกรอบแดงและข้อความใต้ช่อง */
/** ข้อความผิด/ตัวนับตัวอักษรที่วางต่อท้ายช่อง (หาในพี่น้องถัดไป 2 ตัว เพราะอาจมีทั้งสองอย่าง) */
function sibling(el: Element, attr: string): HTMLElement | null {
  for (let n = el.nextElementSibling, i = 0; n && i < 2; n = n.nextElementSibling, i++) if (n.hasAttribute(attr)) return n as HTMLElement;
  return null;
}

/**
 * ตัวนับตัวอักษรของกล่องข้อความยาว (textarea ที่มี maxLength): "เหลือ N ตัว" · ใกล้เต็มเป็นสีส้ม · เต็มแล้วเป็นแดง
 * โชว์เมื่อเริ่มพิมพ์ ไม่รกตอนช่องว่าง
 */
function updateCounter(el: Control) {
  if (!(el instanceof HTMLTextAreaElement) || el.maxLength <= 0) return;
  let c = sibling(el, "data-char-count");
  if (!el.value.length) return c?.remove();
  if (!c) {
    c = document.createElement("span");
    c.setAttribute("data-char-count", "");
    c.setAttribute("aria-live", "polite");
    el.insertAdjacentElement("afterend", c);
  }
  const left = el.maxLength - el.value.length;
  c.className = clsx(
    "tabular mt-1 block text-right text-xs",
    left <= 0 ? "font-semibold text-bad" : left <= el.maxLength * 0.1 ? "font-medium text-warn" : "text-muted",
  );
  c.textContent = left <= 0 ? `เต็มแล้ว (${el.maxLength} ตัว)` : `เหลือ ${left.toLocaleString("th-TH")} ตัว`;
}

/** ช่องที่อยู่ในกล่องรวมกับปุ่ม (เช่น − จำนวน +): ข้อความเตือนไปอยู่ใต้ทั้งกล่อง ไม่เบียดช่องในแถว */
const errorAnchor = (el: Control): Element => el.closest("[data-field-box]") ?? el;

function markInvalid(el: Control) {
  el.setAttribute("aria-invalid", "true");
  const anchor = errorAnchor(el);
  let msg = sibling(anchor, "data-field-error");
  if (!msg) {
    msg = document.createElement("span");
    msg.setAttribute("data-field-error", "");
    msg.setAttribute("role", "alert");
    msg.className = "mt-1 block text-xs font-medium text-bad";
    anchor.insertAdjacentElement("afterend", msg);
  }
  msg.textContent = invalidMessage(el);
}

function clearInvalid(el: Control) {
  const note = sibling(errorAnchor(el), "data-field-error");
  // ไม่มีข้อความของฟอร์มนี้ = หน้านั้นตรวจและทำกรอบแดงเอง (เช่น เลขมิเตอร์น้อยกว่าเดิม) ห้ามล้างแทน
  if (!note || el.getAttribute("aria-invalid") !== "true" || !el.checkValidity()) return;
  el.removeAttribute("aria-invalid");
  note.remove();
}

/**
 * ฟอร์มที่เรียก Server Action และแสดงข้อผิดพลาดภาษาไทย
 * ถ้า action สำเร็จและคืนค่า ok จะเรียก onSuccess (เช่น ปิดหน้าต่าง)
 */
export function ActionForm({
  id,
  action,
  children,
  className,
  onSuccess,
  encType,
  resetOnSuccess = true,
  quiet = false,
}: {
  id?: string;
  action: Action;
  children: ReactNode;
  className?: string;
  onSuccess?: (state: NonNullable<ActionState>) => void;
  encType?: "multipart/form-data";
  /** ล้างฟอร์มหลังบันทึกสำเร็จ (ปิดสำหรับฟอร์มแก้ไขที่ต้องการคงค่าที่บันทึกไว้) */
  resetOnSuccess?: boolean;
  /** ไม่แสดงกล่อง "บันทึกแล้ว" บนฟอร์ม (หน้าที่แจ้งด้วยข้อความเด้งแทน) */
  quiet?: boolean;
}) {
  // เน็ตหลุดหรือเซิร์ฟเวอร์ล้มระหว่างบันทึก: แสดงเป็นข้อความในฟอร์ม (ไม่ล้มทั้งหน้า ข้อมูลที่กรอกยังอยู่)
  const [safe] = useState(() => safeAction(action));
  const [state, formAction, pending] = useActionState(safe, null);
  const formRef = useRef<HTMLFormElement>(null);
  const firstInvalid = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) {
        formRef.current?.reset();
        formRef.current?.querySelectorAll("[data-char-count]").forEach((c) => c.remove());
      }
      onSuccessRef.current?.(state);
    } else if (state?.error) {
      // ข้อความผิดพลาดอยู่บนสุดของฟอร์ม เลื่อนให้เห็นเสมอ (เช่น ในหน้าต่างที่เลื่อนลงมาถึงปุ่มบันทึก)
      formRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form
      id={id}
      ref={formRef}
      className={clsx("space-y-4", className)}
      encType={encType}
      // ลืมกรอกช่องที่บังคับ: เลื่อนไปที่ช่องแรกที่ยังไม่ครบ ขึ้นกรอบแดงและข้อความบอกว่าต้องกรอกอะไร
      onInvalidCapture={(e) => {
        e.preventDefault();
        const el = e.target as unknown as Control;
        markInvalid(el);
        if (firstInvalid.current) return;
        firstInvalid.current = true;
        // รอให้แถวที่พับอยู่กางก่อน (ช่องที่ยังซ่อนอยู่เลื่อนไปหาไม่ได้)
        setTimeout(() => {
          firstInvalid.current = false;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 0);
        setTimeout(() => el.focus({ preventScroll: true }), 350);
      }}
      onInputCapture={(e) => {
        clearInvalid(e.target as unknown as Control);
        updateCounter(e.target as unknown as Control);
      }}
      // ตรวจทันทีที่กรอกช่องเสร็จ (ออกจากช่อง) ไม่ต้องรอกดบันทึก · ช่องที่ยังว่างไม่เตือน (ยังไม่ได้เริ่มกรอก)
      onBlurCapture={(e) => {
        const el = e.target as unknown as Control;
        if (!("checkValidity" in el) || !el.value || (el instanceof HTMLInputElement && /^(hidden|checkbox|radio|file)$/.test(el.type))) return;
        if (!el.checkValidity()) markInvalid(el);
      }}
      onChangeCapture={(e) => clearInvalid(e.target as unknown as Control)}
      // ปุ่มในฟอร์มเติมค่าให้ช่องอื่น (เลือกห้องแล้วได้ราคา, ปุ่มลัดวันที่): ช่องที่ครบแล้วเลิกแดง
      onClick={(e) => {
        const form = e.currentTarget;
        setTimeout(() => {
          form.querySelectorAll<Control>('[aria-invalid="true"]').forEach((el) => {
            if (el.validity?.valid) clearInvalid(el);
          });
        }, 0);
      }}
      // ส่งผ่าน onSubmit แทน action={...} เพื่อไม่ให้ React ล้างค่าที่กรอกไว้เมื่อบันทึกไม่สำเร็จ
      onSubmit={(e) => {
        // ไม่รับ submit ของฟอร์มอื่นที่ส่งต่อขึ้นมา (เช่น ฟอร์มในหน้าต่าง Sheet ที่อยู่ในฟอร์มนี้)
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (pending) return;
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        const fd = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingContext.Provider value={pending}>
      <FormError state={state} />
      {!quiet && state?.ok && state.message && (
        <div role="status" className="rounded-xl bg-ok-soft px-3.5 py-2.5 text-sm text-ok">
          {state.message}
        </div>
      )}
      {children}
      </PendingContext.Provider>
    </form>
  );
}

const noopSubscribe = () => () => {};

/** หน้าต่างแบบ bottom sheet บนมือถือ และ modal กลางจอบนคอมพิวเตอร์ */
export function Sheet({
  trigger,
  triggerClassName = "btn btn-outline",
  title,
  description,
  children,
  autoOpen = false,
  onClose,
}: {
  trigger: ReactNode;
  triggerClassName?: string;
  title: ReactNode;
  description?: ReactNode;
  children: (close: () => void) => ReactNode;
  /** เปิดหน้าต่างให้ทันทีครั้งแรกที่เข้าหน้า (เช่น แตะแผงบนผังแล้วมาเก็บค่าเช่ารายวัน) */
  autoOpen?: boolean;
  /** เรียกทุกครั้งที่หน้าต่างปิด (ปิดเอง กดนอกหน้าต่าง หรือบันทึกเสร็จ) */
  onClose?: () => void;
}) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const [open, setOpen] = useState(autoOpen);
  const close = useCallback(() => dialog?.close(), [dialog]);
  useEffect(() => {
    if (autoOpen && dialog && !dialog.open) dialog.showModal();
  }, [autoOpen, dialog]);
  // วางหน้าต่างไว้ที่ <body> เสมอ ไม่ให้ฟอร์มในหน้าต่างไปซ้อนในฟอร์มของหน้า (ฟอร์มซ้อนกันจะส่งข้อมูลไม่ได้)
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        onClick={() => {
          setOpen(true);
          dialog?.showModal();
        }}
      >
        {trigger}
      </button>
      {mounted &&
        createPortal(
          <dialog
            ref={setDialog}
            onClose={() => {
              setOpen(false);
              onClose?.();
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) close();
            }}
            className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-surface p-0 text-ink shadow-2xl sm:m-auto sm:max-w-lg sm:rounded-3xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b-2 border-brand bg-surface px-5 pt-5 pb-3 sm:pt-4">
              {/* แถบจับด้านบนของหน้าต่างบนมือถือ */}
              <span aria-hidden className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-line sm:hidden" />
              <div>
                <h2 className="text-lg font-semibold">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
              </div>
              <button type="button" onClick={close} className="btn btn-ghost -mr-2 size-10 min-h-0 rounded-full p-0" aria-label="ปิด">
                <X className="size-5" />
              </button>
            </div>
            <div className="px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">{open && children(close)}</div>
          </dialog>,
          document.body,
        )}
    </>
  );
}

/** แถวตารางที่คลิกตรงไหนก็เปิดหน้ารายละเอียด (ลิงก์/ปุ่มในแถวยังทำงานตามปกติ, Ctrl/⌘+คลิกเปิดแท็บใหม่) */
export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  return (
    <tr
      className={clsx("cursor-pointer", className)}
      onClick={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return; // คลิกในหน้าต่าง Sheet (อยู่นอกแถวจริง)
        if ((e.target as HTMLElement).closest("a, button, input, select, textarea, label")) return;
        if (window.getSelection()?.toString()) return; // กำลังลากเลือกข้อความ
        if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
        else {
          signalNavigation();
          router.push(href);
        }
      }}
      onMouseEnter={() => router.prefetch(href)}
    >
      {children}
    </tr>
  );
}
