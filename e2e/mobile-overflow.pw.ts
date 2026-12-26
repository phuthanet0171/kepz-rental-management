import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, test, type Frame, type Page } from "@playwright/test";

/**
 * ทุกหน้าต้องไม่ล้นจอมือถือ (กว้าง 375 และ 320px)
 * ตรวจ 2 แบบ เพราะ <main> มี overflow-x-clip: ของที่กว้างเกินจะไม่ทำให้หน้าเลื่อนข้าง แต่ถูกตัดหายเงียบๆ
 *   1) ชิ้นที่ยื่นเลยขอบจอ (ไม่นับที่อยู่ในกล่องเลื่อนซ้าย-ขวา overflow-x: auto/scroll)
 *   2) ชิ้นที่ล้นกล่อง overflow: hidden ของตัวเองบางส่วน (เห็นครึ่งเดียว)
 * ไม่นับ: ตัวหนังสือที่ตั้งใจตัดเป็น … · ซ่อนจากจอ (aria-hidden, sr-only) · ชิ้นที่ซ่อนอยู่นอกกล่องทั้งชิ้น (ปุ่มปัดของแถว)
 * ชิ้นที่ตั้งใจให้ยื่น (เช่น แถบเลื่อนอัตโนมัติ) ใส่ data-overflow-ok
 */

const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const BRANCH = id("b0000001", 2);

/** หน้าที่ตรวจ (ข้อมูลโหมดทดลอง) · branch = เลือกสาขาก่อน · all = ภาพรวมทุกสาขา */
const ROUTES: { path: string; scope?: "branch" | "all" | "none" }[] = [
  { path: "/" },
  { path: "/", scope: "all" },
  { path: "/menu" },
  { path: "/account" },
  { path: "/guide" },
  { path: "/contracts" },
  { path: "/contracts", scope: "all" },
  { path: "/contracts?tab=ended" },
  { path: "/contracts/new" },
  { path: `/contracts/${id("c0000001", 18)}` },
  { path: `/contracts/${id("c0000001", 18)}/move-out` },
  { path: "/daily" },
  { path: "/bookings" },
  { path: "/bookings", scope: "all" },
  { path: "/bookings?view=calendar" },
  { path: "/bookings?view=done" },
  { path: "/bookings/new" },
  { path: `/bookings/${id("k0000001", 1)}` },
  { path: `/bookings/${id("k0000001", 6)}` },
  { path: "/units" },
  { path: `/units/${id("u0000001", 1)}` },
  { path: "/units?cat=misc" },
  { path: "/units/add" },
  { path: "/units/add", scope: "all" },
  { path: "/units/add?cat=storage" },
  { path: "/tenants" },
  { path: "/tenants/new" },
  { path: `/tenants/${id("t0000001", 15)}` },
  { path: `/tenants/${id("t0000001", 4)}/info` },
  { path: "/invoices" },
  { path: "/invoices?tab=due", scope: "all" },
  { path: "/invoices?tab=unpaid", scope: "all" },
  { path: "/invoices?tab=all" },
  { path: "/invoices/new" },
  { path: "/invoices/meters" },
  { path: `/invoices/${id("i0000001", 92)}` },
  { path: `/invoices/${id("i0000001", 84)}` },
  { path: "/payments" },
  { path: "/quotations" },
  { path: "/expenses" },
  { path: "/expenses", scope: "all" },
  { path: "/staff" },
  { path: "/users" },
  { path: "/reports" },
  { path: "/branches" },
  { path: "/branches/new" },
  { path: `/branches/${id("b0000001", 1)}` },
  { path: `/branches/${id("b0000001", 1)}/floor-plan` },
  { path: "/settings" },
  ...["business", "places", "payment", "billing", "utilities", "contract", "documents", "alerts"].map((s) => ({ path: `/settings?section=${s}` })),
  { path: "/settings/audit" },
  { path: "/settings/contract-template" },
  { path: "/owner-only" },
  // หน้าสาธารณะ
  { path: "/welcome", scope: "none" },
  // โหมดทดลองพา /login ไปหน้าแรก ต้องใส่ preview จึงเห็นหน้าจริง
  { path: "/login?preview=1", scope: "none" },
  { path: "/enter", scope: "none" },
  { path: "/enter/name", scope: "none" },
  { path: "/signup", scope: "none" },
  { path: "/signup/resend", scope: "none" },
  { path: "/forgot-password", scope: "none" },
  { path: "/reset-password", scope: "none" },
  { path: "/privacy", scope: "none" },
  { path: "/start", scope: "none" },
  { path: "/setup", scope: "none" },
  { path: "/demo/staff", scope: "none" },
  // ลิงก์บิลของผู้เช่า: ลายเซ็นคำนวณจากความลับของโหมดทดลอง ("kepz-demo") ใน src/lib/pay-link.ts
  { path: `/pay/${id("i0000001", 92)}.e6OekFRhfPxSUXNmAovasNST`, scope: "none" },
  // เอกสาร (ย่อกระดาษให้พอดีจอ)
  { path: `/print/receipt/${id("p0000001", 1)}`, scope: "none" },
  { path: `/print/invoice/${id("i0000001", 92)}`, scope: "none" },
  { path: `/print/contract/${id("c0000001", 18)}`, scope: "none" },
  { path: `/print/booking/${id("k0000001", 1)}`, scope: "none" },
  // เช่ารถ: มีสำเนาใบขับขี่แนบท้ายสัญญา · ผู้เช่าที่ยังไม่มีใบขับขี่ (มีแถบเตือน)
  { path: `/print/booking/${id("k0000001", 8)}`, scope: "none" },
  { path: `/bookings/${id("k0000001", 9)}` },
  { path: `/print/booking/${id("k0000001", 6)}/summary`, scope: "none" },
  // ใบเสร็จรายครั้ง: q…1 = รับเงินครั้งแรกของการจองที่ 1
  { path: `/print/booking/${id("k0000001", 1)}/receipt/${id("q0000001", 1)}`, scope: "none" },
  { path: `/print/daily/${id("d0000001", 1)}`, scope: "none" },
  { path: "/print/quotation", scope: "none" },
  { path: "/print/report/receipts", scope: "none" },
];

/** หน้าที่ไม่ตรวจ (ไม่มีข้อมูลในโหมดทดลอง) */
const SKIP = new Set(["/print/move-out/[id]"]);

/** ทุกหน้าใน src/app ต้องอยู่ใน ROUTES หรือ SKIP: เพิ่มหน้าใหม่แล้วลืมเพิ่มที่นี่ = ไม่ผ่าน */
test("มีทุกหน้าในรายการตรวจ", () => {
  const app = join(process.cwd(), "src", "app");
  const pages: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name === "page.tsx") pages.push(dir);
    }
  };
  walk(app);
  const toRoute = (dir: string) =>
    "/" +
    relative(app, dir)
      .split(sep)
      .filter((s) => s && !/^\(.*\)$/.test(s))
      .map((s) => (/^\[.+\]$/.test(s) ? "[id]" : s))
      .join("/");
  const pattern = (path: string) => path.split("?")[0].replace(/[a-z]\d{7}-0000-4000-8000-\d{12}/g, "[id]").replace(/\/print\/report\/[a-z]+/, "/print/report/[id]")
      // ลิงก์บิล: เลขบิล.ลายเซ็น = ช่องเดียว
      .replace(/\/pay\/\[id\]\.[\w-]+$/, "/pay/[id]");
  const covered = new Set(ROUTES.map((r) => pattern(r.path)));
  const missing = pages.map(toRoute).filter((r) => !covered.has(r) && !SKIP.has(r));
  expect(missing, "หน้าใหม่ที่ยังไม่อยู่ใน ROUTES ของ e2e/mobile-overflow.pw.ts").toEqual([]);
});

/** หาชิ้นที่ล้นจอ/ถูกตัด (รันในหน้าเว็บ) */
function findOverflow() {
  const W = document.documentElement.clientWidth;
  const out: string[] = [];
  const label = (el: Element) =>
    `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.toString?.() ?? "").slice(0, 70)} "${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30)}"`;
  const flagged = new Set<Element>();
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (el.closest("[aria-hidden=true],.sr-only,[data-overflow-ok],nextjs-portal,script,style")) continue;
    const own = getComputedStyle(el);
    if (own.visibility === "hidden" || own.textOverflow === "ellipsis") continue;
    // ลูกของชิ้นที่แจ้งไปแล้ว ไม่ต้องแจ้งซ้ำ
    if (el.parentElement && flagged.has(el.parentElement)) {
      flagged.add(el);
      continue;
    }
    let p = el.parentElement;
    let problem: string | null = null;
    // อยู่ในกล่องเลื่อนซ้าย-ขวา หรือกล่องตัดขอบของตัวเอง (ไม่ใช่ main) = ไม่ต้องเทียบกับขอบจอ
    // (กล่องนั้นเองถ้ายื่นเลยจอ จะถูกแจ้งแทน)
    let contained = false;
    while (p && p !== document.body) {
      const s = getComputedStyle(p);
      if (/auto|scroll/.test(s.overflowX)) {
        contained = true;
        break;
      }
      if (s.overflowX !== "visible" || s.overflowY !== "visible") {
        // ตัดเป็น … ที่กล่องแม่ = ตั้งใจ
        if (s.textOverflow === "ellipsis" || Number(s.webkitLineClamp) > 0) {
          contained = true;
          break;
        }
        const pr = p.getBoundingClientRect();
        const fullyOutside = r.left >= pr.right - 1 || r.right <= pr.left + 1 || r.top >= pr.bottom - 1 || r.bottom <= pr.top + 1;
        if (!fullyOutside && (r.right > pr.right + 2 || r.left < pr.left - 2) && r.width < pr.width * 3) {
          problem = `ล้นกล่อง ${Math.round(Math.max(r.right - pr.right, pr.left - r.left))}px`;
        }
        if (p.tagName !== "MAIN") {
          contained = true;
          break;
        }
        if (problem) break;
      }
      p = p.parentElement;
    }
    if (!problem && !contained && (r.right > W + 1 || r.left < -1)) problem = `เลยขอบจอ ${Math.round(Math.max(r.right - W, -r.left))}px`;
    if (problem) {
      flagged.add(el);
      out.push(`${problem}: ${label(el)}`);
    }
  }
  if (document.documentElement.scrollWidth > W + 1) out.unshift(`หน้าเลื่อนข้างได้ (กว้าง ${document.documentElement.scrollWidth}px)`);
  return out.slice(0, 8);
}

async function check(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.waitForTimeout(400);
  return (await page.evaluate(findOverflow)).map((s) => `[${width}px] ${s}`);
}

/**
 * วัดทั้งสองความกว้าง · ผลใช้ได้เมื่อหน้าไม่ได้ย้ายระหว่างวัด
 * บางหน้าพาไปหน้าอื่นหลังโหลดเสร็จ (เช่น /start เมื่อมีสาขาแล้ว → หน้าแรก): ย้ายกลางคัน = วัดใหม่ที่หน้าปลายทาง
 */
async function measure(page: Page) {
  for (let tries = 1; ; tries++) {
    let moved = false;
    const onMove = (f: Frame) => {
      if (f === page.mainFrame()) moved = true;
    };
    page.on("framenavigated", onMove);
    let error: unknown;
    try {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.waitForTimeout(600);
      const problems = [...(await check(page, 375)), ...(await check(page, 320))];
      if (!moved) return problems;
    } catch (e) {
      error = e;
    } finally {
      page.off("framenavigated", onMove);
    }
    // ลองครบแล้วยังวัดไม่ได้ = บัคจริง (เช่น หน้าพาไปมาวนซ้ำ)
    if (tries >= 5) throw error ?? new Error(`หน้า ${page.url()} ย้ายไปมาไม่หยุด`);
    await page.waitForLoadState("load");
  }
}

for (const r of ROUTES) {
  const name = `${r.path}${r.scope === "all" ? " (ทุกสาขา)" : ""}`;
  test(`ไม่ล้นจอ ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    if ((r.scope ?? "branch") === "branch") await page.goto(`/branch/${BRANCH}`);
    if (r.scope === "all") await page.goto("/branch/all");
    const res = await page.goto(r.path, { waitUntil: "load" });
    expect(res?.status() ?? 200, "เปิดหน้าไม่ได้").toBeLessThan(500);
    const problems = await measure(page);
    expect(problems, `หน้า ${page.url()} มีส่วนล้นจอมือถือ`).toEqual([]);
  });
}
