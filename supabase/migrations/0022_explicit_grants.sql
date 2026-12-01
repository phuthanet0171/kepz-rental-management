-- =====================================================================
-- Kepz — ให้สิทธิ์ใช้ตารางกับผู้ใช้ที่เข้าสู่ระบบอย่างชัดเจน
-- วิธีใช้: รันใน Supabase > SQL Editor (รันซ้ำได้ ไม่แก้ข้อมูล)
--
-- ปัญหา: Supabase project ใหม่ไม่ให้สิทธิ์ตารางใน public กับ role "authenticated" อัตโนมัติแล้ว
-- (ไฟล์ก่อนหน้านี้พึ่งสิทธิ์อัตโนมัตินั้น) เว็บจึงอ่านอะไรไม่ได้เลย: "permission denied for table app_users"
--
-- หลักการ
-- - ผู้ใช้ที่เข้าสู่ระบบ: อ่าน/เพิ่ม/แก้/ลบ ได้ทุกตารางและ view แต่กฎ RLS ยังจำกัดให้เห็นเฉพาะกิจการตัวเอง
--   และเฉพาะสิ่งที่ Owner/Staff ทำได้ (ไม่ให้ TRUNCATE ซึ่งข้าม RLS)
-- - คนที่ไม่ได้เข้าสู่ระบบ (anon): ไม่ได้สิทธิ์ตารางใดๆ (สมัคร/เข้าสู่ระบบผ่าน Supabase Auth ไม่ต้องใช้ตาราง)
-- - service_role (ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น เช่น สร้างบัญชีพนักงาน): ใช้ได้ทุกตาราง
-- - ตาราง/ฟังก์ชันที่สร้างในอนาคตได้สิทธิ์แบบเดียวกันอัตโนมัติ
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ตารางที่ anon ห้ามแตะ (ตามไฟล์ 0001) — ย้ำอีกครั้งเผื่อ project ให้สิทธิ์ไว้
revoke all on all tables in schema public from anon;

-- ฟังก์ชันที่แอปเรียก (rpc) และที่กฎ RLS / view ใช้
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'add_units', 'apply_invoice_tax', 'assert_owner', 'billing_cycle_months', 'create_branch', 'create_contract',
        'create_invoice', 'current_org_id', 'deposit_balance', 'end_contract', 'is_member', 'is_owner',
        'next_billing_period', 'next_doc_no', 'purge_branch', 'purge_preview', 'purge_tenant', 'record_deposit',
        'record_payment', 'renew_contract', 'save_floor_plan', 'save_floor_plan_v2', 'set_invoice_tax', 'today_th',
        'update_contract_core', 'void_invoice', 'void_payment'
      )
  loop
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

-- ของที่สร้างในอนาคต (โดย role ที่รันไฟล์นี้ ปกติคือ postgres)
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

notify pgrst, 'reload schema';
