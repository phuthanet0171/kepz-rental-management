-- =====================================================================
-- Kepz — สมัครและเข้าใช้งานด้วย Google
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0043 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้: สมัครด้วยอีเมลได้ตามเดิม · คนใหม่ที่เข้าด้วย Google จะบันทึกชื่อไม่ผ่าน (มีข้อความบอก)
--
-- ทำอะไร:
-- 1) ย้ายคำสั่ง "สร้างกิจการใหม่" ของ 0034 มาไว้ในฟังก์ชันเดียว (kepz_new_org) ใช้ร่วมกันทั้งสมัครด้วยอีเมลและ Google
--    ผู้ใช้เรียกเองไม่ได้ · ค่าตั้งต้นเหมือนเดิมทุกอย่าง
-- 2) kepz_google_signup: คนที่เข้าด้วย Google ครั้งแรก กรอกชื่อแล้วได้กิจการของตัวเอง
--    - สร้างให้เฉพาะบัญชีของคนที่ล็อกอินอยู่ (auth.uid()) และบัญชีนั้นต้องผูก Google จริง (ดูจากค่าที่ผู้ใช้แก้เองไม่ได้)
--    - บัญชีที่มีกิจการแล้ว หรือถูกปิดการใช้งาน สร้างซ้ำไม่ได้
--
-- ต้องตั้งค่า Google Cloud และ Supabase ด้วย ดูขั้นตอนใน docs/ตั้งค่าเข้าด้วย-Google.md
-- =====================================================================

-- 1) สร้างกิจการใหม่พร้อมค่าตั้งต้น (ใช้ภายในเท่านั้น)
create or replace function public.kepz_new_org(p_user uuid, p_email text, p_who text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  insert into public.orgs (name) values (p_name) returning id into v_org;
  insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
  values (p_user, v_org, 'owner', p_who, p_email, true);
  insert into public.settings (org_id, business_name, lessor_name) values (v_org, p_name, p_name);
  insert into public.doc_watermark (org_id) values (v_org) on conflict do nothing;
  -- ค่าตั้งต้นชั่วคราว (เหมือน kepz_add_owner): หน้าตั้งค่ากิจการครั้งแรกจะแทนที่ด้วยของที่เจ้าของเลือก
  insert into public.unit_types (org_id, code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
    (v_org, 'S',       'ห้องเล็ก',  'storage', null, 'S', 1600, 1),
    (v_org, 'M',       'ห้องกลาง', 'storage', null, 'M', 2500, 2),
    (v_org, 'L',       'ห้องใหญ่',  'storage', null, 'L', 4000, 3),
    (v_org, 'PARKING', 'ที่จอดรถ',  'parking', null, 'P', 1500, 4);
  update public.unit_types set category = 'parking' where org_id = v_org and kind = 'parking';
  return v_org;
end;
$$;

revoke all on function public.kepz_new_org(uuid, text, text, text) from public, anon, authenticated;

-- สมัครด้วยอีเมล (trigger เดิมจาก 0034 ทำงานเหมือนเดิม)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- เฉพาะการสมัครจากหน้าเว็บ · บัญชีอื่น (ผู้ดูแลระบบสร้าง หรือ Google ที่ยังไม่กรอกชื่อ) ไม่ทำอะไร
  if coalesce(new.raw_user_meta_data ->> 'kepz_signup', '') <> 'true' then
    return new;
  end if;
  if exists (select 1 from public.app_users where user_id = new.id) then
    return new;
  end if;
  perform public.kepz_new_org(
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), new.email, 'Owner'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'กิจการของฉัน')
  );
  return new;
end;
$$;

-- 2) เข้าด้วย Google ครั้งแรก
create or replace function public.kepz_google_signup(p_display_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user  uuid := auth.uid();
  v_who   text := nullif(trim(p_display_name), '');
  v_email text;
  v_apps  jsonb;
begin
  if v_user is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่';
  end if;
  if v_who is null or length(v_who) > 60 then
    raise exception 'ชื่อต้องมี 1-60 ตัวอักษร';
  end if;
  select email, raw_app_meta_data into v_email, v_apps from auth.users where id = v_user;
  -- raw_app_meta_data แก้ได้เฉพาะระบบ Auth (ต่างจาก raw_user_meta_data ที่ผู้ใช้แก้เองได้)
  if v_email is null or not coalesce(v_apps -> 'providers' ? 'google', false) then
    raise exception 'บัญชีนี้ไม่ได้เข้าด้วย Google';
  end if;
  if exists (select 1 from public.app_users where user_id = v_user) then
    raise exception 'KEPZ_HAS_ACCOUNT';
  end if;
  perform public.kepz_new_org(v_user, v_email, v_who, 'กิจการของฉัน');
end;
$$;

revoke all on function public.kepz_google_signup(text) from public, anon;
grant execute on function public.kepz_google_signup(text) to authenticated;

notify pgrst, 'reload schema';
