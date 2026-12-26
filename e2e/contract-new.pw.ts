import { expect, test, type Page } from "@playwright/test";

/** ทำสัญญาเช่า: เรื่องละบรรทัด ระบบใส่ค่าให้ก่อน แตะเฉพาะที่ต้องแก้ (โหมดทดลอง ดูทุกสาขา) */
const id = (n: number) => `u0000001-0000-4000-8000-${String(n).padStart(12, "0")}`;
const hero = (page: Page) => page.locator("main .card-dark:visible").first();
const row = (page: Page, key: string) => page.locator(`[id="row-${key}"]:visible`);
const toggle = (page: Page, key: string) => row(page, key).locator("button[aria-expanded]").first();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/branch/all");
});

test("มาจากห้องว่าง: เลือกแค่ผู้เช่าก็กดสร้างได้ และค่าทุกช่องยังส่งไปครบทั้งที่พับอยู่", async ({ page }) => {
  await page.goto(`/contracts/new?unit=${id(13)}`);
  await expect(hero(page)).toContainText("5,000.00");
  await expect(button(page, "สร้างสัญญาเช่า")).toHaveCount(0);
  await button(page, "เลือกผู้เช่า").click();
  const first = row(page, "tenant").getByRole("option").first();
  const name = (await first.innerText()).split("\n").find((t) => t.startsWith("คุณ"))!;
  await first.click();
  await expect(toggle(page, "tenant")).toHaveAttribute("aria-expanded", "false");
  await expect(hero(page)).toContainText(name);
  await expect(hero(page)).toBeInViewport();
  await expect(button(page, "สร้างสัญญาเช่า")).toBeVisible();
  const sent = await page.locator("main form:visible").evaluate((f) => Object.fromEntries([...new FormData(f as HTMLFormElement)].map(([k, v]) => [k, String(v)])));
  expect(sent).toMatchObject({ unit_id: id(13), billing_cycle: "monthly", monthly_rent: "2500", deposit_amount: "2500", purpose: "", note: "" });
  for (const key of ["tenant_id", "start_date", "end_date", "first_due", "vat", "wht"]) expect(sent[key], key).toBeTruthy();
});

test("แก้ค่าเช่าแล้วเงินประกันกับยอดบนการ์ดตามทัน พิมพ์เงินประกันเองแล้วไม่ถูกคิดทับ", async ({ page }) => {
  await page.goto(`/contracts/new?unit=${id(13)}`);
  await toggle(page, "rent").click();
  await toggle(page, "deposit").click();
  const rent = row(page, "rent").locator("[name=monthly_rent]");
  const deposit = row(page, "deposit").locator("[name=deposit_amount]");
  await rent.fill("3000");
  await expect(deposit).toHaveValue("3000");
  await button(page, "2 เดือน").click();
  await expect(deposit).toHaveValue("6000");
  await expect(hero(page)).toContainText("9,000.00");
  await deposit.fill("1000");
  await rent.fill("4000");
  await expect(deposit).toHaveValue("1000");
  await expect(hero(page)).toContainText("5,000.00");
  await button(page, "ไม่เก็บ").click();
  await expect(toggle(page, "deposit")).toContainText("ไม่เก็บ");
  await expect(hero(page)).toContainText("4,000.00");
});

test("ยังไม่เลือกของ = รายการของกางให้ แตะแล้วใส่ราคาให้เอง · ช่องที่พับอยู่แล้วไม่ครบ กดสร้างแล้วกางให้เห็น", async ({ page }) => {
  await page.goto("/contracts/new");
  await expect(toggle(page, "unit")).toHaveAttribute("aria-expanded", "true");
  await expect(button(page, "เลือกของที่จะเช่า")).toBeVisible();
  await row(page, "unit").getByRole("button", { name: /M05/ }).click();
  await expect(toggle(page, "unit")).toHaveAttribute("aria-expanded", "false");
  await expect(toggle(page, "rent")).toContainText("2,500.00");
  // ค้นหาแล้วเลือก · เปิดกลับมาคนเดิมยังถูกเลือกอยู่
  await button(page, "เลือกผู้เช่า").click();
  await row(page, "tenant").getByRole("combobox").fill("กิตติ");
  await row(page, "tenant").getByRole("option").first().click();
  await toggle(page, "tenant").click();
  await expect(row(page, "tenant").getByRole("option", { selected: true })).toContainText("กิตติ");
  await toggle(page, "tenant").click();

  await toggle(page, "rent").click();
  const rent = row(page, "rent").locator("[name=monthly_rent]");
  await rent.fill("");
  await toggle(page, "rent").click();
  await expect(rent).toBeHidden();
  await button(page, "สร้างสัญญาเช่า").click();
  await expect(rent).toBeInViewport();
  await expect(rent).toBeFocused();
  await expect(page).toHaveURL(/contracts\/new/);
});

test("ไปเพิ่มผู้เช่าใหม่: ค่าที่แก้ไว้ติดไปในลิงก์กลับ", async ({ page }) => {
  await page.goto(`/contracts/new?unit=${id(13)}`);
  await toggle(page, "deposit").click();
  await row(page, "deposit").locator("[name=deposit_amount]").fill("1234");
  await toggle(page, "tenant").click();
  const href = await row(page, "tenant").getByRole("link", { name: "ผู้เช่าใหม่" }).getAttribute("href");
  const back = new URL(href!, "http://x").searchParams.get("return")!;
  expect(back).toContain("deposit=1234");
  await page.goto(back);
  await expect(toggle(page, "deposit")).toContainText("1,234.00");
});
