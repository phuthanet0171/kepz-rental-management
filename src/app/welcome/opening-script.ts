/** จำว่าแท็บนี้ดูฉากเปิดไปแล้ว (sessionStorage: ปิดแท็บแล้วเข้าใหม่จึงเล่นอีกครั้ง) */
export const OPENING_KEY = "kepz-opening";

/**
 * รันก่อนหน้าแรกแสดง: ซ่อนหน้าแรกไว้รอฉากเปิด จะได้ไม่เห็นหน้าแวบขึ้นมาก่อน
 * ไม่เล่นเมื่อ เคยเล่นแล้วในแท็บนี้ · ผู้ใช้ปิดภาพเคลื่อนไหวในเครื่อง · เบราว์เซอร์ไม่ให้ใช้ที่เก็บข้อมูล
 * กันค้าง: ถ้า 4 วินาทีแล้วฉากยังไม่เริ่ม (เน็ตช้ามาก) แสดงหน้าแรกเลย
 */
export const OPENING_SCRIPT = `try{if(!sessionStorage.getItem("${OPENING_KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){var c=document.documentElement.classList;c.add("opening");setTimeout(function(){c.remove("opening")},4000)}}catch(e){}`;

/** ฉากเปิดกำลังรอหรือกำลังเล่นอยู่ (คำที่สลับในหัวข้อใช้รอ ส่วนการ์ดที่ไหลหยุดรอด้วย CSS) */
export function openingActive() {
  const c = document.documentElement.classList;
  return c.contains("opening") || c.contains("opening-on");
}
