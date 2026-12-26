import { expect, test, type Page } from "@playwright/test";

/** หน้าการเงินแบบ "เส้นทาง" และหน้าการเช่า (โหมดทดลอง) */
const BRANCH = "/branch/b0000001-0000-4000-8000-000000000001";
// หน้าก่อนหน้ายังค้างใน DOM แบบซ่อน (Activity): เลือกเฉพาะที่มองเห็น
const path = (page: Page) => page.locator(".money-path:visible");
const baht = (t: string) => Number(t.replace(/[^\d.]/g, ""));
const count = async (page: Page, label: string) => Number((await page.locator("main nav:visible a").filter({ hasText: label }).first().innerText()).match(/(\d+)\s*$/)?.[1]);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(BRANCH);
});

test("เส้นทางเงิน: 4 จุด ตัวเลขตรงกับรายการของแต่ละจุด", async ({ page }) => {
  await page.goto("/invoices?tab=unpaid");
  await expect(path(page).getByRole("link")).toHaveCount(4);
  await expect(path(page).locator("[aria-current]")).toContainText("ค้างจ่าย");
  const sums = page.locator(".row-sum:visible");
  const rows = (await sums.allInnerTexts()).map(baht);
  expect(baht(await path(page).locator("[aria-current] .money-value").innerText())).toBe(rows.reduce((a, b) => a + b, 0));
  expect(baht(await path(page).locator("[aria-current] .money-count").innerText())).toBe(rows.length);

  await path(page).getByRole("link", { name: /ต้องออกบิล/ }).click();
  await expect(path(page).locator("[aria-current]")).toContainText("ต้องออกบิล");
  await expect(page.getByRole("button", { name: /^ออกบิลทั้ง/ }).filter({ visible: true })).toBeVisible();
  const due = (await sums.allInnerTexts()).map(baht).reduce((a, b) => a + b, 0);
  expect(baht(await path(page).locator("[aria-current] .money-value").innerText())).toBe(due);

  await path(page).getByRole("link", { name: /รับแล้ว/ }).click();
  await expect(page).toHaveURL(/\/payments/);
  const got = await path(page).locator("[aria-current] .money-value").innerText();
  await expect(page.locator("dl:visible", { hasText: "รายได้เดือนนี้" })).toContainText(got);
});

test("รายจ่ายเป็นจุดที่ 4: ยอดตรงกับใบเสร็จ เดือนตามกันกับรับแล้ว และไม่มีเมนูแยก", async ({ page }) => {
  await page.goto("/payments");
  await page.getByRole("link", { name: "เดือนก่อน" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/month=/);
  const month = new URL(page.url()).searchParams.get("month");
  await path(page).getByRole("link", { name: /รายจ่าย/ }).click();
  await expect(page).toHaveURL(new RegExp(`/expenses\\?month=${month}`));
  const out = baht(await path(page).locator("[aria-current] .money-value").innerText());
  const receipt = page.getByRole("region", { name: "จ่ายไปแล้ว" }).filter({ visible: true });
  expect(baht(await receipt.locator("p", { hasText: /^รวม/ }).last().innerText())).toBe(out);
  // แถบล่างไฮไลต์การเงิน · หน้าเมนูไม่มีรายจ่ายซ้ำ
  await expect(page.locator("nav a[aria-current=page]:visible", { hasText: "การเงิน" })).toBeVisible();
  await page.getByRole("link", { name: "กลับเดือนนี้" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/expenses$/);
  await page.goto("/menu");
  await expect(page.locator("main a[href='/expenses']:visible")).toHaveCount(0);
  // ดูทุกสาขา: ไม่มีเมนูการเงิน รายจ่ายยังเป็นเมนูเอง
  await page.goto("/branch/all");
  await page.goto("/menu");
  await expect(page.locator("main a[href='/expenses']:visible")).toBeVisible();
});

test("ออกบิล: เอาติ๊กออกแล้วยอดในหน้าต่างยืนยันลดตาม", async ({ page }) => {
  await page.goto("/invoices?tab=due");
  const boxes = page.locator("main input[type=checkbox]:visible");
  await expect(boxes.first()).toBeVisible();
  const n = await boxes.count();
  expect(n).toBeGreaterThan(1);
  const first = baht(await page.locator(".row-sum:visible").first().innerText());
  const all = baht(await path(page).locator("[aria-current] .money-value").innerText());
  await boxes.first().uncheck();
  await page.getByRole("button", { name: `ออกบิลที่เลือก ${n - 1} ใบ` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("รวม", { exact: false }).last()).toBeVisible();
  expect(baht(await dialog.locator("p", { hasText: "รวม" }).innerText())).toBe(all - first);
  await expect(dialog.locator("input[name=contract_id]")).toHaveCount(n - 1);
});

test("ค้างจ่าย: กรองเลยกำหนด ค้นหา กดรับเงินเข้าหน้าบิลก่อน หน้าต่างไม่เด้งเอง", async ({ page }) => {
  await page.goto("/invoices?tab=unpaid");
  const late = await count(page, "เลยกำหนด");
  await page.locator("main nav:visible a", { hasText: "เลยกำหนด" }).click();
  await expect(page).toHaveURL(/show=late/);
  await expect(page.locator(".money-row:visible")).toHaveCount(late);
  await page.locator("main input[type=search]:visible").fill("L02");
  await page.keyboard.press("Enter");
  await expect(page.locator(".money-row:visible")).toHaveCount(1);
  await expect(page).toHaveURL(/show=late/);
  await page.locator(".money-row:visible").getByRole("link", { name: /รับเงิน/ }).click();
  await expect(page).toHaveURL(/\/invoices\/i[\w-]+$/);
  const pay = page.getByRole("button", { name: /^รับเงิน [\d,.]+ บาท$/ }).filter({ visible: true });
  await expect(pay).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // กดปุ่มเอง = หน้าต่างเปิด ยอดตรงกับปุ่ม และปุ่มบันทึกไม่ชิดขอบล่างของหน้าต่าง
  const amount = (await pay.innerText()).match(/[\d,.]+/)![0];
  await pay.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "บันทึกรับเงิน" })).toBeVisible();
  await expect(dialog.getByText(`ยอดค้าง ${amount} บาท`)).toBeVisible();
  const gap = await dialog.evaluate((d) => d.getBoundingClientRect().bottom - [...d.querySelectorAll("button")].at(-1)!.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(16);
});

/** ปุ่มงานอื่นของหน้าต้องเห็นในจอแรก ไม่ต้องเลื่อนลงไปหา */
const inFirstScreen = async (page: Page, name: string | RegExp) => {
  const b = page.locator(".page-actions:visible").getByText(name);
  await expect(b).toBeVisible();
  const box = (await b.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(700);
};

test("ปุ่มงานอื่นของหน้าอยู่ด้านบน เห็นโดยไม่ต้องเลื่อน", async ({ page }) => {
  const pages: [string, (string | RegExp)[]][] = [
    ["/contracts", ["ใบเสนอราคา", /^สัญญาที่จบแล้ว/]],
    ["/bookings", ["ตารางว่าง", "เสร็จแล้ว", /ค่าปรับ/]],
    ["/invoices?tab=unpaid", [/ส่งข้อความทวง/]],
    ["/invoices?tab=due", [/^ออกบิลทั้ง/, /^จดมิเตอร์/]],
    ["/payments", ["ใบวางบิลทั้งเดือน"]],
  ];
  for (const [url, names] of pages) {
    await page.goto(url);
    for (const n of names) await inFirstScreen(page, n);
  }
});

test("สัญญา: หมดก่อนอยู่บน กรองแล้วจำนวนตรงกับปุ่ม และไปสัญญาที่จบแล้วได้", async ({ page }) => {
  await page.goto("/contracts");
  const rows = page.locator(".contract-row:visible");
  await expect(rows).toHaveCount(await count(page, "ทั้งหมด"));
  const left = (await rows.allInnerTexts()).flatMap((t) => t.match(/เหลือ (\d+) วัน/)?.[1] ?? []).map(Number);
  expect(left).toEqual([...left].sort((a, b) => a - b));
  for (const [label, tab] of [["ใกล้หมด", "expiring"], ["ค้างเงิน", "owe"]] as const) {
    const n = await count(page, label);
    await page.locator("main nav:visible a", { hasText: label }).click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(rows).toHaveCount(n);
  }
  await page.locator(".page-actions:visible").getByRole("link", { name: /สัญญาที่จบแล้ว/ }).click();
  await expect(page).toHaveURL(/tab=ended/);
  await expect(rows).toHaveCount(await count(page, "จบแล้ว"));
  await page.locator("main nav:visible a", { hasText: "สัญญาปัจจุบัน" }).click();
  await expect(page).toHaveURL(/\/contracts$/);
});

test("สิ่งของ: แต่ละกลุ่มมีหัวและจำนวนตรงกับปุ่มกรอง แล้วเปิดตารางว่างได้", async ({ page }) => {
  await page.goto("/bookings");
  let sum = 0;
  for (const l of ["คืนช้า", "รับคืนวันนี้", "ส่งของวันนี้", "กำลังเช่า", "จองล่วงหน้า"]) {
    const n = await count(page, l);
    sum += n;
    await expect(page.getByRole("region", { name: l, exact: true }).filter({ visible: true }).getByRole("listitem")).toHaveCount(n);
  }
  expect(sum).toBe(await count(page, "ทั้งหมด"));
  await page.locator(".page-actions:visible").getByRole("link", { name: "ตารางว่าง" }).click();
  await expect(page.locator("main table:visible")).toBeVisible();
});

test("ค่าที่รายวัน: เลื่อนวันจากหัวหน้า แล้วกลับวันนี้ได้", async ({ page }) => {
  await page.goto("/daily");
  await expect(page.getByRole("heading", { name: "วันนี้" }).filter({ visible: true })).toBeVisible();
  await page.getByRole("link", { name: "วันก่อนหน้า" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "เมื่อวาน" }).filter({ visible: true })).toBeVisible();
  await page.getByRole("link", { name: "กลับไปวันนี้" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/daily$/);
});
