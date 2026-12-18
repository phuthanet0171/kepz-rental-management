import { defineConfig } from "@playwright/test";

/**
 * ตรวจหน้าจอมือถือ (ล้นจอ / ถูกตัด) ด้วยข้อมูลโหมดทดลอง
 * รัน: npm run check:mobile · รันเองอัตโนมัติก่อน git push (.githooks/pre-push)
 *
 * ใช้เซิร์ฟเวอร์โหมดทดลองพอร์ต 3001 ที่เปิดอยู่ (preview "kepz-demo") ถ้าไม่มีจะเปิดให้เอง
 * เบราว์เซอร์: Microsoft Edge ในเครื่อง (ไม่ต้องดาวน์โหลด) · เครื่องไม่มี Edge: ตั้ง PW_CHANNEL=chrome
 * หรือ PW_CHANNEL=chromium แล้วรัน npx playwright install chromium ครั้งแรก
 */
const PORT = 3001;
const channel = process.env.PW_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  timeout: 90_000,
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...(channel === "chromium" ? {} : { channel }),
    // เหมือนมือถือจริง: แถบเลื่อนซ้อนบนเนื้อหา (ไม่กินความกว้าง 15px แบบคอมพิวเตอร์) และแตะได้
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { NEXT_PUBLIC_KEPZ_DEMO: "1" },
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
