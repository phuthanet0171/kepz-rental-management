-- 0037 แจ้งโอนจากลิงก์บิล (ผู้เช่าเปิดลิงก์ ดูบิล สแกนพร้อมเพย์ แนบสลิป · เจ้าของ/พนักงานกดยืนยันรับเงิน)
-- รันซ้ำได้ · ต้องรัน 0019 (หลายกิจการ) ก่อน
--
-- ผู้เช่าไม่มีบัญชีเข้าระบบ: หน้าลิงก์บิลอ่าน/บันทึกผ่านเซิร์ฟเวอร์ด้วย secret key (ข้าม RLS)
-- ลิงก์มีลายเซ็นกันเดา (HMAC ของเลขบิล) ตรวจที่เซิร์ฟเวอร์ก่อนทุกครั้ง
-- ตารางนี้จึงไม่มีสิทธิ์ insert ให้ใครเลย (ไม่เปิดให้ anon) · พนักงานในกิจการอ่าน/อัปเดตสถานะได้
-- ไฟล์สลิปเก็บใน bucket slips เดิม ที่ {invoice_id}/notice-... (กฎ slips_org_only เดิมใช้ได้เลย)

create table if not exists public.payment_notices (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  amount      numeric(12, 2) not null check (amount > 0),
  paid_on     date not null,
  slip_path   text not null,
  note        text,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  payment_id  uuid references public.payments (id) on delete set null,
  handled_by  uuid references auth.users (id) on delete set null,
  handled_at  timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists payment_notices_org_status_idx on public.payment_notices (org_id, status);
create index if not exists payment_notices_invoice_idx on public.payment_notices (invoice_id);

alter table public.payment_notices enable row level security;

drop policy if exists payment_notices_select on public.payment_notices;
create policy payment_notices_select on public.payment_notices
  for select to authenticated
  using (org_id = public.current_org_id());

drop policy if exists payment_notices_update on public.payment_notices;
create policy payment_notices_update on public.payment_notices
  for update to authenticated
  using (org_id = public.current_org_id())
  with check (org_id = public.current_org_id());

revoke all on public.payment_notices from anon;
grant select, update on public.payment_notices to authenticated;
