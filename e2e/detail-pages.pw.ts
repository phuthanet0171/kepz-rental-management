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
  await expect(page).toHaveURL(/\/invoices\/i0000001/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("ออกบิล: แก้ราคาแล้วยอดบนการ์ดกับปุ่มตามทัน ส่วนที่พับกางเองเมื่อกรอกไม่ครบ", async ({ page }) => {
  await page.goto(NEW_BILL);
  const submit = page.getByRole("button", { name: /^ออกบิล .*บาท$/ }).filter({ visible: true });
  await expect(submit).toContainText("3,900.00");
  const row = page.locator("main details:visible").first();
  await expect(row.getByLabel("รายละเอียด")).toBeHidden();
  await row.locator("summary").click();
  await row.locator("input[inputmode=decimal]").last().fill("4000");
  await expect(hero(page)).toContainText("4,000.00");
  await expect(submit).toContainText("4,000.00");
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
