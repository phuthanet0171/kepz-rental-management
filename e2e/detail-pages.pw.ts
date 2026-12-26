import { expect, test, type Page } from "@playwright/test";

/** หน้ารายละเอียดแบบการ์ดดำ: สัญญา ออกบิล การจอง ห้อง/ของ (โหมดทดลอง ดูทุกสาขา) */
const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CONTRACT = `/contracts/${id("c0000001", 13)}`; // ค้างจ่าย 1 บิล
const NEW_BILL = `/invoices/new?contract=${id("c0000001", 13)}`;
const hero = (page: Page) => page.locator("main .card-dark:visible").first();
/** ปุ่มอยู่ในจอแรก ไม่จมใต้แถบล่าง */
async function onFirstScreen(page: Page, name: string | RegExp) {
  const b = page.locator("main").locator("a:visible, button:visible, label:visible").filter({ hasText: name }).first();
  await expect(b).toBeVisible();
  const box = (await b.boundingBox())!;
  expect(box.y + box.height, `ปุ่ม ${name} อยู่ในจอแรก`).toBeLessThan(844 - 60);
  expect(box.height).toBeGreaterThanOrEqual(40);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/branch/all");
});

test("สัญญา: ค้างจ่าย = ปุ่มรับเงินไปหน้าบิล และปุ่มงานหลักอยู่ในจอแรก", async ({ page }) => {
  await page.goto(CONTRACT);
  await expect(hero(page)).toContainText("ค่าเช่าต่อเดือน");
  await expect(hero(page)).toContainText("ค้างจ่าย");
  for (const b of ["โทร", "พิมพ์สัญญา", "แก้ไข", /^\s*รับเงิน/, "ออกบิล", "ต่อสัญญา", "ย้ายออก"]) await onFirstScreen(page, b);
  await page.getByRole("button", { name: "แก้ไข" }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: /^รับเงิน/ }).filter({ visible: true }).click();
  // หน้าบิลเปิดครั้งแรกใน next dev ต้องประกอบหน้าก่อน (วัดได้ 4.8 วินาที ชนเพดานปกติ 5 วินาที)
  await expect(page).toHaveURL(/\/invoices\/i0000001/, { timeout: 30_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("ออกบิล: แก้ราคาแล้วยอดบนการ์ดกับปุ่มตามทัน ส่วนที่พับกางเองเมื่อกรอกไม่ครบ", async ({ page }) => {
  await page.goto(NEW_BILL);
  const submit = page.getByRole("button", { name: /^ออกบิล .*บาท$/ }).filter({ visible: true });
  // ค่าเช่า 3,900 + ค่าปรับจ่ายช้าที่ระบบใส่ให้
  const baht = async (l: ReturnType<Page["locator"]>) => Number((await l.innerText()).match(/[\d,]+\.\d\d/)![0].replace(/,/g, ""));
  const before = await baht(submit);
  expect(before).toBeGreaterThan(3900);
  // ค่าเช่าเป็นรายการแรกเสมอ (ไม่หาจากข้อความ เพราะด้านล่างลบข้อความออก)
  const row = page.locator("main details:visible").first();
  await expect(row).toContainText("ค่าเช่า L02");
  await expect(row.getByLabel("รายละเอียด")).toBeHidden();
  await row.locator("summary").click();
  await row.locator("input[inputmode=decimal]").last().fill("4000");
  await expect.poll(() => baht(submit)).toBe(before + 100);
  expect(await baht(hero(page))).toBe(before + 100);
  // ล้างช่องที่จำเป็นแล้วพับไว้: กดออกบิล ต้องกางให้เห็นช่องที่ขาด
  await row.getByLabel("รายละเอียด").fill("");
  await row.locator("summary").click();
  await expect(row.getByLabel("รายละเอียด")).toBeHidden();
  await submit.click();
  await expect(row.getByLabel("รายละเอียด")).toBeVisible();
  await expect(page).toHaveURL(/invoices\/new/);
  // เพิ่มรายการใหม่ = เปิดช่องกรอกให้เลย
  await page.getByRole("button", { name: "ค่าใช้จ่ายอื่น" }).filter({ visible: true }).click();
  await expect(page.locator("main details[open]:visible")).toHaveCount(2);
});

test("การจอง: ปุ่มขั้นถัดไปปุ่มเดียวเด่น ยกเลิกอยู่ท้ายหน้า", async ({ page }) => {
  await page.goto(`/bookings/${id("k0000001", 9)}`);
  await expect(hero(page)).toContainText("ยังค้างรับ");
  for (const b of ["โทร", "ใบสัญญา", "เปลี่ยนวัน", "ส่งของให้ผู้เช่า", "รับเงิน"]) await onFirstScreen(page, b);
  await expect(page.locator("main .btn-brand:visible")).toHaveCount(1);
  await page.goto(`/bookings/${id("k0000001", 1)}`);
  await onFirstScreen(page, "รับของคืน");
  await expect(page.locator("main").getByText("คืนช้า 1 วัน").filter({ visible: true })).toBeVisible();
});

test("ห้อง/ของ: ว่าง = จองหรือทำสัญญา · มีคนเช่าและค้าง = รับเงิน", async ({ page }) => {
  await page.goto(`/units/${id("u0000001", 13)}`);
  await expect(hero(page)).toContainText("ว่าง พร้อมให้เช่า");
  for (const b of ["แก้ไข", "เพิ่มรูป", "ทำสัญญาเช่า"]) await onFirstScreen(page, b);
  await page.goto(`/units/${id("u0000001", 73)}`);
  await onFirstScreen(page, "จองชิ้นนี้");
  await page.goto(`/units/${id("u0000001", 1)}`);
  for (const b of ["โทร", "ดูสัญญา", "แก้ไข", /^\s*รับเงิน/]) await onFirstScreen(page, b);
});

test("รับเงินบิลที่จ่ายช้า: ค่าปรับขึ้นให้เอง แก้ยอดหรือไม่คิดได้", async ({ page }) => {
  await page.goto(`/invoices/${id("i0000001", 83)}`);
  await expect(page.getByRole("region", { name: "ค่าปรับจ่ายช้า" }).filter({ visible: true })).toContainText("วันละ 50.00 บาท");
  await page.getByRole("button", { name: /^รับเงิน/ }).filter({ visible: true }).click();
  const box = page.getByRole("dialog").getByRole("group", { name: "ค่าปรับจ่ายช้า" });
  await expect(box.getByRole("button", { name: "คิดตามนี้" })).toHaveAttribute("aria-pressed", "true");
  await box.getByRole("button", { name: "แก้ยอด" }).click();
  await box.getByRole("textbox").fill("500");
  await expect(box).toContainText("500.00 บาท");
  await expect(page.locator("input[name=late_mode]")).toHaveValue("edit");
  await expect(page.locator("input[name=late_amount]")).toHaveValue("500");
  await box.getByRole("button", { name: "ไม่คิด" }).click();
  await expect(box).toContainText("0.00 บาท");
  await expect(page.locator("input[name=late_mode]")).toHaveValue("none");
  // ยอดที่รับตอนนี้ไม่เปลี่ยนตามค่าปรับ
  await expect(page.getByRole("dialog").getByRole("button", { name: "บันทึกรับเงิน" })).toBeVisible();
});

test("รับของคืนช้า: ไม่คิดค่าปรับแล้วยอดคืนเงินเพิ่มตาม", async ({ page }) => {
  await page.goto(`/bookings/${id("k0000001", 1)}`);
  await page.getByRole("button", { name: "รับของคืน" }).filter({ visible: true }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByRole("button", { name: /ยืนยันรับคืน/ })).toContainText("1,200.00");
  await d.getByRole("button", { name: "ไม่คิด" }).click();
  await expect(d.locator("input[name=late_fee]")).toHaveValue("0");
  await expect(d.getByRole("button", { name: /ยืนยันรับคืน/ })).toContainText("1,500.00");
  await d.getByRole("button", { name: "แก้ยอด" }).click();
  await d.getByRole("textbox", { name: /ค่าปรับคืนช้า/ }).fill("100");
  await expect(d.getByRole("button", { name: /ยืนยันรับคืน/ })).toContainText("1,400.00");
});

test("มัดจำและค่าปรับตั้งที่ของแต่ละชิ้น ไม่มีปุ่มในหน้าการเช่า", async ({ page }) => {
  await page.goto("/bookings");
  await expect(page.locator("main a:visible", { hasText: "ตารางว่าง" })).toBeVisible();
  await expect(page.locator("main button:visible", { hasText: "ค่าปรับ" })).toHaveCount(0);
  // ชิ้นที่ตั้งเอง (B03) ใช้ค่าของตัวเองตอนจอง ชิ้นอื่นใช้ของแบบ
  await page.goto(`/units/${id("u0000001", 73)}`);
  await expect(hero(page)).toContainText("มัดจำ 1,500.00");
  await page.getByRole("button", { name: "แก้ไข" }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByLabel("มัดจำ (บาท)")).toHaveValue("");
  const own = `/units/${id("u0000001", 93)}`;
  await page.goto(own);
  await expect(hero(page)).toContainText("มัดจำ 3,000.00");
  await expect(hero(page)).toContainText("คืนช้าปรับวันละ 400.00");
  await page.goto("/units/add?branch=" + id("b0000001", 1) + "&cat=clothing");
  await page.getByRole("button", { name: /ชุดราตรี/ }).filter({ visible: true }).click();
  await expect(page.getByLabel(/มัดจำต่อชิ้น/).filter({ visible: true })).toHaveValue("1500");
});

const bahtOf = async (l: ReturnType<Page["locator"]>) => Number((await l.innerText()).match(/[\d,]+\.\d\d/)![0].replace(/,/g, ""));

test("ส่วนลดตอนออกบิล: 10% คิดจากค่าเช่าอย่างเดียว และคิดใหม่เมื่อค่าเช่าเปลี่ยน", async ({ page }) => {
  await page.goto(NEW_BILL);
  const submit = page.getByRole("button", { name: /^ออกบิล .*บาท$/ }).filter({ visible: true });
  const before = await bahtOf(submit);
  await page.locator("main button:visible", { hasText: "ส่วนลด" }).click();
  await page.getByRole("button", { name: "10%", exact: true }).filter({ visible: true }).click();
  await expect.poll(() => bahtOf(submit)).toBe(before - 390);
  const rent = page.locator("main details:visible").first();
  await rent.locator("summary").click();
  await rent.locator("input[inputmode=decimal]").last().fill("4900");
  await expect.poll(() => bahtOf(submit)).toBe(before + 1000 - 490);
  const items = JSON.parse(await page.locator("input[name=items]").first().inputValue()) as { item_type: string; description: string }[];
  expect(items.at(-1)).toMatchObject({ item_type: "discount", description: "ส่วนลด 10%", quantity: 1 });
});

test("ส่วนลดในบิลที่ยังไม่จ่าย: ปุ่มอยู่บนการ์ดดำ ลดเกินยอดไม่ได้ บิลจ่ายแล้วไม่มีปุ่ม", async ({ page }) => {
  await page.goto(`/invoices/${id("i0000001", 83)}`);
  await hero(page).getByRole("button", { name: "ส่วนลด" }).click();
  const d = page.getByRole("dialog");
  const save = d.getByRole("button", { name: "บันทึกส่วนลด" });
  await expect(save).toBeDisabled();
  await d.getByRole("button", { name: "10%", exact: true }).click();
  await expect(d).toContainText("3,510.00 บาท");
  await expect(d.locator("input[name=amount]")).toHaveValue("390");
  await expect(save).toBeEnabled();
  await d.getByRole("button", { name: "บาท", exact: true }).click();
  await d.getByLabel("ส่วนลดกี่บาท").fill("5000");
  await expect(d).toContainText("ลดได้ไม่เกิน 3,900.00 บาท");
  await expect(save).toBeDisabled();
  await page.goto(`/invoices/${id("i0000001", 84)}`);
  await expect(hero(page)).toContainText("รับเงินครบแล้ว");
  await expect(hero(page).getByRole("button", { name: "ส่วนลด" })).toHaveCount(0);
});

test("ส่วนลดของการจอง: ใส่ตอนจองได้ หน้าการจองและใบสรุปแสดงแยกบรรทัด", async ({ page }) => {
  await page.goto(`/bookings/new?unit=${id("u0000001", 73)}`);
  const pay = page.locator("input[name=received_amount]").first();
  const before = Number(await pay.inputValue());
  const rent = Number(await page.locator("input[name=rent_amount]").first().inputValue());
  await page.locator('[id="row-money"]:visible button[aria-expanded]').first().click();
  await page.getByRole("button", { name: "20%", exact: true }).filter({ visible: true }).click();
  await expect(pay).toHaveValue(String(before - rent * 0.2));
  await expect(page.locator("input[name=discount]").first()).toHaveValue(String(rent * 0.2));

  const k = id("k0000001", 4);
  await page.goto(`/bookings/${k}`);
  await expect(page.locator("main:visible")).toContainText("− ฿160.00");
  await expect(page.locator("main button:visible", { hasText: "แก้ส่วนลด" })).toBeVisible();
  await page.goto(`/print/booking/${k}/summary`);
  await expect(page.locator("body")).toContainText("-160.00");
  await expect(page.locator("body")).toContainText("2,940.00");
});
