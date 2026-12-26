"use client";

import clsx from "clsx";
import { Camera, Eye, EyeOff, Lock, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CopyButton } from "@/components/ui/copy-button";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { actionErrorText } from "@/lib/client-errors";
import { deleteTenantIdCard, saveTenantIdCard, tenantIdCardUrl } from "../actions";
import { DocInputs } from "@/components/rental-doc-field";
import type { DocKind } from "@/lib/rental-docs";
import type { CardState } from "./cards";

/**
 * รูปบัตร 1 ใบ (บัตรประชาชนหรือใบขับขี่): ดู แนบ เปลี่ยน ลบ
 * รูปไม่ถูกโหลดมากับหน้า: กดดูแล้วค่อยขอลิงก์ชั่วคราว คนที่ยืนข้างหลังจะไม่เห็นบัตรโดยไม่ตั้งใจ
 */
export function CardPhoto({
  tenantId,
  kind,
  label,
  name,
  state,
  owner,
  note,
  expired,
}: {
  tenantId: string;
  kind: DocKind;
  /** ชื่อบัตร เช่น "ใบขับขี่" */
  label: string;
  /** ชื่อผู้เช่าบนหน้าบัตร */
  name: string;
  state: CardState;
  owner: boolean;
  /** เช่น วันหมดอายุ */
  note?: string;
  expired?: boolean;
}) {
  const photoLabel = `รูป${label}`;
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const open = () =>
    start(async () => {
      try {
        const res = await tenantIdCardUrl(tenantId, kind);
        if ("error" in res) toast(res.error, { tone: "bad" });
        else setUrl(res.url);
      } catch (e) {
        toast(actionErrorText(e, "เปิดรูปบัตรไม่สำเร็จ"), { tone: "bad" });
      }
    });

  const remove = () =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", tenantId);
      fd.set("kind", kind);
      try {
        const res = await deleteTenantIdCard(null, fd);
        if (res?.error) return void toast(res.error, { tone: "bad" });
        setUrl(null);
        toast(res?.message ?? "ลบรูปบัตรแล้ว", { tone: "ok" });
        router.refresh();
      } catch (e) {
        toast(actionErrorText(e, "ลบรูปบัตรไม่สำเร็จ"), { tone: "bad" });
      }
    });

  const attach = (text: string, className: string) => (
    <Sheet
      title={photoLabel}
      triggerClassName={className}
      trigger={
        <>
          <Camera className="size-4" /> {text}
        </>
      }
    >
      {(close) => (
        <ActionForm
          action={saveTenantIdCard}
          onSuccess={(s) => {
            close();
            toast(s.message ?? "บันทึกแล้ว", { tone: "ok" });
          }}
        >
          <input type="hidden" name="id" value={tenantId} />
          <input type="hidden" name="kind" value={kind} />
          <DocInputs kind={kind} label={label} />
          <SubmitButton className="btn btn-primary w-full">บันทึกรูป</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );

  const face = <CardFace kind={kind} label={label} name={name} />;
  return (
    <section aria-label={label}>
      <div className="mb-2 flex min-h-10 items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{label}</h3>
          {note && <p className={expired ? "text-[13px] font-medium text-bad" : "text-[13px] text-muted"}>{note}</p>}
        </div>
        {state === "has" && owner && attach("เปลี่ยนรูป", "btn btn-outline btn-sm min-h-10 shrink-0")}
      </div>
      {state === "has" &&
        (owner ? (
          <button type="button" onClick={open} disabled={busy} className={clsx(CARD_BOX, "text-left transition active:scale-[0.99]", TINT[kind])}>
            {face}
            <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[13px] font-semibold text-white">
              <Eye className="size-4" /> {busy ? "กำลังเปิด…" : "ดูรูป"}
            </span>
          </button>
        ) : (
          <div className={clsx(CARD_BOX, TINT[kind])}>
            {face}
            <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[13px] font-semibold text-white">
              <Lock className="size-4" /> เจ้าของดูได้คนเดียว
            </span>
          </div>
        ))}

      {state === "none" && (
        <div className={"grid justify-items-center gap-3 rounded-2xl border-2 border-dashed border-ink/20 bg-canvas/60 px-4 py-6"}>
          <p className="text-sm font-medium text-muted">ยังไม่มี{photoLabel}</p>
          {owner && attach("แนบรูป", "btn btn-brand")}
        </div>
      )}

      {state === "off" && owner && (
        <p className="rounded-xl bg-warn-soft px-3.5 py-3 text-sm text-warn">เก็บ{photoLabel}ได้หลังรันไฟล์ {kind === "license" ? "0040_tenant_license.sql" : "0039_tenant_id_card.sql"} ใน Supabase</p>
      )}

      {url && createPortal(<Viewer url={url} label={photoLabel} busy={busy} onClose={() => setUrl(null)} onDelete={remove} />, document.body)}
    </section>
  );
}

const CARD_BOX = "relative block aspect-[1.586] w-full max-w-md overflow-hidden rounded-2xl";
const TINT = { id: "bg-[#d6e8fb]", license: "bg-[#ffe9a3]" } as const;

/** หน้าบัตรแบบวาด (ไม่ใช่รูปจริง): บอกว่าเป็นบัตรอะไร ของใคร · รูปจริงเปิดเมื่อกดดูเท่านั้น */
function CardFace({ kind, label, name }: { kind: DocKind; label: string; name: string }) {
  return (
    <span className="flex h-full flex-col p-4 text-ink">
      <span className="text-[13px] font-bold">{label}</span>
      <span className="mt-3 flex items-start gap-3.5">
        <svg viewBox="0 0 56 68" className="w-11 shrink-0 rounded-lg bg-white min-[360px]:w-14" aria-hidden>
          <circle cx="28" cy="26" r="12" fill="#111" opacity=".78" />
          <path d="M5 68c1-17 11-25 23-25s22 8 23 25z" fill="#111" opacity=".78" />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-base leading-snug font-bold [overflow-wrap:anywhere]">{name}</span>
          <span aria-hidden className="mt-2 block h-1.5 w-4/5 rounded-full bg-ink/12" />
          <span aria-hidden className="mt-1.5 block h-1.5 w-3/5 rounded-full bg-ink/12" />
        </span>
      </span>
      {kind === "id" ? (
        <svg viewBox="0 0 40 30" className="mt-auto w-10" aria-hidden fill="none" stroke="#111" strokeWidth="1.6">
          <rect x="1" y="1" width="38" height="28" rx="6" fill="#ffd21f" />
          <path d="M1 10h12v10H1M39 10H27v10h12M13 1v28M27 1v28" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 28" className="mt-auto w-12" aria-hidden fill="none" stroke="#111" strokeWidth="2" strokeLinejoin="round">
          <path d="M3 21v-7l7-2 6-8h15l7 8 7 2v7z" fill="#fff" />
          <path d="M17 12l4-5h8l5 5z" fill="#a9d5f5" />
          <circle cx="13" cy="21" r="4.5" fill="#111" />
          <circle cx="35" cy="21" r="4.5" fill="#111" />
        </svg>
      )}
    </span>
  );
}

/** เลขบัตร: ปิดไว้บางส่วน กดดูได้ คัดลอกได้ */
export function IdNumberRow({ numberLabel, number }: { numberLabel: string; number: string | null }) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-xs text-muted">{numberLabel}</div>
        {number ? (
          <div className="tabular mt-0.5 text-lg font-semibold tracking-wide whitespace-nowrap">{show ? number : mask(number)}</div>
        ) : (
          <div className="mt-0.5 text-sm font-medium text-warn">ยังไม่ได้กรอก · กด “แก้ไข” เพื่อเติม</div>
        )}
      </div>
      {number && (
        <div className="flex shrink-0">
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="grid size-10 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
            aria-label={show ? "ซ่อนเลข" : "แสดงเลขเต็ม"}
            title={show ? "ซ่อนเลข" : "แสดงเลขเต็ม"}
          >
            {show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
          </button>
          <CopyButton text={number.replace(/-/g, "")} label="คัดลอกเลข" />
        </div>
      )}
    </div>
  );
}

/** ปิดเลขไว้เหลือ 4 ตัวท้าย (ขีดอยู่ที่เดิม) */
function mask(v: string) {
  const keep = v.replace(/-/g, "").length - 4;
  let n = 0;
  return [...v].map((c) => (c === "-" ? c : n++ < keep ? "•" : c)).join("");
}

function Viewer({ url, label, busy, onClose, onDelete }: { url: string; label: string; busy: boolean; onClose: () => void; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[60] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
        <span className="text-sm font-semibold">{label}</span>
        <button type="button" autoFocus onClick={onClose} className="grid size-11 place-items-center rounded-full bg-white/10" aria-label="ปิด">
          <X className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={label} className="max-h-full max-w-full rounded-lg object-contain" />
      </div>
      <div className="flex flex-wrap justify-center gap-2 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
        {confirm ? (
          <>
            <span className="w-full text-center text-sm text-white/80">ลบรูปนี้? ลบแล้วกู้คืนไม่ได้</span>
            <button type="button" onClick={() => setConfirm(false)} className="btn border border-white/30 bg-transparent text-white">
              ไม่ลบ
            </button>
            <button type="button" disabled={busy} onClick={onDelete} className="btn bg-bad text-white">
              <Trash2 className="size-4" /> {busy ? "กำลังลบ…" : "ลบรูป"}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="btn border border-white/30 bg-transparent text-white">
            <Trash2 className="size-4" /> ลบรูป
          </button>
        )}
      </div>
    </div>
  );
}
