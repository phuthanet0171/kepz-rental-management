"use client";

import { Check, CheckCircle2, ImageDown, Printer, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** ชื่อไฟล์ที่ปลอดภัยทุกระบบ */
const fileName = (title: string) => `${title.replace(/[\/:*?"<>|]/g, "-")}.png`;

/** ถ่ายรูปกระดาษเอกสารเป็น PNG (data URL) ที่ขนาดจริง */
async function captureDoc(): Promise<string | null> {
  const el = document.getElementById("doc-paper");
  if (!el) return null;
  // มือถือย่อกระดาษให้พอดีจอ (--fit): ถ่ายรูปที่ขนาดจริงแล้วค่อยย่อกลับ
  const fit = el.style.getPropertyValue("--fit");
  el.style.setProperty("--fit", "1");
  try {
    const { toPng } = await import("html-to-image");
    await document.fonts.ready;
    // กระดาษจัดกึ่งกลางจอด้วย margin: ถ้าไม่ล้าง margin รูปจะเลื่อนไปทางขวาและขอบขวาถูกตัด
    return await toPng(el, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
      width: el.offsetWidth,
      height: el.offsetHeight,
      style: { margin: "0", boxShadow: "none" },
    });
  } finally {
    if (fit) el.style.setProperty("--fit", fit);
  }
}

function download(url: string, title: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(title);
  a.click();
}

/** shareText = มีปุ่ม "ส่งให้ผู้เช่า" (เอกสารที่ส่งถึงผู้เช่า) · ไม่ใส่ = ไม่มีปุ่ม (เช่น รายงาน) */
export function PrintToolbar({ title, shareText }: { title: string; shareText?: string }) {
  // ?saved=1 = เพิ่งบันทึกรับเงิน: แถบเขียวบอกว่าเสร็จแล้ว และขั้นต่อไปคืออะไร (แทนการเด้งหน้าต่างพิมพ์)
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("saved") !== "1") return;
    url.searchParams.delete("saved");
    window.history.replaceState(window.history.state, "", url); // รีเฟรชแล้วไม่ขึ้นซ้ำ
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านลิงก์ได้เฉพาะในเบราว์เซอร์
    setSaved(true);
  }, []);

  // ?print=1 = เปิดหน้าต่างพิมพ์/บันทึก PDF ให้อัตโนมัติ (เช่น หลังบันทึกรับชำระ)
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("print") !== "1") return;
    url.searchParams.delete("print");
    window.history.replaceState(window.history.state, "", url); // รีเฟรชแล้วไม่เด้งซ้ำ
    let cancelled = false;
    // รอฟอนต์ไทยโหลดเสร็จก่อน ไม่งั้น PDF จะได้ฟอนต์สำรอง
    document.fonts.ready.then(() => setTimeout(() => !cancelled && window.print(), 300));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="no-print sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
      {/* จอ 320px: ช่องไฟแคบลง และปุ่มส่งหดได้ (ข้อความตัดเป็น …) ปุ่มปิดจึงไม่ถูกดันตกขอบจอ */}
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-2 px-3 py-2.5 max-[360px]:px-2 sm:gap-3 sm:px-4">
        <span className="min-w-0 truncate text-sm font-medium max-sm:hidden">{title}</span>
        <div className="flex w-full min-w-0 justify-end gap-1.5 max-[360px]:gap-1 sm:w-auto sm:gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm mr-auto sm:mr-0"
            aria-label="ปิด"
            onClick={() => (window.history.length > 1 ? window.history.back() : window.close())}
          >
            <X className="size-3.5" /> <span className="max-sm:sr-only">ปิด</span>
          </button>
          <SaveImageButton title={title} />
          {/* พิมพ์กับบันทึก PDF คือหน้าต่างเดียวกันของเครื่อง (เลือกปลายทาง "บันทึกเป็น PDF") จึงรวมเป็นปุ่มเดียว
              เดิมมี 2 ปุ่ม "PDF" กับ "พิมพ์" ที่ทำงานเหมือนกัน ผู้ใช้สงสัยว่าต่างกันยังไง (21 ธ.ค. 2569) */}
          <button
            type="button"
            className={`${shareText ? "btn btn-outline" : "btn btn-primary"} btn-sm whitespace-nowrap`}
            onClick={() => window.print()}
            aria-label="พิมพ์ หรือบันทึกเป็น PDF"
            title="เลือกปลายทาง บันทึกเป็น PDF ได้"
          >
            <Printer className="size-3.5" /> พิมพ์<span className="max-[360px]:hidden">/PDF</span>
          </button>
          {shareText && <ShareButton title={title} text={shareText} />}
        </div>
      </div>
      {saved && (
        <div role="status" className="border-t border-ok/25 bg-ok-soft">
          <p className="mx-auto flex max-w-[210mm] items-start gap-2 px-3 py-2.5 text-sm text-ok sm:px-4">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>
              <b>รับเงินแล้ว ออกใบเสร็จให้แล้ว</b>
              <span className="text-ink/70">
                {" "}
                · {shareText ? "กด “ส่งให้ผู้เช่า” เพื่อส่งทาง LINE หรือกดพิมพ์" : "กดพิมพ์หรือบันทึกรูปได้จากปุ่มด้านบน"}
              </span>
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

/** บันทึกเอกสารเป็นรูป PNG */
function SaveImageButton({ title }: { title: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      const url = await captureDoc();
      if (url) download(url, title);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className="btn btn-outline btn-sm whitespace-nowrap"
      onClick={save}
      disabled={busy}
      aria-label="บันทึกเป็นรูปภาพ"
      title={error ? "บันทึกรูปไม่สำเร็จ ลองอีกครั้ง" : undefined}
    >
      {/* จอแคบ (ต่ำกว่า 400px): ไอคอนอย่างเดียว ปุ่มทั้งแถวจึงไม่ตกบรรทัด */}
      <ImageDown className="size-3.5" />{" "}
      <span className={busy || error ? undefined : "max-[400px]:sr-only"}>{busy ? "กำลังบันทึก…" : error ? "ลองอีกครั้ง" : "รูปภาพ"}</span>
    </button>
  );
}

type ShareState = "idle" | "busy" | "again" | "done" | "copied" | "error";

/**
 * ส่งให้ผู้เช่า: มือถือเปิดเมนูแชร์ของเครื่อง (เลือก LINE / Messenger ได้เลย) พร้อมรูปเอกสารและข้อความ
 * เครื่องที่แชร์ไฟล์ไม่ได้ (เช่น คอมส่วนใหญ่): บันทึกรูป + คัดลอกข้อความ แล้วไปวางในแชทเอง
 */
function ShareButton({ title, text }: { title: string; text: string }) {
  const [state, setState] = useState<ShareState>("idle");
  // ไฟล์ที่เตรียมไว้แล้ว: บางเครื่อง (iPhone) ต้องกดแชร์ทันทีหลังแตะ ถ้าเตรียมรูปนานไปจะถูกปฏิเสธ → แตะอีกครั้งแชร์ได้ทันที
  const ready = useRef<File | null>(null);

  const shareFile = async (file: File) => {
    await navigator.share({ files: [file], text, title });
    ready.current = null;
    setState("done");
  };

  const run = async () => {
    if (state === "busy") return;
    try {
      if (ready.current) return await shareFile(ready.current);
      setState("busy");
      const url = await captureDoc();
      if (!url) return setState("error");
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], fileName(title), { type: "image/png" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        ready.current = file;
        try {
          await shareFile(file);
        } catch (e) {
          // ผู้ใช้กดยกเลิกเอง = ไม่ใช่ข้อผิดพลาด
          if ((e as Error).name === "AbortError") return setState("idle");
          if ((e as Error).name === "NotAllowedError") return setState("again");
          throw e;
        }
        return;
      }
      download(url, title);
      await navigator.clipboard?.writeText(text).catch(() => {});
      setState("copied");
    } catch {
      setState("error");
    }
  };

  useEffect(() => {
    if (state !== "done" && state !== "copied") return;
    const t = setTimeout(() => setState("idle"), state === "copied" ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [state]);

  const label = {
    idle: "ส่งให้ผู้เช่า",
    busy: "กำลังเตรียม…",
    again: "แตะอีกครั้งเพื่อส่ง",
    done: "ส่งแล้ว",
    copied: "บันทึกรูป + คัดลอกข้อความแล้ว",
    error: "ส่งไม่สำเร็จ ลองอีกครั้ง",
  }[state];

  return (
    <>
      <button
        type="button"
        className="btn btn-primary btn-sm min-w-0 whitespace-nowrap"
        onClick={run}
        disabled={state === "busy"}
        title="ส่งรูปเอกสารพร้อมข้อความทาง LINE หรือแชทอื่น"
      >
        {state === "done" || state === "copied" ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
        <span className={state === "copied" ? "max-sm:sr-only" : "truncate"}>{label}</span>
      </button>
      <span role="status" className="sr-only">
        {state === "copied" ? "บันทึกรูปเอกสารและคัดลอกข้อความแล้ว นำไปวางในแชทได้เลย" : ""}
      </span>
    </>
  );
}
