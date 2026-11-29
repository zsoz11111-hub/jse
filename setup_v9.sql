-- 가계부 확장 V9: 폰 캘린더 일정 가져오기 (xsox123@gmail.com 만)
-- 기존 schedule_events 테이블을 그대로 사용하고 컬럼만 추가합니다. 기존 데이터는 지워지지 않으며,
-- 여러 번 실행해도 안전합니다. setup.sql 의 6번 항목과 같은 내용입니다.
--
-- 실행 시점: 코드를 병합하기 전에 실행해도 됩니다(옛 앱은 새 컬럼을 무시).

alter table public.schedule_events
  add column if not exists external_uid text,        -- 폰 일정 고유 키 (멱등 upsert 기준)
  add column if not exists external_calendar text,   -- 캘린더 표시 이름 (예: xsox123@gmail.com)
  add column if not exists device_key text;          -- 어느 기기에서 가져왔는지

-- 같은 폰 일정이 두 번 들어가지 않게 합니다.
-- Postgres 유니크 인덱스는 NULL 을 서로 다른 값으로 취급하므로, 앱에서 직접 만든 일정
-- (external_uid is null)은 몇 개든 공존합니다.
-- ⚠ 부분 인덱스(where 절)로 만들면 PostgREST upsert 의 onConflict 와 맞지 않습니다. 전체 인덱스로 만드세요.
create unique index if not exists schedule_events_external_uid_key
  on public.schedule_events(external_uid);

create index if not exists schedule_events_start_date_idx
  on public.schedule_events(start_date);

notify pgrst, 'reload schema';
