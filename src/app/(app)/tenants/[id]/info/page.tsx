import { CalendarClock, Mail, MapPin, MessageCircle, NotebookPen, Phone, UsersRound, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PurgeButton, type PurgePreview } from "@/components/purge-button";
import { TenantAvatar } from "@/components/tenant-avatar";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { CopyButton } from "@/components/ui/copy-button";
import { isOwner } from "@/lib/auth";
import { getBranches, getTypeCategories } from "@/lib/data";
import { thDate, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatPhone, idNumberLabel, showIdNumber } from "@/lib/thai-validate";
import type { Tenant } from "@/lib/types";
import { tenantCards } from "../cards";
import { CardPhoto, IdNumberRow } from "../id-card-panel";
import { EditTenantButton } from "../tenant-actions";

export const metadata: Metadata = { title: "ข้อมูลผู้เช่า" };

/** ผู้เช่า › ข้อมูลผู้เช่า: ข้อมูลส่วนตัว ติดต่อ และบัตร (แยกจากหน้าผู้เช่าที่เหลือแค่สัญญา การจอง บิล · เจ้าของสั่ง 26 ธ.ค. 2569) */
export default async function TenantInfoPage({ params }: PageProps<"/tenants/[id]/info">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data }, { data: contracts }, { data: bookings }, branches, owner, types] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_contracts").select("unit_type_name").eq("tenant_id", id).eq("status", "active"),
    supabase.from("v_bookings").select("unit_type_name").eq("tenant_id", id).in("status", ["reserved", "out"]),
    getBranches(),
    isOwner(),
    getTypeCategories(),
  ]);
  if (!data) notFound();
  const { data: preview } = owner ? await supabase.rpc("purge_preview", { p_kind: "tenant", p_id: id }).single<PurgePreview>() : { data: null };
  const t = data as Tenant;
  const company = t.tenant_type === "company";
  const branchName = branches.length > 1 ? branches.find((b) => b.id === t.branch_id)?.name : undefined;
  const branchOptions = branches.filter((b) => b.is_active || b.id === t.branch_id).map((b) => ({ id: b.id, name: b.name }));
  const renting = [...(contracts ?? []), ...(bookings ?? [])].map((x) => (x as { unit_type_name: string }).unit_type_name);
  const cards = tenantCards(t, types, renting, todayTH());
  const number = t.id_number ? showIdNumber(t.id_number) : null;
  const idLabel = company ? "หนังสือรับรอง" : idNumberLabel(t) === "เลขพาสปอร์ต" ? "พาสปอร์ต" : "บัตรประชาชน";

  return (
    <>
      <PageHeader
        inlineActions
        back={{ href: `/tenants/${t.id}`, label: t.full_name }}
        title="ข้อมูลผู้เช่า"
        actions={<EditTenantButton tenant={t} branches={branchOptions} />}
      />

      <div className="soft-cards grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-4 p-4 sm:p-5">
              <TenantAvatar tenant={t} large />
              <div className="min-w-0">
                <p className="text-lg leading-snug font-bold break-words">{t.full_name}</p>
                <p className="text-sm text-muted">{[company ? "นิติบุคคล" : "บุคคลธรรมดา", branchName].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <div className="border-t border-line px-4 py-3 sm:px-5">
              <IdNumberRow numberLabel={idNumberLabel(t)} number={number} />
            </div>
            {t.note && (
              <ul className="border-t border-line">
                <InfoRow icon={NotebookPen} label="หมายเหตุ">
                  <span className="whitespace-pre-line">{t.note}</span>
                </InfoRow>
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="ข้อมูลติดต่อ" />
            <ul className="divide-y divide-line">
              {t.phone && (
                <InfoRow icon={Phone} label="เบอร์โทร" copy={t.phone}>
                  <a href={`tel:${t.phone}`} className="tap tabular underline-offset-2 hover:underline">
                    {formatPhone(t.phone)}
                  </a>
                </InfoRow>
              )}
              {t.line_id && (
                <InfoRow icon={MessageCircle} label="LINE ID" copy={t.line_id}>
                  {t.line_id}
                </InfoRow>
              )}
              {t.email && (
                <InfoRow icon={Mail} label="อีเมล" copy={t.email}>
                  <a href={`mailto:${t.email}`} className="break-all underline-offset-2 hover:underline">
                    {t.email}
                  </a>
                </InfoRow>
              )}
              {t.address && (
                <InfoRow icon={MapPin} label="ที่อยู่" copy={t.address}>
                  <span className="whitespace-pre-line">{t.address}</span>
                </InfoRow>
              )}
              {(t.emergency_contact_name || t.emergency_contact_phone) && (
                <InfoRow icon={UsersRound} label={company ? "ผู้ติดต่อ" : "ผู้ติดต่อฉุกเฉิน"} copy={t.emergency_contact_phone}>
                  {t.emergency_contact_name}
                  {t.emergency_contact_phone && (
                    <a href={`tel:${t.emergency_contact_phone}`} className="tap mt-0! flex w-fit tabular text-sm font-normal text-muted underline-offset-2 hover:underline">
                      {formatPhone(t.emergency_contact_phone)}
                    </a>
                  )}
                </InfoRow>
              )}
            </ul>
          </Card>
        </div>

        <Card id="cards" className="scroll-mt-20">
          <CardHeader
            title={company ? "เอกสาร" : "บัตร"}
            action={cards.missing.length ? <Badge tone="warn">ยังขาด {cards.missing.join(" และ ")}</Badge> : cards.id === "has" ? <Badge tone="ok">ครบแล้ว</Badge> : undefined}
          />
          <div className="space-y-5 p-4 sm:p-5">
            <CardPhoto tenantId={t.id} kind="id" label={idLabel} name={t.full_name} state={cards.id} owner={owner} />
            {cards.showLicense && (
              <CardPhoto
                tenantId={t.id}
                kind="license"
                label="ใบขับขี่"
                name={t.full_name}
                state={cards.license}
                owner={owner}
                note={t.license_path && t.license_expires_on ? `${cards.licenseExpired ? "หมดอายุแล้ว" : "หมดอายุ"} ${thDate(t.license_expires_on)}` : undefined}
                expired={cards.licenseExpired}
              />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <CalendarClock className="size-3.5" /> เพิ่มเมื่อ {thDate(t.created_at.slice(0, 10))}
        </span>
        {/* ปุ่มลบอยู่ล่างสุดของหน้า (แบบหน้าสาขา) กันกดพลาด */}
        {preview && <PurgeButton kind="tenant" id={t.id} name={t.full_name} preview={preview} />}
      </div>
    </>
  );
}

function InfoRow({ icon: Icon, label, copy, children }: { icon: LucideIcon; label: string; copy?: string | null; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3 pr-2 pl-4 sm:pl-5">
      <Icon className="mt-2 size-4.5 shrink-0 text-muted" strokeWidth={1.8} />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted">{label}</div>
        <div className="font-medium break-words">{children}</div>
      </div>
      {copy && <CopyButton text={copy} label={`คัดลอก${label}`} />}
    </li>
  );
}
