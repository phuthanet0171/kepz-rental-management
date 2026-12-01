"use client";

import { DatabaseZap, KeyRound, LogOut, RefreshCw, ServerCrash, Settings2, TriangleAlert, WifiOff, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { Card } from "@/components/ui";
import { explainError, type ErrorCode } from "@/lib/app-errors";

const ICON: Record<ErrorCode, LucideIcon> = {
  DB_PERMISSION: KeyRound,
  DB_OUTDATED: DatabaseZap,
  NETWORK: WifiOff,
  SESSION: LogOut,
  SERVICE_DOWN: ServerCrash,
  CONFIG: Settings2,
  UNKNOWN: TriangleAlert,
};

/** หน้า error ของเมนูหลัก: บอกว่าเกิดอะไรขึ้น สาเหตุ และต้องทำอะไรต่อ (ประเภทปัญหามาจาก digest ที่เซิร์ฟเวอร์ติดไว้) */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const router = useRouter();
  const e = explainError(error);
  const Icon = ICON[e.code];
  return (
    <Card className="mx-auto max-w-lg">
      <div className="flex flex-col items-center px-6 py-10 text-center">
        <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-bad-soft text-bad">
          <Icon className="size-6" />
        </div>
        <h1 className="text-lg font-semibold">{e.title}</h1>
        <p className="mt-1.5 max-w-sm text-sm text-muted">{e.detail}</p>
        <div className="mt-4 w-full max-w-sm rounded-xl bg-canvas px-4 py-3 text-left text-sm">
          <span className="block text-xs font-semibold text-muted">ทำอย่างไรต่อ</span>
          {e.action}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {e.code === "SESSION" ? (
            <a href="/auth/signout" className="btn btn-primary">
              <LogOut className="size-4" /> ออกจากระบบแล้วเข้าใหม่
            </a>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                startTransition(() => {
                  router.refresh();
                  retry();
                })
              }
            >
              <RefreshCw className="size-4" /> ลองใหม่
            </button>
          )}
        </div>
        {e.ref && <p className="mt-5 font-mono text-[11px] text-muted">รหัสอ้างอิง {e.code} · {e.ref}</p>}
        {e.technical && <p className="mt-5 max-w-sm font-mono text-[11px] break-words text-muted">รายละเอียด: {e.technical}</p>}
      </div>
    </Card>
  );
}
