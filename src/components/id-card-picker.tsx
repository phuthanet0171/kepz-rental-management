"use client";

import { Camera, CreditCard, ImagePlus, RotateCcw, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { shrinkImage } from "@/lib/image";

/**
 * แนบรูปบัตรในฟอร์ม: ถ่ายหรือเลือกรูป → ย่อในเครื่อง → เห็นรูปจริงให้ตรวจว่าชัด ก่อนกดบันทึก
 * รูปที่ย่อแล้วอยู่ในช่อง name (ส่งไปพร้อมฟอร์ม) · ปุ่ม "ถ่ายรูป" มีเฉพาะเครื่องจอสัมผัส
 */
export function IdCardPicker({
  label,
  required = false,
  name = "id_card",
  license = false,
}: {
  label: string;
  required?: boolean;
  name?: string;
  /** ใบขับขี่ (ไม่มีศาสนาและหมู่เลือดให้ปิด) */
  license?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (f: File | undefined) => {
    const input = fileRef.current;
    if (!f || !input) return;
    setBusy(true);
    setError(null);
    // กดบันทึกระหว่างย่อรูป: เตือนให้รอ ไม่ส่งฟอร์มที่ยังไม่มีรูปใหม่
    input.setCustomValidity("กำลังเตรียมรูป รอสักครู่");
    try {
      const url = await shrinkImage(f, 1600);
      const blob = await (await fetch(url)).blob();
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "id-card.jpg", { type: "image/jpeg" }));
      input.files = dt.files;
      setPreview(url);
    } catch (e) {
      const m = (e as Error)?.message ?? "";
      setError(/[฀-๿]/.test(m) ? m : "เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น");
    } finally {
      input.setCustomValidity("");
      // ให้ฟอร์มล้างข้อความเตือน "กรุณาแนบรูป" ที่ค้างอยู่
      input.dispatchEvent(new Event("input", { bubbles: true }));
      setBusy(false);
    }
  };

  const chooser = (camera: boolean, className: string) => (
    <label className={`btn cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-brand ${busy ? "pointer-events-none opacity-60" : ""} ${className}`}>
      {camera ? <Camera className="size-4" /> : preview ? <RotateCcw className="size-4" /> : <ImagePlus className="size-4" />}
      {camera ? (preview ? "ถ่ายใหม่" : "ถ่ายรูป") : preview ? "เปลี่ยนรูป" : "เลือกรูป"}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        className="sr-only"
        disabled={busy}
        aria-label={`${camera ? "ถ่าย" : "เลือก"}${label}`}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );

  return (
    <div>
      <div className="label">
        {label}
        {required && <span className="ml-0.5 text-bad">*</span>}
      </div>
      <div className={`overflow-hidden rounded-2xl border bg-canvas/60 ${preview ? "border-line" : "border-dashed border-ink/25"}`}>
        <div className="relative mx-auto grid aspect-[1.586] w-full max-w-md place-items-center overflow-hidden">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={`${label}ที่เลือกไว้`} className="absolute inset-0 size-full object-contain" />
          ) : (
            <div className="px-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/25">
                <CreditCard className="size-7" strokeWidth={1.6} />
              </span>
              <p className="mt-3 font-semibold">{busy ? "กำลังเตรียมรูป…" : "ถ่ายหรือเลือกรูปด้านหน้าบัตร"}</p>
              <p className="mt-0.5 text-sm text-muted">วางบัตรให้เต็มกรอบ เห็นชื่อและเลขชัด ไม่มีแสงสะท้อน</p>
            </div>
          )}
          {preview && busy && <div className="absolute inset-0 grid place-items-center bg-surface/80 text-sm font-medium">กำลังเตรียมรูป…</div>}
        </div>
        <div className="flex gap-2 border-t border-line bg-surface p-3">
          {chooser(true, "btn-brand hidden flex-1 pointer-coarse:inline-flex")}
          {chooser(false, `flex-1 ${preview ? "btn-outline" : "btn-outline pointer-fine:border-transparent pointer-fine:bg-brand pointer-fine:hover:bg-brand-strong"}`)}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp"
        required={required}
        tabIndex={-1}
        aria-label={label}
        className="sr-only"
      />
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-bad">
          {error}
        </p>
      )}
      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-ok" />
        <span>เก็บแบบส่วนตัว เปิดดูได้เฉพาะเจ้าของกิจการ{license ? "" : " · ปิดช่องศาสนาและหมู่เลือดบนบัตรก่อนถ่ายได้"}</span>
      </p>
    </div>
  );
}
