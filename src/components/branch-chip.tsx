import { Building2, X } from "lucide-react";
import Link from "next/link";

/** แสดงว่ากำลังดูเฉพาะสาขาเดียว (มาจากหน้าจัดการสาขา) · กด × เพื่อดูทุกสาขา */
export function BranchChip({ id, name, clearHref }: { id: string; name: string; clearHref: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink pr-1 pl-3 text-sm font-medium text-white">
        <Building2 className="size-3.5" />
        {name}
        <Link href={clearHref} className="grid size-7 place-items-center rounded-full hover:bg-white/15" aria-label="ดูทุกสาขา">
          <X className="size-3.5" />
        </Link>
      </span>
      <Link href={`/branches/${id}`} className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline">
        กลับหน้าจัดการสาขา
      </Link>
    </div>
  );
}
