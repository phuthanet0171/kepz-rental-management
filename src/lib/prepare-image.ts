const MAX_SIDE = 1600; // px ด้านยาวสุด พอสำหรับพิมพ์ A4 ให้คม
const MAX_DATA_URL = 2_000_000; // ตัวอักษร (≈1.5 MB)

function readAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** ย่อรูปให้พอดีงานพิมพ์ (ทำในเบราว์เซอร์) เก็บพื้นใสไว้ (PNG) ถ้าใหญ่เกินจะลดขนาดลงอีก */
export async function prepareImage(file: File): Promise<string> {
  if (file.type === "image/svg+xml") {
    const url = await readAsDataUrl(file);
    if (url.length > MAX_DATA_URL) throw new Error("ไฟล์ SVG ใหญ่เกินไป (ไม่เกิน 1.5 MB)");
    return url;
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("รองรับเฉพาะไฟล์ PNG, JPG, WEBP หรือ SVG");
  }
  const bitmap = await createImageBitmap(file);
  for (const side of [MAX_SIDE, 1200, 900]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.9));
    if (!blob) break;
    const url = await readAsDataUrl(blob);
    if (url.length <= MAX_DATA_URL) return url;
  }
  throw new Error("รูปใหญ่เกินไป กรุณาใช้รูปที่เล็กลง");
}
