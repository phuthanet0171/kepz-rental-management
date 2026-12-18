-- =====================================================================
-- Kepz — ใบเสร็จเช่าของรายวัน: 1 ใบต่อการรับเงิน 1 ครั้ง
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0030 และ 0034 แล้ว (รันซ้ำได้)
--
-- ทำอะไร:
--   - การรับเงินแต่ละครั้งของการจอง (booking_payments: kind = receive รับค่าเช่า/มัดจำ, extra เก็บเพิ่มตอนรับคืน)
--     ได้เลขใบเสร็จของตัวเอง (receipt_no) ชุดเดียวกับใบเสร็จค่าเช่ารายเดือนและค่าที่รายวัน (เช่น RC2569-0042)
--   - การคืนเงิน (refund) ไม่มีเลขใบเสร็จ (เป็นเงินออก แสดงในใบสรุปการเช่าแทน)
--   - ฐานข้อมูลออกเลขให้ตอนบันทึกเสมอ ผู้ใช้กำหนดหรือแก้เองไม่ได้ · ใบเสร็จที่ออกแล้วไม่เปลี่ยน
--   - รายการรับเงินที่บันทึกไว้ก่อนรันไฟล์นี้ ได้เลขย้อนหลังให้ เรียงตามวันที่รับเงิน
--     (ใช้ลำดับเลขของปีที่รับเงิน ต่อจากเลขล่าสุดของปีนั้น จึงไม่ซ้ำกับใบเสร็จที่มีอยู่)
--   - การจองที่บันทึกก่อนรัน 0030 ไม่มีรายการรับเงินทีละครั้ง: พิมพ์ได้เฉพาะใบสรุปการเช่า
-- =====================================================================

alter table public.booking_payments add column if not exists receipt_no text;

-- เลขย้อนหลังของรายการเดิม (ทำก่อนสร้างตัวกันแก้เลขด้านล่าง · รันซ้ำ = ไม่มีรายการที่ยังไม่มีเลข)
do $$
declare
  r        record;
  v_prefix text;
  v_year   int;
  v_no     int;
begin
  for r in
    select p.id, p.org_id, p.paid_on
    from public.booking_payments p
    where p.receipt_no is null and p.kind in ('receive', 'extra')
    order by p.org_id, p.paid_on, p.created_at
  loop
    select receipt_prefix into v_prefix from public.settings where org_id = r.org_id;
    v_year := extract(year from r.paid_on)::int + 543;
    insert into public.doc_counters as c (org_id, doc_type, year_be, last_no)
    values (r.org_id, 'receipt', v_year, 1)
    on conflict (org_id, doc_type, year_be) do update set last_no = c.last_no + 1
    returning last_no into v_no;
    update public.booking_payments
       set receipt_no = coalesce(v_prefix, 'RC') || v_year::text || '-' || lpad(v_no::text, greatest(4, length(v_no::text)), '0')
     where id = r.id;
  end loop;
end;
$$;

create unique index if not exists booking_payments_org_receipt_no_key
  on public.booking_payments (org_id, receipt_no) where receipt_no is not null;

create or replace function public.booking_payments_receipt_no()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    -- ออกเลขโดยฐานข้อมูลเสมอ (ค่าที่ส่งมาไม่นับ) · คืนเงินไม่มีใบเสร็จ
    new.receipt_no := case when new.kind in ('receive', 'extra') then public.next_doc_no('receipt') end;
    return new;
  end if;
  if new.receipt_no is distinct from old.receipt_no then
    raise exception 'แก้เลขใบเสร็จไม่ได้';
  end if;
  return new;
end;
$$;

drop trigger if exists booking_payments_receipt_no on public.booking_payments;
create trigger booking_payments_receipt_no before insert or update on public.booking_payments
  for each row execute function public.booking_payments_receipt_no();

notify pgrst, 'reload schema';
