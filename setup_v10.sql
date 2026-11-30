-- 가계부 확장 V10: 여행 상세(일자별 메모) + 여행 지출을 가계부에 연결
--
-- 실행 방법: Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 복사해 실행하세요.
--   (setup.sql 을 다시 실행해도 7번 항목에 같은 내용이 들어 있어 결과가 같습니다.)
--   ⚠ 앱 코드를 병합하기 **전에** 먼저 실행해 주세요. 컬럼/테이블이 없으면
--      여행 상세 화면에서 '저장하지 못했습니다' 라는 안내가 나옵니다.
--   옛 앱은 새 테이블·새 컬럼을 무시하므로 먼저 실행해도 기존 화면은 그대로입니다.
--
-- 여러 번 실행해도 안전합니다(if not exists). 기존 데이터는 지워지지 않습니다.
-- 하는 일:
--   1) travel_day_plans  : 여행 상세의 날짜 칸 메모 (여행 1개 = 날짜별 한 줄)
--   2) couple_items.trip_id : 여행 상세에서 넣은 지출을 가계부 레코드에 연결
--      (지출 금액·내용은 couple_items 한 곳에만 저장합니다. 중복 저장 없음)
--   3) 두 테이블 변경에 대한 RLS·권한·Realtime 을 기존 setup.sql 과 같은 패턴으로 맞춤
--
-- 되돌리는 방법(필요할 때만, 되돌리면 여행 상세의 날짜 칸 메모와 지출-여행 연결이 사라집니다.
-- 가계부 지출 금액 자체는 couple_items 에 그대로 남습니다):
--   drop table if exists public.travel_day_plans;
--   alter table public.couple_items drop column if exists trip_id;
--   notify pgrst, 'reload schema';
--   (테이블을 지우면 supabase_realtime publication 에서도 자동으로 빠집니다.)

-- 1) 여행 날짜 칸 메모 -------------------------------------------------------
-- trip_id 는 travel_plans.id 와 같은 타입(bigint identity)입니다.
create table if not exists public.travel_day_plans(
  id bigint generated always as identity primary key,
  trip_id bigint not null references public.travel_plans(id) on delete cascade,
  day_date date not null,
  memo text,
  writer text,
  created_at timestamptz default now(),
  deleted_at timestamptz
);

-- 한 여행의 같은 날짜 칸은 한 줄만 존재합니다. (앱은 이 기준으로 upsert)
create unique index if not exists travel_day_plans_trip_day_key
  on public.travel_day_plans(trip_id, day_date);

create index if not exists travel_day_plans_trip_idx
  on public.travel_day_plans(trip_id);

-- 2) 여행 지출 → 가계부 연결 --------------------------------------------------
-- 기존 가계부 행은 trip_id 가 null 로 남습니다(하위 호환). 여행을 완전히 삭제하면
-- 연결만 끊고 지출 기록은 가계부에 그대로 남깁니다(on delete set null).
alter table public.couple_items
  add column if not exists trip_id bigint references public.travel_plans(id) on delete set null;

create index if not exists couple_items_trip_idx
  on public.couple_items(trip_id);

-- 3) 보안: 로그인한 사용자만 읽기/쓰기 (setup.sql 과 같은 정책 이름·패턴) -----------
alter table public.travel_day_plans enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='travel_day_plans' loop
    execute format('drop policy %I on public.travel_day_plans',p.policyname);
  end loop;
  execute 'create policy "members only" on public.travel_day_plans for all to authenticated using (true) with check (true)';
  execute 'revoke all on public.travel_day_plans from anon';
  execute 'grant select, insert, update, delete on public.travel_day_plans to authenticated';
end $$;

-- 새 identity 시퀀스(travel_day_plans_id_seq) 사용 권한
grant usage, select on all sequences in schema public to authenticated;

-- 4) 실시간 동기화 -----------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.travel_day_plans;
exception when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
