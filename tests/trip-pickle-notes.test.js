/* 가계부 확장(jse) 화면 테스트 — 여행 상세 맨 위 두 칸 + '피클 정리 정보' 칸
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
function makeTrip(extra) {
  return Object.assign(
    {
      id: 990001,
      title: "홍콩 3박4일",
      start_date: "2027-01-02",
      end_date: "2027-01-05",
      memo: "여권 챙기기",
      flight_info: "1/2 10:20 KE1201 인천→홍콩",
      flight_cost: 420000,
      writer: "진성",
    },
    extra || {}
  );
}
function renderWith(trip) {
  peek(`state.trips=[${JSON.stringify(trip)}];
        state.tripDetailId=${JSON.stringify(trip.id)};
        state.records=[];state.dayPlans=[];state.tripDayCollapsed=new Set();
        state.tripSqlNeed=false;state.tripInfoSqlNeed=false;state.tripCostSqlNeed=false;`);
  call("renderTripDetail()");
  return document.querySelector("#tripDetailBody");
}

/* ── 1. 맨 위 두 칸 구조 ─────────────────────────────────────────────────── */
group("여행 상세 맨 위 두 칸");
{
  const body = renderWith(makeTrip({ pickle_notes: "①공항에서 숙소까지 A21 버스 40분" }));
  const pair = body.querySelector(".trip-detail-head .trip-top-pair");
  ok("맨 위에 두 칸 묶음이 있다", !!pair);
  const cells = pair ? [...pair.children] : [];
  ok("칸이 정확히 두 개다", cells.length === 2, cells.map((c) => c.className));
  ok("첫 칸이 내가 적는 칸(공통 정보)이다", cells[0] && cells[0].classList.contains("trip-common"));
  ok("둘째 칸이 피클 정리 정보 칸이다", cells[1] && cells[1].classList.contains("trip-pickle-notes"));
  ok(
    "첫 칸 이름표가 '① 내가 적는 칸'이다",
    cells[0] && cells[0].querySelector(".trip-cell-caption").textContent === "① 내가 적는 칸",
    cells[0] && cells[0].querySelector(".trip-cell-caption").textContent
  );
  ok(
    "둘째 칸 이름표가 '② 피클이 채우는 칸'이다",
    cells[1] && cells[1].querySelector(".trip-cell-caption").textContent === "② 피클이 채우는 칸",
    cells[1] && cells[1].querySelector(".trip-cell-caption").textContent
  );
  ok("첫 칸은 지금처럼 직접 입력한다(비행기 칸이 그대로 있다)", !!document.querySelector("#tripDetailFlight"));
  ok("첫 칸 저장 버튼이 그대로 있다", [...cells[0].querySelectorAll("button")].some((b) => b.textContent === "공통 정보 저장"));
  ok("두 번째 칸 제목은 '피클 정리 정보'", cells[1].querySelector("h3").textContent === "피클 정리 정보");
  const total = body.querySelector(".trip-total-card");
  ok("그 아래 '여행 전체 지출' 카드는 그대로다", !!total);
  ok("두 칸은 지출 카드보다 위에 있다", pair.compareDocumentPosition(total) & window.Node.DOCUMENT_POSITION_FOLLOWING);
}

/* ── 2. 피클 글이 그대로 보이고 링크가 된다 ───────────────────────────────── */
group("피클 정리 정보 표시");
{
  const notes = [
    "공항 → 숙소: A21 버스 40분 (https://map.naver.com/p/entry/place/1234)",
    "",
    "숙소 주변 맛집: 침차이키 (https://www.openrice.com/zh/hongkong/r-1234).",
    "물어본 가게: https://maps.google.com/?q=22.3,114.1",
  ].join("\n");
  const body = renderWith(makeTrip({ pickle_notes: notes }));
  const cell = body.querySelector(".trip-pickle-notes");
  const textBox = cell.querySelector(".trip-pickle-body");
  ok("글 상자가 하나 있다", !!textBox);
  ok("빈 안내 문구는 없다", !cell.querySelector(".trip-pickle-empty"));
  const anchors = [...textBox.querySelectorAll("a")];
  ok("주소 3개가 모두 링크가 됐다", anchors.length === 3, anchors.map((a) => a.getAttribute("href")));
  ok("지도 링크가 그대로 들어간다", anchors[0].getAttribute("href") === "https://map.naver.com/p/entry/place/1234", anchors[0].getAttribute("href"));
  ok("문장 끝 마침표는 링크에 들어가지 않는다", anchors[1].getAttribute("href") === "https://www.openrice.com/zh/hongkong/r-1234", anchors[1].getAttribute("href"));
  ok("마침표는 글자로 남는다", textBox.textContent.includes("r-1234)."));
  ok("링크는 새 탭으로 열린다", anchors.every((a) => a.target === "_blank" && a.rel === "noopener noreferrer"));
  ok("줄바꿈이 살아 있다(글자에 \\n 이 남아 있다)", textBox.textContent.includes("숙소 주변 맛집"), textBox.textContent.slice(0, 60));
  ok("pre-wrap 스타일로 줄바꿈을 보여 준다", read("style.css").includes(".trip-pickle-body{white-space:pre-wrap"));
  /* 지도 링크를 눌렀을 때 실제로 그 주소인지 */
  const href = anchors[0].href;
  ok("앵커 href 가 절대 주소로 해석된다", href === "https://map.naver.com/p/entry/place/1234", href);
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
  const body = renderWith(makeTrip({ pickle_notes: evil }));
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

/* ── 4. 빈 칸 안내 ───────────────────────────────────────────────────────── */
group("비어 있을 때 안내");
{
  const EMPTY = "아직 피클이 정리한 정보가 없어요. 공항 이동편, 숙소 주변 맛집, 일정 등을 물어보면 여기에 채워집니다.";
  let body = renderWith(makeTrip({ pickle_notes: null }));
  let cell = body.querySelector(".trip-pickle-notes");
  ok("pickle_notes 가 null 이면 안내 문구", cell.querySelector(".trip-pickle-empty") && cell.querySelector(".trip-pickle-empty").textContent === EMPTY);
  ok("빈 값이어도 칸 자체는 그대로 있다", !!cell);
  body = renderWith(makeTrip({ pickle_notes: "   \n  " }));
  cell = body.querySelector(".trip-pickle-notes");
  ok("공백만 있으면 안내 문구", cell.querySelector(".trip-pickle-empty") && cell.textContent.includes("아직 피클이 정리한 정보가 없어요"), cell.textContent.slice(0, 40));
  /* setup_v13.sql 을 아직 실행하지 않은 DB: 컬럼이 없어 값이 undefined 로 온다 */
  const noColumn = makeTrip({});
  delete noColumn.pickle_notes;
  body = renderWith(noColumn);
  cell = body.querySelector(".trip-pickle-notes");
  ok("pickle_notes 칸이 없는 DB 에서도 화면이 깨지지 않는다", !!cell && !!cell.querySelector(".trip-pickle-empty"));
  ok("그때도 첫 칸(직접 입력)은 그대로 쓸 수 있다", !!document.querySelector("#tripDetailFlight"));
}

/* ── 5. 틀린 입력·경계값 ─────────────────────────────────────────────────── */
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
