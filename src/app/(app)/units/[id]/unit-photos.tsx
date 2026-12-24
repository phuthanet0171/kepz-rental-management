"use client";

import clsx from "clsx";
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Star, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CATEGORY_ICON } from "@/components/category-icon";
import { toast } from "@/components/ui/toast";
import type { Category } from "@/lib/categories";
import { actionErrorText } from "@/lib/client-errors";
import { shrinkImage } from "@/lib/image";
import type { UnitPhoto } from "@/lib/unit-photos";
import { editUnitPhoto, uploadUnitPhotos } from "../actions";

const MAX = 8;

/**
 * รูปของชิ้นนี้: ปัดดูทีละรูป แตะเพื่อดูเต็มจอ · เจ้าของเพิ่มรูป (ถ่ายหรือเลือกหลายรูป) ลบ และตั้งรูปหลักได้
 * รูปแรก = รูปหลักบนการ์ดในหน้ารายการ
 */
export function UnitPhotos({
  unitId,
  code,
  photos,
  category,
  canEdit,
}: {
  unitId: string;
  code: string;
  photos: UnitPhoto[];
  category?: Category | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const stripRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);
  const Icon = category ? CATEGORY_ICON[category] : ImagePlus;
  const room = MAX - photos.length;

  // ปัดรูปแล้วอัปเดตตัวเลข 1/3 และจุดด้านล่าง
  const onScroll = () => {
    const el = stripRef.current;
    if (el) setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const goTo = (i: number) => {
    const el = stripRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  const upload = (list: FileList | null) => {
    const files = [...(list ?? [])].slice(0, Math.max(0, room));
    if (!files.length) {
      if (list?.length) toast(`ใส่รูปได้ไม่เกิน ${MAX} รูป ลบรูปเก่าก่อน`, { tone: "bad" });
      return;
    }
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("id", unitId);
        for (const [i, f] of files.entries()) {
          setProgress(`กำลังย่อรูป ${i + 1}/${files.length}…`);
          const blob = await (await fetch(await shrinkImage(f, 1600))).blob();
          fd.append("photos", new File([blob], `photo-${i}.jpg`, { type: "image/jpeg" }));
        }
        setProgress("กำลังอัปโหลด…");
        const res = await uploadUnitPhotos(null, fd);
        if (res?.error) toast(res.error, { tone: "bad", ms: 8000 });
        else {
          toast(res?.message ?? "เพิ่มรูปแล้ว", { tone: "ok" });
          router.refresh();
        }
      } catch (e) {
        const m = (e as Error)?.message ?? "";
        toast(/[฀-๿]/.test(m) ? m : actionErrorText(e, "อัปโหลดรูปไม่สำเร็จ"), { tone: "bad" });
      } finally {
        setProgress(null);
      }
    });
  };

  const edit = (path: string, op: "cover" | "delete") =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", unitId);
      fd.set("path", path);
      fd.set("op", op);
      try {
        const res = await editUnitPhoto(null, fd);
        if (res?.error) toast(res.error, { tone: "bad" });
        else {
          toast(res?.message ?? "บันทึกแล้ว", { tone: "ok" });
          setViewing(null);
          setIndex(0);
          stripRef.current?.scrollTo({ left: 0 });
          router.refresh();
        }
      } catch (e) {
        toast(actionErrorText(e, "บันทึกไม่สำเร็จ"), { tone: "bad" });
      }
    });

  const addButton = (big: boolean) =>
    canEdit &&
    room > 0 && (
      <label
        className={clsx(
          "cursor-pointer",
          big ? "btn btn-outline" : "btn btn-sm absolute right-3 bottom-3 bg-white/95 shadow",
          busy && "pointer-events-none opacity-70",
        )}
      >
        <Camera className={big ? "size-4" : "size-3.5"} /> {progress ?? (big ? "เพิ่มรูป" : `เพิ่มรูป (${photos.length}/${MAX})`)}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
    );

  if (!photos.length) {
    if (!canEdit) return null;
    return (
      // ยังไม่มีรูป = แถบเตี้ยๆ ไม่แย่งที่คิวจอง
      <div className="card flex items-center gap-3 px-4 py-3 sm:px-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-ink">
          <Icon className={category ? "size-8" : "size-5.5"} strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">ยังไม่มีรูป</p>
          <p className="text-xs text-muted">
            ถ่ายไว้ หยิบถูกชิ้น<span className="max-sm:hidden"> เห็นสภาพของจริง เลือกได้หลายรูป</span>
          </p>
        </div>
        <div className="shrink-0">{addButton(true)}</div>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="relative bg-ink">
        <div
          ref={stripRef}
          onScroll={onScroll}
          className="no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto sm:aspect-[16/9]"
        >
          {photos.map((p, i) => (
            <button
              key={p.path}
              type="button"
              onClick={() => setViewing(i)}
              className="relative size-full shrink-0 snap-center"
              aria-label={`ดูรูปที่ ${i + 1} ของ ${code} เต็มจอ`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`${code} รูปที่ ${i + 1}`} className="size-full object-cover" loading={i ? "lazy" : "eager"} />
            </button>
          ))}
        </div>
        {photos.length > 1 && (
          <>
            <span className="tabular absolute top-3 left-3 rounded-full bg-ink/70 px-2.5 py-0.5 text-xs font-semibold text-white">
              {index + 1}/{photos.length}
            </span>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {photos.map((p, i) => (
                <button
                  key={p.path}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`รูปที่ ${i + 1}`}
                  className={clsx("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-white" : "w-1.5 bg-white/55")}
                />
              ))}
            </div>
          </>
        )}
        {addButton(false)}
      </div>

      {/* วางที่ body: การ์ด/แอนิเมชันของหน้าสร้างชั้นซ้อน ทำให้พื้นหลังเต็มจอโปร่งทะลุ */}
      {viewing !== null &&
        photos[viewing] &&
        createPortal(
        <Lightbox
          photos={photos}
          at={viewing}
          code={code}
          canEdit={canEdit}
          busy={busy}
          onMove={setViewing}
          onClose={() => setViewing(null)}
          onCover={(p) => edit(p, "cover")}
          onDelete={(p) => edit(p, "delete")}
        />,
          document.body,
        )}
    </div>
  );
}

/** ดูรูปเต็มจอ · ซ้าย/ขวาเปลี่ยนรูป · เจ้าของตั้งรูปหลักหรือลบรูปได้ (ถามก่อนลบ) */
function Lightbox({
  photos,
  at,
  code,
  canEdit,
  busy,
  onMove,
  onClose,
  onCover,
  onDelete,
}: {
  photos: UnitPhoto[];
  at: number;
  code: string;
  canEdit: boolean;
  busy: boolean;
  onMove: (i: number) => void;
  onClose: () => void;
  onCover: (path: string) => void;
  onDelete: (path: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const p = photos[at];
  const prev = () => onMove((at - 1 + photos.length) % photos.length);
  const next = () => onMove((at + 1) % photos.length);
  const touch = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  });

  return (
    <div role="dialog" aria-modal="true" aria-label={`รูป ${code}`} className="fixed inset-0 z-[60] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
        <span className="tabular text-sm font-semibold">
          {code} · {at + 1}/{photos.length}
          {at === 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs text-ink">รูปหลัก</span>}
        </span>
        <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-full bg-white/10" aria-label="ปิด">
          <X className="size-5" />
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.url} alt={`${code} รูปที่ ${at + 1}`} className="max-h-full max-w-full object-contain" />
        {photos.length > 1 && (
          <>
            <button type="button" onClick={prev} className="absolute left-2 grid size-11 place-items-center rounded-full bg-white/10 max-sm:hidden" aria-label="รูปก่อนหน้า">
              <ChevronLeft className="size-6" />
            </button>
            <button type="button" onClick={next} className="absolute right-2 grid size-11 place-items-center rounded-full bg-white/10 max-sm:hidden" aria-label="รูปถัดไป">
              <ChevronRight className="size-6" />
            </button>
          </>
        )}
      </div>
      {canEdit && (
        <div className="flex flex-wrap justify-center gap-2 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),1rem)]">
          {confirm ? (
            <>
              <span className="w-full text-center text-sm text-white/80">ลบรูปนี้? ลบแล้วกู้คืนไม่ได้</span>
              <button type="button" onClick={() => setConfirm(false)} className="btn border border-white/30 bg-transparent text-white">
                ไม่ลบ
              </button>
              <button type="button" disabled={busy} onClick={() => onDelete(p.path)} className="btn bg-bad text-white">
                <Trash2 className="size-4" /> {busy ? "กำลังลบ…" : "ลบรูป"}
              </button>
            </>
          ) : (
            <>
              {at > 0 && (
                <button type="button" disabled={busy} onClick={() => onCover(p.path)} className="btn bg-white text-ink">
                  <Star className="size-4" /> ตั้งเป็นรูปหลัก
                </button>
              )}
              <button type="button" onClick={() => setConfirm(true)} className="btn border border-white/30 bg-transparent text-white">
                <Trash2 className="size-4" /> ลบรูป
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
