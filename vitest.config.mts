import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** ให้เทสต์ใช้ "@/…" ได้เหมือนโค้ดในแอป (ตรงกับ paths ใน tsconfig.json) */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
