-- 가계부 확장 V11: 여행 공통정보를 비행기 · 숙소 · 교통편으로 나눠 저장
--
-- 실행 방법: Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여 실행하세요.
-- 여러 번 실행해도 안전합니다(if not exists). 기존 데이터는 그대로 남습니다.
--
-- 하는 일:
--   1) travel_plans 에 flight_info / lodging_info / transport_info (text) 컬럼 추가
--      - 비행기, 숙소, 교통편을 memo(여행 전체 메모)와 따로 저장합니다.
--      - 옛 여행 행은 세 컬럼이 null 로 남고, 앱은 빈 칸으로 보여줍니다.
--   2) PostgREST 스키마 캐시를 새로 고칩니다(notify pgrst).
--
-- 권한·RLS: travel_plans 의 기존 정책("members only", authenticated 만 허용)이
-- 새 컬럼에도 그대로 적용되므로 따로 만들 필요가 없습니다.
--
-- 이 SQL 을 실행하지 않아도 앱은 깨지지 않습니다. 그때는 비행기·숙소·교통편 칸만
-- 숨기고 나머지 여행 기능(메모, 일자별 일정·지출)은 평소대로 동작합니다.
--
-- 되돌리는 방법(필요할 때만, 되돌리면 세 칸에 적은 내용이 사라집니다):
--   alter table public.travel_plans
--     drop column if exists flight_info,
--     drop column if exists lodging_info,
--     drop column if exists transport_info;
--   notify pgrst, 'reload schema';

alter table public.travel_plans
  add column if not exists flight_info text,
  add column if not exists lodging_info text,
  add column if not exists transport_info text;

notify pgrst, 'reload schema';
