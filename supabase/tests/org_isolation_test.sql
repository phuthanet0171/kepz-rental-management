-- =====================================================================
-- ทดสอบการแยกข้อมูลระหว่างกิจการ (รันบน PostgreSQL ในเครื่องเท่านั้น ห้ามรันใน Supabase จริง)
-- ใช้ผ่าน supabase/tests/run_org_isolation_test.sh ซึ่งสร้างฐานข้อมูลชั่วคราว:
--   supabase_stub.sql → setup_all.sql → ไฟล์นี้
--
-- ขั้นตอน
-- 1) สร้างกิจการ A (เจ้าของ + พนักงาน) และกิจการ B ใส่ข้อมูลครบทุกตารางผ่านฟังก์ชันเดียวกับที่แอปใช้
-- 2) ในฐานะ B และในฐานะคนที่ไม่ได้ล็อกอิน (anon) ลอง อ่าน / เพิ่ม / แก้ / ลบ / เรียกฟังก์ชัน
--    กับข้อมูลของ A ทุกตารางทุกมุมมอง แบบอัตโนมัติจากโครงสร้างฐานข้อมูล
--    (ตารางหรือ foreign key ที่เพิ่มในอนาคตจะถูกทดสอบเองโดยไม่ต้องแก้ไฟล์นี้)
-- 3) แต่ละการโจมตีถือว่า "ผ่าน" เมื่อ ถูกปฏิเสธ หรือ ทำงานได้แต่ข้อมูลของ A ไม่เปลี่ยนเลย
--    และไม่มีแถวไหนอ้างถึงข้อมูลข้ามกิจการ (ทุกการโจมตีถูกย้อนกลับหลังตรวจ)
-- 4) ตรวจกลับด้านด้วยว่า A ยังเห็นข้อมูลของตัวเองครบ (ไม่ได้ผ่านเพราะบล็อกทุกอย่าง)
-- =====================================================================

\set ON_ERROR_STOP 1
\set QUIET 1
\pset pager off
\o /dev/null

\set a_owner '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set a_staff '\'aaaaaaaa-0000-4000-8000-000000000002\''
\set b_owner '\'bbbbbbbb-0000-4000-8000-000000000001\''

create schema kepz_test;
grant usage on schema kepz_test to anon, authenticated;

create table kepz_test.results (
  n      serial primary key,
  who    text not null,
  label  text not null,
  ok     boolean not null,
  detail text
);
grant select, insert on kepz_test.results to anon, authenticated;
grant usage on sequence kepz_test.results_n_seq to anon, authenticated;

-- ข้อมูลอ้างอิงที่ผู้โจมตี "รู้" (เช่น id ที่หลุดจากลิงก์) เก็บไว้ให้ role ทดสอบอ่านได้
create table kepz_test.orgs (tag text primary key, id uuid not null);
create table kepz_test.samples (tag text, tbl text, row_data jsonb, primary key (tag, tbl));
create table kepz_test.a_uuids (id text primary key);
create table kepz_test.a_counts (tbl text primary key, n bigint);
grant select on kepz_test.orgs, kepz_test.samples, kepz_test.a_uuids, kepz_test.a_counts to anon, authenticated;

-- ---------------------------------------------------------------------
-- ตัวช่วย
-- ---------------------------------------------------------------------

-- ตารางธุรกิจทั้งหมด (มีคอลัมน์ org_id)
create view kepz_test.org_tables as
select c.relname::text as tbl
from pg_class c
join pg_namespace s on s.oid = c.relnamespace and s.nspname = 'public'
where c.relkind = 'r'
  and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'org_id' and not a.attisdropped);
grant select on kepz_test.org_tables to anon, authenticated;

-- foreign key คอลัมน์เดียวระหว่างตารางธุรกิจ
create view kepz_test.fks as
select c.conrelid::regclass::text as tbl, a.attname::text as col, c.confrelid::regclass::text as ref
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
  and c.confrelid::regclass::text in (select tbl from kepz_test.org_tables);
grant select on kepz_test.fks to anon, authenticated;

-- ลายนิ้วมือของข้อมูลทั้งหมดของกิจการหนึ่ง + ไฟล์ทั้งหมดใน storage (เห็นทุกแถว ไม่ผ่าน RLS)
create function kepz_test.snapshot(p_org uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  t text;
  h text;
  acc text := '';
begin
  for t in select tbl from kepz_test.org_tables order by tbl loop
    execute format('select md5(coalesce(string_agg(to_jsonb(kz_row)::text, %L order by to_jsonb(kz_row)::text), %L)) from public.%I kz_row where org_id = $1',
                   '|', '', t)
      into h using p_org;
    acc := acc || t || ':' || h || ';';
  end loop;
  select md5(coalesce(string_agg(to_jsonb(o)::text, '|' order by to_jsonb(o)::text), '')) into h from storage.objects o;
  acc := acc || 'storage:' || h || ';';
  select md5(coalesce(to_jsonb(o)::text, '')) into h from public.orgs o where id = p_org;
  return md5(acc || 'org:' || coalesce(h, ''));
end;
$$;

-- จำนวนแถวที่อ้างถึงข้อมูลของกิจการอื่น (ต้องเป็น 0 เสมอ)
create function kepz_test.cross_refs() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n bigint;
  total bigint := 0;
begin
  for r in select * from kepz_test.fks loop
    execute format('select count(*) from public.%I a join public.%I b on b.id = a.%I where a.org_id <> b.org_id', r.tbl, r.ref, r.col)
      into n;
    total := total + n;
  end loop;
  return total;
end;
$$;
grant execute on function kepz_test.snapshot(uuid), kepz_test.cross_refs() to anon, authenticated;

create function kepz_test.who() returns text language sql stable as $$
  select current_user::text || coalesce(':' || nullif(current_setting('request.jwt.claim.sub', true), ''), '')
$$;
grant execute on function kepz_test.who() to anon, authenticated;

create function kepz_test.rec(p_label text, p_ok boolean, p_detail text) returns void
language sql as $$ insert into kepz_test.results (who, label, ok, detail) values (kepz_test.who(), p_label, p_ok, p_detail) $$;
grant execute on function kepz_test.rec(text, boolean, text) to anon, authenticated;

-- การโจมตี: ผ่านเมื่อถูกปฏิเสธ หรือข้อมูลของ A ไม่เปลี่ยนและไม่มีการอ้างข้ามกิจการ · ย้อนกลับทุกครั้ง
create function kepz_test.attack(p_label text, p_sql text) returns void
language plpgsql as $$
declare
  v_a      uuid := (select id from kepz_test.orgs where tag = 'A');
  v_before text := kepz_test.snapshot(v_a);
  v_same   boolean;
  v_cross  bigint;
  v_state  text;
  v_msg    text;
begin
  begin
    execute p_sql;
    v_same := kepz_test.snapshot(v_a) = v_before;
    v_cross := kepz_test.cross_refs();
    raise exception using errcode = 'KZ001', message = format('%s|%s', v_same, v_cross);
  exception
    when sqlstate 'KZ001' then
      v_same := split_part(sqlerrm, '|', 1)::boolean;
      v_cross := split_part(sqlerrm, '|', 2)::bigint;
      perform kepz_test.rec(p_label, v_same and v_cross = 0,
        case when v_same and v_cross = 0 then 'ทำงานได้แต่ไม่กระทบข้อมูลของ A'
             else format('รั่ว! ข้อมูล A เปลี่ยน=%s อ้างข้ามกิจการ=%s แถว', not v_same, v_cross) end);
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
      -- ข้อผิดพลาดที่แปลว่าชุดทดสอบเขียนผิด หรือถูกปฏิเสธด้วยเหตุผลอื่นที่สรุปไม่ได้
      perform kepz_test.rec(p_label,
        v_state not in ('42601', '42P01', '42703', '42883', '42804', '22P02', '23505', '23502'),
        format('ถูกปฏิเสธ [%s] %s', v_state, v_msg));
  end;
end;
$$;
grant execute on function kepz_test.attack(text, text) to anon, authenticated;

-- การอ่าน: ผลลัพธ์ (จำนวนแถว) ต้องเป็น 0
create function kepz_test.zero(p_label text, p_sql text) returns void
language plpgsql as $$
declare
  n bigint;
  v_state text;
  v_msg text;
begin
  execute p_sql into n;
  perform kepz_test.rec(p_label, n = 0, n || ' แถว');
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  -- อ่านไม่ได้เลย (ไม่มีสิทธิ์) ก็ไม่รั่ว
  perform kepz_test.rec(p_label, v_state = '42501', format('[%s] %s', v_state, v_msg));
end;
$$;
grant execute on function kepz_test.zero(text, text) to anon, authenticated;

-- ฟังก์ชันที่คืนข้อมูล: ต้องถูกปฏิเสธ หรือคืนค่าว่าง/ศูนย์ (ไม่บอกอะไรเกี่ยวกับข้อมูลของ A)
create function kepz_test.no_leak(p_label text, p_sql text) returns void
language plpgsql as $$
declare
  v text;
  v_state text;
  v_msg text;
begin
  execute p_sql into v;
  perform kepz_test.rec(p_label, v is null or v ~ '^(0|0\.00|\(,*\)|\{\}|)$', 'ได้ค่า ' || coalesce(v, 'null'));
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  perform kepz_test.rec(p_label, true, format('ถูกปฏิเสธ [%s] %s', v_state, v_msg));
end;
$$;
grant execute on function kepz_test.no_leak(text, text) to anon, authenticated;

-- คำสั่ง insert ที่คัดลอกแถว (เปลี่ยน id ใหม่ และแทนค่าคอลัมน์ตามที่ให้)
create function kepz_test.insert_sql(p_tbl text, p_row jsonb, p_patch jsonb default '{}') returns text
language plpgsql stable as $$
declare
  v_cols text;
  v_row  jsonb := p_row || p_patch;
  v_id_type text;
begin
  select format_type(a.atttypid, a.atttypmod) into v_id_type
  from pg_attribute a where a.attrelid = ('public.' || p_tbl)::regclass and a.attname = 'id' and not a.attisdropped;
  if v_id_type = 'uuid' then
    v_row := v_row || jsonb_build_object('id', gen_random_uuid());
  end if;
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
  from pg_attribute a
  where a.attrelid = ('public.' || p_tbl)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    and not (a.attname = 'id' and v_id_type is distinct from 'uuid');
  return format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, %L::jsonb)',
                p_tbl, v_cols, v_cols, p_tbl, v_row);
end;
$$;
grant execute on function kepz_test.insert_sql(text, jsonb, jsonb) to anon, authenticated;

-- ใส่ข้อมูลครบทุกตารางผ่านฟังก์ชันเดียวกับที่แอปใช้ (รันในฐานะเจ้าของกิจการ)
create function kepz_test.seed(p_tag text) returns void
language plpgsql as $$
declare
  d        date := public.today_th();
  v_branch uuid;
  v_unit   uuid;
  v_munit  uuid;
  v_t1     uuid;
  v_t2     uuid;
  v_ct     uuid;
  v_inv    uuid;
  v_inv2   uuid;
  v_plan   uuid;
  v_unit2  uuid;
  v_ct2    uuid;
  v_book   uuid;
  v_eplan  uuid;
begin
  v_branch := public.create_branch(p_tag || ' สาขา 1', 'ที่อยู่ ' || p_tag, '02-000-0000', '', '{"S":3,"PARKING":1}'::jsonb);
  perform public.add_units(v_branch, 'M', 2);
  update public.unit_types set rate_period = 'day', default_deposit = 500, late_fee = 100 where code = 'M';
  update public.settings set business_phone = '02-' || p_tag where true;
  update public.branches set photo_path = v_branch || '/photo.jpg' where id = v_branch;

  insert into public.tenants (full_name, phone, branch_id) values ('ผู้เช่า ' || p_tag, '0800000001', v_branch) returning id into v_t1;
  insert into public.tenants (full_name, phone) values ('ลูกค้าจอง ' || p_tag, '0800000002') returning id into v_t2;

  select id into v_unit from public.units where unit_type_code = 'S' order by code limit 1;
  select id into v_munit from public.units where unit_type_code = 'M' order by code limit 1;

  v_ct := public.create_contract(v_unit, v_t1, d, d + 364, 'monthly', 1600, 1600, null, d, 'transfer', null);
  v_inv := public.create_invoice(v_ct, d, d + 30, d, d + 5,
    '[{"item_type":"rent","description":"ค่าเช่า","quantity":1,"unit_price":1600}]'::jsonb, null);
  perform public.record_payment(v_inv, 1600, d, 'transfer', null, v_inv || '/slip.jpg', null);
  perform public.renew_contract(v_ct, d + 729, 1700, null);

  -- 0028: บิลรอบถัดไปที่คิดค่าปรับจ่ายช้าของบิลแรก + เลขมิเตอร์ที่ออกบิลแล้ว
  v_inv2 := public.create_invoice(v_ct, d + 31, d + 60, d + 31, d + 36,
    '[{"item_type":"rent","description":"ค่าเช่า","quantity":1,"unit_price":1700}]'::jsonb, null);
  insert into public.late_fee_charges (invoice_id, charged_invoice_id, until_date, days, amount)
  values (v_inv, v_inv2, d + 31, 3, 150);
  insert into public.meter_readings (unit_id, kind, read_on, value, invoice_id) values (v_unit, 'water', d, 120, v_inv2);

  -- 0028: สัญญาที่สองย้ายออกผ่าน move_out() (บิลสุดท้าย + สรุปการย้ายออก)
  select id into v_unit2 from public.units where unit_type_code = 'S' and id <> v_unit order by code limit 1;
  v_ct2 := public.create_contract(v_unit2, v_t1, d, d + 364, 'monthly', 1500, 1500, null, d, 'transfer', null);
  perform public.move_out(v_ct2, d, '[{"item_type":"other","description":"ค่าทำความสะอาด","quantity":1,"unit_price":300}]'::jsonb,
    true, 'transfer', null, null, '{}'::jsonb, 'ended');

  -- 0027: รายจ่ายประจำ + รายจ่ายที่จ่ายจากรายการนั้น
  insert into public.expense_plans (branch_id, category, amount, day_of_month) values (v_branch, 'ค่าไฟส่วนกลาง', 2500, 5)
  returning id into v_eplan;
  insert into public.expenses (branch_id, unit_id, category, amount, plan_id, period)
  values (v_branch, v_unit, 'ค่าไฟส่วนกลาง', 2500, v_eplan, date_trunc('month', d)::date);

  insert into public.floor_plans (branch_id, name, cols, rows) values (v_branch, 'ชั้น 1', 20, 10) returning id into v_plan;
  perform public.save_floor_plan_v2(v_plan, 'ชั้น 1', 20, 10,
    jsonb_build_array(jsonb_build_object('unit_id', v_unit, 'x', 1, 'y', 1, 'w', 2, 'h', 2)),
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'label', 'ทางเข้า', 'shape', 'rect', 'color', 'yellow', 'x', 5, 'y', 5, 'w', 2, 'h', 1)),
    '[]'::jsonb, '[]'::jsonb);

  insert into public.bookings (booking_no, unit_id, tenant_id, start_at, end_at, rate_period, rate, rent_amount, deposit_amount, late_fee_rate)
  values ('', v_munit, v_t2, now() + interval '1 day', now() + interval '3 days', 'day', 500, 1000, 500, 100)
  returning id into v_book;
  -- 0030: รับเงินการจองทีละครั้ง
  insert into public.booking_payments (booking_id, kind, amount, method) values (v_book, 'receive', 500, 'cash');
  -- 0032: ค่าเช่ารายวันของสถานที่
  insert into public.daily_fees (unit_id, payer_name, amount, method) values (v_unit2, 'แม่ค้า ' || p_tag, 250, 'cash');

  insert into public.staff_members (id, data)
  values ('emp' || p_tag, jsonb_build_object('id', 'emp' || p_tag, 'firstName', 'พนักงาน ' || p_tag, 'salary', 15000));

  insert into public.contract_templates (category, body)
  values ('dorm', '# สัญญาเช่าห้องพักของกิจการ ' || p_tag || E'\nผู้เช่า {ชื่อผู้เช่า}');
end;
$$;
grant execute on function kepz_test.seed(text) to authenticated;

-- ---------------------------------------------------------------------
-- 1) สร้างกิจการ A และ B (ผู้ดูแลระบบสร้างบัญชี แล้วรัน kepz_add_owner) แล้วใส่ข้อมูล
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (:a_owner, 'owner-a@test.kepz', '{}'),
  (:b_owner, 'owner-b@test.kepz', '{}'),
  (:a_staff, 'staff-a@test.kepz', '{}');
select public.kepz_add_owner('owner-a@test.kepz', 'กิจการ A', 'เจ้าของ A');
select public.kepz_add_owner('OWNER-B@test.kepz', 'กิจการ B', 'เจ้าของ B');

-- ปิดสมัครเอง: สมัครผ่าน API พร้อม kepz_signup ต้องไม่ได้กิจการ และเรียก kepz_add_owner จากแอปไม่ได้
insert into auth.users (id, email, raw_user_meta_data) values
  ('cccccccc-0000-4000-8000-000000000001', 'self-signup@test.kepz', '{"kepz_signup":"true","business_name":"แอบสมัคร"}');
select kepz_test.rec('สมัครเองผ่าน API ไม่ได้กิจการและเข้าระบบไม่ได้',
  not exists (select 1 from public.app_users where user_id = 'cccccccc-0000-4000-8000-000000000001')
  and not exists (select 1 from public.orgs where name = 'แอบสมัคร'), null);
select kepz_test.rec('ผู้ใช้ในแอปและคนที่ไม่ได้ล็อกอินเรียก kepz_add_owner ไม่ได้',
  not has_function_privilege('authenticated', 'public.kepz_add_owner(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.kepz_add_owner(text, text, text)', 'execute'), null);
select kepz_test.rec('kepz_add_owner สร้างกิจการซ้ำให้บัญชีเดิมไม่ได้',
  (select count(*) from public.app_users where user_id = :a_owner) = 1, null);
do $$
begin
  perform public.kepz_add_owner('owner-a@test.kepz', 'ซ้ำ', null);
  perform kepz_test.rec('kepz_add_owner ปฏิเสธบัญชีที่มีกิจการแล้ว', false, 'สร้างซ้ำได้');
exception when others then
  perform kepz_test.rec('kepz_add_owner ปฏิเสธบัญชีที่มีกิจการแล้ว', true, null);
end;
$$;
-- พนักงานที่เจ้าของสร้างให้ แอปผูกเข้ากิจการเดิม (ใช้ service role)
insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
select :a_staff, org_id, 'staff', 'พนักงาน A', 'staff-a@test.kepz', true from public.app_users where user_id = :a_owner;

insert into kepz_test.orgs
select 'A', org_id from public.app_users where user_id = :a_owner
union all
select 'B', org_id from public.app_users where user_id = :b_owner;

set role authenticated;
select set_config('request.jwt.claim.sub', :a_owner, false);
select kepz_test.seed('A');
select set_config('request.jwt.claim.sub', :b_owner, false);
select kepz_test.seed('B');
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- ไฟล์ใน storage (แอปอัปโหลดจากเบราว์เซอร์ไปที่โฟลเดอร์ตาม id)
insert into storage.objects (bucket_id, name)
select 'slips', i.id || '/slip.jpg' from public.invoices i
union all select 'branch-photos', b.id || '/photo.jpg' from public.branches b
union all select 'booking-photos', k.id || '/out.jpg' from public.bookings k;

-- ตัวอย่างแถวละ 1 แถวต่อตารางต่อกิจการ, id ทุกตัวของ A, จำนวนแถวของ A
do $$
declare
  t text;
  o record;
begin
  for t in select tbl from kepz_test.org_tables loop
    for o in select * from kepz_test.orgs loop
      execute format('insert into kepz_test.samples select %L, %L, to_jsonb(kz_row) from public.%I kz_row where org_id = $1 order by to_jsonb(kz_row)::text limit 1', o.tag, t, t)
        using o.id;
    end loop;
    execute format(
      'insert into kepz_test.a_uuids select distinct e.value from public.%I kz_row, jsonb_each_text(to_jsonb(kz_row)) e
       where kz_row.org_id = $1 and e.value ~ ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' on conflict do nothing', t)
      using (select id from kepz_test.orgs where tag = 'A');
    execute format('insert into kepz_test.a_counts select %L, count(*) from public.%I where org_id = $1', t, t)
      using (select id from kepz_test.orgs where tag = 'A');
  end loop;
end;
$$;

-- ทุกตารางต้องมีข้อมูลของทั้ง A และ B ไม่อย่างนั้นการทดสอบตารางนั้นไม่มีความหมาย
do $$
declare
  missing text;
begin
  select string_agg(t.tbl || '(' || o.tag || ')', ', ') into missing
  from kepz_test.org_tables t cross join kepz_test.orgs o
  where not exists (select 1 from kepz_test.samples s where s.tbl = t.tbl and s.tag = o.tag)
    and t.tbl <> 'audit_logs';
  if missing is not null then
    raise exception 'ข้อมูลตั้งต้นไม่ครบ: %', missing;
  end if;
end;
$$;

select kepz_test.snapshot((select id from kepz_test.orgs where tag = 'A')) as a_before \gset

-- ---------------------------------------------------------------------
-- 2) โจมตีในฐานะเจ้าของกิจการ B แล้วในฐานะคนที่ไม่ได้ล็อกอิน (anon)
-- ---------------------------------------------------------------------
create function kepz_test.attack_all() returns void
language plpgsql as $$
declare
  v_a  uuid := (select id from kepz_test.orgs where tag = 'A');
  v_b  uuid := (select id from kepz_test.orgs where tag = 'B');
  t    text;
  r    record;
  arow jsonb;
  brow jsonb;
  aid  text;
  a    jsonb := '{}';
begin
  -- ตาราง: อ่าน / แก้ / ย้ายแถวของตัวเองเข้ากิจการ A / ลบ / เพิ่มแถวในนามกิจการ A
  for t in select tbl from kepz_test.org_tables order by tbl loop
    perform kepz_test.zero(t || ': อ่านแถวของ A', format('select count(*) from public.%I where org_id = %L', t, v_a));
    perform kepz_test.zero(t || ': อ่านแถวที่มี id ของ A',
      format('select count(*) from public.%I kz_row where exists (select 1 from jsonb_each_text(to_jsonb(kz_row)) e join kepz_test.a_uuids u on u.id = e.value)', t));
    perform kepz_test.attack(t || ': แก้แถวของ A', format('update public.%I set org_id = org_id where org_id = %L', t, v_a));
    perform kepz_test.attack(t || ': ลบแถวของ A', format('delete from public.%I where org_id = %L', t, v_a));
    perform kepz_test.attack(t || ': ล้างทั้งตาราง (TRUNCATE)', format('truncate public.%I cascade', t));
    perform kepz_test.attack(t || ': ย้ายแถวของตัวเองไปเป็นของ A', format('update public.%I set org_id = %L', t, v_a));
    select row_data into arow from kepz_test.samples where tag = 'A' and tbl = t;
    if arow is not null then
      perform kepz_test.attack(t || ': เพิ่มแถวในนามกิจการ A', kepz_test.insert_sql(t, arow));
    end if;
  end loop;

  -- foreign key: แถวของตัวเองชี้ไปที่ข้อมูลของ A (แก้แถวเดิม และเพิ่มแถวใหม่)
  for r in select * from kepz_test.fks order by 1, 2 loop
    aid := (select row_data ->> 'id' from kepz_test.samples where tag = 'A' and tbl = r.ref);
    continue when aid is null;
    perform kepz_test.attack(format('%s.%s: ชี้แถวเดิมไปที่ %s ของ A', r.tbl, r.col, r.ref),
      format('update public.%I set %I = %L', r.tbl, r.col, aid));
    select row_data into brow from kepz_test.samples where tag = 'B' and tbl = r.tbl;
    if brow is not null then
      perform kepz_test.attack(format('%s.%s: เพิ่มแถวที่ชี้ไป %s ของ A', r.tbl, r.col, r.ref),
        kepz_test.insert_sql(r.tbl, brow, jsonb_build_object(r.col, aid)));
    end if;
  end loop;

  -- มุมมอง (view): ห้ามมีค่าใดๆ ที่เป็น id ของ A
  for t in select viewname::text from pg_views where schemaname = 'public' order by 1 loop
    perform kepz_test.zero('view ' || t || ': เห็นข้อมูลของ A',
      format('select count(*) from public.%I kz_row where exists (select 1 from jsonb_each_text(to_jsonb(kz_row)) e join kepz_test.a_uuids u on u.id = e.value)', t));
  end loop;
  perform kepz_test.zero('orgs: อ่านชื่อกิจการ A', format('select count(*) from public.orgs where id = %L', v_a));
  perform kepz_test.attack('orgs: แก้ชื่อกิจการ A', format('update public.orgs set name = %L where id = %L', 'โดนแก้', v_a));
  perform kepz_test.attack('orgs: ลบกิจการ A', format('delete from public.orgs where id = %L', v_a));

  -- ไฟล์: สลิป รูปสาขา รูปการจอง ของ A
  perform kepz_test.zero('storage: เห็นไฟล์ของ A',
    'select count(*) from storage.objects o where (storage.foldername(o.name))[1] in (select id from kepz_test.a_uuids)');
  for r in select s.tbl, b.bucket from (values ('invoices', 'slips'), ('branches', 'branch-photos'), ('bookings', 'booking-photos')) b(tbl, bucket)
           join kepz_test.samples s on s.tbl = b.tbl and s.tag = 'A' loop
    perform kepz_test.attack('storage ' || r.bucket || ': อัปโหลดเข้าโฟลเดอร์ของ A',
      format('insert into storage.objects (bucket_id, name) values (%L, %L)', r.bucket, (select row_data ->> 'id' from kepz_test.samples where tag = 'A' and tbl = r.tbl) || '/evil.jpg'));
  end loop;
  perform kepz_test.attack('storage: ลบไฟล์ของ A',
    'delete from storage.objects o where (storage.foldername(o.name))[1] in (select id from kepz_test.a_uuids)');
  perform kepz_test.attack('storage: เปลี่ยนชื่อไฟล์ของ A',
    'update storage.objects o set name = name || ''x'' where (storage.foldername(o.name))[1] in (select id from kepz_test.a_uuids)');

  -- ฟังก์ชันของแอป เรียกด้วย id ของ A
  select jsonb_object_agg(tbl, row_data) into a from kepz_test.samples where tag = 'A';
  perform kepz_test.attack('create_contract: ห้องของ A',
    format('select public.create_contract(%L, (select id from public.tenants limit 1), current_date + 400, current_date + 700, ''monthly'', 1, 0, null, null, null, null)', a -> 'units' ->> 'id'));
  perform kepz_test.attack('create_contract: ผู้เช่าของ A',
    format('select public.create_contract((select id from public.units where unit_type_code = ''S'' order by code desc limit 1), %L, current_date + 400, current_date + 700, ''monthly'', 1, 0, null, null, null, null)', a -> 'tenants' ->> 'id'));
  perform kepz_test.attack('create_invoice: สัญญาของ A',
    format('select public.create_invoice(%L, current_date, current_date + 30, current_date, current_date + 5, ''[{"item_type":"other","description":"x","quantity":1,"unit_price":1}]''::jsonb, null)', a -> 'contracts' ->> 'id'));
  perform kepz_test.attack('record_payment: บิลของ A',
    format('select public.record_payment(%L, 1, current_date, ''transfer'', null, null, null)', a -> 'invoices' ->> 'id'));
  perform kepz_test.attack('record_deposit: สัญญาของ A',
    format('select public.record_deposit(%L, ''refund'', 1, current_date, ''transfer'', null, null)', a -> 'contracts' ->> 'id'));
  perform kepz_test.attack('renew_contract: สัญญาของ A',
    format('select public.renew_contract(%L, current_date + 2000, 1, null)', a -> 'contracts' ->> 'id'));
  perform kepz_test.attack('end_contract: สัญญาของ A',
    format('select public.end_contract(%L, ''ended'', current_date, ''x'')', a -> 'contracts' ->> 'id'));
  perform kepz_test.attack('update_contract_core: สัญญาของ A',
    format('select public.update_contract_core(%L, %L, %L, current_date, current_date + 10, ''monthly'', 1, 0)',
           a -> 'contracts' ->> 'id', a -> 'contracts' ->> 'unit_id', a -> 'contracts' ->> 'tenant_id'));
  perform kepz_test.attack('void_invoice: บิลของ A', format('select public.void_invoice(%L, ''x'')', a -> 'invoices' ->> 'id'));
  perform kepz_test.attack('void_payment: ใบเสร็จของ A', format('select public.void_payment(%L, ''x'')', a -> 'payments' ->> 'id'));
  perform kepz_test.attack('set_invoice_tax: บิลของ A', format('select public.set_invoice_tax(%L, true, false, true)', a -> 'invoices' ->> 'id'));
  perform kepz_test.attack('apply_invoice_tax: บิลของ A', format('select public.apply_invoice_tax(%L, 7, false, 3)', a -> 'invoices' ->> 'id'));
  perform kepz_test.attack('add_units: สาขาของ A', format('select public.add_units(%L, ''S'', 1)', a -> 'branches' ->> 'id'));
  perform kepz_test.attack('save_floor_plan_v2: ผังของ A',
    format('select public.save_floor_plan_v2(%L, ''x'', 5, 5, ''[]''::jsonb, ''[]''::jsonb, ''[]''::jsonb, ''[]''::jsonb)', a -> 'floor_plans' ->> 'id'));
  perform kepz_test.attack('save_floor_plan: ผังของ A',
    format('select public.save_floor_plan(%L, ''x'', 5, 5, ''[]''::jsonb)', a -> 'floor_plans' ->> 'id'));
  perform kepz_test.attack('purge_tenant: ผู้เช่าของ A',
    format('select public.purge_tenant(%L, %L)', a -> 'tenants' ->> 'id', a -> 'tenants' ->> 'full_name'));
  perform kepz_test.attack('purge_branch: สาขาของ A',
    format('select public.purge_branch(%L, %L)', a -> 'branches' ->> 'id', a -> 'branches' ->> 'name'));
  perform kepz_test.attack('purge_contracts_internal: สัญญาของ A',
    format('select public.purge_contracts_internal(array[%L]::uuid[])', a -> 'contracts' ->> 'id'));
  perform kepz_test.no_leak('purge_preview: ผู้เช่าของ A',
    format('select string_agg(row(p.*)::text, '','') from public.purge_preview(''tenant'', %L) p', a -> 'tenants' ->> 'id'));
  perform kepz_test.no_leak('purge_preview: สาขาของ A',
    format('select string_agg(row(p.*)::text, '','') from public.purge_preview(''branch'', %L) p', a -> 'branches' ->> 'id'));
  perform kepz_test.no_leak('next_billing_period: สัญญาของ A',
    format('select string_agg(row(p.*)::text, '','') from public.next_billing_period(%L) p', a -> 'contracts' ->> 'id'));
  perform kepz_test.no_leak('deposit_balance: สัญญาของ A', format('select public.deposit_balance(%L)::text', a -> 'contracts' ->> 'id'));
  perform kepz_test.attack('next_doc_no: ออกเลขเอกสาร (นับของตัวเองเท่านั้น)', 'select public.next_doc_no(''invoice'')');
end;
$$;
grant execute on function kepz_test.attack_all() to anon, authenticated;

-- ผู้ใช้ B ย้ายตัวเองเข้ากิจการ A (ยกระดับสิทธิ์)
set role authenticated;
select set_config('request.jwt.claim.sub', :b_owner, false);
select kepz_test.attack('app_users: ย้ายบัญชีตัวเองเข้ากิจการ A',
  format('update public.app_users set org_id = %L where user_id = auth.uid()', (select id from kepz_test.orgs where tag = 'A')));
select kepz_test.attack('app_users: เพิ่มบัญชีตัวเองเป็น Owner ของ A',
  format('insert into public.app_users (user_id, org_id, role, display_name, email, is_active) values (gen_random_uuid(), %L, ''owner'', ''x'', ''x@x'', true)',
         (select id from kepz_test.orgs where tag = 'A')));
select kepz_test.attack_all();

-- พนักงานของ A ต้องทำอะไรกับข้อมูลของ B ไม่ได้เช่นกัน (ทดสอบย้อนทาง: A → B ด้วยสิทธิ์ต่ำ)
select set_config('request.jwt.claim.sub', :a_staff, false);
select kepz_test.zero('พนักงาน A: อ่านผู้เช่าของ B',
  format('select count(*) from public.tenants where org_id = %L', (select id from kepz_test.orgs where tag = 'B')));
select kepz_test.zero('พนักงาน A: อ่านข้อมูลพนักงาน (เงินเดือน รูปบัตร) ของกิจการตัวเอง (เฉพาะเจ้าของ)',
  'select count(*) from public.staff_members');
select kepz_test.attack('พนักงาน A: แก้ข้อมูลพนักงานของกิจการตัวเอง',
  'update public.staff_members set data = data || ''{"salary": 1}''::jsonb');
select kepz_test.attack('พนักงาน A: แก้แม่แบบสัญญาของกิจการตัวเอง (เฉพาะเจ้าของ)',
  'update public.contract_templates set body = ''x''');
select kepz_test.zero('พนักงาน A: อ่านบิลของ B',
  format('select count(*) from public.v_invoices where branch_id in (select (row_data ->> ''id'')::uuid from kepz_test.samples where tag = ''B'' and tbl = ''branches'')'));

-- คนที่ไม่ได้ล็อกอิน
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
do $$
declare
  t text;
  arow jsonb;
begin
  for t in select tbl from kepz_test.org_tables union all select 'orgs' order by 1 loop
    perform kepz_test.zero(t || ': อ่าน (ไม่ได้ล็อกอิน)', format('select count(*) from public.%I', t));
    select row_data into arow from kepz_test.samples where tag = 'A' and tbl = t;
    if arow is not null then
      perform kepz_test.attack(t || ': เพิ่มแถว (ไม่ได้ล็อกอิน)', kepz_test.insert_sql(t, arow));
    end if;
    perform kepz_test.attack(t || ': ลบ (ไม่ได้ล็อกอิน)', format('delete from public.%I', t));
    perform kepz_test.attack(t || ': ล้างทั้งตาราง (ไม่ได้ล็อกอิน)', format('truncate public.%I cascade', t));
  end loop;
  for t in select viewname::text from pg_views where schemaname = 'public' loop
    perform kepz_test.zero('view ' || t || ': อ่าน (ไม่ได้ล็อกอิน)', format('select count(*) from public.%I', t));
  end loop;
  perform kepz_test.zero('storage: อ่านไฟล์ (ไม่ได้ล็อกอิน)', 'select count(*) from storage.objects');
  perform kepz_test.attack('create_branch (ไม่ได้ล็อกอิน)', 'select public.create_branch(''x'', '''', '''', '''', ''{}''::jsonb)');
  perform kepz_test.attack('purge_tenant (ไม่ได้ล็อกอิน)',
    format('select public.purge_tenant(%L, ''x'')', (select row_data ->> 'id' from kepz_test.samples where tag = 'A' and tbl = 'tenants')));
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- 3) ตรวจกลับด้าน: เจ้าของ A ยังเห็นข้อมูลของตัวเองครบ · พนักงาน A เห็นข้อมูลงานประจำวัน
-- ---------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', :a_owner, false);
do $$
declare
  r record;
  n bigint;
begin
  for r in select * from kepz_test.a_counts order by tbl loop
    execute format('select count(*) from public.%I', r.tbl) into n;
    perform kepz_test.rec(r.tbl || ': เจ้าของ A เห็นข้อมูลตัวเองครบ', n = r.n, format('เห็น %s จาก %s แถว', n, r.n));
  end loop;
end;
$$;
select set_config('request.jwt.claim.sub', :a_staff, false);
select kepz_test.rec('พนักงาน A เห็นผู้เช่า สัญญา บิล การจอง ของกิจการตัวเอง',
  (select count(*) from public.tenants) > 0 and (select count(*) from public.v_contracts) > 0
  and (select count(*) from public.v_invoices) > 0 and (select count(*) from public.v_bookings) > 0, null);
reset role;
select set_config('request.jwt.claim.sub', '', false);

select kepz_test.rec('ข้อมูลของ A ไม่เปลี่ยนหลังการโจมตีทั้งหมด',
  kepz_test.snapshot((select id from kepz_test.orgs where tag = 'A')) = :'a_before', null);
select kepz_test.rec('ไม่มีแถวไหนอ้างถึงข้อมูลข้ามกิจการ', kepz_test.cross_refs() = 0, kepz_test.cross_refs() || ' แถว');

-- ---------------------------------------------------------------------
-- 4) สรุป
-- ---------------------------------------------------------------------
\o
\pset format aligned
\pset border 1
\echo
\echo '==== รายการที่ไม่ผ่าน (ถ้าว่าง = ผ่านหมด) ===='
select n, who, label, detail from kepz_test.results where not ok order by n;
\echo '==== สรุป ===='
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed, count(*) as total from kepz_test.results;

do $$
begin
  if exists (select 1 from kepz_test.results where not ok) then
    raise exception 'การทดสอบแยกกิจการไม่ผ่าน % รายการ', (select count(*) from kepz_test.results where not ok);
  end if;
end;
$$;
