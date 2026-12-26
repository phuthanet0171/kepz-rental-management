import { expect, test, type Page } from "@playwright/test";

/** รายงาน: การ์ดดำบอกกำไร แตะแท่งดูทีละเดือน เรื่องอื่นเป็นแถวแตะเปิด ปีและดาวน์โหลดอยู่ข้างชื่อหน้า */
const BRANCH = "/branch/b0000001-0000-4000-8000-000000000001";
const main = (page: Page) => page.locator("main:visible");
const hero = (page: Page) => page.locator("main .card-dark:visible").first();
const row = (page: Page, name: string) => main(page).locator("button[aria-expanded]").filter({ hasText: new RegExp(`^\\s*${name}`) });
const panel = async (page: Page, name: string) => page.locator(`[id="${await row(page, name).getAttribute("aria-controls")}"]`);
/** แตะจนกางจริง (แตะก่อนหน้าโหลดสคริปต์เสร็จจะยังไม่กาง) */
const openRow = async (page: Page, name: string) => {
  await expect(async () => {
    if ((await row(page, name).getAttribute("aria-expanded")) !== "true") await row(page, name).click();
    await expect(row(page, name)).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect(await panel(page, name)).toBeVisible();
};
const num = (s: string) => (/[−-]\s*[\d,]/.test(s) ? -1 : 1) * Number(s.replace(/[^\d.]/g, ""));
const amounts = (s: string) => (s.match(/−?[\d,]+\.\d{2}/g) ?? []).map(num);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BRANCH);
  await page.goto("/reports");
});

test("กำไร = รายรับ − รายจ่าย ทั้งปีและทีละเดือน และรวมทุกเดือนได้เท่าทั้งปี", async ({ page }) => {
  const [net, income, expense] = amounts(await hero(page).innerText());
  expect(income).toBeGreaterThan(0);
  expect(net).toBeCloseTo(income - expense, 2);

  const bars = hero(page).getByRole("group", { name: "กำไรแต่ละเดือน" }).getByRole("button");
  await expect(bars).toHaveCount(12);
  let sum = 0;
  for (const bar of await bars.all()) {
    if (await bar.isDisabled()) continue;
    await expect(async () => {
      if ((await bar.getAttribute("aria-pressed")) !== "true") await bar.click();
      await expect(bar).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    const [n, i, e] = amounts(await hero(page).innerText());
    expect(n).toBeCloseTo(i - e, 2);
    expect((await bar.getAttribute("aria-label"))!).toContain(n < 0 ? "−" : "");
    sum += n;
  }
  expect(sum).toBeCloseTo(net, 2);
  await hero(page).getByRole("button", { name: "ดูทั้งปี" }).click();
  expect(amounts(await hero(page).innerText())[0]).toBe(net);

  // แถวรายเดือน: บรรทัดรวมตรงกับการ์ด
  await openRow(page, "รายเดือน");
  await expect((await panel(page, "รายเดือน")).getByRole("listitem").last()).toContainText("รวม");
  expect(amounts(await (await panel(page, "รายเดือน")).getByRole("listitem").last().innerText()).sort()).toEqual([net, income, expense].sort());
});

test("ปุ่มปี ดาวน์โหลด และแถวเรื่องต่างๆ อยู่ในจอแรก · ยอดในแถวตรงกับข้างใน", async ({ page }) => {
  await expect(main(page).getByRole("button", { name: "ดาวน์โหลด" })).toBeInViewport();
  await expect(row(page, "ค้างชำระ")).toBeInViewport({ ratio: 1 });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height, "พับไว้ทั้งหน้าไม่เกิน 1.5 จอ").toBeLessThan(844 * 1.5);

  const owed = amounts(await row(page, "ค้างชำระ").innerText()).at(-1)!;
  await openRow(page, "ค้างชำระ");
  const box = await panel(page, "ค้างชำระ");
  expect(amounts((await box.getByRole("list").innerText())).reduce((a, b) => a + b, 0)).toBeCloseTo(owed, 2);
  await box.getByRole("link", { name: "ดูบิลที่ค้าง" }).click();
  await expect(page).toHaveURL(/\/invoices\?tab=unpaid/);
});

test("ดาวน์โหลด: ครบ 8 เอกสาร เปิดได้ทุกไฟล์ และใช้สาขากับปีที่ดูอยู่", async ({ page }) => {
  await main(page).getByRole("button", { name: /^ปี/ }).click();
  await page.locator("dialog[open]").getByRole("link").nth(1).click();
  await expect(page).toHaveURL(/year=\d{4}/);
  const year = new URL(page.url()).searchParams.get("year")!;
  await expect(main(page).getByRole("button", { name: `ปี ${Number(year) + 543}` })).toBeVisible();

  await main(page).getByRole("button", { name: "ดาวน์โหลด" }).click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet.getByRole("listitem")).toHaveCount(8);
  const files = await sheet.getByRole("link", { name: /Excel$/ }).evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  expect(files).toHaveLength(8);
  expect(files.filter((f) => f.includes(`year=${year}`))).toHaveLength(4);
  expect(files.filter((f) => f.includes("branch="))).toHaveLength(7); // ผู้เช่าไม่แยกสาขา
  for (const r of await Promise.all(files.map((f) => page.request.get(f)))) {
    expect(r.status(), r.url()).toBe(200);
    expect(r.headers()["content-type"]).toContain("csv");
  }
});

test("เปลี่ยนสาขาที่แถบบนแล้วยังอยู่หน้ารายงาน · ทุกสาขามีแถวแยกสาขา", async ({ page }) => {
  await expect(row(page, "กำไรแยกสาขา")).toHaveCount(0);
  const one = amounts(await hero(page).innerText());
  await page.locator("header:visible").getByRole("button", { name: /สาขา/ }).first().click();
  await page.getByRole("menuitem", { name: "ภาพรวมทุกสาขา" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/reports$/);
  await expect(row(page, "กำไรแยกสาขา")).toBeVisible();
  const all = amounts(await hero(page).innerText());
  expect(all[1]).toBeGreaterThan(one[1]);
  await openRow(page, "กำไรแยกสาขา");
  const nets = await (await panel(page, "กำไรแยกสาขา")).getByRole("listitem").evaluateAll((l) => l.map((x) => x.querySelector(".shrink-0.font-semibold")!.textContent!));
  expect(nets.map(num).reduce((a, b) => a + b, 0)).toBeCloseTo(all[0], 2);
});

test("เมนูและหัวหน้าชื่อ รายงานประจำปี", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText("รายงานประจำปี");
  await page.goto("/menu");
  await expect(main(page).getByRole("link", { name: "รายงานประจำปี" })).toHaveAttribute("href", "/reports");
});

test("มีคนเช่ารายเดือน: ไม่นับของที่เช่ารายวัน และรวมแต่ละแบบได้เท่ายอดในแถว", async ({ page }) => {
  await openRow(page, "มีคนเช่ารายเดือน");
  const box = await panel(page, "มีคนเช่ารายเดือน");
  await expect(box).toContainText("ห้องเก็บของเล็ก");
  for (const daily of ["ชุดราตรี", "กล้องถ่ายรูป", "แผงขายของ"]) await expect(box).not.toContainText(daily);
  const pairs = (s: string) => [...s.matchAll(/^(\d+) จาก (\d+)$/gm)].map((m) => [Number(m[1]), Number(m[2])]);
  const [[occ, total]] = pairs(await row(page, "มีคนเช่ารายเดือน").innerText());
  const each = pairs(await box.innerText());
  expect([each.reduce((a, p) => a + p[0], 0), each.reduce((a, p) => a + p[1], 0)]).toEqual([occ, total]);
});

test("พิมพ์: ทุกเรื่องกางครบแม้พับอยู่ และไม่มีปุ่ม", async ({ page }) => {
  await page.emulateMedia({ media: "print" });
  for (const name of ["เกิน 90 วัน", "ราคาเต็มทุกที่รวมกัน", "ภาษีขาย (VAT)", "บัตรเครดิต"]) {
    await expect(main(page).getByText(name, { exact: true }).filter({ visible: true }).first(), name).toBeVisible();
  }
  // กางตอนพิมพ์ต้องเห็นทันที ไม่ใช่กำลังค่อยๆ ขึ้น (เคยได้กระดาษเปล่า)
  expect(await main(page).locator(".edit-row-panel").evaluateAll((l) => l.map((x) => getComputedStyle(x).animationName))).toEqual(Array(5).fill("none"));
  // ตารางแยกวิธีรับเงินไม่ล้นกระดาษ A4 (794px)
  await page.setViewportSize({ width: 794, height: 1123 });
  expect(await main(page).locator(".table-wrap").evaluate((t) => t.scrollWidth - t.clientWidth)).toBeLessThanOrEqual(0);
  await expect(main(page).getByText("ดาวน์โหลด")).toBeHidden();
  await expect(main(page).getByRole("link", { name: "PDF" }).first()).toBeHidden();
});
