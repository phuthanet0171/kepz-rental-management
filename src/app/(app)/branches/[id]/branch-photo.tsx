"use client";

import clsx from "clsx";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { toast } from "@/components/ui/toast";
import { actionErrorText } from "@/lib/client-errors";
import { shrinkImage } from "@/lib/image";
import { uploadBranchPhoto } from "../actions";

/** รูปสาขา: แตะเพื่อเพิ่มหรือเปลี่ยน · ขึ้นบนการ์ดสาขาในหน้าภาพรวมด้วย · children = รูปวาดตอนยังไม่มีรูปจริง */
export function BranchPhoto({ branchId, url, children }: { branchId: string; url: string | null; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const pick = (file?: File) => {
    if (!file) return;
    start(async () => {
      try {
        const dataUrl = await shrinkImage(file, 1280);
        const blob = await (await fetch(dataUrl)).blob();
        const fd = new FormData();
        fd.set("id", branchId);
        fd.set("photo", new File([blob], "branch.jpg", { type: "image/jpeg" }));
        const res = await uploadBranchPhoto(null, fd);
        if (res?.error) toast(res.error, { tone: "bad", ms: 6000 });
        else {
          toast(res?.message ?? "บันทึกแล้ว");
          router.refresh();
        }
      } catch (e) {
        // เปิดรูปไม่ได้ = ข้อความไทยจาก shrinkImage · อย่างอื่น (เช่น เน็ตหลุด) แปลเป็นคำอธิบาย
        const m = (e as Error)?.message ?? "";
        toast(/[฀-๿]/.test(m) ? m : actionErrorText(e, "อัปโหลดรูปไม่สำเร็จ"), { tone: "bad", ms: 6000 });
      }
    });
  };

  return (
    <div className="shrink-0">
      <label
        title={url ? "เปลี่ยนรูปสาขา" : "เพิ่มรูปสาขา"}
        className="relative block size-20 max-[359px]:size-14 cursor-pointer rounded-[20px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white sm:size-24"
      >
        <span className={clsx("block size-full overflow-hidden rounded-[20px] border-2 border-brand bg-[#fffaf0]", pending && "animate-pulse")}>
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="รูปสาขา" className="size-full object-cover" />
          ) : (
            children
          )}
        </span>
        <span aria-hidden className="absolute -right-1.5 -bottom-1.5 grid size-8 place-items-center rounded-full bg-white text-[#111] shadow">
          <Camera className="size-4" />
        </span>
        <span className="sr-only">{pending ? "กำลังอัปโหลดรูป" : url ? "เปลี่ยนรูปสาขา" : "เพิ่มรูปสาขา"}</span>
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
    </div>
  );
}
