import { MapPin } from "lucide-react";
import { getBranchScope } from "@/lib/branch-scope";

/**
 * หน้ารายละเอียด (สัญญา บิล การจอง ห้อง ผู้เช่า) ที่เปิดของสาขาอื่น: บอกว่าเป็นของสาขาไหน พร้อมปุ่มสลับไปสาขานั้น
 * สาขาตรงกัน / ดูทุกสาขาอยู่ / มีสาขาเดียว = ไม่แสดงอะไร
 */
export async function OtherBranchNote({ branchId, here }: { branchId: string | null | undefined; here: string }) {
  const scope = await getBranchScope();
  if (!branchId || !scope.id || scope.id === branchId) return null;
  const other = scope.branches.find((b) => b.id === branchId);
  // สาขาที่ปิดไปแล้ว: สลับไปไม่ได้
  if (!other) return null;
  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm">
      <MapPin className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 basis-48">
        รายการนี้เป็นของ<b>{other.name}</b> · ตอนนี้คุณทำงานอยู่ที่{scope.branch?.name}
      </span>
      {/* <a> ไม่ใช่ Link: สลับสาขาต้องโหลดหน้าใหม่ทั้งหน้า */}
      <a href={`/branch/${other.id}?next=${encodeURIComponent(here)}`} className="btn btn-outline min-h-10 max-sm:w-full">
        สลับไป{other.name}
      </a>
    </div>
  );
}
