-- =====================================================================
-- Kepz — เลขใบเสร็จเรียงต่อกันของเช่าของรายวัน (การจอง)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0034 แล้ว (รันซ้ำได้)
--
-- ทำอะไร:
--   - การจองมีเลขใบเสร็จ (bookings.receipt_no) ใช้ชุดเดียวกับใบเสร็จค่าเช่ารายเดือนและค่าที่รายวัน
--     (next_doc_no('receipt') เช่น RC2569-0042) เลขทุกใบของกิจการจึงเรียงต่อกันไม่ซ้ำ
--   - ฐานข้อมูลออกเลขให้ครั้งแรกที่ร้านได้รับเงินจากการจองนั้น แล้วไม่เปลี่ยนอีก (ผู้ใช้กำหนดหรือแก้เองไม่ได้)
--   - การจองเก่าที่รับเงินไปแล้วก่อนรันไฟล์นี้ ไม่ได้เลขย้อนหลัง (ใบเสร็จยังแสดงเลขการจองเหมือนเดิม)
--     จะได้เลขเมื่อมีการรับเงิน/รับคืน/ยกเลิกครั้งถัดไป
-- =====================================================================

alter table public.bookings add column if not exists receipt_no text;
create unique index if not exists bookings_org_receipt_no_key on public.bookings (org_id, receipt_no) where receipt_no is not null;

create or replace function public.bookings_receipt_no()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.receipt_no := null;
  elsif old.receipt_no is not null then
    if new.receipt_no is distinct from old.receipt_no then
      raise exception 'แก้เลขใบเสร็จไม่ได้';
    end if;
    return new;
  else
    -- ยังไม่มีเลข: ห้ามใส่เอง ให้ฐานข้อมูลออกให้ด้านล่าง
    new.receipt_no := null;
  end if;

  if coalesce(new.received_amount, 0) + coalesce(new.extra_received, 0) > 0 then
    new.receipt_no := public.next_doc_no('receipt');
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_receipt_no on public.bookings;
create trigger bookings_receipt_no before insert or update on public.bookings
  for each row execute function public.bookings_receipt_no();

-- v_bookings ใช้ k.* ที่ขยายคอลัมน์ไว้ตอนสร้าง: ต้องสร้างใหม่ให้เห็น receipt_no
drop view if exists public.v_bookings;
create view public.v_bookings
with (security_invoker = true)
as
select
  k.*,
  u.code as unit_code,
  u.branch_id,
  b.name as branch_name,
  t.name as unit_type_name,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone,
  -- ยอดที่ต้องรับจากลูกค้าก่อนส่งของ (ค่าเช่า + มัดจำ - ที่รับแล้ว)
  greatest(k.rent_amount + k.deposit_amount - k.received_amount, 0) as due_amount,
  (k.status = 'out' and k.end_at < now()) as is_overdue,
  (k.status = 'reserved' and k.start_at < now()) as is_late_pickup
from public.bookings k
join public.units u on u.id = k.unit_id
join public.branches b on b.id = u.branch_id
join public.unit_types t on t.org_id = u.org_id and t.code = u.unit_type_code
join public.tenants tn on tn.id = k.tenant_id;

notify pgrst, 'reload schema';
