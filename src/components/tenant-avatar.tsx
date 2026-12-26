import clsx from "clsx";
import { Building2 } from "lucide-react";
import { initialOf } from "@/lib/format";
import type { Tenant } from "@/lib/types";

/** สีอ่อนประจำตัวผู้เช่า (คนเดิมได้สีเดิมทุกหน้า) ให้กวาดตาหาคนในรายชื่อได้ไวขึ้น */
const TINTS = ["#fff0a8", "#ffd9cb", "#d3efd9", "#d3e6ff", "#e8dbff", "#ffdbe5"];

function tintOf(id: string) {
  let sum = 0;
  for (const ch of id) sum = (sum * 31 + ch.charCodeAt(0)) % 9973;
  return TINTS[sum % TINTS.length];
}

/** ตัวย่อชื่อผู้เช่า: เล็ก = ในรายชื่อ (สีประจำตัว) · ใหญ่ = หน้าข้อมูลผู้เช่า (เหลืองบนการ์ดดำ) */
export function TenantAvatar({ tenant, large }: { tenant: Pick<Tenant, "id" | "full_name" | "tenant_type">; large?: boolean }) {
  return (
    <span
      className={clsx("grid shrink-0 place-items-center font-semibold", large ? "size-16 rounded-2xl bg-brand text-2xl font-bold text-[#111]" : "size-11 rounded-full")}
      style={large ? undefined : { background: tintOf(tenant.id) }}
    >
      {large && tenant.tenant_type === "company" ? <Building2 className="size-7" /> : initialOf(tenant.full_name)}
    </span>
  );
}
