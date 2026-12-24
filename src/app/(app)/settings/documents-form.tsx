"use client";

import clsx from "clsx";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/ui";
import { todayTH } from "@/lib/format";
import { prepareImage } from "@/lib/prepare-image";
import type { DocWatermark, Settings } from "@/lib/types";
import { saveDocuments } from "./actions";
import { SettingsForm, SwitchRow } from "./settings-form";
import { Panel } from "./settings-ui";

/** เลขเอกสาร + โลโก้ (หัวเอกสารและลายน้ำใช้รูปเดียวกัน) · wm = null: ยังไม่ได้รัน 0009 */
export function DocumentsForm({ s, wm }: { s: Settings; wm: DocWatermark | null }) {
  const [invoice, setInvoice] = useState(s.invoice_prefix);
  const [receipt, setReceipt] = useState(s.receipt_prefix);
  const [contract, setContract] = useState(s.contract_prefix);
  const [image, setImage] = useState<string | null>(wm?.image ?? null);
  // ส่งรูปไปเฉพาะตอนเปลี่ยนหรือลบ
  const [changed, setChanged] = useState(false);
  const canHeader = wm?.show_header !== undefined;
  const [header, setHeader] = useState(wm?.show_header ?? false);
  const [mark, setMark] = useState(wm?.enabled ?? false);
  const [opacity, setOpacity] = useState(wm?.opacity ?? 8);
  const [size, setSize] = useState(wm?.size ?? 60);
  const [pos, setPos] = useState({ x: wm?.pos_x ?? 50, y: wm?.pos_y ?? 50 });
  const sendPos = wm?.pos_x !== undefined || pos.x !== 50 || pos.y !== 50;
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const no = `${(invoice || "…").toUpperCase()}${Number(todayTH().slice(0, 4)) + 543}-0001`;

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setBusy(true);
    try {
      const next = await prepareImage(file);
      // เลือกรูปครั้งแรก = เปิดโลโก้ที่หัวเอกสารให้ (ยังไม่ได้รัน 0043 = เปิดลายน้ำแทน)
      if (!image) {
        if (canHeader) setHeader(true);
        else setMark(true);
      }
      setImage(next);
      setChanged(true);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : "อ่านไฟล์รูปไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  const prefix = (name: string, label: string, value: string, set: (v: string) => void) => (
    <Field label={label}>
      <input
        name={name}
        required
        maxLength={10}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => set(e.target.value)}
        className="input uppercase"
      />
    </Field>
  );

  return (
    <SettingsForm action={saveDocuments} onSaved={() => setChanged(false)} busy={busy}>
      <Panel title="โลโก้">
        {!wm ? (
          <p className="text-sm text-warn">
            ยังใส่โลโก้ไม่ได้ กรุณารันไฟล์ <b>0009_doc_watermark.sql</b> ใน Supabase ก่อน
          </p>
        ) : (
          <>
            <input type="hidden" name="image_changed" value={changed ? "1" : "0"} />
            {changed && <input type="hidden" name="image" value={image ?? ""} />}
            <input type="hidden" name="enabled" value={mark ? "1" : "0"} />
            <input type="hidden" name="opacity" value={opacity} />
            <input type="hidden" name="size" value={size} />
            {canHeader && <input type="hidden" name="show_header" value={header ? "1" : "0"} />}
            {sendPos && (
              <>
                <input type="hidden" name="pos_x" value={pos.x} />
                <input type="hidden" name="pos_y" value={pos.y} />
              </>
            )}

            <div className="flex items-center gap-4">
              <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white p-2">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt="โลโก้ของคุณ" className="max-h-full max-w-full object-contain" />
                ) : (
                  <ImagePlus className="size-7 text-muted" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap gap-2">
                  <label
                    className={clsx(
                      "btn btn-outline cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-brand",
                      busy && "pointer-events-none opacity-60",
                    )}
                  >
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    {image ? "เปลี่ยนรูป" : "เลือกรูป"}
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
                  {image && (
                    <button
                      type="button"
                      className="btn btn-ghost text-bad"
                      onClick={() => {
                        setImage(null);
                        setChanged(true);
                      }}
                    >
                      <Trash2 className="size-4" /> ลบ
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[13px] leading-snug text-muted">รูป PNG พื้นใสสวยที่สุด</p>
              </div>
            </div>
            {fileError && (
              <p role="alert" className="mt-2 text-sm text-bad">
                {fileError}
              </p>
            )}

            {image && (
              <div className="mt-3 divide-y divide-line border-t border-line">
                <div className="py-1.5">
                  <SwitchRow
                    label="แสดงที่หัวเอกสาร"
                    note={canHeader ? "บิล ใบเสร็จ และสัญญา" : "ต้องรันไฟล์ 0043_doc_logo.sql ใน Supabase ก่อน"}
                    on={header}
                    onChange={setHeader}
                    disabled={!canHeader}
                  />
                </div>
                <div className="py-1.5">
                  <SwitchRow label="ลายน้ำจางๆ กลางหน้า" note="ขึ้นทุกหน้าของเอกสาร" on={mark} onChange={setMark} />
                </div>
              </div>
            )}
          </>
        )}
      </Panel>

      {image && mark && (
        <Panel title="ปรับลายน้ำ" note="ลากบนกระดาษเพื่อย้ายตำแหน่ง">
          <div className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-4 sm:grid-cols-[13rem_1fr] sm:gap-6">
            <PagePreview image={image} opacity={opacity} size={size} pos={pos} onMove={setPos} />
            <div className="space-y-5">
              <Slider label="ความเข้ม" value={opacity} min={3} max={25} onChange={setOpacity} />
              <Slider label="ขนาด" value={size} min={30} max={90} onChange={setSize} />
            </div>
          </div>
        </Panel>
      )}

      <Panel title="ตัวอักษรหน้าเลขเอกสาร" note="เลขรันต่อให้เอง และเริ่ม 0001 ใหม่ทุกปี">
        <div className="grid grid-cols-3 gap-3">
          {prefix("invoice_prefix", "ใบวางบิล", invoice, setInvoice)}
          {prefix("receipt_prefix", "ใบเสร็จ", receipt, setReceipt)}
          {prefix("contract_prefix", "สัญญา", contract, setContract)}
        </div>
      </Panel>

      <Panel title="หัวบิลจะเป็นแบบนี้">
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              {image && header && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="max-h-11 max-w-20 shrink-0 object-contain" />
              )}
              <div className="min-w-0">
                <div className="text-[15px] leading-tight font-bold break-words">{s.business_name || "ชื่อกิจการ"}</div>
                <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted">
                  {[s.business_address, s.business_phone && `โทร. ${s.business_phone}`].filter(Boolean).join(" ")}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[15px] leading-tight font-bold">ใบวางบิล</div>
              <div className="tabular mt-1 text-[11px] text-muted">{no}</div>
            </div>
          </div>
          <div className="mt-2.5 h-[3px] rounded bg-brand" />
        </div>
      </Panel>
    </SettingsForm>
  );
}

/** หน้ากระดาษ A4 จำลอง: ลาก/แตะ = ย้ายจุดกึ่งกลางลายน้ำไปที่ตำแหน่งนั้น */
function PagePreview({
  image,
  opacity,
  size,
  pos,
  onMove,
}: {
  image: string;
  opacity: number;
  size: number;
  pos: { x: number; y: number };
  onMove: (p: { x: number; y: number }) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const moveTo = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pct = (v: number, len: number) => Math.round(Math.min(100, Math.max(0, (v / len) * 100)));
    onMove({ x: pct(e.clientX - r.left, r.width), y: pct(e.clientY - r.top, r.height) });
  };
  return (
    <div
      className={clsx(
        "relative aspect-[210/297] w-full cursor-move touch-none overflow-hidden rounded-md border border-ink/30 bg-white select-none",
        dragging && "ring-2 ring-brand",
      )}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        moveTo(e);
      }}
      onPointerMove={(e) => dragging && moveTo(e)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image}
        alt=""
        draggable={false}
        className="pointer-events-none absolute max-h-[80%] -translate-x-1/2 -translate-y-1/2 object-contain"
        style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${size}%`, opacity: opacity / 100 }}
      />
      <div className="relative space-y-[6%] p-[9%]" aria-hidden>
        <div className="flex items-start justify-between">
          <div className="h-2 w-1/3 rounded-sm bg-ink" />
          <div className="h-1.5 w-1/5 rounded-sm bg-ink/30" />
        </div>
        <div className="h-0.5 w-full rounded bg-brand" />
        {[92, 80, 88, 70, 95, 84, 60, 90].map((w) => (
          <div key={w} className="h-1 rounded-sm bg-ink/15" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="label flex justify-between">
        {label} <span className="tabular text-muted">{value}%</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full accent-ink"
      />
    </label>
  );
}
