/**
 * คลาสของกระดาษ (#doc-paper) และกล่องครอบ ใช้คู่กับ <PaperFit /> (แยกไฟล์จาก paper-fit.tsx ที่เป็น client
 * เพราะหน้า server import ค่าคงที่จากไฟล์ "use client" ไม่ได้)
 * ย่อด้วย transform: scale ไม่ใช้ CSS zoom เพราะ iPhone (Safari) ไม่ย่อตัวหนังสือตาม zoom
 * ตัวหนังสือจึงล้นกระดาษและกระดาษล้นจอ
 */
export const FIT_BOX = "mx-auto overflow-hidden print:h-auto! print:w-auto! print:overflow-visible";
export const FIT_PAPER = "origin-top-left [transform:scale(var(--fit,1))] print:[transform:none]";

/**
 * ย่อกระดาษให้พอดีความกว้างจอ: ตั้ง --fit ที่กระดาษ และกว้าง/สูงของกล่องครอบเท่าขนาดหลังย่อ
 * (transform ไม่เปลี่ยนขนาดที่จองไว้ในหน้า) · จอกว้างพอ = ล้างค่า ใช้ขนาดจริง
 * ห้ามอ้างตัวแปรนอกฟังก์ชัน: ใช้ซ้ำเป็นสคริปต์ในหน้า (FIT_SCRIPT) ด้วย
 */
export function fitPaper() {
  const paper = document.getElementById("doc-paper");
  const box = paper && paper.parentElement;
  const wrap = box && box.parentElement;
  if (!paper || !box || !wrap) return;
  const cs = getComputedStyle(wrap);
  const avail = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  // ขนาดจริงของกระดาษ (A4 ตั้ง / A4 นอน) · offsetWidth ไม่รวมผลของ transform
  const w = paper.offsetWidth;
  const z = w > 0 ? Math.min(1, Math.max(0.3, avail / w)) : 1;
  if (z >= 0.995) {
    paper.style.removeProperty("--fit");
    box.style.width = "";
    box.style.height = "";
    return;
  }
  paper.style.setProperty("--fit", z.toFixed(4));
  box.style.width = `${w * z}px`;
  box.style.height = `${paper.offsetHeight * z}px`;
}

/**
 * วางต่อจากกระดาษ: ย่อก่อนจอแสดงกระดาษครั้งแรก (ไม่เห็นกระดาษเต็มขนาดแวบหนึ่งก่อน React โหลดเสร็จ)
 * หน้าเอกสารส่งมาแบบทยอย (Suspense): ตอนสคริปต์ทำงานกระดาษอาจยังซ่อนอยู่ (กว้าง 0)
 * จึงเช็กทุกเฟรมจนกระดาษแสดง แล้วย่อในเฟรมนั้นก่อนวาดจอ (เลิกเช็กหลัง ~10 วินาที)
 */
export const FIT_SCRIPT = `(function(){var fit=${fitPaper.toString()};var n=0;(function tick(){var p=document.getElementById("doc-paper");if(p&&p.offsetWidth>0)return fit();if(++n<600)requestAnimationFrame(tick)})()})()`;
