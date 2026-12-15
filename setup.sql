-- 우리 둘 통합 설정 (V22: 로그인 보안 + 휴지통 + 폰 캘린더 가져오기 + 여행 상세 + 여행 공통정보 + 여행 공통 금액)
-- setup_v4 / v5 / v7 을 대체합니다. 여러 번 실행해도 기존 데이터는 그대로 유지됩니다.
-- v9(폰 캘린더)는 6번, v10(여행 상세)은 1번 테이블 정의와 3·4번 목록에, v11(여행 공통정보)과
-- v12(여행 공통 금액·가계부 연동)은 1번 테이블 정의와 8·9번에, v13(여행 상세 피클 칸·피클 쓰기 함수)은
-- 1번 테이블 정의와 10번에 함께 들어 있습니다.
-- 가계부 앱이 쓰는 테이블 9개만 다루며, legacy_diary_* 테이블은 건드리지 않습니다.
-- 실행 전: Authentication > Users 에서 공용 계정을 만들고, 새 가입 허용을 꺼두세요.

-- 1) 테이블 ---------------------------------------------------------------
create table if not exists public.couple_items(
  id bigint generated always as identity primary key,
  content text not null,
  category text,
  writer text,
  completed boolean default false,
  created_at timestamptz default now()
);
alter table public.couple_items
  add column if not exists event_date date,
  add column if not exists amount numeric(12,0),
  add column if not exists expense_group text,
  add column if not exists deleted_at timestamptz,
  add column if not exists trip_cost_key text;

create table if not exists public.shopping_items(
  id bigint generated always as identity primary key,
  item_name text not null,
  quantity text,
  store text,
  completed boolean default false,
  writer text,
  created_at timestamptz default now()
);
alter table public.shopping_items add column if not exists deleted_at timestamptz;

create table if not exists public.travel_plans(
  id bigint generated always as identity primary key,
  title text not null,
  start_date date,
  end_date date,
  memo text,
  writer text,
  created_at timestamptz default now()
);
alter table public.travel_plans
  add column if not exists deleted_at timestamptz,
  add column if not exists flight_info text,
  add column if not exists lodging_info text,
  add column if not exists transport_info text,
  add column if not exists flight_cost bigint,
  add column if not exists lodging_cost bigint,
  add column if not exists transport_cost bigint;

-- 여행 상세의 날짜 칸 메모 (docs/setup_v10.sql 과 같은 내용)
create table if not exists public.travel_day_plans(
  id bigint generated always as identity primary key,
  trip_id bigint not null references public.travel_plans(id) on delete cascade,
  day_date date not null,
  memo text,
  writer text,
  created_at timestamptz default now(),
  deleted_at timestamptz
);
create unique index if not exists travel_day_plans_trip_day_key on public.travel_day_plans(trip_id, day_date);
-- 여행 상세에서 넣은 지출을 가계부 레코드(couple_items)에 연결합니다. 기존 행은 null.
alter table public.couple_items add column if not exists trip_id bigint references public.travel_plans(id) on delete set null;
create index if not exists couple_items_trip_idx on public.couple_items(trip_id);
create table if not exists public.schedule_events(
  id bigint generated always as identity primary key,
  title text not null,
  start_date date not null,
  end_date date,
  all_day boolean not null default true,
  start_time time,
  end_time time,
  category text not null default '미분류',
  location text,
  memo text,
  writer text,
  created_at timestamptz default now()
);
alter table public.schedule_events
  add column if not exists target_person text default '모두',
  add column if not exists deleted_at timestamptz;

create table if not exists public.couple_settings(
  id bigint primary key default 1,
  partner_one text default '진성',
  partner_two text default '성은',
  updated_at timestamptz default now()
);
alter table public.couple_settings add column if not exists anniversary_date date;

create table if not exists public.schedule_categories(
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz default now()
);

create table if not exists public.expense_categories(
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz default now()
);

create table if not exists public.parking_records(
  id bigint generated always as identity primary key,
  car text not null,
  floor text not null,
  source text not null default '직접',
  writer text,
  recorded_at timestamptz not null default now()
);

-- 2) 기본 데이터 ------------------------------------------------------------
insert into public.couple_settings(id,partner_one,partner_two) values(1,'진성','성은')
on conflict(id) do nothing;

insert into public.schedule_categories(name,sort_order) values
 ('미분류',0),('약속',10),('가족',20),('병원',30),('기념일',40),('할 일',50)
on conflict(name) do nothing;

insert into public.expense_categories(name,sort_order) values
 ('미분류',0),('식비',10),('생활용품',20),('교통',30),('쇼핑',40),('주거',50),('여행',60),('의료',70),('기타',80)
on conflict(name) do nothing;

-- 3) 보안: 로그인한 사용자만 읽기/쓰기 ---------------------------------------
do $$
declare t text; p record;
begin
  foreach t in array array['couple_items','shopping_items','travel_plans','travel_day_plans','schedule_events','couple_settings','schedule_categories','expense_categories','parking_records']
  loop
    execute format('alter table public.%I enable row level security',t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
    execute format('create policy "members only" on public.%I for all to authenticated using (true) with check (true)',t);
    execute format('revoke all on public.%I from anon',t);
    execute format('grant select, insert, update, delete on public.%I to authenticated',t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to authenticated;

-- 4) 실시간 동기화 ----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['couple_items','shopping_items','travel_plans','travel_day_plans','schedule_events','couple_settings','schedule_categories','expense_categories','parking_records']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I',t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 5) 주차 스티커: 로그인 없이(아이폰 사파리 등) 주차 위치만 저장 -------------------
-- 스티커 주소의 k 값과 private.app_secrets 의 'parking_tag' 값이 같을 때만 저장합니다.
-- 비밀 값은 이 파일(공개 저장소)에 넣지 말고 SQL 편집기에서 따로 넣으세요:
--   insert into private.app_secrets values('parking_tag','비밀값') on conflict(name) do update set value=excluded.value;
create schema if not exists private;
create table if not exists private.app_secrets(name text primary key, value text not null);
revoke all on schema private from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;

create or replace function public.nfc_parking(p_car text, p_floor text, p_key text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_key is null or not exists(select 1 from private.app_secrets where name='parking_tag' and value=p_key) then return 'bad'; end if;
  if p_car not in ('니로','제네시스') or p_floor not in ('B3','B4','B5') then return 'bad'; end if;
  if exists(select 1 from public.parking_records where car=p_car and floor=p_floor and recorded_at > now() - interval '60 seconds') then return 'dup'; end if;
  insert into public.parking_records(car, floor, source, writer) values(p_car, p_floor, 'NFC', '태그');
  return 'ok';
end $$;
revoke all on function public.nfc_parking(text,text,text) from public;
grant execute on function public.nfc_parking(text,text,text) to anon, authenticated;

-- 6) 폰 캘린더 일정 가져오기 (setup_v9.sql 과 같은 내용, 여러 번 실행해도 안전) -----------------
-- 기기 캘린더(xsox123@gmail.com)에서 읽은 일정을 schedule_events 에 함께 보관합니다. 컬럼만 추가합니다.
alter table public.schedule_events
  add column if not exists external_uid text,
  add column if not exists external_calendar text,
  add column if not exists device_key text;

-- 같은 폰 일정이 두 번 들어가지 않게 합니다. NULL 은 서로 다른 값으로 취급되므로
-- 앱에서 직접 만든 일정(external_uid is null)은 몇 개든 공존합니다.
-- 부분 인덱스(where 절)는 PostgREST upsert 의 onConflict 와 맞지 않으니 전체 인덱스로 둡니다.
create unique index if not exists schedule_events_external_uid_key
  on public.schedule_events(external_uid);

create index if not exists schedule_events_start_date_idx
  on public.schedule_events(start_date);

notify pgrst, 'reload schema';

notify pgrst, 'reload schema';

-- 7) 여행 상세 (setup_v10.sql 과 같은 내용) -------------------------------------
-- travel_day_plans 테이블과 couple_items.trip_id 컬럼은 1) 테이블 정의에,
-- RLS 정책과 Realtime 등록은 3)·4) 의 목록에 함께 들어 있습니다.
-- 이 파일을 새로 실행해도 여행 상세는 그대로 동작합니다.

-- 8) 여행 공통정보 (setup_v11.sql 과 같은 내용) ----------------------------------
-- 비행기·숙소·교통편을 travel_plans.memo(여행 전체 메모)와 따로 저장합니다.
-- 컬럼은 1) travel_plans 정의에 들어 있고, 기존 정책이 새 컬럼에도 그대로 적용됩니다.
alter table public.travel_plans
  add column if not exists flight_info text,
  add column if not exists lodging_info text,
  add column if not exists transport_info text;

notify pgrst, 'reload schema';

-- 9) 여행 공통 금액 + 가계부 연동 (setup_v12.sql 과 같은 내용) -------------------------
-- 비행기·숙소·교통편 한 줄 옆의 금액을 travel_plans 에 저장하고,
-- 같은 금액을 가계부(couple_items)에도 trip_cost_key 로 표시해 한 줄씩 맞춰 둡니다.
alter table public.travel_plans
  add column if not exists flight_cost bigint,
  add column if not exists lodging_cost bigint,
  add column if not exists transport_cost bigint;

-- 한 여행의 같은 공통 경비(flight/lodging/transport)가 두 줄 쌓이지 않게 합니다.
-- 일별 지출은 trip_cost_key 가 null 이고 Postgres 에서 null 은 서로 다르므로 여러 건이 공존합니다.
create unique index if not exists couple_items_trip_cost_key
  on public.couple_items(trip_id, trip_cost_key);

notify pgrst, 'reload schema';

-- 10) 여행 상세 두 번째 칸 + 피클 쓰기 함수 (setup_v13.sql 과 같은 내용) ---------------
-- travel_plans.pickle_notes 는 여행 상세 맨 위 두 번째 칸에 그대로 보이는 글이고,
-- upsert_*_by_pickle / upsert_trip_pickle_notes 는 private.app_secrets 의
-- 'pickle_travel_write' 키를 확인한 뒤에만 쓰는 함수입니다.
-- 키 값은 이 파일(공개 저장소)에 넣지 말고 SQL 편집기에서 따로 넣으세요:
--   insert into private.app_secrets(name, value) values ('pickle_travel_write', '<48자리_키>')
--     on conflict(name) do update set value = excluded.value;
alter table public.travel_plans
  add column if not exists pickle_notes text;

create or replace function private.pickle_key_ok(p_key text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select p_key is not null and length(p_key) >= 32
         and exists (select 1 from private.app_secrets where name = 'pickle_travel_write' and value = p_key);
$$;
revoke all on function private.pickle_key_ok(text) from public;

create or replace function public.upsert_trip_pickle_notes(p_key text, p_trip_id bigint, p_notes text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v_id bigint;
begin
  if not private.pickle_key_ok(p_key) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if p_trip_id is null then
    return jsonb_build_object('ok', false, 'error', 'trip_id_required');
  end if;
  update public.travel_plans
     set pickle_notes = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_trip_id and deleted_at is null
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'trip_id', p_trip_id);
  end if;
  return jsonb_build_object('ok', true, 'trip_id', v_id);
end $$;

create or replace function public.upsert_trip_by_pickle(
  p_key text,
  p_trip_id bigint default null,
  p_title text default null,
  p_start_date date default null,
  p_end_date date default null,
  p_memo text default null,
  p_flight_info text default null,
  p_lodging_info text default null,
  p_transport_info text default null,
  p_pickle_notes text default null
) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v_id bigint; v_title text;
begin
  if not private.pickle_key_ok(p_key) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if p_trip_id is null then
    v_title := nullif(btrim(coalesce(p_title, '')), '');
    if v_title is null then
      return jsonb_build_object('ok', false, 'error', 'title_required');
    end if;
    insert into public.travel_plans(title, start_date, end_date, memo, flight_info, lodging_info, transport_info, pickle_notes, writer)
    values (v_title, p_start_date, p_end_date, p_memo, p_flight_info, p_lodging_info, p_transport_info,
            nullif(btrim(coalesce(p_pickle_notes, '')), ''), '피클')
    returning id into v_id;
    return jsonb_build_object('ok', true, 'trip_id', v_id, 'created', true);
  end if;
  update public.travel_plans set
    title          = coalesce(nullif(btrim(coalesce(p_title, '')), ''), title),
    start_date     = coalesce(p_start_date, start_date),
    end_date       = coalesce(p_end_date, end_date),
    memo           = case when p_memo           is null then memo           else nullif(btrim(p_memo), '') end,
    flight_info    = case when p_flight_info    is null then flight_info    else nullif(btrim(p_flight_info), '') end,
    lodging_info   = case when p_lodging_info   is null then lodging_info   else nullif(btrim(p_lodging_info), '') end,
    transport_info = case when p_transport_info is null then transport_info else nullif(btrim(p_transport_info), '') end,
    pickle_notes   = case when p_pickle_notes   is null then pickle_notes   else nullif(btrim(p_pickle_notes), '') end
  where id = p_trip_id and deleted_at is null
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'trip_id', p_trip_id);
  end if;
  return jsonb_build_object('ok', true, 'trip_id', v_id, 'created', false);
end $$;

create or replace function public.upsert_trip_day_by_pickle(p_key text, p_trip_id bigint, p_day_date date, p_memo text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v_id bigint;
begin
  if not private.pickle_key_ok(p_key) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if p_trip_id is null or p_day_date is null then
    return jsonb_build_object('ok', false, 'error', 'trip_id_and_date_required');
  end if;
  if not exists (select 1 from public.travel_plans where id = p_trip_id and deleted_at is null) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'trip_id', p_trip_id);
  end if;
  insert into public.travel_day_plans(trip_id, day_date, memo, writer, deleted_at)
  values (p_trip_id, p_day_date, nullif(btrim(coalesce(p_memo, '')), ''), '피클', null)
  on conflict (trip_id, day_date) do update
    set memo = excluded.memo, writer = excluded.writer, deleted_at = null
  returning id into v_id;
  return jsonb_build_object('ok', true, 'trip_id', p_trip_id, 'day_date', p_day_date, 'id', v_id);
end $$;

revoke all on function public.upsert_trip_pickle_notes(text,bigint,text) from public;
revoke all on function public.upsert_trip_by_pickle(text,bigint,text,date,date,text,text,text,text,text) from public;
revoke all on function public.upsert_trip_day_by_pickle(text,bigint,date,text) from public;
grant execute on function public.upsert_trip_pickle_notes(text,bigint,text) to anon, authenticated;
grant execute on function public.upsert_trip_by_pickle(text,bigint,text,date,date,text,text,text,text,text) to anon, authenticated;
grant execute on function public.upsert_trip_day_by_pickle(text,bigint,date,text) to anon, authenticated;

notify pgrst, 'reload schema';
