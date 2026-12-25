import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemo } from "@/lib/demo/mode";
import { SIGNUP_OPEN } from "@/lib/features";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// /pay = ลิงก์บิลของผู้เช่า (ไม่มีบัญชี · ตรวจลายเซ็นลิงก์ที่หน้าเอง)
const PUBLIC_PATHS = ["/enter", "/login", "/signup", "/start", "/setup", "/welcome", "/api/version", "/auth/confirm", "/forgot-password", "/privacy", "/pay"];
/** หน้าที่ทำงานได้โดยไม่ต้องมีฐานข้อมูล (ข้อมูลเก็บในเครื่องผู้ใช้ชั่วคราว) เปิดได้แม้ยังไม่ต่อ Supabase */
const PROTOTYPE_PATHS = ["/welcome", "/enter", "/signup", "/start", "/privacy", "/forgot-password"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // ปิดรับสมัครเอง: หน้าสมัครทั้งหมดพาไปหน้าเข้าสู่ระบบ (บัญชีสร้างโดยผู้ดูแลระบบ)
  if (!SIGNUP_OPEN && (pathname === "/enter" || pathname.startsWith("/enter/") || pathname === "/signup" || pathname.startsWith("/signup/"))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (isDemo) {
    // โหมดทดลอง (ไม่มีฐานข้อมูลจริงให้เข้าถึง): เปิดได้ทุกหน้าด้วยข้อมูลสมมติ ไม่ต้องเข้าสู่ระบบ
    // ?preview=1 เปิดหน้าเข้าสู่ระบบ/ลืมรหัสผ่านดูหน้าตาได้ (กดส่งแล้วไม่มีผล)
    if ((pathname === "/login" || pathname === "/setup") && !request.nextUrl.searchParams.has("preview")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!isSupabaseConfigured) {
    // ยังไม่ได้ต่อฐานข้อมูล: หน้าตัวอย่างยังเปิดได้ หน้าที่ต้องใช้ข้อมูลจริงพาไปหน้าแนะนำการตั้งค่า
    if (pathname === "/") return NextResponse.redirect(new URL("/welcome", request.url));
    if (PROTOTYPE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
    if (pathname === "/setup") return NextResponse.next();
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // ต้องเรียก getClaims ทุกครั้งเพื่อต่ออายุ session ก่อน render
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  if (!signedIn && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }
    // ยังไม่ได้เข้าสู่ระบบแล้วเปิดหน้าแรก → หน้าแนะนำ Kepz (ชวนมาใช้งาน)
    if (pathname === "/") return NextResponse.redirect(new URL("/welcome", request.url));
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  if (signedIn && (pathname === "/enter" || pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|pwa-icon/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
