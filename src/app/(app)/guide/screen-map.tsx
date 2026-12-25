import type { CSSProperties, ReactNode } from "react";
import { Bell, Plus, Search } from "lucide-react";
import { ArtIcon } from "@/components/art-icon";
import type { Nav, NavItem } from "@/lib/nav";
import { Key } from "./text";

const Pin = ({ n, className }: { n: number; className: string }) => (
  <span className={`guide-pin ${className}`} style={{ "--k": n - 1 } as CSSProperties}>
    {n}
  </span>
);

const Bar = ({ w, h = "h-2.5" }: { w: string; h?: string }) => <span className={`block rounded-full bg-ink/10 ${w} ${h}`} />;

/** ภาพย่อหน้าจอพร้อมหมุดเลข + คำอธิบาย · เมนูในภาพเป็นเมนูจริงของกิจการนี้ */
export function ScreenMap({ nav, multi }: { nav: Nav; multi: boolean }) {
  // ไม่มีหลายสาขา = ไม่มีปุ่มสาขา เลขถัดไปเลื่อนขึ้นมา
  const o = multi ? 1 : 0;
  const branch: Item[] = multi ? [{ name: "ชื่อสาขา", text: "กดเพื่อเลือกสาขาที่จะทำงาน เลือกแล้วทุกเมนูแสดงเฉพาะของสาขานั้น" }] : [];
  const search = "หาผู้เช่า เบอร์โทร เลขห้อง หรือเลขบิล";
  const bell = "งานที่ต้องทำวันนี้ เช่น บิลเกินกำหนด ตัวเลขแดงคือจำนวนงาน";
  const create = "เริ่มงานใหม่ได้จากปุ่มนี้ปุ่มเดียว";

  return (
    <>
      <div className="on-phone">
        <div className="grid items-center gap-5 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-8">
          <div aria-hidden className="relative mx-auto w-60 overflow-hidden rounded-[2rem] border-[6px] border-ink bg-canvas select-none">
            <div className="flex h-12 items-center gap-2 bg-ink pr-3 pl-3 text-white">
              <span className="text-[15px] font-bold">kepz</span>
              {multi && <span className="h-6 w-14 rounded-full bg-white/15" />}
              <span className="flex-1" />
              <Search className="size-4" />
              <Bell className="ml-2.5 size-4" />
              <span className="ml-1.5 size-5 rounded-full bg-brand" />
            </div>
            {multi && <Pin n={1} className="top-9 left-[74px]" />}
            <Pin n={1 + o} className="top-9 left-[137px]" />
            <Pin n={2 + o} className="top-9 left-[169px]" />
            <div className="space-y-2.5 px-3.5 pt-8 pb-3.5">
              <Bar w="w-24" h="h-3" />
              <span className="block h-14 rounded-xl bg-brand" />
              <span className="grid grid-cols-2 gap-2">
                <span className="h-12 rounded-xl bg-white" />
                <span className="h-12 rounded-xl bg-white" />
              </span>
              <span className="block h-20 rounded-xl bg-white" />
            </div>
            <span className="absolute right-3 bottom-[68px] grid size-10 place-items-center rounded-full bg-brand shadow-lg">
              <Plus className="size-5" strokeWidth={2.5} />
            </span>
            <Pin n={3 + o} className="right-10 bottom-[94px]" />
            <div className="relative grid h-14 items-center bg-ink px-1" style={{ gridTemplateColumns: `repeat(${nav.bottom.length}, minmax(0, 1fr))` }}>
              {nav.bottom.map((it, i) => (
                <span key={it.href} className={`mx-auto grid size-8 place-items-center rounded-[10px] ${i ? "bg-white/12" : "bg-brand"}`}>
                  <ArtIcon name={it.icon} plain className="size-5" />
                </span>
              ))}
              <Pin n={4 + o} className="-top-3 left-1/2 -translate-x-1/2" />
              <Pin n={5 + o} className="-top-3 right-1.5" />
            </div>
          </div>
          <Legend
            items={[
              ...branch,
              { name: "ค้นหา", text: search },
              { name: "กระดิ่ง", text: bell },
              { name: "ปุ่ม +", text: create },
              { name: "แถบล่าง", text: names(nav.bottom.slice(0, -1)) },
              { name: "เมนู", text: "ทุกอย่างที่ไม่อยู่ในแถบล่าง รวมถึงบัญชีของฉันและออกจากระบบ" },
            ]}
          />
        </div>
      </div>

      <div className="on-pc">
        <div className="grid items-center gap-5 xl:grid-cols-[24rem_minmax(0,1fr)] xl:gap-8">
          <div aria-hidden className="relative mx-auto flex h-64 w-full max-w-[24rem] overflow-hidden rounded-2xl border-[6px] border-ink bg-canvas select-none">
            <div className="flex w-32 shrink-0 flex-col gap-2 bg-ink p-2.5 text-white">
              <span className="flex items-center justify-between pb-1 text-[15px] font-bold">
                kepz <Bell className="size-4" />
              </span>
              <span className="flex h-6 items-center rounded-lg bg-white/12 px-2">
                <Search className="size-3" />
              </span>
              {multi && <span className="h-6 rounded-lg border border-white/25" />}
              <span className="grid h-7 place-items-center rounded-lg bg-brand text-ink">
                <Plus className="size-4" strokeWidth={2.5} />
              </span>
              <span className="flex flex-col gap-1">
                {(nav.work.length ? nav.work : nav.manage).slice(0, multi ? 3 : 4).map((it) => (
                  <span key={it.href} className="flex items-center gap-1.5 text-[11px] text-white/80">
                    <ArtIcon name={it.icon} plain className="size-4 shrink-0" />
                    <span className="truncate">{it.label}</span>
                  </span>
                ))}
              </span>
            </div>
            <div className="flex-1 space-y-3 p-5">
              <Bar w="w-28" h="h-3" />
              <span className="grid grid-cols-3 gap-2">
                <span className="h-14 rounded-xl bg-brand" />
                <span className="h-14 rounded-xl bg-white" />
                <span className="h-14 rounded-xl bg-white" />
              </span>
              <span className="block h-24 rounded-xl bg-white" />
            </div>
            <Pin n={1} className="top-1.5 left-[120px]" />
            <Pin n={2} className="top-10 left-[120px]" />
            {multi && <Pin n={3} className="top-[73px] left-[120px]" />}
            <Pin n={3 + o} className={`${multi ? "top-[107px]" : "top-[75px]"} left-[120px]`} />
            <Pin n={4 + o} className={`${multi ? "top-[152px]" : "top-[122px]"} left-[120px]`} />
          </div>
          <Legend
            items={[
              { name: "กระดิ่ง", text: bell },
              {
                name: "ค้นหา",
                text: (
                  <>
                    {search} หรือกด <Key>Ctrl</Key> พร้อม <Key>K</Key> บนคีย์บอร์ด
                  </>
                ),
              },
              ...branch,
              { name: "ทำรายการใหม่", text: create },
              { name: "เมนูซ้าย", text: `${names(nav.work.length ? nav.work : nav.manage)} · วิธีใช้งาน บัญชี และออกจากระบบอยู่ล่างสุด` },
            ]}
          />
        </div>
      </div>
    </>
  );
}

const names = (items: NavItem[]) => items.map((i) => i.label).join(" · ");

type Item = { name: string; text: ReactNode };

function Legend({ items }: { items: Item[] }) {
  return (
    <ol className="space-y-3">
      {items.map((it, i) => (
        <li key={it.name} className="flex gap-3">
          <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-bold text-white">{i + 1}</span>
          <p className="min-w-0 text-[15px] leading-snug">
            <b className="font-semibold">{it.name}</b>
            <span className="block text-sm text-muted">{it.text}</span>
          </p>
        </li>
      ))}
    </ol>
  );
}
