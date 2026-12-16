/* 가계부 확장(jse) 화면 테스트 — 여행 상세 맨 위 전환 탭(입력 및 지출 / 정보 추천), v42
 *
 * 실행:  npm install   (jsdom 한 번 설치)
 *        npm test
 *
 * 실제 index.html 과 app.js 를 jsdom 에 그대로 올려서 확인합니다.
 * Supabase 는 네트워크를 타지 않도록 가짜(stub)로 바꾸고, 화면 그리는 함수만 부릅니다.
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

let failures = 0;
let checks = 0;
function ok(name, cond, detail) {
  checks++;
  if (cond) return console.log(`  ✓ ${name}`);
  failures++;
  console.log(`  ✗ ${name}${detail === undefined ? "" : `\n      → ${JSON.stringify(detail)}`}`);
}
function group(name) {
  console.log(`\n[${name}]`);
}

/* ── 가짜 Supabase: 조회는 늘 빈 값, 실시간은 아무 일도 하지 않음 ─────────────── */
function stubClient() {
  const empty = () => Promise.resolve({ data: [], error: null });
  const chain = new Proxy(
    {},
    {
      get(_, key) {
        if (key === "then") return (res, rej) => empty().then(res, rej);
        if (key === "maybeSingle" || key === "single") return () => Promise.resolve({ data: null, error: null });
        if (key === "select" || key === "insert" || key === "update" || key === "upsert" || key === "delete") return () => chain;
        if (key === "eq" || key === "is" || key === "order" || key === "limit" || key === "neq") return () => chain;
        return () => chain;
      },
    }
  );
  const channel = { on: () => channel, subscribe: () => channel, unsubscribe: () => {} };
  return {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: () => Promise.resolve({ data: null, error: { message: "stub" } }),
      signOut: () => Promise.resolve({ error: null }),
    },
    from: () => chain,
    rpc: () => Promise.resolve({ data: null, error: null }),
    channel: () => channel,
    removeChannel: () => {},
  };
}

function loadApp() {
  let html = read("index.html");
  /* jsdom 이 CDN 스크립트를 받으러 나가지 않게 script 태그를 모두 걷어내고,
     config.js · app.js 는 아래에서 직접 넣습니다. */
  html = html.replace(/<script[\s\S]*?<\/script>/g, "");
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => {
    if (!/Not implemented|Could not parse CSS/i.test(String(e && e.message))) console.log(`  (jsdom) ${e.message}`);
  });
  const dom = new JSDOM(html, {
    url: "https://example.test/jse/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;
  window.APP_CONFIG = { SUPABASE_URL: "https://stub.supabase.co", SUPABASE_PUBLISHABLE_KEY: "stub" };
  window.supabase = { createClient: () => stubClient() };
  if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  window.HTMLElement.prototype.scrollIntoView = function () {};
  for (const proto of [window.HTMLElement.prototype, window.HTMLDialogElement && window.HTMLDialogElement.prototype].filter(Boolean)) {
    if (!proto.showModal) proto.showModal = function () { this.open = true; };
    if (!proto.close) proto.close = function () { this.open = false; };
  }

  for (const file of ["config.js", "app.js"]) {
    const s = window.document.createElement("script");
    s.textContent = read(file);
    window.document.body.append(s);
  }
  return window;
}

const window = loadApp();
const document = window.document;
/* app.js 의 state·함수는 최상위 const/function 이라 window 속성이 아닙니다.
   페이지 자신의 eval 로 꺼내 씁니다. */
const peek = (code) => window.eval(code);
const call = (code) => window.eval(code);

/* ── 테스트용 여행 ────────────────────────────────────────────────────────── */
const PICKLE_NOTES = [
  "✈ 공항 → 숙소: 리쓰린공원앞 하차 공항 리무진 약 23분·1,000엔, 도보 6~7분",
  "🍜 마쓰시타 제면소(07:00~15:00, 일 휴무) · 치쿠세이 우동 본점(10:45~14:30, 월 휴무)",
  "🗺 지도: https://map.naver.com/p/entry/place/1234",
].join("\n");
function makeTrip(extra) {
  return Object.assign(
    {
      id: 990001,
      title: "다카마쓰 2박3일",
      start_date: "2027-01-30",
      end_date: "2027-02-01",
      memo: "여권 챙기기",
      flight_info: "에어부산 BX9713(1/30 16:00→17:20) / BX9714(2/1 18:20→19:30) · KKICAP",
      flight_cost: 514200,
      pickle_notes: PICKLE_NOTES,
      writer: "진성",
    },
    extra || {}
  );
}
/* 여행 목록을 그리고, 그 카드를 돌려줍니다. */
function renderList(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];
        state.records=[];state.dayPlans=[];state.tripDayCollapsed=new Set();
        state.tripSqlNeed=false;state.tripInfoSqlNeed=false;state.tripCostSqlNeed=false;
        state.tripDetailId=null;state.tripDetailTab="edit";`);
  call("renderTrips()");
  return document.querySelector("#tripList .trip-card");
}
/* 여행 상세를 '입력 및 지출' 탭으로 그립니다. */
function renderDetail(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];
        state.tripDetailId=${JSON.stringify(trip.id)};state.tripDetailTab="edit";
        state.records=[];state.dayPlans=[];state.tripDayCollapsed=new Set();
        state.tripSqlNeed=false;state.tripInfoSqlNeed=false;state.tripCostSqlNeed=false;`);
  call("renderTripDetail()");
  return document.querySelector("#tripDetailBody");
}
/* 여행 상세를 '정보 추천' 탭으로 그립니다. */
function renderRecommend(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];
        state.tripDetailId=${JSON.stringify(trip.id)};state.tripDetailTab="recommend";
        state.records=[];state.dayPlans=[];state.tripDayCollapsed=new Set();
        state.tripSqlNeed=false;state.tripInfoSqlNeed=false;state.tripCostSqlNeed=false;`);
  call("renderTripDetail()");
  return document.querySelector("#tripDetailBody");
}

/* ── 1. 여행 카드: 단일 진입 버튼 ────────────────────────────────────────── */
group("여행 카드 단일 진입 버튼");
{
  const card = renderList(makeTrip({}));
  ok("여행 카드가 그려진다", !!card);
  const buttons = card ? [...card.querySelectorAll("button")] : [];
  const openButtons = buttons.filter((b) => b.classList.contains("trip-open-button"));
  ok("진입 버튼이 정확히 하나다", openButtons.length === 1, openButtons.map((b) => b.textContent));
  ok("진입 버튼 이름은 '일정 및 지출'", openButtons[0] && openButtons[0].textContent === "일정 및 지출", openButtons[0] && openButtons[0].textContent);
  ok("카드에 '추천 정보' 버튼을 따로 두지 않는다", !buttons.some((b) => b.textContent === "추천 정보"), buttons.map((b) => b.textContent));
  ok("옛 두 버튼 묶음(.trip-card-buttons)은 없다", !card.querySelector(".trip-card-buttons"));
  ok("별도 추천 정보 다이얼로그는 index.html 에서 걷어냈다", !document.querySelector("#tripRecommendDialog") && !read("index.html").includes("tripRecommendDialog"));
  ok("옛 openTripRecommend 코드도 정리했다", !read("app.js").includes("openTripRecommend") && !read("app.js").includes("refreshTripRecommend"));

  /* 진입 버튼 → 여행 상세가 열린다 */
  const detailDlg = document.querySelector("#tripDetailDialog");
  detailDlg.close();
  openButtons[0].click();
  ok("진입 버튼을 누르면 여행 상세가 열린다", detailDlg.open === true);
  ok("상세 제목은 여행 이름", document.querySelector("#tripDetailTitle").textContent === "다카마쓰 2박3일");
  detailDlg.close();
}

/* ── 2. 여행 상세 맨 위 전환 탭 ──────────────────────────────────────────── */
group("여행 상세 맨 위 전환 탭");
{
  const dlg = document.querySelector("#tripDetailDialog");
  dlg.close();
  const body = renderDetail(makeTrip({}));
  ok("본문 첫 요소가 탭 줄(.trip-tabs)이다 — 맨 위", body.firstElementChild && body.firstElementChild.classList.contains("trip-tabs"), body.firstElementChild && body.firstElementChild.className);
  const tabs = [...body.querySelectorAll(".trip-tabs .trip-tab")];
  ok("탭 버튼이 정확히 두 개다", tabs.length === 2, tabs.map((b) => b.textContent));
  ok("왼쪽 탭은 '입력 및 지출'", tabs[0] && tabs[0].textContent === "입력 및 지출", tabs[0] && tabs[0].textContent);
  ok("오른쪽 탭은 '정보 추천'", tabs[1] && tabs[1].textContent === "정보 추천", tabs[1] && tabs[1].textContent);
  ok("처음에는 '입력 및 지출'이 활성이다", tabs[0].classList.contains("active") && tabs[0].getAttribute("aria-selected") === "true" && tabs[1].getAttribute("aria-selected") === "false");
  ok("탭은 role=tablist/tab 로 접근 가능하다", body.querySelector(".trip-tabs").getAttribute("role") === "tablist" && tabs.every((t) => t.getAttribute("role") === "tab"));

  /* 입력 및 지출 탭 내용 */
  ok("입력 및 지출 탭: 공통 정보(내가 적는 칸)가 있다", !!body.querySelector(".trip-common") && body.querySelector(".trip-cell-caption").textContent === "내가 적는 칸");
  ok("입력 및 지출 탭: 공통 정보 입력칸이 그대로 있다", !!document.querySelector("#tripDetailFlight"));
  ok("입력 및 지출 탭: '여행 전체 지출' 카드가 그대로다", !!body.querySelector(".trip-total-card"));
  ok("입력 및 지출 탭: Day 칸이 날짜 수만큼 있다", body.querySelectorAll(".trip-day:not(.trip-outside)").length === 3, body.querySelectorAll(".trip-day").length);
  ok("입력 및 지출 탭에는 피클 정리 글이 없다", !body.querySelector(".trip-pickle-notes") && !body.querySelector(".trip-pickle-body"));
  ok("작은 '추천 정보 보기 ›' 링크 버튼은 없앴다", !body.querySelector(".trip-recommend-link") && !body.textContent.includes("추천 정보 보기"));

  /* 정보 추천 탭으로 즉시 전환 — 모달을 닫았다 열지 않는다 */
  dlg.showModal();
  const before = dlg;
  tabs[1].click();
  ok("'정보 추천'을 누르면 같은 다이얼로그가 열린 채로 남는다", dlg.open === true && before === document.querySelector("#tripDetailDialog"));
  ok("상태 tripDetailTab 이 recommend 로 바뀐다", peek("state.tripDetailTab") === "recommend");
  ok("제목은 그대로 여행 이름", document.querySelector("#tripDetailTitle").textContent === "다카마쓰 2박3일");
  const rBody = document.querySelector("#tripDetailBody");
  ok("전환 뒤에도 탭 줄이 맨 위에 있고 '정보 추천'이 활성이다", rBody.firstElementChild.classList.contains("trip-tabs") && rBody.querySelectorAll(".trip-tab")[1].classList.contains("active") && rBody.querySelectorAll(".trip-tab")[1].getAttribute("aria-selected") === "true");
  ok("정보 추천 탭: 피클 정리 글 상자가 있다", !!rBody.querySelector(".trip-pickle-notes .trip-pickle-body"));
  ok("정보 추천 탭: 피클 글이 표시된다", rBody.querySelector(".trip-pickle-body").textContent.includes("리쓰린공원앞 하차"));
  ok("정보 추천 탭: 지도 링크가 살아 있다", !!rBody.querySelector(".trip-pickle-body a[href='https://map.naver.com/p/entry/place/1234']"));
  ok("정보 추천 탭: 여행 기간 안내가 있다", /2027년/.test(rBody.querySelector(".trip-detail-meta").textContent), rBody.querySelector(".trip-detail-meta").textContent);
  ok("정보 추천 탭에서는 입력 및 지출 내용이 숨는다", !rBody.querySelector(".trip-common") && !rBody.querySelector(".trip-total-card") && !rBody.querySelector(".trip-day"));

  /* 실시간 갱신(refreshTripDetail)은 현재 탭을 유지한다 */
  call("refreshTripDetail()");
  ok("refreshTripDetail 후에도 '정보 추천' 탭이 유지된다", document.querySelector("#tripDetailBody .trip-tab.active")?.textContent === "정보 추천" && !!document.querySelector("#tripDetailBody .trip-pickle-body"), document.querySelector("#tripDetailBody .trip-tab.active")?.textContent);

  /* 다시 입력 및 지출 탭으로 */
  [...document.querySelectorAll("#tripDetailBody .trip-tab")][0].click();
  ok("'입력 및 지출'을 누르면 바로 그 내용으로 돌아온다", peek("state.tripDetailTab") === "edit" && !!document.querySelector("#tripDetailBody .trip-common") && !!document.querySelector("#tripDetailBody .trip-day") && !document.querySelector("#tripDetailBody .trip-pickle-body"));
  ok("모달은 여전히 열려 있다", dlg.open === true);

  /* 비행기·숙소 등 입력칸에 포커스가 있어도 탭 전환은 된다 */
  const tabBefore = [...document.querySelectorAll("#tripDetailBody .trip-tab")][1];
  document.querySelector("#tripDetailFlight").focus();
  tabBefore.click();
  ok("입력칸 포커스와 무관하게 탭 클릭이 동작한다", peek("state.tripDetailTab") === "recommend" && !!document.querySelector("#tripDetailBody .trip-pickle-body"));

  /* 여행을 새로 열면 기본 탭은 '입력 및 지출'로 돌아간다 */
  peek(`state.tripDetailId=990001;state.tripDetailTab="recommend";`);
  call("openTripDetail(state.trips[0])");
  ok("여행을 새로 열면 기본 탭이 '입력 및 지출'로 초기화된다", peek("state.tripDetailTab") === "edit", peek("state.tripDetailTab"));
  dlg.close();
}

/* ── 3. 정보 추천 탭: 피클 글·링크·안전성 ────────────────────────────────── */
group("정보 추천 표시");
{
  const notes = [
    "공항 → 숙소: A21 버스 40분 (https://map.naver.com/p/entry/place/1234)",
    "",
    "숙소 주변 맛집: 침차이키 (https://www.openrice.com/zh/hongkong/r-1234).",
    "물어본 가게: https://maps.google.com/?q=22.3,114.1",
  ].join("\n");
  const body = renderRecommend(makeTrip({ pickle_notes: notes }));
  ok("본문 맨 위 탭 줄 아래에 여행 기간 안내가 있다", /2027년/.test(body.querySelector(".trip-detail-meta").textContent), body.querySelector(".trip-detail-meta").textContent);
  const textBox = body.querySelector(".trip-pickle-body");
  ok("글 상자가 하나 있다", !!textBox);
  ok("빈 안내 문구는 없다", !body.querySelector(".trip-pickle-empty"));
  const anchors = [...textBox.querySelectorAll("a")];
  ok("주소 3개가 모두 링크가 됐다", anchors.length === 3, anchors.map((a) => a.getAttribute("href")));
  ok("지도 링크가 그대로 들어간다", anchors[0].getAttribute("href") === "https://map.naver.com/p/entry/place/1234", anchors[0].getAttribute("href"));
  ok("문장 끝 마침표는 링크에 들어가지 않는다", anchors[1].getAttribute("href") === "https://www.openrice.com/zh/hongkong/r-1234", anchors[1].getAttribute("href"));
  ok("마침표는 글자로 남는다", textBox.textContent.includes("r-1234)."));
  ok("링크는 새 탭으로 열린다", anchors.every((a) => a.target === "_blank" && a.rel === "noopener noreferrer"));
  ok("줄바꿈이 살아 있다", textBox.textContent.includes("숙소 주변 맛집"), textBox.textContent.slice(0, 60));
  ok("pre-wrap 스타일로 줄바꿈을 보여 준다", read("style.css").includes(".trip-pickle-body{white-space:pre-wrap"));
  ok("긴 글·긴 주소도 폭을 넘지 않게 줄바꿈을 강제한다", /\.trip-detail-body \.trip-pickle-body\{[^}]*overflow-wrap:anywhere/.test(read("style.css")), null);
  ok("링크에도 줄바꿈 규칙이 있다", /\.trip-detail-body \.trip-pickle-body a\{[^}]*word-break:break-all/.test(read("style.css")), null);
  ok("앵커 href 가 절대 주소로 해석된다", anchors[0].href === "https://map.naver.com/p/entry/place/1234", anchors[0].href);
  ok("추천 정보 상자는 상세 폭 안에서 넘치지 않게 잘린다", /\.trip-detail-body \.trip-pickle-notes\{[^}]*max-width:100%[^}]*overflow:hidden/.test(read("style.css")), null);
}

/* ── 4. 저장된 글이 코드로 실행되지 않는다(XSS) ───────────────────────────── */
group("링크·글 안전성");
{
  const evil = [
    '<script>window.__xss=1<\/script>',
    '<img src=x onerror="window.__xss=2">',
    '<b onmouseover="window.__xss=3">굵게</b>',
    'javascript:window.__xss=4',
    'https://ok.example.com/a" onmouseover="window.__xss=5',
  ].join("\n");
  const body = renderRecommend(makeTrip({ pickle_notes: evil }));
  const cell = body.querySelector(".trip-pickle-notes");
  ok("script 요소가 생기지 않는다", cell.querySelectorAll("script").length === 0);
  ok("img 요소가 생기지 않는다", cell.querySelectorAll("img").length === 0);
  ok("b 요소(HTML 해석)가 생기지 않는다", cell.querySelectorAll("b").length === 0);
  ok("on* 속성을 가진 요소가 없다", [...cell.querySelectorAll("*")].every((el) => [...el.attributes].every((a) => !/^on/i.test(a.name))));
  ok("코드가 실행되지 않았다", window.__xss === undefined, window.__xss);
  const hrefs = [...cell.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  ok("javascript: 는 링크가 되지 않는다", hrefs.every((h) => /^https?:\/\//i.test(h)), hrefs);
  ok("주소에 섞인 따옴표가 속성으로 새지 않는다", hrefs.every((h) => !h.includes('"')), hrefs);
  ok("넣은 글은 글자로 보인다", cell.textContent.includes("<script>window.__xss=1</script>"), cell.textContent.slice(0, 80));
}

/* ── 5. 피클 글이 없을 때 · 칸이 없는 DB ─────────────────────────────────── */
group("비어 있을 때 안내");
{
  const EMPTY = "아직 피클이 정리한 정보가 없어요. 공항 이동편, 숙소 주변 맛집, 일정 등을 물어보면 여기에 채워집니다.";
  let body = renderRecommend(makeTrip({ pickle_notes: null }));
  let empty = body.querySelector(".trip-pickle-empty");
  ok("pickle_notes 가 null 이면 안내 문구", !!empty && empty.textContent === EMPTY);
  body = renderRecommend(makeTrip({ pickle_notes: "   \n  " }));
  ok("공백만 있으면 안내 문구", body.querySelector(".trip-pickle-empty") && body.textContent.includes("아직 피클이 정리한 정보가 없어요"));
  const noColumn = makeTrip({});
  delete noColumn.pickle_notes;
  body = renderRecommend(noColumn);
  ok("pickle_notes 칸이 없는 DB 에서도 화면이 깨지지 않는다", !!body.querySelector(".trip-pickle-empty"));
  ok("그때도 탭과 제목은 나온다", document.querySelector("#tripDetailTitle").textContent.includes("다카마쓰") && body.querySelectorAll(".trip-tab").length === 2);
}

/* ── 6. 가로 넘침 방지 규칙 ─────────────────────────────────────────────── */
group("모바일 가로 넘침");
{
  const css = read("style.css");
  ok("목록 칸은 내용보다 작아질 수 있다(.list>*)", css.includes(".list>*{min-width:0;max-width:100%}"));
  ok("여행 카드가 화면 폭을 넘지 않는다", /\.trip-card\{[^}]*min-width:0[^}]*max-width:100%/.test(css), null);
  ok("카드가 넘치는 내용을 밖으로 흘리지 않는다", /\.trip-card\{[^}]*overflow:hidden/.test(css), null);
  ok("메모는 어디서나 줄바꿈된다", /\.trip-card p\{[^}]*overflow-wrap:anywhere/.test(css), null);
  ok("긴 한 줄 정보는 카드 폭 안에서만 말줄임된다", /\.trip-card \.trip-card-info\{max-width:100%;min-width:0\}/.test(css), null);
  ok("카드 진입 버튼은 폭을 넘지 않는다", /\.trip-card \.trip-open-button\{[^}]*min-width:0[^}]*max-width:100%/.test(css), null);
  ok("카드 안 버튼 줄은 줄바꿈을 허용한다", /\.trip-card \.card-actions\{flex-wrap:wrap/.test(css), null);
  ok("탭 두 개가 1:1 칸으로 나란히 놓인다", /\.trip-tabs\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/.test(css), null);
  ok("탭 버튼은 폭을 넘지 않게 줄어든다", /\.trip-tab\{[^}]*min-width:0[^}]*overflow:hidden[^}]*text-overflow:ellipsis/.test(css), null);
}

/* ── 7. 버전 올림(폰 WebView 캐시) ──────────────────────────────────────── */
group("캐시 버전");
{
  const html = read("index.html");
  const sw = read("service-worker.js");
  ok("index.html 이 style.css?v=42 을 부른다", html.includes("./style.css?v=42"));
  ok("index.html 이 app.js?v=42 을 부른다", html.includes("./app.js?v=42"));
  ok("서비스워커 캐시 이름이 v42 다", sw.includes("our-couple-v42"));
  ok("서비스워커 파일 목록도 v42 다", sw.includes("./style.css?v=42") && sw.includes("./app.js?v=42"));
  ok("옛 v41 버전 표기는 남아 있지 않다", !html.includes("?v=41") && !sw.includes("v41") && !sw.includes("?v=41"));
}

/* ── 8. 틀린 입력·경계값 ────────────────────────────────────────────────── */
group("글 나누기 경계");
{
  const parts = call(`tripNoteParts("앞 (https://a.example.com/x) 뒤")`);
  ok("괄호로 감싼 주소도 링크가 된다", parts.some((p) => p.href === "https://a.example.com/x"), parts);
  const tail = parts.slice(2).map((p) => p.text).join("");
  ok("링크 앞뒤 글자가 남는다", parts[0].text === "앞 (" && tail === ") 뒤", parts);
  ok("주소가 없으면 글자 하나", call(`tripNoteParts("그냥 글").length`) === 1);
  ok("빈 글은 빈 배열", call(`tripNoteParts("").length`) === 0);
  ok("http 도 링크가 된다", call(`tripNoteParts("http://a.example.com").some(p=>p.href==="http://a.example.com")`));
  ok("ftp: 는 링크가 아니다", call(`tripNoteParts("ftp://a.example.com").every(p=>!p.href)`));
}

console.log(`\n${failures ? "실패" : "통과"}: ${checks - failures}/${checks} 확인`);
process.exit(failures ? 1 : 0);
