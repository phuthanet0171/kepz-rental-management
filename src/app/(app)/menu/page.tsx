import { ChevronRight, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { NAV_ICON } from "@/components/shell/nav-icons";
import { Card, PageHeader } from "@/components/ui";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { buildNav, type NavItem } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";

export const metadata: Metadata = { title: "เมนู" };

/** เมนูบนมือถือ: เฉพาะที่ไม่อยู่ในแถบล่าง แบ่ง "งานประจำ" กับ "หลังบ้าน" · ชื่อสั้นๆ ไม่มีคำอธิบาย */
export default async function MenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/menu");
  const nav = buildNav(await getNavContext());
  const inBottom = new Set(nav.bottom.flatMap((i) => [i.href, ...(i.also ?? [])]));
  const work = nav.work.filter((i) => !inBottom.has(i.href));

  return (
    <>
      <PageHeader title="เมนู" subtitle={`${user.display_name || user.email} · ${ROLE_LABEL[user.role]}`} />
      <div className="space-y-4">
        {work.length > 0 && <Group title={nav.labels.work} items={work} />}
        {nav.manage.length > 0 && <Group title={nav.labels.manage} items={nav.manage} />}
        <Group
          title="บัญชีและช่วยเหลือ"
          items={[
            { href: "/account", label: "บัญชีของฉัน", icon: "account" },
            { href: "/guide", label: "วิธีใช้งาน", icon: "guide" },
          ]}
        />
        {nav.more.length > 0 && (
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 px-1 text-sm text-muted select-none hover:text-ink">
              เมนูอื่น ({nav.more.length}) <span className="group-open:hidden">▾</span>
              <span className="hidden group-open:inline">▴</span>
            </summary>
            <div className="mt-2">
              <Group items={nav.more} />
            </div>
          </details>
        )}
      </div>
      <form action={signOut} className="mt-6">
        <button className="btn btn-outline w-full text-bad">
          <LogOut className="size-4" /> ออกจากระบบ
        </button>
      </form>
    </>
  );
}

function Group({ title, items }: { title?: string; items: NavItem[] }) {
  return (
    <section>
      {title && <h2 className="mb-1.5 px-1 text-xs font-semibold text-muted">{title}</h2>}
      <Card>
        <ul className="divide-y divide-line">
          {items.map(({ href, label, icon }) => {
            const Icon = NAV_ICON[icon];
            // สลับสาขา (/branch/...) ต้องโหลดหน้าใหม่ทั้งหน้า
            const Go = href.startsWith("/branch/") ? "a" : Link;
            return (
              <li key={href}>
                <Go href={href} className="flex items-center gap-3 px-4 py-3 active:bg-canvas">
                  <span className="grid size-9 place-items-center rounded-xl bg-brand-soft">
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="flex-1 font-medium">{label}</span>
                  <ChevronRight className="size-4 text-muted" />
                </Go>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
