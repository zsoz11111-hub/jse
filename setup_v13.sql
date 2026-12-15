-- 가계부 확장 V15(setup_v13): 여행 상세 두 번째 칸 '피클 정리 정보' + 피클이 직접 넣는 쓰기 함수
--
-- 실행 방법: Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여 실행하세요.
-- 여러 번 실행해도 안전합니다(if not exists / create or replace). 기존 데이터는 그대로 남습니다.
--
-- 하는 일:
--   1) travel_plans 에 pickle_notes (text) 컬럼 추가
--      - 여행 상세 맨 위 두 번째 칸에 그대로 보이는 글입니다. 비어 있으면 앱이 안내 문구를 보여 줍니다.
--   2) private.app_secrets 에 'pickle_travel_write' 비밀키를 확인하는 쓰기 함수 3개 추가
--      - 진성님 대신 피클이 여행 일정을 넣을 때 쓰는 함수입니다. 앱 화면은 이 함수를 쓰지 않습니다.
--      - 키가 맞지 않으면 아무것도 바꾸지 않고 {"ok":false,"error":"unauthorized"} 만 돌려줍니다.
--      · public.upsert_trip_pickle_notes(p_key, p_trip_id, p_notes)
--          여행 한 건의 pickle_notes 만 바꿉니다. (두 번째 칸 내용 채우기)
--      · public.upsert_trip_by_pickle(p_key, p_trip_id, p_title, p_start_date, p_end_date,
--                                     p_memo, p_flight_info, p_lodging_info, p_transport_info,
--                                     p_pickle_notes)
--          p_trip_id 가 없으면 새 여행을 만들고, 있으면 준 값만 바꿉니다.
--          (넘기지 않은 인자는 그대로 두고, 빈 문자열 ''을 주면 그 칸을 비웁니다.)
--      · public.upsert_trip_day_by_pickle(p_key, p_trip_id, p_day_date, p_memo)
--          일자별 메모(travel_day_plans)를 한 줄로 넣거나 바꿉니다.
--   3) PostgREST 스키마 캐시를 새로 고칩니다(notify pgrst).
--
-- 비밀키 넣는 방법(이 파일에는 실제 값을 절대 넣지 않습니다. 공개 저장소입니다):
--   48자리 hex 를 하나 만들어 아래처럼 한 번만 넣으면 됩니다(여러 번 실행해도 마지막 값으로 바뀝니다).
--   insert into private.app_secrets(name, value) values ('pickle_travel_write', '<48자리_키>')
--     on conflict(name) do update set value = excluded.value;
--   · 키를 바꾸면 예전 키로는 더 이상 쓸 수 없습니다.
--   · 앱(pickle://, 브라우저)에는 이 값이 들어가지 않습니다. 서버 안에서만 씁니다.
--
-- 권한·RLS: travel_plans·travel_day_plans 의 기존 정책("members only", authenticated 만 허용)은
-- 그대로이고, 위 함수만 security definer 로 키를 확인한 뒤 대신 씁니다.
-- anon 에는 이 세 함수의 실행 권한만 주고, 테이블 권한은 주지 않습니다.
--
-- 이 SQL 을 실행하지 않아도 앱은 깨지지 않습니다. 그때는 두 번째 칸이 안내 문구만 보여 주고
-- (칸 자체는 그대로 있습니다) 나머지 여행 기능은 평소대로 동작합니다.
--
-- 되돌리는 방법(필요할 때만, 되돌리면 피클이 정리한 글이 사라집니다):
--   drop function if exists public.upsert_trip_pickle_notes(text,bigint,text);
--   drop function if exists public.upsert_trip_by_pickle(text,bigint,text,date,date,text,text,text,text,text);
--   drop function if exists public.upsert_trip_day_by_pickle(text,bigint,date,text);
--   delete from private.app_secrets where name = 'pickle_travel_write';
--   alter table public.travel_plans drop column if exists pickle_notes;
--   notify pgrst, 'reload schema';

-- 1) 두 번째 칸에 보일 글 ------------------------------------------------------
alter table public.travel_plans
  add column if not exists pickle_notes text;

create schema if not exists private;
create table if not exists private.app_secrets(name text primary key, value text not null);
revoke all on schema private from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;

-- 2) 키를 확인하는 쓰기 함수 ----------------------------------------------------
-- 키가 비었거나 틀리면 false. 함수 안에서만 쓰는 도우미입니다.
create or replace function private.pickle_key_ok(p_key text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select p_key is not null and length(p_key) >= 32
         and exists (select 1 from private.app_secrets where name = 'pickle_travel_write' and value = p_key);
$$;
revoke all on function private.pickle_key_ok(text) from public;

-- 2-1) 한 여행의 pickle_notes(두 번째 칸 글) 바꾸기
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

-- 2-2) 여행 만들기 / 고치기 (넘긴 칸만 바뀝니다)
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

  -- 고치기: null 로 온 인자는 건드리지 않고, '' 을 주면 그 칸을 비웁니다.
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

-- 2-3) 일자별 메모(travel_day_plans) 넣기·바꾸기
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
