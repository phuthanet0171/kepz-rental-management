-- =====================================================================
-- Kepz — ข้อมูลพนักงานเก็บในฐานข้อมูล แยกตามกิจการ (เดิมเก็บในเบราว์เซอร์ของเครื่องที่กรอก)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0023 แล้ว (รันซ้ำได้)
--
-- - 1 แถว = พนักงาน 1 คน (ประวัติ เงินเดือน OT เบิกล่วงหน้า ขาดลาสาย ประเมิน รูป) เก็บเป็น jsonb
-- - มีข้อมูลส่วนบุคคล (รูปบัตรประชาชน ที่อยู่ เงินเดือน): เห็น/แก้ได้เฉพาะ Owner ของกิจการนั้น
-- =====================================================================

create table if not exists public.staff_members (
  org_id     uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 3000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, id)
);
create index if not exists staff_members_org_idx on public.staff_members (org_id);

drop trigger if exists staff_members_updated_at on public.staff_members;
create trigger staff_members_updated_at before update on public.staff_members
  for each row execute function public.set_updated_at();

drop trigger if exists staff_members_audit on public.staff_members;
create trigger staff_members_audit after insert or update or delete on public.staff_members
  for each row execute function public.audit_trigger();

alter table public.staff_members enable row level security;

drop policy if exists staff_members_owner on public.staff_members;
drop policy if exists staff_members_org_only on public.staff_members;
create policy staff_members_owner on public.staff_members for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy staff_members_org_only on public.staff_members as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

revoke all on public.staff_members from anon, public;
grant select, insert, update, delete on public.staff_members to authenticated;
grant all on public.staff_members to service_role;

notify pgrst, 'reload schema';
