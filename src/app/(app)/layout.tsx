import { CircleHelp, LogOut } from "lucide-react";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { LogoPlay } from "@/components/shell/logo-play";
import { BellButton } from "@/components/shell/bell";
import { BranchSwitcher } from "@/components/shell/branch-switcher";
import { GlobalSearch } from "@/components/shell/global-search";
import { PullToRefresh } from "@/components/shell/pull-refresh";
import { BottomNav, BottomNavView, SidebarNav, SidebarNavView } from "@/components/shell/nav";
import { SidebarScroll } from "@/components/shell/sidebar-scroll";
import { NavTrail } from "@/components/shell/nav-trail";
import { NavPending } from "@/components/shell/nav-pending";
import { QuickActions, SidebarQuickActions } from "@/components/shell/quick-actions";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { getBranchScope } from "@/lib/branch-scope";
import { buildNav } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { isDemo } from "@/lib/demo/mode";
import { initialOf } from "@/lib/format";
import { getOpenTasks } from "@/lib/tasks";

/**
 * ส่วนประกอบในโครงหน้า (กระดิ่ง ชื่อผู้ใช้ เมนู) อยู่นอก error.tsx ของกลุ่มนี้
 * ถ้าโยน error ทั้งเว็บจะขึ้นหน้า error รวม จึงจับไว้แล้วซ่อนส่วนนั้นแทน (บันทึกลง log ของเซิร์ฟเวอร์)
 */
async function safely<T>(what: string, load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch (e) {
    // สัญญาณภายในของ Next (เช่น รอคำขอจริงตอน prerender, redirect) ต้องส่งต่อ ไม่ใช่ error
    unstable_rethrow(e);
    console.error(`[layout] โหลด${what}ไม่สำเร็จ`, e);
    return undefined;
  }
}

/** ปุ่มบัญชีมุมขวาบนของมือถือ: วงกลมเหลืองอักษรแรกของชื่อ */
async function MobileAccount() {
  const user = await safely("ข้อมูลผู้ใช้", getCurrentUser);
  if (!user) return null;
  const name = user.display_name || user.email;
  return (
    <Link
      href="/account"
      className="flex items-center gap-2 rounded-full py-1 pr-1 pl-3 active:bg-white/10"
      aria-label="บัญชีของฉัน"
    >
      <span className="hidden max-w-[9rem] truncate text-xs text-white/70 min-[440px]:block">{name}</span>
      <span className="grid size-8 place-items-center rounded-full bg-brand text-sm font-bold text-ink">
        {initialOf(name)}
      </span>
    </Link>
  );
}

/** กระดิ่งแจ้งเตือนงานค้าง (ค้างชำระ ถึงวันวางบิล สัญญาใกล้หมด) */
async function NotificationBell() {
  const groups = await safely("งานค้างของกระดิ่ง", () => getOpenTasks());
  if (!groups) return null;
  return <BellButton groups={groups} dark />;
}

/** บัญชีถูกปิดการใช้งาน/ถูกลบสิทธิ์ระหว่างที่ยังล็อกอินค้างอยู่ → ออกจากระบบทันที แทนที่จะเห็นหน้าว่าง */
async function MemberGate() {
  // โหลดไม่สำเร็จ (เครือข่ายสะดุด) ≠ ถูกปิดสิทธิ์: ไม่ออกจากระบบ
  const user = await safely("ข้อมูลผู้ใช้", getCurrentUser);
  if (user === null) redirect("/auth/signout");
  // เจ้าของที่ยังตั้งค่ากิจการไม่เสร็จ (สมัครแล้วออกไปกลางทาง): พาไปทำต่อ
  if (user?.role === "owner" && (await safely("ข้อมูลเมนู", getNavContext))?.setupDone === false) redirect("/start");
  return null;
}

/** ตัวเลือกสาขาด้านบน: เฉพาะกิจการที่มีหลายสาขา */
async function BranchPicker({ compact }: { compact?: boolean }) {
  const [scope, user] = await Promise.all([safely("ข้อมูลสาขา", getBranchScope), safely("ข้อมูลผู้ใช้", getCurrentUser)]);
  if (!scope?.multi) return null;
  return (
    <BranchSwitcher
      compact={compact}
      owner={user?.role === "owner"}
      current={scope.branch ? { id: scope.branch.id, name: scope.branch.name } : null}
      branches={scope.branches.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
}

/** ข้อมูลเมนู (โหลดไม่ได้ = เมนูแบบรายเดือนของพนักงาน ไม่ทำให้ทั้งหน้าล่ม) */
async function ctxOrDefault() {
  return (await safely("ข้อมูลเมนู", getNavContext)) ?? { role: "staff" as const, mode: "month" as const, branchCount: 1, setupDone: true };
}

/** เมนูตามสิ่งที่กิจการปล่อยเช่า */
async function navOrDefault() {
  return buildNav(await ctxOrDefault());
}

async function MobileNav() {
  return <BottomNav items={(await navOrDefault()).bottom} />;
}

async function MobileQuickActions() {
  const ctx = await safely("ข้อมูลเมนู", getNavContext);
  return <QuickActions mode={ctx?.mode ?? "month"} flows={ctx?.flows} />;
}

async function SidebarMenu() {
  const [user, ctx] = await Promise.all([safely("ข้อมูลผู้ใช้", getCurrentUser), ctxOrDefault()]);
  return (
    <>
      <SidebarQuickActions mode={ctx.mode} flows={ctx.flows} />
      <SidebarScroll>
        <SidebarNav nav={buildNav(ctx)} />
      </SidebarScroll>
      <Link
        href="/guide"
        className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium short:mt-1 short:py-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
      >
        <CircleHelp className="size-[18px]" /> วิธีใช้งาน
      </Link>
      {user && (
        <Link href="/account" className="mt-1 block rounded-xl px-3 py-2 transition hover:bg-white/10 short:mt-0 short:flex short:items-baseline short:gap-2 short:py-1.5">
          <div className="truncate text-sm font-medium text-white">{user.display_name || user.email}</div>
          <div className="text-xs text-white/50">{ROLE_LABEL[user.role]}</div>
        </Link>
      )}
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-ink px-3 py-5 short:py-3 lg:flex">
        <div className="mb-6 flex items-start justify-between gap-2 px-3 short:mb-3">
          <Link href="/">
            <LogoPlay className="text-3xl" />
          </Link>
          <Suspense fallback={null}>
            <NotificationBell />
          </Suspense>
        </div>
        <div className="mb-3 short:mb-2">
          <GlobalSearch variant="bar" />
        </div>
        <Suspense fallback={null}>
          <div className="mb-4 empty:hidden short:mb-2">
            <BranchPicker />
          </div>
        </Suspense>
        <Suspense
          fallback={
            <div className="flex-1">
              <SidebarNavView pathname="" nav={null} />
            </div>
          }
        >
          <SidebarMenu />
        </Suspense>
        <form action={signOut} className="border-t border-white/10 pt-3 short:pt-1">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium short:py-1.5 text-white/60 transition hover:bg-white/10 hover:text-white">
            <LogOut className="size-[18px]" />
            ออกจากระบบ
          </button>
        </form>
      </aside>

      <header
        className="no-print sticky top-0 z-30 border-b-[3px] border-brand bg-ink lg:hidden"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/" aria-label="หน้าภาพรวม" className="shrink-0">
              <LogoPlay className="text-2xl" />
            </Link>
            <Suspense fallback={null}>
              <BranchPicker compact />
            </Suspense>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <GlobalSearch />
            <Suspense fallback={null}>
              <NotificationBell />
            </Suspense>
            <Suspense fallback={null}>
              <MobileAccount />
            </Suspense>
          </div>
        </div>
      </header>

      {isDemo && (
        <div role="status" className="no-print bg-brand px-4 py-1.5 text-center text-xs font-semibold text-ink">
          <span className="sm:hidden">โหมดทดลอง · ข้อมูลตัวอย่าง บันทึกไม่ได้</span>
          <span className="max-sm:hidden">โหมดทดลอง · ข้อมูลทั้งหมดเป็นตัวอย่าง ดูได้ทุกหน้า แต่บันทึกหรือแก้ไขไม่ได้</span>
        </div>
      )}
      <main className="pb-nav mx-auto max-w-5xl overflow-x-clip px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">{children}</main>
      <PullToRefresh />
      <Suspense fallback={<BottomNavView pathname="" items={null} />}>
        <MobileNav />
      </Suspense>
      <Suspense fallback={null}>
        <MobileQuickActions />
      </Suspense>
      <Suspense fallback={null}>
        <MemberGate />
      </Suspense>
      <Suspense fallback={null}>
        <NavPending />
      </Suspense>
      <Suspense fallback={null}>
        <NavTrail />
      </Suspense>
    </div>
  );
}
