/** ย่อรูปในเบราว์เซอร์ก่อนเก็บหรืออัปโหลด (ไฟล์เล็ก โหลดเร็ว) */

/** ย่อรูปที่แนบให้ด้านยาวไม่เกิน max px (ไฟล์เล็ก เก็บในเครื่องได้) */
export function shrinkImage(file: File, max = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("เปิดรูปนี้ไม่ได้ ลองเลือกไฟล์ .jpg หรือ .png"));
    };
    img.src = url;
  });
}
