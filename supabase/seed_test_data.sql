-- =====================================================================
-- ข้อมูลทดสอบ (ผู้เช่าปลอม สัญญา บิล การชำระเงิน การจอง) ลงบัญชีเดียว
--
-- วิธีใช้: Supabase → SQL Editor → วางทั้งไฟล์ → เปลี่ยนอีเมลบรรทัด "บัญชีที่จะใส่ข้อมูล" → Run
--
-- • บัญชีนั้นต้องตั้งค่ากิจการ (ขั้นตอนหลังสมัคร) เสร็จแล้ว เพราะใช้ห้อง/ของที่มีอยู่จริงในบัญชี
-- • ใส่ผ่านฟังก์ชันเดียวกับที่หน้าเว็บใช้ ในนามเจ้าของบัญชีนั้น จึงลงเฉพาะกิจการของบัญชีนั้น
--   บัญชีอื่นไม่เห็นข้อมูลนี้ (กฎแยกกิจการเดียวกับการใช้งานจริง)
-- • ข้อมูลปลอมทั้งหมด ชื่อ เบอร์ และเลขบัตรไม่ใช่ของคนจริง
-- • ผู้เช่าทดสอบทุกคนมีหมายเหตุ "ข้อมูลทดสอบ" รันซ้ำบัญชีเดิมระบบจะหยุดไม่ให้ใส่ซ้ำ
-- =====================================================================

begin;

-- เข้าใช้ในนามเจ้าของบัญชี (เหมือนล็อกอินแล้วกดในหน้าเว็บ)
select set_config('request.jwt.claim.sub', u.id::text, true),
       set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true),
       set_config('kepz.seed_email', u.email, true)
from auth.users u
where lower(u.email) = lower('อีเมลบัญชีทดสอบ@example.com');   -- ← บัญชีที่จะใส่ข้อมูล

set local role authenticated;

do $$
declare
  d          date := public.today_th();
  v_now      timestamptz := date_trunc('hour', now());
  v_org      uuid := public.current_org_id();
  v_mark     constant text := 'ข้อมูลทดสอบ (สร้างจาก seed_test_data.sql)';
  v_dep_m    int;
  r          record;
  i          int := 0;
  j          int;
  v_tenant   uuid;
  v_ct       uuid;
  v_inv      uuid;
  v_total    numeric;
  v_start    date;
  v_end      date;
  v_months   int;
  v_ps       date;
  v_pe       date;
  v_bk       uuid;
  v_hours    int;
  v_unit     interval;
  v_s        timestamptz;
  v_e        timestamptz;
  v_contracts int := 0;
  v_bookings  int := 0;
  v_invoices  int := 0;

  -- ชื่อ เบอร์ ที่อยู่ ปลอม (ไม่ใช่ของคนจริง)
  names text[] := array[
    'สมชาย ใจดี', 'สมหญิง รักสงบ', 'วิชัย ทองมา', 'มาลี ศรีสุข', 'ประเสริฐ บุญมาก',
    'กนกพร แสงทอง', 'ธนากร พูนผล', 'อรุณี วงศ์ใหญ่', 'ชัยวัฒน์ มีชัย', 'สุดารัตน์ ดวงดี',
    'บริษัท ทดสอบการค้า จำกัด', 'ณัฐพล เกษมสุข', 'พิมพ์ชนก อินทร์แก้ว', 'เอกชัย รุ่งเรือง', 'จันทร์เพ็ญ สายทอง',
    'ปิยะพงษ์ ศักดิ์ดี', 'ลลิตา ชื่นใจ', 'อนุชา พรหมมา', 'รัชนี บัวหลวง', 'ธีรวัฒน์ แก้วกล้า'];
  addrs text[] := array[
    '12/3 ถ.ทดสอบ แขวงตัวอย่าง เขตสมมติ กรุงเทพฯ 10000',
    '45 หมู่ 2 ต.ทดลอง อ.เมือง จ.ตัวอย่าง 20000',
    '88/9 ซอยจำลอง 5 ถ.ทดสอบ อ.เมือง จ.สมมติ 30000',
    '7 ถ.ตัวอย่าง ต.ในเมือง อ.เมือง จ.ทดลอง 40000'];
begin
  if current_setting('kepz.seed_email', true) is null or v_org is null then
    raise exception 'ไม่พบบัญชีนี้ หรือบัญชียังไม่มีกิจการ ตรวจอีเมลในบรรทัด "บัญชีที่จะใส่ข้อมูล"';
  end if;
  if not public.is_owner() then
    raise exception 'บัญชีนี้ไม่ใช่เจ้าของกิจการ ใช้อีเมลของเจ้าของ';
  end if;
  if not exists (select 1 from public.units) then
    raise exception 'บัญชีนี้ยังไม่มีห้อง/ของให้เช่า ล็อกอินแล้วทำขั้นตอนตั้งค่ากิจการให้เสร็จก่อน';
  end if;
  if exists (select 1 from public.tenants where note = v_mark) then
    raise exception 'บัญชีนี้มีข้อมูลทดสอบอยู่แล้ว ไม่ใส่ซ้ำ';
  end if;

  select coalesce((to_jsonb(s) ->> 'deposit_months')::int, 1) into v_dep_m from public.settings s limit 1;

  -- ---------------------------------------------------------------
  -- 1) ผู้เช่ารายเดือน + สัญญา + บิลย้อนหลัง (ใช้ห้องรายเดือนที่ว่าง สูงสุด 10 ห้อง)
  --    แต่ละคนมีสถานการณ์ต่างกัน ให้ทดสอบได้ทุกหน้า
  -- ---------------------------------------------------------------
  for r in
    select u.id as unit_id, u.code, u.branch_id, coalesce(t.default_monthly_price, 1000) as price
    from public.units u
    join public.unit_types t on t.code = u.unit_type_code
    where u.is_active and not u.is_maintenance
      and coalesce(to_jsonb(t) ->> 'rate_period', 'month') = 'month'
      and not exists (select 1 from public.contracts c where c.unit_id = u.id and c.status = 'active')
    order by u.branch_id, u.code
    limit 10
  loop
    i := i + 1;
    insert into public.tenants (tenant_type, full_name, phone, email, line_id, id_number, address,
                                emergency_contact_name, emergency_contact_phone, note, branch_id)
    values (
      case when i = 6 then 'company' else 'individual' end,
      case when i = 6 then names[11] else names[i] end,
      '08' || (1 + i % 9)::text || '-' || lpad((100 + i * 37)::text, 3, '0') || '-' || lpad((1000 + i * 913 % 9000)::text, 4, '0'),
      case when i % 3 = 0 then 'tenant' || i || '@example.com' end,
      case when i % 2 = 0 then 'line_test' || i end,
      case when i % 4 <> 0 then '1' || lpad((123456789012 + i * 7919)::text, 12, '0') end,
      addrs[1 + i % 4],
      case when i % 2 = 1 then 'ญาติ ทดสอบ ' || i end,
      case when i % 2 = 1 then '09' || i % 10 || '-000-' || lpad(i::text, 4, '0') end,
      v_mark,
      r.branch_id)
    returning id into v_tenant;

    -- สถานการณ์ของแต่ละคน: เริ่มเช่าเมื่อไร (เดือนก่อน) และจ่ายบิลอย่างไร
    v_months := case i
      when 1 then 6   -- จ่ายตรงทุกเดือน
      when 2 then 4   -- บิลล่าสุดเลยกำหนด ยังไม่จ่าย
      when 3 then 3   -- จ่ายบางส่วน
      when 4 then 11  -- สัญญาใกล้หมด
      when 5 then 0   -- เพิ่งเข้าเดือนนี้
      when 6 then 2   -- บริษัท บิลเดือนนี้ยังไม่ถึงกำหนด
      when 7 then 8   -- ย้ายออกไปแล้ว (สัญญาสิ้นสุด)
      else 1 + i % 5
    end;
    v_start := (d - make_interval(months => v_months))::date;
    if i = 4 then
      v_start := d - 345;                         -- หมดสัญญาในอีก ~20 วัน
    end if;
    v_end := (v_start + interval '1 year' - interval '1 day')::date;

    v_ct := public.create_contract(r.unit_id, v_tenant, v_start, v_end, 'monthly', r.price,
                                   r.price * v_dep_m, null, v_start, 'transfer', null);
    v_contracts := v_contracts + 1;

    -- บิลรายเดือนตั้งแต่เริ่มสัญญาถึงรอบปัจจุบัน
    j := 0;
    v_ps := v_start;
    while v_ps <= (case when i = 7 then d - 21 else d end) and v_ps <= v_end loop
      v_pe := least((v_ps + interval '1 month' - interval '1 day')::date, v_end);
      if true then
        v_inv := public.create_invoice(
          v_ct, v_ps, v_pe, v_ps, v_ps + 5,
          jsonb_build_array(jsonb_build_object('item_type', 'rent', 'description', 'ค่าเช่า ' || r.code,
                                               'quantity', 1, 'unit_price', r.price))
          || case when i = 8 then jsonb_build_array(jsonb_build_object('item_type', 'other', 'description', 'ค่าน้ำ ค่าไฟ',
                                                                     'quantity', 1, 'unit_price', 450))
                  else '[]'::jsonb end,
          null);
        v_invoices := v_invoices + 1;
        select total into v_total from public.invoices where id = v_inv;
        -- รอบล่าสุดของคนที่ 2 (ค้างจ่าย) และคนที่ 6 (ยังไม่ถึงกำหนด) ไม่จ่าย · คนที่ 3 จ่ายครึ่งเดียว
        if v_pe + 1 > d and i in (2, 6) then
          null;
        elsif i = 2 and v_ps + interval '1 month' > (d - interval '1 month') then
          null;                                     -- คนที่ 2 ค้าง 2 รอบล่าสุด
        elsif v_pe + 1 > d and i = 3 then
          perform public.record_payment(v_inv, round(v_total / 2), least(v_ps + 3, d), 'transfer', 'TEST-' || i || '-' || j, null, 'จ่ายก่อนครึ่งหนึ่ง');
        else
          perform public.record_payment(v_inv, v_total, least(v_ps + 2 + i % 3, d), 'transfer', 'TEST-' || i || '-' || j, null, null);
        end if;
      end if;
      j := j + 1;
      v_ps := (v_start + make_interval(months => j))::date;
    end loop;

    -- คนที่ 7 ย้ายออกเมื่อเดือนก่อน: ปิดสัญญา ห้องกลับมาว่าง (มีประวัติให้ดู)
    if i = 7 then
      perform public.end_contract(v_ct, 'ended', d - 20, 'ย้ายออก (ข้อมูลทดสอบ)');
      v_contracts := v_contracts - 1;
    end if;
  end loop;

  -- ---------------------------------------------------------------
  -- 2) ลูกค้าจองของเช่ารายวัน/ชั่วโมง (สูงสุด 6 ชิ้น) ครบทุกสถานะ
  -- ---------------------------------------------------------------
  i := 0;
  for r in
    select u.id as unit_id, u.code, u.branch_id,
           coalesce(t.default_monthly_price, 300) as rate,
           coalesce(to_jsonb(t) ->> 'rate_period', 'month') as period,
           coalesce((to_jsonb(t) ->> 'default_deposit')::numeric, 0) as deposit,
           coalesce((to_jsonb(t) ->> 'late_fee')::numeric, 0) as late_fee
    from public.units u
    join public.unit_types t on t.code = u.unit_type_code
    where u.is_active and not u.is_maintenance
      and coalesce(to_jsonb(t) ->> 'rate_period', 'month') in ('day', 'hour')
    order by u.branch_id, u.code
    limit 6
  loop
    i := i + 1;
    insert into public.tenants (full_name, phone, line_id, address, note, branch_id)
    values (names[14 + i], '06' || i || '-' || lpad((200 + i * 41)::text, 3, '0') || '-' || lpad((3000 + i * 577)::text, 4, '0'),
            case when i % 2 = 0 then 'line_booking' || i end, addrs[1 + i % 4], v_mark, r.branch_id)
    returning id into v_tenant;

    v_unit := case when r.period = 'hour' then interval '1 hour' else interval '1 day' end;
    v_hours := case when r.period = 'hour' then 4 else 2 end;    -- จำนวนชั่วโมง/วันที่เช่า
    -- ช่วงเวลาตามสถานการณ์
    v_s := case i
      when 1 then v_now - 10 * v_unit        -- คืนแล้ว (เมื่อก่อน)
      when 2 then v_now - 1 * v_unit         -- กำลังเช่าอยู่
      when 3 then v_now - (v_hours + 2) * v_unit  -- เลยกำหนดคืน (คืนช้า)
      when 4 then v_now + 2 * v_unit         -- จองไว้ล่วงหน้า
      when 5 then v_now + 1 * interval '1 hour'  -- รับของวันนี้
      else v_now + 5 * v_unit                -- ยกเลิกไปแล้ว
    end;
    v_e := v_s + v_hours * v_unit;

    insert into public.bookings (booking_no, unit_id, tenant_id, start_at, end_at, rate_period, rate,
                                 rent_amount, deposit_amount, late_fee_rate, note)
    values ('', r.unit_id, v_tenant, v_s, v_e, r.period, r.rate, r.rate * v_hours, r.deposit, r.late_fee,
            case when i = 4 then 'ลูกค้าขอรับของช่วงเช้า' end)
    returning id into v_bk;
    v_bookings := v_bookings + 1;

    if i in (1, 2, 3) then
      update public.bookings
      set status = 'out', picked_up_at = v_s, out_condition = 'สภาพดี ครบชุด',
          received_amount = rent_amount + deposit_amount
      where id = v_bk;
    end if;
    if i = 1 then
      update public.bookings
      set status = 'returned', returned_at = v_e, in_condition = 'สภาพดี', refund_amount = deposit_amount
      where id = v_bk;
    elsif i = 6 then
      update public.bookings
      set status = 'cancelled', cancelled_at = now(), cancel_reason = 'ลูกค้าเปลี่ยนแผน (ข้อมูลทดสอบ)'
      where id = v_bk;
    end if;
  end loop;

  raise notice 'ใส่ข้อมูลทดสอบให้ % แล้ว: สัญญาที่ยังเช่าอยู่ % ฉบับ, บิล % ใบ, การจอง % รายการ',
    current_setting('kepz.seed_email'), v_contracts, v_invoices, v_bookings;
end;
$$;

commit;
