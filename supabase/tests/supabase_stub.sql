-- =====================================================================
-- จำลองส่วนของ Supabase ที่ไฟล์ migration ใช้ (สำหรับทดสอบบน PostgreSQL ในเครื่องเท่านั้น)
-- ห้ามรันใน Supabase จริง
--
-- - role anon / authenticated / service_role
-- - auth.users, auth.uid() (อ่าน user id จาก request.jwt.claim.sub แบบเดียวกับ Supabase)
-- - storage.buckets, storage.objects (เปิด RLS), storage.foldername()
-- - สิทธิ์ตั้งต้นแบบ Supabase project ใหม่: ไม่มีสิทธิ์อัตโนมัติ (ไฟล์ migration ต้องให้สิทธิ์เอง)
-- =====================================================================

do $$
begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
exception when duplicate_object then null;
end;
$$;

create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb default '{}',
  raw_app_meta_data  jsonb default '{}',
  banned_until       timestamptz,
  created_at         timestamptz default now()
);

create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create or replace function auth.role() returns text
language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) $$;

create or replace function auth.jwt() returns jsonb
language sql stable
as $$ select '{}'::jsonb $$;

create table if not exists storage.buckets (
  id                 text primary key,
  name               text,
  public             boolean,
  file_size_limit    bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text,
  name      text,
  owner     uuid
);
alter table storage.objects enable row level security;

create or replace function storage.foldername(name text) returns text[]
language sql immutable
as $$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;

grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to authenticated, service_role;
grant select on storage.objects to anon;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- Supabase project ใหม่: ไม่ให้สิทธิ์ตาราง/ฟังก์ชันใหม่ใน public กับ anon และ authenticated อัตโนมัติ
-- (จำลองแบบเข้มที่สุด: ฟังก์ชันใหม่ก็ไม่ให้ PUBLIC เรียกได้) ไฟล์ migration ต้องให้สิทธิ์เองให้ครบ
alter default privileges in schema public revoke execute on functions from public;
-- และให้สิทธิ์ตารางแบบ ALL (รวม TRUNCATE) เหมือนค่าตั้งต้นของ Supabase บางรุ่น: ไฟล์ migration ต้องถอนเอง
alter default privileges in schema public grant all on tables to anon, authenticated;
