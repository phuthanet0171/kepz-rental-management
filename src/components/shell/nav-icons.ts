/** ไอคอนของเมนู (ใช้ได้ทั้ง server และ client component) */
import {
  BarChart3,
  Building2,
  CalendarDays,
  CalendarPlus,
  CircleUser,
  FileSignature,
  FileText,
  IdCard,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { IconKey } from "@/lib/nav";

export const NAV_ICON: Record<IconKey, LucideIcon> = {
  home: LayoutDashboard,
  today: CalendarDays,
  book: CalendarPlus,
  units: Package,
  people: Users,
  contract: FileSignature,
  money: Wallet,
  quote: FileText,
  report: BarChart3,
  branch: Building2,
  staff: IdCard,
  users: UserCog,
  settings: Settings,
  account: CircleUser,
  menu: Menu,
};
