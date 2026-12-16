import { NextResponse, type NextRequest } from "next/server";
import { BRANCH_COOKIE } from "@/lib/branch-scope";
import { getBranches } from "@/lib/data";

/**
 * สลับสาขา: /branch/<id> = ทำงานในสาขานั้น · /branch/all = ภาพรวมทุกสาขา
 * ?next=/contracts พากลับไปเมนูเดิม (เฉพาะหน้าภายในระบบ) ไม่งั้นไปหน้าแรก
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/branch/[id]">) {
  const { id } = await ctx.params;
  const next = request.nextUrl.searchParams.get("next") ?? "/";
  const to = new URL(next.startsWith("/") && !next.startsWith("//") ? next : "/", request.url);
  const res = NextResponse.redirect(to);

  if (id === "all") {
    res.cookies.delete(BRANCH_COOKIE);
    return res;
  }
  // รับเฉพาะสาขาของกิจการนี้ที่เปิดอยู่ (RLS กรองให้แล้ว) · ไม่ตรง = ไม่เปลี่ยน
  const branches = await getBranches({ activeOnly: true }).catch(() => []);
  if (branches.some((b) => b.id === id)) {
    res.cookies.set(BRANCH_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }
  return res;
}
