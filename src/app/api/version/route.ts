/**
 * รุ่นของเว็บที่ deploy ล่าสุด (commit ที่ build) ให้หน้าเว็บที่เปิดค้างไว้เทียบกับรุ่นของตัวเอง
 * ไม่มีข้อมูลผู้ใช้หรือกิจการ จึงเปิดได้โดยไม่ต้องเข้าสู่ระบบ
 */
export function GET() {
  return Response.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
