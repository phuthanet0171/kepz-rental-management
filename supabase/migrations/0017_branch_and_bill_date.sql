-- =====================================================================
-- Kepz — สาขาของผู้เช่า + วันวางบิลของสัญญา
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0016 แล้ว (รันครั้งเดียว)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (ช่องสาขา/วันวางบิลยังบันทึกไม่ได้)
--
-- 1) tenants.branch_id: ตอนเพิ่มผู้เช่าเลือกได้ว่าอยู่สาขาไหน
-- 2) contracts.bill_date: วันวางบิลรอบแรก รอบต่อไปเลื่อนตามรอบบิลเท่ากันทุกรอบ
--    ถึงวันวางบิลแล้ว v_billing_due.is_due = true → ห้องขึ้นป้าย ฿ จนกว่าบิลรอบนั้นจะชำระ
--    ไม่ใส่ = ใช้แบบเดิม (เตือนก่อนวันเริ่มรอบตามค่า "แจ้งล่วงหน้า" ในตั้งค่า)
-- =====================================================================

alter table public.tenants
  add column if not exists branch_id uuid references public.branches (id) on delete set null;
create index if not exists tenants_branch_idx on public.tenants (branch_id);

alter table public.contracts
  add column if not exists bill_date date;

-- เพิ่มคอลัมน์ next_bill_date ไว้ท้ายสุด (create or replace view เพิ่มคอลัมน์ได้เฉพาะท้าย)
create or replace view public.v_billing_due
with (security_invoker = true)
as
select
  vc.id as contract_id,
  vc.contract_no,
  vc.unit_code,
  vc.branch_id,
  vc.branch_name,
  vc.tenant_name,
  vc.tenant_phone,
  vc.billing_cycle,
  vc.monthly_rent,
  vc.end_date,
  p.period_start,
  p.period_end,
  p.months,
  p.is_partial,
  case
    -- วันวางบิลของรอบนี้ = วันเริ่มรอบ + (วันวางบิลที่ตั้ง − วันเริ่มสัญญา)
    when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) <= public.today_th()
    else p.period_start <= public.today_th() + (select due_soon_days from public.settings where id = 1)
  end as is_due,
  case when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) end as next_bill_date
from public.v_contracts vc
join public.contracts c on c.id = vc.id
cross join lateral public.next_billing_period(vc.id) p
where vc.status = 'active';
