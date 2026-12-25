/** หมวดรายจ่าย (พิมพ์เองได้) → รูปที่ใช้ · ไม่ตรงคำไหนเลย = ใบเสร็จ */
export type ExpenseIconName = "wage" | "power" | "internet" | "water" | "repair" | "clean" | "care" | "rent" | "receipt";

const WORDS: [ExpenseIconName, RegExp][] = [
  ["wage", /จ้าง|เงินเดือน|พนักงาน/],
  ["repair", /ซ่อม|ช่าง/],
  ["clean", /สะอาด|แม่บ้าน|ขยะ/],
  ["internet", /เน็ต|โทรศัพท์|wi-?fi/i],
  ["power", /ไฟ/],
  // "ค่าน้ำมัน" ไม่ใช่ค่าน้ำ
  ["water", /น้ำ(?!มัน)|ประปา/],
  ["care", /ดูแล|ส่วนกลาง|รปภ|ประกัน/],
  ["rent", /เช่า/],
];

export const expenseIcon = (category: string): ExpenseIconName => WORDS.find(([, re]) => re.test(category))?.[0] ?? "receipt";
