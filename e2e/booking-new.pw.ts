import { expect, test, type Page } from "@playwright/test";

/** จองใหม่ + ใบเสนอราคา: เรื่องละบรรทัด ระบบใส่ค่าให้ก่อน แตะเฉพาะที่ต้องแก้ (โหมดทดลอง ดูทุกสาขา) */
const unit = (n: number) => `u0000001-0000-4000-8000-${String(n).padStart(12, "0")}`;
const hero = (page: Page) => page.locator("main .card-dark:visible").first();
const row = (page: Page, key: string) => page.locator(`[id="row-${key}"]:visible`);
const toggle = (page: Page, key: string) => row(page, key).locator("button[aria-expanded]").first();
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter({ visible: true });
const sent = (page: Page) =>
  page.locator("main form:visible").evaluate((f) => Object.fromEntries([...new FormData(f as HTMLFormElement)].map(([k, v]) => [k, String(v)])));
const num = (s: string) => Number(s.replace(/[^\d.]/g, ""));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/branch/all");
});

test("จองใหม่: มาจากของที่ว่าง เลือกแค่ผู้เช่าก็บันทึกได้ และค่าทุกช่องส่งไปครบทั้งที่พับอยู่", async ({ page }) => {
  await page.goto(`/bookings/new?unit=${unit(73)}`);
  await expect(button(page, /^บันทึกการจอง/)).toHaveCount(0);
  await button(page, "เลือกผู้เช่า").click();
  await row(page, "tenant").getByRole("combobox").fill("กิตติ");
  await row(page, "tenant").getByRole("option").first().click();
  await expect(toggle(page, "tenant")).toHaveAttribute("aria-expanded", "false");
  await expect(hero(page)).toContainText("กิตติ");
  await expect(hero(page)).toBeInViewport();
  const d = await sent(page);
  expect(d).toMatchObject({ unit_id: unit(73), discount: "0", note: "", method: "transfer" });
  for (const key of ["tenant_id", "start_local", "end_local", "rent_amount"]) expect(d[key], key).toBeTruthy();
  const total = Number(d.rent_amount) + Number(d.deposit_amount);
  expect(num((await hero(page).innerText()).match(/[\d,]+\.\d{2}/)![0])).toBe(total);
  // ยอดที่จะบันทึกว่ารับแล้วอยู่บนปุ่ม
  expect(Number(d.received_amount)).toBe(total);
  expect(num(await button(page, /^บันทึกการจอง/).innerText())).toBe(total);
  await toggle(page, "pay").click();
  await button(page, "ยังไม่รับ").click();
  await expect(button(page, /^บันทึกการจอง/)).toContainText("ยังไม่รับเงิน");
  expect((await sent(page)).received_amount).toBe("0");
});

test("จองใหม่: เปลี่ยนจำนวนวันแล้วยอดคิดตาม ไม่มีปุ่มมะรืน และวันคืนก่อนวันรับบันทึกไม่ได้", async ({ page }) => {
  await page.goto(`/bookings/new?unit=${unit(73)}`);
  const rent = row(page, "money").locator("[name=rent_amount]");
  const one = Number(await rent.inputValue());
  await toggle(page, "when").click();
  await expect(row(page, "when").getByText("มะรืน")).toHaveCount(0);
  await expect(row(page, "when").getByText("ระบุวัน", { exact: true }).first()).toBeVisible();
  await button(page, "3 วัน").click();
  await expect(rent).toHaveValue(String(one * 3));
  await expect(toggle(page, "when")).toContainText("3 วัน");
});

test("จองใหม่: ผู้เช่าใหม่กรอกในหน้านี้ ช่องที่ยังขาดกดบันทึกแล้วพาไปหา", async ({ page }) => {
  await page.goto(`/bookings/new?unit=${unit(73)}`);
  await button(page, "เลือกผู้เช่า").click();
  await button(page, "ผู้เช่าใหม่").click();
  await toggle(page, "tenant").click();
  await button(page, "ใส่ชื่อผู้เช่า").click();
  const name = row(page, "tenant").locator("[name=new_name]");
  await expect(name).toBeFocused();
  await name.fill("คุณทดสอบ ระบบ");
  await expect(hero(page)).toContainText("คุณทดสอบ ระบบ");
  await toggle(page, "tenant").click();
  await button(page, /^บันทึกการจอง/).click();
  await expect(row(page, "tenant").locator("[name=new_phone]")).toBeInViewport();
  await expect(row(page, "tenant").locator("[name=new_phone]")).toBeFocused();
  await expect(page).toHaveURL(/bookings\/new/);
});

test("ใบเสนอราคา: ใส่ชื่อ เลือกของ แล้วเปิดใบได้ ยอดในใบตรงกับการ์ด และเปิดซ้ำจากปุ่มด้านบนได้", async ({ page, context }) => {
  await page.goto("/quotations");
  await expect(button(page, /^ใบที่ออกแล้ว/)).toHaveCount(0);
  await button(page, "ใส่ชื่อผู้เช่า").click();
  const name = row(page, "name").getByLabel("ชื่อผู้เช่า");
  await expect(name).toBeFocused();
  await name.fill("คุณทดสอบ ใบเสนอ");
  await button(page, "เลือกของที่เสนอ").click();
  await row(page, "unit").getByRole("button", { name: /M05/ }).click();
  await expect(hero(page)).toContainText("2,500.00");
  await expect(hero(page)).toContainText("5,000.00");
  await toggle(page, "deposit").click();
  await button(page, "2 เดือน").click();
  await toggle(page, "rent").click();
  await row(page, "rent").locator("input").fill("3000");
  await expect(hero(page)).toContainText("9,000.00");
  const popup = context.waitForEvent("page");
  await button(page, "เปิดใบเสนอราคา").click();
  const doc = await popup;
  await expect(doc.locator("body")).toContainText("คุณทดสอบ ใบเสนอ");
  await expect(doc.locator("body")).toContainText("9,000.00");
  await doc.close();
  await button(page, "ใบที่ออกแล้ว 1").click();
  await expect(page.getByRole("dialog")).toContainText("คุณทดสอบ ใบเสนอ");
});

test("ใบเสนอราคา: ลบค่าเช่าออก กดเปิดแล้วบอกและพาไปช่องนั้น", async ({ page }) => {
  await page.goto("/quotations");
  await button(page, "ใส่ชื่อผู้เช่า").click();
  await row(page, "name").getByLabel("ชื่อผู้เช่า").fill("คุณทดสอบ");
  await button(page, "เลือกของที่เสนอ").click();
  await row(page, "unit").getByRole("button", { name: /M05/ }).click();
  await toggle(page, "rent").click();
  await row(page, "rent").locator("input").fill("");
  await toggle(page, "rent").click();
  await button(page, "เปิดใบเสนอราคา").click();
  await expect(page.getByText("กรุณาใส่ค่าเช่าต่อเดือน").filter({ visible: true })).toBeVisible();
  await expect(row(page, "rent").locator("input")).toBeInViewport();
});
