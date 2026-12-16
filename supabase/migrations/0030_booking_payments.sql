-- =====================================================================
-- Kepz — บันทึกการรับ/คืนเงินของการจองทีละครั้ง พร้อมวิธีรับเงิน
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0029 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- เดิมการจองเก็บเงินเป็นยอดรวม (received_amount / extra_received / refund_amount) ไม่รู้ว่ารับวันไหน ด้วยวิธีไหน
-- ตารางนี้เก็บทุกครั้งที่รับหรือคืนเงิน: ตอนจอง ตอนส่งของ รับเพิ่ม เก็บเพิ่มตอนคืนของ และคืนเงิน
--   kind = receive (รับค่าเช่า/มัดจำ) · extra (เก็บเพิ่มตอนคืนของ) · refund (คืนเงินผู้เช่า)
-- ยอดรวมในตาราง bookings ยังใช้เหมือนเดิม (รายงานรายได้ไม่เปลี่ยน) ตารางนี้ใช้แยกวิธีรับเงิน
-- เป็นเอกสารการเงิน: เพิ่มได้ แก้/ลบไม่ได้ · การจองก่อนรันไฟล์นี้ไม่มีรายการ (แสดงเป็น "ไม่ระบุวิธี")
-- =====================================================================

create table if not exists public.booking_payments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  kind        text not null check (kind in ('receive', 'extra', 'refund')),
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null check (method in ('transfer', 'cash', 'credit_card')),
  paid_on     date not null default (now() at time zone 'Asia/Bangkok')::date,
  created_at  timestamptz not null default now()
);
create index if not exists booking_payments_booking_idx on public.booking_payments (booking_id);
create index if not exists booking_payments_paid_on_idx on public.booking_payments (org_id, paid_on);

create or replace function public.booking_payments_guard()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.bookings where id = new.booking_id and org_id = new.org_id) then
    raise exception 'ไม่พบการจองนี้ในกิจการของคุณ';
  end if;
  return new;
end;
$$;
drop trigger if exists booking_payments_guard on public.booking_payments;
create trigger booking_payments_guard before insert or update on public.booking_payments
  for each row execute function public.booking_payments_guard();

drop trigger if exists booking_payments_audit on public.booking_payments;
create trigger booking_payments_audit after insert or update or delete on public.booking_payments
  for each row execute function public.audit_trigger();

alter table public.booking_payments enable row level security;
drop policy if exists booking_payments_select on public.booking_payments;
drop policy if exists booking_payments_insert on public.booking_payments;
drop policy if exists booking_payments_org_only on public.booking_payments;
-- พนักงานรับเงินจากการจองได้ (เหมือนสิทธิ์แก้การจอง) · ไม่มีสิทธิ์แก้/ลบ
create policy booking_payments_select on public.booking_payments for select to authenticated using (public.is_member());
create policy booking_payments_insert on public.booking_payments for insert to authenticated with check (public.is_member());
create policy booking_payments_org_only on public.booking_payments as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.booking_payments from anon, public;
grant select, insert on public.booking_payments to authenticated;
grant all on public.booking_payments to service_role;

notify pgrst, 'reload schema';
