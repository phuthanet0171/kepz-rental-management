"use client";

import { Building2, Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Card } from "@/components/ui";
import { actionErrorText } from "@/lib/client-errors";
import { shrinkImage } from "@/lib/image";
import { uploadBranchPhoto } from "../actions";

/** รูปสาขา: แสดงบนการ์ดรายได้รายสาขาในหน้าภาพรวม (เฉพาะเจ้าของเปลี่ยนได้) */
export function BranchPhoto({ branchId, url, canEdit }: { branchId: string; url: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = (file?: File) => {
    if (!file) return;
    setMsg(null);
    start(async () => {
      try {
        const dataUrl = await shrinkImage(file, 1280);
        const blob = await (await fetch(dataUrl)).blob();
        const fd = new FormData();
        fd.set("id", branchId);
        fd.set("photo", new File([blob], "branch.jpg", { type: "image/jpeg" }));
        const res = await uploadBranchPhoto(null, fd);
        if (res?.error) setMsg({ ok: false, text: res.error });
        else {
          setMsg({ ok: true, text: res?.message ?? "บันทึกแล้ว" });
          router.refresh();
        }
      } catch (e) {
        // เปิดรูปไม่ได้ = ข้อความไทยจาก shrinkImage · อย่างอื่น (เช่น เน็ตหลุด) แปลเป็นคำอธิบาย
        const m = (e as Error)?.message ?? "";
        setMsg({ ok: false, text: /[฀-๿]/.test(m) ? m : actionErrorText(e, "อัปโหลดรูปไม่สำเร็จ") });
      }
    });
  };

  return (
    <Card className="mb-4 overflow-hidden">
      <div className="relative h-40 bg-ink sm:h-52">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="รูปสาขา" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center bg-[linear-gradient(135deg,#1b1a17,#3a372f)] text-brand">
            <Building2 className="size-12" strokeWidth={1.5} />
          </div>
        )}
        {canEdit && (
          <label className="btn btn-sm absolute right-3 bottom-3 cursor-pointer bg-white/95 shadow">
            <Camera className="size-3.5" /> {pending ? "กำลังอัปโหลด…" : url ? "เปลี่ยนรูปสาขา" : "เพิ่มรูปสาขา"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      {msg && (
        <Alert tone={msg.ok ? "ok" : "bad"} className="m-3">
          {msg.text}
        </Alert>
      )}
    </Card>
  );
}
