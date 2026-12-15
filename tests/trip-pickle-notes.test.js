/* 가계부 확장(jse) 화면 테스트 — 여행 카드 버튼 두 개(일정 및 지출 / 추천 정보) + 추천 정보 화면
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
        state.tripDetailId=null;state.tripRecommendId=null;`);
  call("renderTrips()");
  return document.querySelector("#tripList .trip-card");
}
function renderDetail(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];
        state.tripDetailId=${JSON.stringify(trip.id)};
        state.records=[];state.dayPlans=[];state.tripDayCollapsed=new Set();
        state.tripSqlNeed=false;state.tripInfoSqlNeed=false;state.tripCostSqlNeed=false;`);
  call("renderTripDetail()");
  return document.querySelector("#tripDetailBody");
}
function renderRecommend(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];state.records=[];state.dayPlans=[];`);
  call(`openTripRecommend(state.trips[0])`);
  return document.querySelector("#tripRecommendBody");
}

/* ── 1. 여행 카드: 버튼 두 개가 나란히 ──────────────────────────────────── */
group("여행 카드 버튼 두 개");
{
  const card = renderList(makeTrip({}));
  ok("여행 카드가 그려진다", !!card);
  const buttons = card ? card.querySelector(".trip-card-buttons") : null;
  ok("카드 안에 버튼 묶음이 있다", !!buttons);
  const labels = buttons ? [...buttons.querySelectorAll("button")].map((b) => b.textContent) : [];
  ok("버튼이 정확히 두 개다", labels.length === 2, labels);
  ok("왼쪽 버튼이 '일정 및 지출'", labels[0] === "일정 및 지출", labels[0]);
  ok("오른쪽 버튼이 '추천 정보'", labels[1] === "추천 정보", labels[1]);
  ok("옛 버튼 이름('일정·지출 보기')은 사라졌다", !read("app.js").includes("일정·지출 보기"));

  /* 추천 정보 버튼 → 전용 화면 */
  const dlg = document.querySelector("#tripRecommendDialog");
  ok("추천 정보 전용 화면(dialog)이 index.html 에 있다", !!dlg);
  buttons.querySelectorAll("button")[1].click();
  ok("추천 정보를 누르면 전용 화면이 열린다", dlg.open === true);
  ok("전용 화면 제목에 여행 이름이 들어간다", document.querySelector("#tripRecommendTitle").textContent === "다카마쓰 2박3일 · 추천 정보", document.querySelector("#tripRecommendTitle").textContent);
  ok("전용 화면에 글 상자가 있다", !!document.querySelector("#tripRecommendBody .trip-pickle-body"));
  ok("전용 화면에 지도 링크가 살아 있다", !!document.querySelector("#tripRecommendBody a[href='https://map.naver.com/p/entry/place/1234']"));
  ok("전용 화면이 스크롤되는 상자다(edit-dialog 클래스)", dlg.classList.contains("edit-dialog"));

  /* 일정 및 지출 버튼 → 기존 여행 상세 */
  dlg.close();
  document.querySelector("#tripDetailDialog").close();
  buttons.querySelectorAll("button")[0].click();
  const detail = document.querySelector("#tripDetailDialog");
  ok("일정 및 지출을 누르면 여행 상세가 열린다", detail.open === true);
  ok("상세 제목은 여행 이름", document.querySelector("#tripDetailTitle").textContent === "다카마쓰 2박3일");
}

/* ── 2. 추천 정보 화면: 피클 글·링크·안전성 ──────────────────────────────── */
group("추천 정보 표시");
{
  const notes = [
    "공항 → 숙소: A21 버스 40분 (https://map.naver.com/p/entry/place/1234)",
    "",
    "숙소 주변 맛집: 침차이키 (https://www.openrice.com/zh/hongkong/r-1234).",
    "물어본 가게: https://maps.google.com/?q=22.3,114.1",
  ].join("\n");
  const body = renderRecommend(makeTrip({ pickle_notes: notes }));
  ok("본문 맨 위에 여행 기간 안내가 있다", /2027년/.test(body.querySelector(".trip-recommend-meta").textContent), body.querySelector(".trip-recommend-meta").textContent);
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
  ok("긴 글도 폭을 넘지 않게 줄바꿈을 강제한다", /\.trip-recommend-body \.trip-pickle-body\{[^}]*overflow-wrap:anywhere/.test(read("style.css")), null);
  ok("앵커 href 가 절대 주소로 해석된다", anchors[0].href === "https://map.naver.com/p/entry/place/1234", anchors[0].href);
}

/* ── 3. 저장된 글이 코드로 실행되지 않는다(XSS) ───────────────────────────── */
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

/* ── 4. 피클 글이 없을 때 · 칸이 없는 DB ─────────────────────────────────── */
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
  ok("그때도 제목은 나온다", document.querySelector("#tripRecommendTitle").textContent.includes("다카마쓰"));
}

/* ── 5. 일정 및 지출 상세에서는 피클 칸을 걷어냈다 ────────────────────────── */
group("일정 및 지출 상세 정리");
{
  const body = renderDetail(makeTrip({}));
  ok("상세에 피클 정리 정보 칸이 없다", !body.querySelector(".trip-pickle-notes"), [...body.querySelectorAll("section")].map((s) => s.className));
  ok("공통 정보(내가 적는 칸)는 그대로다", !!body.querySelector(".trip-common"));
  ok("공통 정보 이름표는 '내가 적는 칸'", body.querySelector(".trip-cell-caption").textContent === "내가 적는 칸", body.querySelector(".trip-cell-caption").textContent);
  ok("공통 정보 입력칸이 그대로 있다", !!document.querySelector("#tripDetailFlight"));
  ok("'여행 전체 지출' 카드는 그대로다", !!body.querySelector(".trip-total-card"));
  ok("Day 칸이 날짜 수만큼 있다", body.querySelectorAll(".trip-day:not(.trip-outside)").length === 3, body.querySelectorAll(".trip-day").length);
  const link = body.querySelector(".trip-recommend-link");
  ok("상세에서 추천 정보로 넘어가는 작은 버튼이 있다", !!link && link.textContent.includes("추천 정보"));
  if (link) {
    call("state.tripDetailId=990001");
    link.click();
    ok("그 버튼을 누르면 추천 정보 화면이 열린다", document.querySelector("#tripRecommendDialog").open === true);
    ok("추천 정보 화면에 글이 있다", document.querySelector("#tripRecommendBody .trip-pickle-body").textContent.includes("다카마쓰") || document.querySelector("#tripRecommendBody .trip-pickle-body").textContent.length > 10);
  }
  document.querySelector("#tripRecommendDialog").close();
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
  ok("버튼 두 개가 1:1 칸으로 나란히 놓인다", /\.trip-card-buttons\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/.test(css), null);
  ok("카드 안 버튼 줄은 줄바꿈을 허용한다", /\.trip-card \.card-actions\{flex-wrap:wrap/.test(css), null);
  ok("여행 상세·추천 화면 버튼은 폭을 넘지 않는다", /\.trip-card-buttons \.trip-open-button\{[^}]*min-width:0/.test(css), null);
}

/* ── 7. 버전 올림(폰 WebView 캐시) ──────────────────────────────────────── */
group("캐시 버전");
{
  const html = read("index.html");
  const sw = read("service-worker.js");
  ok("index.html 이 style.css?v=41 을 부른다", html.includes("./style.css?v=41"));
  ok("index.html 이 app.js?v=41 을 부른다", html.includes("./app.js?v=41"));
  ok("서비스워커 캐시 이름이 v41 이다", sw.includes("our-couple-v41"));
  ok("서비스워커 파일 목록도 v41 이다", sw.includes("./style.css?v=41") && sw.includes("./app.js?v=41"));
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
