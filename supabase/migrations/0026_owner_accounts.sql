-- =====================================================================
-- Kepz — ปิดการสมัครเอง: บัญชีเจ้าของกิจการสร้างโดยผู้ดูแลระบบเท่านั้น
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0025 แล้ว (รันซ้ำได้)
--
-- 1) สมัครผ่านหน้าเว็บ/API (metadata kepz_signup) จะไม่สร้างกิจการให้อีก
--    ใครสมัครได้ก็เข้าระบบไม่ได้ (ไม่มีบัญชีใน app_users)
--    ปิดการสมัครที่ Supabase ด้วย: Authentication > Sign In / Providers > ปิด "Allow new users to sign up"
-- 2) เพิ่มบัญชีเจ้าของกิจการใหม่ (ผู้ดูแลระบบทำเอง 2 ขั้น)
--    ขั้น 1: Supabase > Authentication > Users > Add user > Create new user
--            ใส่อีเมล + รหัสผ่าน และติ๊ก "Auto Confirm User"
--    ขั้น 2: SQL Editor รัน
--            select public.kepz_add_owner('อีเมลที่สร้าง', 'ชื่อกิจการ', 'ชื่อเจ้าของ');
--    เจ้าของเข้าสู่ระบบครั้งแรกแล้วจะไปหน้าตั้งค่ากิจการเอง
-- 3) บัญชีพนักงาน: เจ้าของกิจการสร้างเองในหน้า "ผู้ใช้งาน" เหมือนเดิม
--
-- กลับมาเปิดสมัครเองภายหลัง: รันส่วน handle_new_auth_user ใน 0019_multi_tenant.sql ซ้ำ
-- แล้วตั้ง SIGNUP_OPEN = true ใน src/lib/features.ts
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) บัญชีใหม่ใน auth.users ไม่สร้างกิจการเองอีก
-- ---------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- ปิดการสมัครเอง: เจ้าของกิจการสร้างด้วย kepz_add_owner, พนักงานเจ้าของสร้างจากในแอป
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2) ผู้ดูแลระบบเพิ่มเจ้าของกิจการ (สร้างกิจการใหม่ให้บัญชีที่มีอยู่ใน auth.users)
--    เรียกได้จาก SQL Editor เท่านั้น (ผู้ใช้ในแอปและคนที่ไม่ได้ล็อกอินเรียกไม่ได้)
-- ---------------------------------------------------------------------
create or replace function public.kepz_add_owner(
  p_email text,
  p_business_name text default null,
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user  uuid;
  v_email text;
  v_org   uuid;
  v_name  text := coalesce(nullif(trim(p_business_name), ''), 'กิจการของฉัน');
begin
  select id, email into v_user, v_email from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    raise exception 'ไม่พบบัญชี % — สร้างที่ Authentication > Users > Add user ก่อน แล้วรันคำสั่งนี้อีกครั้ง', p_email;
  end if;
  if exists (select 1 from public.app_users where user_id = v_user) then
    raise exception 'บัญชี % มีกิจการอยู่แล้ว (สร้างซ้ำไม่ได้)', v_email;
  end if;

  insert into public.orgs (name) values (v_name) returning id into v_org;
  insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
  values (v_user, v_org, 'owner', coalesce(nullif(trim(p_display_name), ''), v_email), v_email, true);
  insert into public.settings (org_id, business_name, lessor_name) values (v_org, v_name, v_name);
  insert into public.doc_watermark (org_id) values (v_org) on conflict do nothing;
  -- ค่าตั้งต้นชั่วคราว: หน้าตั้งค่ากิจการครั้งแรกจะแทนที่ด้วยของที่เจ้าของเลือก
  insert into public.unit_types (org_id, code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
    (v_org, 'S',       'ห้องเล็ก',  'storage', null, 'S', 1600, 1),
    (v_org, 'M',       'ห้องกลาง', 'storage', null, 'M', 2500, 2),
    (v_org, 'L',       'ห้องใหญ่',  'storage', null, 'L', 4000, 3),
    (v_org, 'PARKING', 'ที่จอดรถ',  'parking', null, 'P', 1500, 4);
  update public.unit_types set category = 'parking' where org_id = v_org and kind = 'parking';
  return v_org;
end;
$$;
revoke all on function public.kepz_add_owner(text, text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
