"use client";

import clsx from "clsx";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, type Nav, type NavItem } from "@/lib/nav";
import { NAV_ICON } from "./nav-icons";


export function SidebarNav({ nav }: { nav: Nav }) {
  return <SidebarNavView pathname={usePathname()} nav={nav} />;
}

/** แสดงเมนูโดยไม่ต้องรู้ path (ใช้เป็น fallback ระหว่างรอ Suspense) */
export function SidebarNavView({ pathname, nav }: { pathname: string; nav: Nav | null }) {
  if (!nav) return null;
  const groups = [
    { key: "work", label: nav.labels.work, items: nav.work },
    { key: "manage", label: nav.labels.manage, items: nav.manage },
  ];
  const active = activeHref(pathname, [...nav.work, ...nav.manage]);
  return (
    <nav className="space-y-4 short:space-y-2">
      {groups.map((g) =>
        g.items.length ? (
          <div key={g.key}>
            <div className="mb-1.5 px-3 text-xs short:mb-0.5 font-semibold tracking-wide text-white/60">{g.label}</div>
            <div className="space-y-0.5 short:space-y-0">
              {g.items.map(({ href, label, icon }) => {
                const Icon = NAV_ICON[icon];
                // สลับสาขา (/branch/...) ต้องโหลดหน้าใหม่ทั้งหน้า: ใช้ <a> แทน Link ที่อาจแสดงหน้าเดิมจากแคช
                const Go = href.startsWith("/branch/") ? "a" : Link;
                return (
                  <Go
                    key={href}
                    href={href}
                    className={clsx(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition short:py-1.5",
                      active === href ? "bg-brand text-ink" : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={2} />
                    {label}
                  </Go>
                );
              })}
            </div>
          </div>
        ) : null,
      )}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  return <BottomNavView pathname={usePathname()} items={items} />;
}

export function BottomNavView({ pathname, items }: { pathname: string; items: NavItem[] | null }) {
  // หน้าจัดผังมีแถบปุ่มของตัวเองด้านล่าง
  if (!items || pathname.includes("/floor-plan")) return null;
  // หน้าที่ไม่อยู่ในแถบล่าง (เช่น ตั้งค่า รายงาน) = อยู่ใต้ "เมนู"
  const active = activeHref(pathname, items) ?? (pathname ? "/menu" : null);
  const six = items.length > 5;
  return (
    <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 bg-ink lg:hidden">
      <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ href, label, icon }) => {
          const Icon = NAV_ICON[icon];
          const on = active === href;
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex min-w-0 flex-col items-center gap-1 pt-2 pb-1.5 font-medium whitespace-nowrap transition active:opacity-70",
                six ? "text-[11px]" : "text-xs",
                on ? "text-brand" : "text-white/60",
              )}
            >
              <span className={clsx("grid h-7 place-items-center rounded-full transition", six ? "w-11" : "w-12", on && "bg-brand text-ink")}>
                <Icon className="size-5" strokeWidth={on ? 2.25 : 1.75} />
              </span>
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
