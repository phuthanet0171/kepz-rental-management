import { expect, test } from "@playwright/test";

/** หน้าผู้เช่า: กรอง ค้นหา รับเงิน และโทรได้จากรายชื่อ · ค้างหลายรายการมีปุ่มรับเงินครบในหน้าข้อมูล */
const BRANCH = "/branch/b0000001-0000-4000-8000-000000000001";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
  await page.goto(BRANCH);
});

test("ค้นหาด้วยเลขห้อง เบอร์ และชื่อได้", async ({ page }) => {
  const rows = page.locator("main li:visible");
  for (const [word, name] of [
    ["l02", "คุณกิตติ วงศ์ดี"],
    ["085-000-1013", "คุณกิตติ วงศ์ดี"],
    ["0850001013", "คุณกิตติ วงศ์ดี"],
    ["มาลี", "คุณมาลี ทองดี"],
  ]) {
    await page.goto(`/tenants?q=${encodeURIComponent(word)}`);
    await expect(rows, word).toHaveCount(1);
    await expect(rows.first()).toContainText(name);
  }
  await page.goto("/tenants?q=zzzz");
  await expect(page.getByText("ไม่พบผู้เช่าในรายการนี้").filter({ visible: true })).toBeVisible();
});

test("คนค้างจ่าย: ค้างมากขึ้นก่อน และยอดตรงกับหน้าข้อมูลของแต่ละคน", async ({ page }) => {
  await page.goto("/tenants?show=owing");
  const rows = page.locator("main li:visible");
  await expect(rows.first()).toContainText("ค้าง ฿");
  const amount = (s: string) => Number(s.match(/ค้าง ฿([\d,.]+)/)![1].replace(/,/g, ""));
  const sums = (await rows.allInnerTexts()).map(amount);
  expect(sums).toEqual([...sums].sort((a, b) => b - a));
  await expect(page.locator("main header:visible")).toContainText(`ค้างรวม ฿${sums.reduce((a, b) => a + b, 0).toLocaleString("en-US")}`);

  // ใต้แถวมีลิงก์เดียวกันซ่อนอยู่ (ปุ่มตอนปัด) เก็บคนละครั้งเดียว
  const links = [...new Set(await rows.locator('a[href^="/tenants/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")!)))];
  expect(links).toHaveLength(sums.length);
  for (const [i, href] of links.entries()) {
    await page.goto(href);
    const box = page.getByRole("region", { name: "ค้างจ่าย" }).filter({ visible: true });
    await expect(box).toBeVisible();
    const pays = (await box.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("aria-label")!))).map((x) => Number(x.match(/฿([\d,.]+)/)![1].replace(/,/g, "")));
    expect(pays.reduce((a, b) => a + b, 0), href).toBeCloseTo(sums[i], 2);
  }
});

test("กดรับเงิน โทร และไปเติมบัตรได้", async ({ page }) => {
  await page.goto("/tenants?q=L02");
  await expect(page.getByRole("link", { name: "โทรหา คุณกิตติ วงศ์ดี" }).filter({ visible: true })).toHaveAttribute("href", /^tel:/);
  // ค้างบิลเดียว = เข้าหน้าบิล (หน้าต่างรับเงินไม่เด้งเอง)
  await page.getByRole("link", { name: "รับเงิน คุณกิตติ วงศ์ดี" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/invoices\/i[\w-]+$/);
  await expect(page.getByRole("button", { name: /^รับเงิน [\d,.]+ บาท$/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // ค้างหลายรายการ = หน้าผู้เช่า เลือกรายการที่จะรับ
  await page.goto("/tenants?q=S04");
  await page.getByRole("link", { name: "รับเงิน คุณมาลี ทองดี" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/tenants\/.+/);
  const box = page.getByRole("region", { name: "ค้างจ่าย" }).filter({ visible: true });
  await expect(box.getByRole("link")).toHaveCount(3);

  // ด้านล่างมีแค่สัญญา การจองของ บิล · การ์ดดำไม่มีปุ่มจองของ
  await page.goto("/tenants?q=L02");
  await page.locator('main li:visible a[href^="/tenants/"]:visible').first().click();
  await expect(page).toHaveURL(/\/tenants\/.+/);
  await expect(page.locator("main h2:visible")).toHaveText([/กิตติ/, "สัญญาเช่า", "การจองของ", "บิล"]);
  const quick = page.getByRole("navigation", { name: "ทำรายการ" }).filter({ visible: true });
  await expect(quick.getByRole("link", { name: "จองของ" })).toHaveCount(0);

  // บัตรยังไม่ครบ = มีจุดเตือนบนปุ่มข้อมูลผู้เช่า · ข้างในมีข้อมูลติดต่อและแนบรูปบัตรได้
  await quick.getByRole("link", { name: /ยังขาด.*ข้อมูลผู้เช่า/ }).click();
  await expect(page).toHaveURL(/\/info$/);
  await expect(page.getByRole("heading", { name: "ข้อมูลติดต่อ" }).filter({ visible: true })).toBeVisible();
  const card = page.getByRole("region", { name: "บัตรประชาชน" }).filter({ visible: true });
  await card.getByRole("button", { name: "แนบรูป" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
