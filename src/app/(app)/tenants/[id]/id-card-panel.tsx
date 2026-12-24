"use client";

import { Camera, Eye, EyeOff, IdCard, Lock, Trash2, X } from "lucide-react";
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

/**
 * รูปบัตร 1 ใบ (บัตรประชาชนหรือใบขับขี่): ดู แนบ เปลี่ยน ลบ
 * รูปไม่ถูกโหลดมากับหน้า: กดดูแล้วค่อยขอลิงก์ชั่วคราว คนที่ยืนข้างหลังจะไม่เห็นบัตรโดยไม่ตั้งใจ
 * state: has = มีรูป · none = ยังไม่แนบ · off = ยังไม่ได้รัน SQL ของบัตรนี้
 */
export function CardPhoto({
  tenantId,
  kind,
  photoLabel,
  state,
  owner,
}: {
  tenantId: string;
  kind: DocKind;
  /** ชื่อเต็ม เช่น "รูปใบขับขี่" */
  photoLabel: string;
  state: "has" | "none" | "off";
  owner: boolean;
}) {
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

  const attach = (label: string, className: string) => (
    <Sheet
      title={photoLabel}
      triggerClassName={className}
      trigger={
        <>
          <Camera className="size-4" /> {label}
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
          <DocInputs kind={kind} label={photoLabel.replace(/^รูป/, "")} />
          <SubmitButton className="btn btn-primary w-full">บันทึกรูป</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );

  return (
    <div className="space-y-3">
      {state === "has" &&
        (owner ? (
          <button
            type="button"
            onClick={open}
            disabled={busy}
            className="group relative flex aspect-[1.586] w-full max-w-sm flex-col justify-between overflow-hidden rounded-2xl bg-ink p-4 text-left text-white transition active:scale-[0.99]"
          >
            <span aria-hidden className="absolute -top-10 -right-10 size-36 rounded-full bg-brand" />
            <IdCard className="relative ml-auto size-7 text-ink" strokeWidth={1.8} />
            <span className="relative">
              <span className="flex items-center gap-2 text-base font-semibold">
                <Eye className="size-4.5" /> {busy ? "กำลังเปิด…" : "แตะเพื่อดูรูป"}
              </span>
              <span className="mt-0.5 block text-xs text-white/65">{photoLabel} · เห็นเฉพาะเจ้าของ</span>
            </span>
          </button>
        ) : (
          <p className="flex items-center gap-2 rounded-xl bg-canvas px-3.5 py-3 text-sm text-muted">
            <Lock className="size-4 shrink-0" /> แนบรูปแล้ว · เปิดดูได้เฉพาะเจ้าของกิจการ
          </p>
        ))}

      {state === "none" && (
        <div className="rounded-2xl border border-dashed border-ink/25 bg-canvas/60 px-4 py-5 text-center">
          <IdCard className="mx-auto size-7 text-muted" strokeWidth={1.6} />
          <p className="mt-2 text-sm font-medium">ยังไม่มี{photoLabel}</p>
          {owner && <div className="mt-3">{attach("แนบรูป", "btn btn-brand")}</div>}
        </div>
      )}

      {state === "off" && owner && (
        <p className="rounded-xl bg-warn-soft px-3.5 py-3 text-sm text-warn">เก็บ{photoLabel}ได้หลังรันไฟล์ {kind === "license" ? "0040_tenant_license.sql" : "0039_tenant_id_card.sql"} ใน Supabase</p>
      )}
      {state === "has" && owner && <div>{attach("เปลี่ยนรูป", "btn btn-outline btn-sm")}</div>}

      {url && createPortal(<Viewer url={url} label={photoLabel} busy={busy} onClose={() => setUrl(null)} onDelete={remove} />, document.body)}
    </div>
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
