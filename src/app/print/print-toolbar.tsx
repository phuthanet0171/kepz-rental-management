"use client";

import { FileDown, ImageDown, Printer, X } from "lucide-react";
import { useEffect, useState } from "react";

export function PrintToolbar({ title }: { title: string }) {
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
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3 px-4 py-2.5">
        <span className="truncate text-sm font-medium">{title}</span>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => (window.history.length > 1 ? window.history.back() : window.close())}
          >
            <X className="size-3.5" /> ปิด
          </button>
          <SaveImageButton title={title} />
          {/* บันทึก PDF ใช้หน้าต่างพิมพ์ของเครื่อง: เลือกปลายทาง "บันทึกเป็น PDF" */}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()} title="เลือกปลายทาง บันทึกเป็น PDF">
            <FileDown className="size-3.5" /> PDF
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer className="size-3.5" /> พิมพ์
          </button>
        </div>
      </div>
    </div>
  );
}

/** บันทึกเอกสารเป็นรูป PNG (ส่งต่อทางแชทได้ทันที) */
function SaveImageButton({ title }: { title: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const save = async () => {
    const el = document.getElementById("doc-paper");
    if (!el) return;
    setBusy(true);
    setError(false);
    // มือถือย่อกระดาษให้พอดีจอ (--fit): ถ่ายรูปที่ขนาดจริงแล้วค่อยย่อกลับ
    const fit = el.style.getPropertyValue("--fit");
    el.style.setProperty("--fit", "1");
    try {
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      // กระดาษจัดกึ่งกลางจอด้วย margin: ถ้าไม่ล้าง margin รูปจะเลื่อนไปทางขวาและขอบขวาถูกตัด
      const url = await toPng(el, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
        width: el.offsetWidth,
        height: el.offsetHeight,
        style: { margin: "0", boxShadow: "none" },
      });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/[\/:*?"<>|]/g, "-")}.png`;
      a.click();
    } catch {
      setError(true);
    } finally {
      if (fit) el.style.setProperty("--fit", fit);
      setBusy(false);
    }
  };
  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={save} disabled={busy} title={error ? "บันทึกรูปไม่สำเร็จ ลองอีกครั้ง" : undefined}>
      <ImageDown className="size-3.5" /> {busy ? "กำลังบันทึก…" : error ? "ลองอีกครั้ง" : "รูปภาพ"}
    </button>
  );
}
