-- 가계부 확장 V12: 여행 공통정보에 금액(비행기·숙소·교통편) + 가계부 연동 표시
--
-- 실행 방법: Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여 실행하세요.
-- 여러 번 실행해도 안전합니다(if not exists). 기존 데이터는 그대로 남습니다.
--
-- 하는 일:
--   1) travel_plans 에 flight_cost / lodging_cost / transport_cost (bigint, 원 단위) 컬럼 추가
--      - 비행기, 숙소, 교통편 한 줄 옆에 적는 금액입니다. 비어 있으면 null(금액 없음).
--      - 옛 여행 행은 세 컬럼이 null 로 남고, 앱은 빈 칸으로 보여줍니다.
--   2) couple_items 에 trip_cost_key (text) 컬럼 추가
--      - 여행 공통 금액은 가계부(couple_items)에도 한 줄씩 같이 저장해 가계부 탭에서 보이게 합니다.
--      - 이 값이 'flight' / 'lodging' / 'transport' 인 행이 여행 공통 경비이고,
--        null 인 행은 일별 지출입니다. 앱은 이 구분으로 여행 상세 합계를 이중으로 더하지 않습니다.
--   3) (trip_id, trip_cost_key) 유니크 인덱스: 한 여행의 같은 공통 경비가 두 줄 쌓이지 않게 합니다.
--      - 일별 지출은 trip_cost_key 가 null 이고, Postgres 에서 null 은 서로 다르게 보므로 여러 건이 공존합니다.
--   4) PostgREST 스키마 캐시를 새로 고칩니다(notify pgrst).
--
-- 권한·RLS: travel_plans·couple_items 의 기존 정책("members only", authenticated 만 허용)이
-- 새 컬럼에도 그대로 적용되므로 따로 만들 필요가 없습니다.
--
-- 이 SQL 을 실행하지 않아도 앱은 깨지지 않습니다. 그때는 금액 칸만 숨기고
-- 비행기·숙소·교통편 한 줄과 나머지 여행 기능(메모, 일자별 일정·지출)은 평소대로 동작합니다.
--
-- 되돌리는 방법(필요할 때만, 되돌리면 적어 둔 금액이 사라집니다):
--   drop index if exists public.couple_items_trip_cost_key;
--   alter table public.couple_items drop column if exists trip_cost_key;
--   alter table public.travel_plans
--     drop column if exists flight_cost,
--     drop column if exists lodging_cost,
--     drop column if exists transport_cost;
--   notify pgrst, 'reload schema';

alter table public.travel_plans
  add column if not exists flight_cost bigint,
  add column if not exists lodging_cost bigint,
  add column if not exists transport_cost bigint;

alter table public.couple_items
  add column if not exists trip_cost_key text;

create unique index if not exists couple_items_trip_cost_key
  on public.couple_items(trip_id, trip_cost_key);

notify pgrst, 'reload schema';
