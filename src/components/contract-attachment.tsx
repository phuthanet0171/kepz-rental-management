import type { DocKind } from "@/lib/rental-docs";

/**
 * เอกสารแนบท้ายสัญญา: สำเนาบัตรของผู้เช่า พร้อมข้อความขีดคร่อม "ใช้สำหรับสัญญานี้เท่านั้น" และช่องเซ็นรับรองสำเนา
 * image = รูปที่ฝังมากับหน้าแล้ว (data URL) · null = ไม่มีรูป เว้นกรอบไว้ติดสำเนาเอง
 */
export function ContractAttachment({
  kind,
  label,
  image,
  empty,
  tenantName,
  docNo,
  expires,
}: {
  kind: DocKind;
  label: string;
  image: string | null;
  /** ข้อความในกรอบเมื่อไม่มีรูป */
  empty: string;
  tenantName: string;
  docNo: string;
  expires?: string | null;
}) {
  const stamp = `ใช้สำหรับสัญญาเช่า ${docNo} เท่านั้น`;
  return (
    <section className="mt-8 break-inside-avoid border-t border-line pt-5 text-[15px]">
      <h2 className="rounded-r-md border-l-[5px] border-brand bg-canvas py-1 pl-3 text-[16px] font-bold">เอกสารแนบท้ายสัญญา · สำเนา{label}</h2>
      <div className="mt-4 flex items-stretch gap-8">
        <div className="relative h-[66mm] w-[104mm] shrink-0 overflow-hidden rounded-xl border border-ink/25 bg-white">
          {image ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={`สำเนา${label}ของ ${tenantName}`} className="absolute inset-0 size-full object-contain" />
              <div className="absolute inset-0 grid place-items-center">
                <span className="-rotate-[18deg] border-y-2 border-[#1d4ed8]/70 px-3 py-0.5 text-[13.5px] font-bold whitespace-nowrap text-[#1d4ed8]/80">{stamp}</span>
              </div>
            </>
          ) : (
            <div className="grid size-full place-items-center px-6 text-center text-[13.5px] text-muted">{empty}</div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between text-[14px]">
          <div className="space-y-1">
            <div>
              <span className="text-muted">ผู้เช่า</span> <b>{tenantName}</b>
            </div>
            <div>
              <span className="text-muted">เอกสาร</span> <b>{label}</b>
            </div>
            {kind === "license" && expires && (
              <div>
                <span className="text-muted">หมดอายุ</span> <b>{expires}</b>
              </div>
            )}
          </div>
          <div className="text-center">
            <div className="mx-auto mb-1.5 w-full border-b border-dotted border-ink/60" />
            <div>({tenantName})</div>
            <div className="text-[13px] text-muted">ผู้เช่า · รับรองสำเนาถูกต้อง</div>
          </div>
        </div>
      </div>
    </section>
  );
}
