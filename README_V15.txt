가계부 확장 V15 — 여행 상세 맨 위 두 칸(내가 적는 칸 · 피클이 채우는 칸) + 피클 쓰기 함수

1. DB 준비
   Supabase 대시보드 > SQL Editor 에서 setup_v13.sql 을 한 번 실행합니다.
   · travel_plans 에 pickle_notes(글) 칸이 생깁니다.
   · 피클이 여행 일정을 직접 넣을 때 쓰는 함수 3개가 생깁니다(키가 맞아야만 동작).
   · 실행하지 않아도 앱은 그대로 뜨고, 두 번째 칸에 안내 문구만 보입니다.
   · setup_v13.sql 안의 비밀키 값은 SQL 편집기에서 따로 넣습니다(공개 저장소에는 넣지 않음).

2. 화면에서 달라진 점
   여행 탭 → 여행 카드 → [일정·지출 보기] 를 열면 맨 위가 두 칸입니다.
   (1) ① 내가 적는 칸 — 지금까지처럼 진성님이 직접 적습니다.
       비행기 · 숙소 · 교통편 한 줄과 금액, 여행 전체 메모, [공통 정보 저장].
   (2) ② 피클이 채우는 칸 — 제목 '피클 정리 정보'.
       피클이 정리해 넣은 글이 줄바꿈 그대로 보입니다.
       · 도착 공항 → 숙소 가는 방법, 숙소 주변 맛집, 말해 둔 일정, 물어본 가게 위치 등
       · 글 안의 https:// 주소는 눌러서 바로 열립니다(지도·가게 페이지). 새 탭으로 열립니다.
       · 글은 글자로만 그려서, 안에 <script> 나 onclick 같은 게 있어도 실행되지 않습니다.
       · 비어 있으면 "아직 피클이 정리한 정보가 없어요. 공항 이동편, 숙소 주변 맛집, 일정 등을
         물어보면 여기에 채워집니다." 라고 나옵니다.
   두 칸은 폰 화면에서 위아래로, 넓은 화면에서는 옆으로 놓입니다.
   그 아래 '여행 전체 지출', '일자별 일정·지출' 은 예전과 같습니다.

3. 캐시
   index.html 의 style.css/app.js 에 ?v=39, service-worker 캐시 our-couple-v39-trip-pickle.
   APK 재빌드는 필요 없습니다(android/** 변경 없음). 앱을 완전히 껐다 켜면 새 화면이 뜹니다.

4. 피클이 쓰는 방법(진성님이 시키면 피클이 REST 로 넣습니다)
   POST https://qrcfwedbmlsrhgmgwqya.supabase.co/rest/v1/rpc/upsert_trip_pickle_notes
   body {"p_key":"<비밀키>","p_trip_id":<여행 id>,"p_notes":"<정리한 글>"}
   · 새 여행 만들기/고치기: upsert_trip_by_pickle
   · 날짜별 메모: upsert_trip_day_by_pickle
   키가 틀리면 {"ok":false,"error":"unauthorized"} 만 돌아오고 아무것도 바뀌지 않습니다.

5. 되돌리기
   setup_v13.sql 맨 위 주석의 '되돌리는 방법' 참고. 이전 커밋으로 되돌리면 화면은 예전으로 돌아갑니다.

6. 화면 테스트
   npm install && npm test  (jsdom)
   tests/trip-pickle-notes.test.js — 두 칸 구조, 피클 글·지도 링크 표시, 마침표·괄호 처리,
   <script>·on* 같은 글이 실행되지 않는지, 칸이 비었을 때 안내, pickle_notes 칼럼이 없는 DB.
   결과: 통과 40/40 확인.
