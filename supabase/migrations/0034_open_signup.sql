-- =====================================================================
-- Kepz — เปิดให้สมัครใช้งานเอง (คู่กับ SIGNUP_OPEN = true ใน src/lib/features.ts)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0033 แล้ว (รันซ้ำได้)
--
-- ทำอะไร: บัญชีที่สมัครจากหน้า /signup (metadata kepz_signup = true) ได้กิจการใหม่ของตัวเอง
--         เป็นเจ้าของ (owner) พร้อมค่าตั้งต้นชุดเดียวกับ kepz_add_owner · หน้าตั้งค่ากิจการ (/start) แทนที่ภายหลัง
--         บัญชีที่ผู้ดูแลระบบสร้างเอง (ไม่มี kepz_signup) ยังใช้ kepz_add_owner เหมือนเดิม
--
-- ตั้งค่าใน Supabase Dashboard ด้วย (ทำครั้งเดียว):
-- 1) Authentication > Sign In / Providers > เปิด "Allow new users to sign up" และ "Confirm email"
-- 2) Authentication > URL Configuration
--    - Site URL = โดเมนจริงของเว็บ (เช่น https://xxx.vercel.app)
--    - Redirect URLs เพิ่ม  https://<โดเมน>/auth/confirm**  (และ http://localhost:3000/auth/confirm** ไว้ทดสอบ)
-- 3) Authentication > Emails > Templates
--    - Confirm signup  : ใส่รหัส {{ .Token }} ในอีเมล (หน้าเว็บให้พิมพ์รหัสได้) และปุ่มลิงก์
--        {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/start
--    - Reset Password  : ใส่รหัส {{ .Token }} และปุ่มลิงก์
--        {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password
--    (ลิงก์แบบ token_hash เปิดคนละเครื่อง/คนละเบราว์เซอร์กับที่ขอได้)
-- 4) Authentication > Emails > SMTP Settings: ตั้ง SMTP ของตัวเอง (เช่น Resend, Brevo)
--    อีเมลในตัวของ Supabase ส่งได้แค่ไม่กี่ฉบับต่อชั่วโมง ไม่พอเมื่อเปิดให้คนทั่วไปสมัคร
-- =====================================================================

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org  uuid;
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'กิจการของฉัน');
  v_who  text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), new.email, 'Owner');
begin
  -- เฉพาะการสมัครจากหน้าเว็บ · บัญชีอื่น (ผู้ดูแลระบบสร้าง) ไม่ทำอะไร
  if coalesce(new.raw_user_meta_data ->> 'kepz_signup', '') <> 'true' then
    return new;
  end if;
  if exists (select 1 from public.app_users where user_id = new.id) then
    return new;
  end if;

  insert into public.orgs (name) values (v_name) returning id into v_org;
  insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
  values (new.id, v_org, 'owner', v_who, new.email, true);
  insert into public.settings (org_id, business_name, lessor_name) values (v_org, v_name, v_name);
  insert into public.doc_watermark (org_id) values (v_org) on conflict do nothing;
  -- ค่าตั้งต้นชั่วคราว (เหมือน kepz_add_owner): หน้าตั้งค่ากิจการครั้งแรกจะแทนที่ด้วยของที่เจ้าของเลือก
  insert into public.unit_types (org_id, code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
    (v_org, 'S',       'ห้องเล็ก',  'storage', null, 'S', 1600, 1),
    (v_org, 'M',       'ห้องกลาง', 'storage', null, 'M', 2500, 2),
    (v_org, 'L',       'ห้องใหญ่',  'storage', null, 'L', 4000, 3),
    (v_org, 'PARKING', 'ที่จอดรถ',  'parking', null, 'P', 1500, 4);
  update public.unit_types set category = 'parking' where org_id = v_org and kind = 'parking';
  return new;
end;
$$;

-- trigger เดิม (0001) ยังผูกกับฟังก์ชันนี้อยู่ · สร้างใหม่เผื่อถูกลบไป
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

notify pgrst, 'reload schema';
