const cfg=window.APP_CONFIG;
const sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={profile:localStorage.getItem("couple_profile"),settings:{id:1,partner_one:"진성",partner_two:"성은"},shopping:[],trips:[],records:[],schedules:[],scheduleCategories:[],expenseCategories:[],scheduleFilter:"전체",categoryMode:null,calendarItem:null,calendarButton:null,scheduleViewMode:"calendar",calendarCursor:new Date(),selectedCalendarDate:null,moneyViewMode:"list",deviceEvents:[],importSig:"",lastImport:0,moneySummaryMonth:iso().slice(0,7),dayPlans:[],dayPlansError:null,tripDetailId:null,tripRecommendId:null,tripSqlChecked:false,tripSqlNeed:false,tripInfoSqlChecked:false,tripInfoSqlNeed:false,tripCostSqlChecked:false,tripCostSqlNeed:false,tripDaysOpen:false,tripDayDraft:{},tripDayCollapsed:new Set()};
const els={profileScreen:$("#profileScreen"),app:$("#app"),toast:$("#toast"),oneName:$("#profileOneName"),twoName:$("#profileTwoName"),today:$("#todayText"),pageTitle:$("#pageTitle"),welcome:$("#welcomeName"),shoppingCount:$("#shoppingCount"),tripCount:$("#tripCount"),scheduleCount:$("#scheduleCount"),homeExpenseTotal:$("#homeExpenseTotal"),homeSchedules:$("#homeSchedules"),homeTrips:$("#homeTrips"),shoppingList:$("#shoppingList"),tripList:$("#tripList"),scheduleList:$("#scheduleList"),pastScheduleList:$("#pastScheduleList"),scheduleFilters:$("#scheduleFilters"),scheduleCalendar:$("#scheduleCalendar"),calendarDayEvents:$("#calendarDayEvents"),currentProfile:$("#currentProfileText"),moneyWriter:$("#moneyWriter"),moneyList:$("#moneyList"),monthExpenseTotal:$("#monthExpenseTotal"),monthExpenseCount:$("#monthExpenseCount"),moneyCategorySummary:$("#moneyCategorySummary"),moneyWriterSummary:$("#moneyWriterSummary")};
function toast(msg){els.toast.textContent=msg;els.toast.hidden=false;clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>els.toast.hidden=true,2500)}
function iso(d=new Date()){return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function fmtDate(v){if(!v)return "";const [y,m,d]=String(v).slice(0,10).split("-").map(Number);const day=["일","월","화","수","목","금","토"][new Date(y,m-1,d).getDay()];return `${y}년${m}월${d}일(${day})`}
function money(v){return `${Number(v||0).toLocaleString("ko-KR")}원`}
/* ── V38 커스텀 달력 ─────────────────────────────────────────────────────
   안드로이드 WebView 가 띄우던 기본 초록 달력 대신 앱 색(버건디·아이보리)에 맞춘
   달력 팝업을 씁니다. 입력칸의 value 는 예전처럼 "2026-12-01"(달은 "2026-12")로
   읽고 쓰고, 화면에는 "2026.12.01 (화)" 처럼 보기 좋게 보여 줍니다.          */
const DP_WEEK=["일","월","화","수","목","금","토"];
const DP_NATIVE_VALUE_SET=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set;
const dpState={input:null,mode:"date",view:new Date(),picked:""};
function dpDateLabel(v){if(!v)return "";const [y,m,d]=String(v).slice(0,10).split("-").map(Number);if(!y||!m||!d)return "";return `${y}.${String(m).padStart(2,"0")}.${String(d).padStart(2,"0")} (${DP_WEEK[new Date(y,m-1,d).getDay()]})`}
function dpMonthLabel(v){const [y,m]=String(v||"").split("-").map(Number);return y&&m?`${y}년 ${m}월`:""}
function dpNormalize(v,mode){
  const s=String(v??"").trim();
  if(mode==="month"){const m=/^(\d{4})-(\d{1,2})/.exec(s);if(!m)return "";const mo=Number(m[2]);return mo>=1&&mo<=12?`${m[1]}-${String(mo).padStart(2,"0")}`:""}
  const m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);if(!m)return "";const mo=Number(m[2]),d=Number(m[3]);
  return mo>=1&&mo<=12&&d>=1&&d<=31?`${m[1]}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`:"";
}
/* 입력칸의 value 는 날짜 문자열 그대로 두고, 화면 글자만 예쁘게 바꿉니다. */
function dpApply(input,raw){
  const mode=input.dataset.dateMode==="month"?"month":"date",v=dpNormalize(raw,mode);
  input.dataset.dv=v;
  try{DP_NATIVE_VALUE_SET.call(input,v?(mode==="month"?dpMonthLabel(v):dpDateLabel(v)):"")}catch(e){}
  input.classList.toggle("has-date",!!v);
}
function setupDateField(input,mode="date"){
  if(!input||input.dataset.dateReady==="1")return input;
  input.dataset.dateReady="1";input.dataset.dateMode=mode;
  input.type="text";input.readOnly=true;input.classList.add("date-field");input.setAttribute("aria-haspopup","dialog");input.setAttribute("role","button");
  const init=input.value||"";
  Object.defineProperty(input,"value",{configurable:true,get(){return this.dataset.dv||""},set(v){dpApply(this,v)}});
  dpApply(input,init);
  input.addEventListener("click",()=>openDatePicker(input));
  input.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "||e.key==="ArrowDown"){e.preventDefault();openDatePicker(input)}});
  return input;
}
function setupDateFields(root=document){root.querySelectorAll("input[data-date-field]").forEach(el=>setupDateField(el,el.dataset.dateField==="month"?"month":"date"))}
function openDatePicker(input){
  if(!input)return;
  const mode=input.dataset.dateMode==="month"?"month":"date",cur=input.value||"";
  let base=cur?new Date(`${mode==="month"?`${cur}-01`:cur}T00:00:00`):new Date();
  if(Number.isNaN(base.getTime()))base=new Date();
  dpState.input=input;dpState.mode=mode;dpState.picked=cur;dpState.view=new Date(base.getFullYear(),base.getMonth(),1);
  renderDatePicker();
  const dlg=$("#datePickerDialog");if(dlg&&!dlg.hasAttribute("open"))dlg.showModal();
}
function renderDatePicker(){
  const dlg=$("#datePickerDialog"),grid=$("#dpGrid"),title=$("#dpTitle"),week=$("#dpWeekdays"),nav=$("#dpNav");
  if(!dlg||!grid||!title)return;
  const {mode,view,picked}=dpState,month=mode==="month",y=view.getFullYear(),m=view.getMonth(),today=iso();
  $("#dpPreviewLabel").textContent=month?"선택한 달":"선택한 날짜";
  $("#dpPreviewValue").textContent=picked?(month?dpMonthLabel(picked):dpDateLabel(picked)):"선택 안 함";
  $("#dpToday").textContent=month?"이번 달":"오늘";
  title.textContent=month?`${y}년`:`${y}년 ${m+1}월`;
  week.hidden=month;
  if(nav){nav.classList.toggle("month-mode",month);$("#dpPrevMonth").hidden=month;$("#dpNextMonth").hidden=month}
  grid.className=`dp-grid${month?" dp-month-grid":""}`;grid.innerHTML="";
  if(month){
    for(let i=0;i<12;i++){
      const key=`${y}-${String(i+1).padStart(2,"0")}`,b=document.createElement("button");b.type="button";b.className="dp-month";b.textContent=`${i+1}월`;
      if(key===picked)b.classList.add("selected");
      if(key===today.slice(0,7))b.classList.add("today");
      b.onclick=()=>dpPick(key);grid.append(b);
    }
    return;
  }
  const first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());
  for(let i=0;i<42;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),key=iso(d),b=document.createElement("button");
    b.type="button";
    b.className=`dp-day${d.getMonth()!==m?" other":""}${key===today?" today":""}${key===picked?" selected":""}${d.getDay()===0?" sun":""}${d.getDay()===6?" sat":""}`;
    b.textContent=d.getDate();b.dataset.date=key;b.setAttribute("aria-label",dpDateLabel(key));
    if(key===today)b.setAttribute("aria-current","date");
    b.onclick=()=>dpPick(key);grid.append(b);
  }
}
function dpShift(years=0,months=0){const v=dpState.view;dpState.view=new Date(v.getFullYear()+years,v.getMonth()+months,1);renderDatePicker()}
function dpPick(key){
  const input=dpState.input;
  dpState.picked=key;
  const dlg=$("#datePickerDialog");if(dlg&&dlg.hasAttribute("open"))dlg.close();
  dpState.input=null;
  if(!input)return renderDatePicker();
  input.value=key;
  input.dispatchEvent(new Event("input",{bubbles:true}));
  input.dispatchEvent(new Event("change",{bubbles:true}));
}
function dpClear(){
  const input=dpState.input;dpState.picked="";
  const dlg=$("#datePickerDialog");if(dlg&&dlg.hasAttribute("open"))dlg.close();
  dpState.input=null;
  if(!input)return renderDatePicker();
  input.value="";
  input.dispatchEvent(new Event("input",{bubbles:true}));
  input.dispatchEvent(new Event("change",{bubbles:true}));
}
function initDatePicker(){
  if(!$("#datePickerDialog"))return;
  $("#dpPrevYear").onclick=()=>dpShift(-1,0);
  $("#dpPrevMonth").onclick=()=>dpShift(0,-1);
  $("#dpNextMonth").onclick=()=>dpShift(0,1);
  $("#dpNextYear").onclick=()=>dpShift(1,0);
  $("#dpToday").onclick=()=>dpPick(dpState.mode==="month"?iso().slice(0,7):iso());
  $("#dpClear").onclick=dpClear;
}
function currentName(){return state.profile==="one"?state.settings.partner_one:state.settings.partner_two}
function escapeICS(v=""){return String(v).replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;")}
function localCalendarKey(item){return `calendar_saved_${item.source}_${item.id}`}
function isCalendarSaved(item){return localStorage.getItem(localCalendarKey(item))==="1"}
function ymdCompact(v){return (v||iso()).replaceAll("-","")}
function dtCompact(date,time){return `${ymdCompact(date)}T${(time||"09:00").replace(":","")}00`}

async function loadAll(){
  state.lastLoad=Date.now();
  // 지하 주차장처럼 연결이 불안정하거나, 앱을 오래 켜두어 로그인 토큰이 막 만료된 순간에는 일부 요청이 실패할 수 있어 한 번 더 시도합니다.
  let qs=await fetchAllTables();
  if(qs.some((q,i)=>q.error&&i!==8)){if(qs.some(q=>q.status===401||/jwt|token/i.test(q.error?.message||"")))await sb.auth.refreshSession().catch(()=>{});await new Promise(r=>setTimeout(r,1500));qs=await fetchAllTables()}
  const keep=(i,cur)=>qs[i].error?cur:(qs[i].data||[]);
  if(qs[0].data)state.settings={...state.settings,...qs[0].data};state.shopping=keep(1,state.shopping);state.trips=keep(2,state.trips);state.records=keep(3,state.records);state.schedules=keep(4,state.schedules);state.scheduleCategories=keep(5,state.scheduleCategories);state.expenseCategories=keep(6,state.expenseCategories);state.parking=keep(7,state.parking||[]);state.dayPlans=keep(8,state.dayPlans||[]);
  // 여행 일자별 메모(travel_day_plans)는 setup_v10.sql 을 아직 실행하지 않은 DB 에는 없습니다.
  // 그때는 이 조회만 조용히 비워 두고, 나머지 화면(장보기·일정·가계부·주차)은 평소대로 그립니다.
  state.dayPlansError=qs[8].error||null;if(!qs[8].error){state.tripSqlChecked=false;state.tripSqlNeed=false}
  const failed=qs.some((q,i)=>q.error&&i!==8);
  if(failed){clearTimeout(state.loadRetryTimer);state.loadRetryTimer=setTimeout(loadAll,15000);if(!state.loadFailNotified){state.loadFailNotified=true;toast("인터넷 연결이 불안정해 일부 내용을 새로 불러오지 못했어요. 잠시 후 자동으로 다시 불러올게요.")}}
  else state.loadFailNotified=false;
  await checkTripInfoSql();await checkTripCostSql();syncTripInfoForm();
  renderAll();
  if(!failed){syncDeviceCalendar();maybeImportDeviceCalendar()}
  checkPendingPayments();
}
function fetchAllTables(){
  return Promise.all([
    sb.from("couple_settings").select("*").eq("id",1).maybeSingle(),sb.from("shopping_items").select("*").is("deleted_at",null).order("created_at",{ascending:false}),sb.from("travel_plans").select("*").is("deleted_at",null).order("start_date",{ascending:true}),sb.from("couple_items").select("*").is("deleted_at",null).order("created_at",{ascending:false}),sb.from("schedule_events").select("*").is("deleted_at",null).order("start_date",{ascending:true}),sb.from("schedule_categories").select("*").order("sort_order"),sb.from("expense_categories").select("*").order("sort_order"),sb.from("parking_records").select("*").order("recorded_at",{ascending:false}).limit(100),sb.from("travel_day_plans").select("*").is("deleted_at",null)
  ]);
}
function autoCalendarSync(){return !!(window.AndroidBridge&&typeof AndroidBridge.syncCalendar==="function")}
function syncDeviceCalendar(){if(!autoCalendarSync())return;const items=unifiedSchedules().filter(x=>x.source!=="device").map(x=>{const [begin,end,allDay]=calendarMillis(x);return {key:`${x.source}-${x.id}`,title:x.title||"일정",begin,end,allDay,location:x.location||"",description:x.memo||""}});AndroidBridge.syncCalendar(JSON.stringify(items))}
/* ── 폰 캘린더(xsox123@gmail.com) 일정 가져오기 ──────────────────────────── */
const IMPORT_BACK=90,IMPORT_AHEAD=365,IMPORT_GAP=5*60*1000;
function deviceKey(){let k=lsGet("device_key");if(!k){k=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2);lsSet("device_key",k)}return k}
function deviceReadBridge(){return !!(window.AndroidBridge&&typeof AndroidBridge.requestDeviceCalendar==="function")}
function isoUtc(ms){return new Date(ms).toISOString().slice(0,10)}
function hmLocal(ms){const d=new Date(ms);return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`}
function normTitle(v){return String(v||"").toLowerCase().replace(/[\s(){}\[\].·,~_\-]/g,"").replace(/^✈/,"")}
function maybeImportDeviceCalendar(force){
  if(!deviceReadBridge()||!state.profile||!els.app||els.app.hidden)return;
  if(!force&&Date.now()-(state.lastImport||0)<IMPORT_GAP)return;   // 실시간 반영으로 인한 반복 읽기 방지
  state.lastImport=Date.now();renderDeviceCalendarPanel();
  AndroidBridge.requestDeviceCalendar(Date.now()-IMPORT_BACK*864e5,Date.now()+IMPORT_AHEAD*864e5);
}
function deviceRow(x){
  const allDay=!!x.allDay,start=allDay?isoUtc(x.begin):iso(new Date(x.begin));
  const endRaw=allDay?isoUtc(x.end-864e5):iso(new Date(x.end));
  return {title:(x.title||"(제목 없음)").trim()||"(제목 없음)",start_date:start,end_date:endRaw>=start?endRaw:start,all_day:allDay,start_time:allDay?null:hmLocal(x.begin),end_time:allDay?null:hmLocal(x.end),category:"폰 캘린더",location:x.location||null,memo:x.memo||null,target_person:"모두",writer:null,external_uid:x.uid,external_calendar:x.calendar||x.account||"폰 캘린더",device_key:deviceKey()};
}
window.__onDeviceCalendar=async function(json){
  let items;try{items=JSON.parse(json)}catch(e){return}
  if(!Array.isArray(items))return;
  state.deviceEvents=items;renderDeviceCalendarPanel();
  const sig=items.map(x=>x.uid+"|"+x.title).sort().join(";");
  if(sig===state.importSig){renderSchedules();return}   // 바뀐 게 없으면 서버에 쓰지 않음
  state.importSig=sig;
  // 예전에 손으로 넣은 같은 일정(제목+시작일)은 가져오지 않음
  const appKeys=new Set(state.schedules.filter(x=>!x.external_uid).map(x=>`${normTitle(x.title)}|${x.start_date}`));
  const otherDev=new Set(state.schedules.filter(x=>x.external_uid&&x.device_key!==deviceKey()).map(x=>`${normTitle(x.title)}|${x.start_date}`));
  const mine=new Set(state.schedules.filter(x=>x.external_uid).map(x=>x.external_uid));
  const rows=items.map(deviceRow).filter(r=>mine.has(r.external_uid)||(!appKeys.has(`${normTitle(r.title)}|${r.start_date}`)&&!otherDev.has(`${normTitle(r.title)}|${r.start_date}`)));
  for(let i=0;i<rows.length;i+=500){
    const {error}=await sb.from("schedule_events").upsert(rows.slice(i,i+500),{onConflict:"external_uid"});
    if(error){state.importSig="";toast("폰 일정을 가져오지 못했습니다. SQL(setup_v9) 적용을 확인해 주세요.");return}
  }
  // 폰에서 지웠거나 기간 밖으로 나간 일정은 앱에서도 정리 (이 기기가 가져온 것만)
  const keep=new Set(items.map(x=>x.uid));
  const gone=state.schedules.filter(x=>x.external_uid&&x.device_key===deviceKey()).map(x=>x.external_uid).filter(u=>!keep.has(u));
  if(gone.length){const {error}=await sb.from("schedule_events").delete().eq("device_key",deviceKey()).in("external_uid",gone);if(error)toast("폰에서 지운 일정을 정리하지 못했습니다.")}
  if(rows.length||gone.length)await loadAll();else renderSchedules();
};
window.__onDeviceCalendarRetry=()=>maybeImportDeviceCalendar(true);
function renderDeviceCalendarPanel(){
  const status=$("#deviceCalendarStatus"),btn=$("#deviceImportNow");if(!status||!btn)return;
  if(!deviceReadBridge()){status.textContent="이 앱 버전에서는 폰 캘린더 가져오기를 쓸 수 없습니다. 새 버전 앱(1.10 이상)을 설치하면 자동으로 켜집니다.";btn.hidden=true;return}
  btn.hidden=false;
  status.textContent=state.lastImport?`최근 읽기 ${new Date(state.lastImport).toLocaleTimeString("ko-KR")} · ${state.deviceEvents.length}건`:"아직 읽지 않았습니다.";
}
function openApp(){els.profileScreen.hidden=true;els.app.hidden=false;loadAll().then(handleLaunchRoute);purgeTrash()}
function showLogin(){$("#loginScreen").hidden=false;els.profileScreen.hidden=true;els.app.hidden=true;setTimeout(()=>$("#loginEmail")?.focus(),100)}
function afterLogin(){$("#loginScreen").hidden=true;startRealtime();if(state.profile)openApp();else els.profileScreen.hidden=false}
async function login(){const email=$("#loginEmail").value.trim(),password=$("#loginPassword").value;if(!email||!password)return toast("이메일과 비밀번호를 입력하세요.");const b=$("#loginButton");b.disabled=true;const {error}=await sb.auth.signInWithPassword({email,password});b.disabled=false;if(error)return toast("로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.");$("#loginPassword").value="";afterLogin()}
async function logout(){if(!confirm("로그아웃할까요? 다시 쓰려면 이메일과 비밀번호가 필요합니다."))return;await sb.auth.signOut();location.reload()}
async function initAuth(){const {data}=await sb.auth.getSession();if(data.session)afterLogin();else if(!(await quickParkingNoLogin()))showLogin();sb.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT")showLogin()})}
function startRealtime(){if(state.realtime)return;state.realtime=sb.channel("couple-v7-live").on("postgres_changes",{event:"*",schema:"public",table:"shopping_items"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"travel_plans"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"couple_items"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"couple_settings"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"schedule_events"},realtimeLoad).on("postgres_changes",{event:"*",schema:"public",table:"schedule_categories"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"expense_categories"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"parking_records"},loadAll).on("postgres_changes",{event:"*",schema:"public",table:"travel_day_plans"},loadAll).subscribe(status=>{if(status==="SUBSCRIBED"){if(state.realtimeDown){state.realtimeDown=false;refreshSoon(0)}}else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED")state.realtimeDown=true})}
/** 앱으로 돌아오거나 화면을 켰을 때 최신 내용을 다시 불러옵니다. (백그라운드에 있는 동안 실시간 연결이 끊겨 놓친 변경 반영) */
function refreshSoon(minGap=3000){if(!els.app||els.app.hidden)return;if(Date.now()-(state.lastLoad||0)<minGap)return;loadAll()}
/** 일정 변경 알림은 잠시 모아서 한 번만 다시 불러옵니다. (폰 캘린더 첫 가져오기처럼 수백~수천 행이 한꺼번에 들어올 때 조회가 몰리지 않게) */
function realtimeLoad(){clearTimeout(state.realtimeTimer);state.realtimeTimer=setTimeout(loadAll,800)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshSoon()});window.addEventListener("focus",()=>refreshSoon());window.addEventListener("pageshow",()=>refreshSoon());window.addEventListener("online",()=>refreshSoon(0));
function chooseProfile(profile){state.profile=profile;localStorage.setItem("couple_profile",profile);openApp()}
function switchView(view){if(view==="parking")refreshSoon();$$('.view').forEach(v=>v.classList.remove('active'));$("#"+view+"View").classList.add("active");$$('.nav-button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));els.pageTitle.textContent={home:"홈",shopping:"장보기",travel:"여행",schedule:"일정",money:"가계부",settings:"설정",parking:"주차"}[view];if(view==="money")setTimeout(()=>$("#moneyAmount")?.focus(),120)}
function unifiedSchedules(){
  const normal=state.schedules.map(x=>({...x,source:x.external_uid?"device":"schedule",sourceLabel:x.external_uid?"폰 캘린더":"일정"}));
  const trips=state.trips.filter(x=>x.start_date).map(x=>({id:x.id,title:`✈ ${x.title}`,start_date:x.start_date,end_date:x.end_date||x.start_date,all_day:true,start_time:null,end_time:null,category:"여행",location:null,memo:x.memo,writer:x.writer,target_person:"모두",source:"travel",sourceLabel:"여행"}));
  return [...normal,...trips].sort((a,b)=>(a.start_date||"").localeCompare(b.start_date||""));
}
function renderAll(){
  els.oneName.textContent=state.settings.partner_one;els.twoName.textContent=state.settings.partner_two;els.welcome.textContent=`${currentName()}님, 안녕하세요`;els.currentProfile.textContent=`이 기기 사용자: ${currentName()}`;$("#partnerOneInput").value=state.settings.partner_one;$("#partnerTwoInput").value=state.settings.partner_two;
  els.moneyWriter.innerHTML="";[state.settings.partner_one,state.settings.partner_two].forEach(n=>els.moneyWriter.add(new Option(n,n)));
  fillScheduleTargetSelect();
  fillCategorySelects();
  const now=new Date(), monthlyExpenses=state.records.filter(x=>{if(x.category!=="가계부"||x.amount==null)return false;const d=x.event_date?new Date(x.event_date+"T00:00:00"):new Date(x.created_at);return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear()});const monthlyTotal=monthlyExpenses.reduce((sum,x)=>sum+Number(x.amount||0),0);const all=unifiedSchedules();
  els.shoppingCount.textContent=state.shopping.filter(x=>!x.completed).length;els.tripCount.textContent=state.trips.filter(x=>!x.end_date||x.end_date>=iso()).length;els.scheduleCount.textContent=all.filter(x=>(x.end_date||x.start_date)>=iso()).length;els.homeExpenseTotal.textContent=money(monthlyTotal);els.monthExpenseTotal.textContent=money(monthlyTotal);els.monthExpenseCount.textContent=`${monthlyExpenses.length}건`;
  renderMini(els.homeSchedules,all.filter(x=>(x.end_date||x.start_date)>=iso()).slice(0,4).map(x=>({title:x.title,meta:`${fmtDate(x.start_date)} · ${x.category||"미분류"} · ${x.target_person||x.writer||"모두"}`})),"다가오는 일정이 없습니다.");renderMini(els.homeTrips,state.trips.filter(x=>!x.end_date||x.end_date>=iso()).slice(0,3).map(x=>({title:x.title,meta:[fmtDate(x.start_date),fmtDate(x.end_date)].filter(Boolean).join(" ~ ")})),"예정된 여행이 없습니다.");renderShopping();renderTrips();renderSchedules();renderMoney(state.records.filter(x=>x.category==="가계부"&&x.amount!=null));renderParking();renderDeviceCalendarPanel();refreshTripDetail();refreshTripRecommend();
}
function fillScheduleTargetSelect(selected){const el=$("#scheduleTarget");if(!el)return;const keep=selected||el.value||currentName();el.innerHTML="";[state.settings.partner_one,state.settings.partner_two,"모두"].forEach(n=>el.add(new Option(n,n)));el.value=[...el.options].some(o=>o.value===keep)?keep:currentName()}
function fillCategorySelects(){const sc=$("#scheduleCategory"),mc=$("#moneyCategory");const sv=sc.value,mv=mc.value;sc.innerHTML="";mc.innerHTML="";(state.scheduleCategories.length?state.scheduleCategories:[{name:"미분류"}]).forEach(c=>sc.add(new Option(c.name,c.name)));(state.expenseCategories.length?state.expenseCategories:[{name:"기타"}]).forEach(c=>mc.add(new Option(c.name,c.name)));if([...sc.options].some(o=>o.value===sv))sc.value=sv;if([...mc.options].some(o=>o.value===mv))mc.value=mv;const mf=document.querySelector("#moneyCategoryFilter");if(mf){const keep=mf.value;mf.innerHTML='<option value="all">전체 카테고리</option>';(state.expenseCategories.length?state.expenseCategories:[]).forEach(c=>mf.add(new Option(c.name,c.name)));if([...mf.options].some(o=>o.value===keep))mf.value=keep}}
function renderMini(container,list,emptyText){container.innerHTML="";if(!list.length){container.innerHTML=`<div class="empty">${emptyText}</div>`;return}list.forEach(x=>{const row=document.createElement("div");row.className="list-item";row.innerHTML="<div></div><div><strong></strong><div class='meta'></div></div><div></div>";row.querySelector("strong").textContent=x.title;row.querySelector(".meta").textContent=x.meta||"";container.append(row)})}
async function addShopping(){const item=$("#shopItem").value.trim();if(!item)return toast("살 물건을 입력하세요.");const {error}=await sb.from("shopping_items").insert({item_name:item,quantity:$("#shopQty").value.trim()||null,store:$("#shopStore").value||null,completed:false,writer:currentName()});if(error)return toast("추가하지 못했습니다.");$("#shopItem").value="";$("#shopQty").value="";await loadAll()}
async function toggleShopping(item){await sb.from("shopping_items").update({completed:!item.completed}).eq("id",item.id);await loadAll()}

function editField(label,id,type="text",value="",options=null,rows=4){
  const wrap=document.createElement("label");wrap.textContent=label;
  let input;
  if(options){input=document.createElement("select");options.forEach(o=>input.add(new Option(o,o)));input.value=value||options[0]||""}
  else if(type==="textarea"){input=document.createElement("textarea");input.rows=rows;input.value=value||""}
  else if(type==="date"){input=document.createElement("input");input.dataset.dateField="date";setupDateField(input,"date");input.value=value??""}
  else{input=document.createElement("input");input.type=type;input.value=value??""}
  input.id=id;wrap.append(input);return wrap
}
function openEditDialog(type,x){
  state.editing={type,item:x};const form=$("#editFormFields");form.innerHTML="";
  const titleMap={shopping:"장보기 수정",travel:"여행 수정",schedule:"일정 수정",money:"가계부 수정"};
  $("#editDialogTitle").textContent=titleMap[type];
  if(type==="shopping"){
    form.append(editField("물건 이름","editName","text",x.item_name),editField("수량","editQuantity","text",x.quantity||""),editField("구매 장소","editStore","text",x.store||""));
  }else if(type==="travel"){
    form.append(editField("여행 이름 또는 목적지","editName","text",x.title),editField("시작 날짜","editStart","date",x.start_date||""),editField("종료 날짜","editEnd","date",x.end_date||x.start_date||""));
    if(state.tripInfoSqlNeed){
      const hint=document.createElement("p");hint.className="trip-sql-hint";hint.textContent=TRIP_INFO_SQL_HINT;form.append(hint);
    }else{
      TRIP_INFO_KEYS.forEach(([key,col,costCol])=>form.append(tripInfoEditField(key,x[col]||"",x[costCol])));
    }
    form.append(editField("여행 전체 메모","editMemo","text",oneLine(x.memo)));
  }else if(type==="schedule"){
    const cats=(state.scheduleCategories.length?state.scheduleCategories.map(c=>c.name):["미분류"]);if(x.category&&!cats.includes(x.category))cats.push(x.category);
    form.append(editField("일정 제목","editName","text",x.title),editField("시작 날짜","editStart","date",x.start_date||""),editField("종료 날짜","editEnd","date",x.end_date||x.start_date||""),editField("일정 대상","editTarget","select",x.target_person||x.writer||"모두",[state.settings.partner_one,state.settings.partner_two,"모두"]));
    const allWrap=document.createElement("label");allWrap.className="edit-check-line";const all=document.createElement("input");all.type="checkbox";all.id="editAllDay";all.checked=x.all_day!==false;allWrap.append(all,document.createTextNode("하루 종일"));form.append(allWrap);
    const timeRow=document.createElement("div");timeRow.className="grid";timeRow.id="editTimeRow";timeRow.append(editField("시작 시간","editStartTime","time",x.start_time||"09:00"),editField("종료 시간","editEndTime","time",x.end_time||"10:00"));timeRow.hidden=all.checked;form.append(timeRow);
    all.onchange=()=>timeRow.hidden=all.checked;
    form.append(editField("카테고리","editCategory","select",x.category||"미분류",cats),editField("장소","editLocation","text",x.location||""),editField("메모","editMemo","textarea",x.memo||""));
  }else if(type==="money"){
    const cats=(state.expenseCategories.length?state.expenseCategories.map(c=>c.name):["미분류"]);if(x.expense_group&&!cats.includes(x.expense_group))cats.push(x.expense_group);
    const writers=[state.settings.partner_one,state.settings.partner_two];if(x.writer&&!writers.includes(x.writer))writers.push(x.writer);
    form.append(editField("사용처 또는 내용","editName","text",x.content),editField("금액","editAmount","number",x.amount||""),editField("날짜","editDate","date",x.event_date||iso()),editField("카테고리","editCategory","select",x.expense_group||"미분류",cats),editField("작성자","editWriter","select",x.writer||currentName(),writers));
  }
  const start=$("#editStart"),endDate=$("#editEnd");if(start&&endDate)start.onchange=()=>{if(!endDate.value||endDate.value<start.value)endDate.value=start.value};
  $("#editDialog").showModal();setTimeout(()=>$("#editName")?.focus(),80)
}
async function saveEditedItem(){
  const e=state.editing;if(!e)return;const x=e.item;let table,payload;
  const name=$("#editName")?.value.trim();if(!name)return toast(e.type==="money"?"사용처나 내용을 입력하세요.":"이름이나 제목을 입력하세요.");
  if(e.type==="shopping"){
    table="shopping_items";payload={item_name:name,quantity:$("#editQuantity").value.trim()||null,store:$("#editStore").value.trim()||null};
  }else if(e.type==="travel"){
    const start=$("#editStart").value,end=$("#editEnd").value||start;if(start&&end<start)return toast("종료 날짜를 확인하세요.");table="travel_plans";payload={title:name,start_date:start||null,end_date:end||null,memo:$("#editMemo").value.trim()||null};
    Object.assign(payload,tripInfoPayload(TRIP_INFO_INPUTS.edit),tripInfoCostPayload(TRIP_INFO_INPUTS.edit));
  }else if(e.type==="schedule"){
    const start=$("#editStart").value,end=$("#editEnd").value||start;if(!start)return toast("시작 날짜를 선택하세요.");if(end<start)return toast("종료 날짜를 확인하세요.");const all=$("#editAllDay").checked;table="schedule_events";payload={title:name,start_date:start,end_date:end,all_day:all,start_time:all?null:$("#editStartTime").value||null,end_time:all?null:$("#editEndTime").value||null,target_person:$("#editTarget").value||"모두",category:$("#editCategory").value||"미분류",location:$("#editLocation").value.trim()||null,memo:$("#editMemo").value.trim()||null};localStorage.removeItem(localCalendarKey({...x,source:"schedule"}));
  }else{
    const amount=Number($("#editAmount").value);if(!amount||amount<=0)return toast("금액을 확인하세요.");table="couple_items";payload={content:name,amount,event_date:$("#editDate").value||iso(),expense_group:$("#editCategory").value||"미분류",writer:$("#editWriter").value||currentName()};
  }
  let {error}=await sb.from(table).update(payload).eq("id",x.id);
  // setup_v11/v12.sql 을 아직 실행하지 않은 DB: 없는 칸 묶음만 빼고 한 번 더 저장합니다.
  if(error&&e.type==="travel"){
    const hit=tripMissingColumns(error);
    if(hit){dropTripColumns(payload,hit);({error}=await sb.from(table).update(payload).eq("id",x.id))}
  }
  if(error)return toast("수정하지 못했습니다.");
  if(e.type==="travel")await syncTripCosts({id:x.id,title:payload.title,start_date:payload.start_date},payload);
  $("#editDialog").close();state.editing=null;await loadAll();toast(e.type!=="travel"?"수정했습니다.":(state.tripInfoSqlNeed?"저장했습니다. 비행기·숙소·교통편은 setup_v11.sql 실행 후 다시 저장해 주세요.":(state.tripCostSqlNeed?"저장했습니다. 금액은 setup_v12.sql 실행 후 다시 저장해 주세요.":"수정했습니다.")))
}
function editShopping(x){openEditDialog("shopping",x)}
function editTrip(x){openEditDialog("travel",x)}
function editSchedule(x){openEditDialog("schedule",x)}
/* 여행 공통 경비(비행기·숙소·교통편)의 가계부 사본은 여행 상세에서만 고칩니다.
   가계부에서 금액을 따로 고치면 travel_plans 와 값이 어긋나기 때문입니다. */
function editMoney(x){
  if(x&&x.trip_cost_key){const t=tripById(x.trip_id);if(t){toast("여행 공통 경비는 여행 화면에서 고칩니다. 여행 상세를 열었어요.");openTripDetail(t);return}}
  openEditDialog("money",x)
}
function editButton(handler){const b=document.createElement("button");b.className="small-button";b.textContent="수정";b.onclick=handler;return b}
async function removeRow(table,id,message="삭제할까요?"){if(!confirm(message))return false;const {error}=await sb.from(table).update({deleted_at:new Date().toISOString()}).eq("id",id);if(error){toast("삭제하지 못했습니다.");return false}await loadAll();toast("휴지통으로 옮겼습니다. 설정에서 복구할 수 있어요.");return true}
const TRASH_TABLES=[["schedule_events","일정",x=>x.title,x=>fmtDate(x.start_date)],["couple_items","가계부",x=>x.content,x=>[money(x.amount),fmtDate(x.event_date)].join(" · ")],["shopping_items","장보기",x=>x.item_name,x=>x.quantity||""],["travel_plans","여행",x=>x.title,x=>fmtDate(x.start_date)]];
async function purgeTrash(){const cutoff=new Date(Date.now()-30*864e5).toISOString();await Promise.all(TRASH_TABLES.map(([t])=>sb.from(t).delete().lt("deleted_at",cutoff)))}
async function openTrash(){$("#trashDialog").showModal();await renderTrash()}
async function renderTrash(){
  const box=$("#trashList");box.innerHTML='<div class="empty">불러오는 중…</div>';
  const res=await Promise.all(TRASH_TABLES.map(([t])=>sb.from(t).select("*").not("deleted_at","is",null)));
  if(res.some(r=>r.error)){box.innerHTML='<div class="empty">휴지통을 불러오지 못했습니다.</div>';return}
  const items=res.flatMap((r,i)=>r.data.map(x=>({x,cfg:TRASH_TABLES[i]}))).sort((a,b)=>b.x.deleted_at.localeCompare(a.x.deleted_at));
  box.innerHTML="";if(!items.length){box.innerHTML='<div class="empty">휴지통이 비어 있습니다.</div>';return}
  items.forEach(({x,cfg:[table,label,title,meta]})=>{const row=document.createElement("div");row.className="list-item trash-item";const body=document.createElement("div");body.innerHTML="<strong></strong><div class='meta'></div>";body.querySelector("strong").textContent=`[${label}] ${title(x)||""}`;body.querySelector(".meta").textContent=[meta(x),`${fmtDate(x.deleted_at.slice(0,10))} 삭제`].filter(Boolean).join(" · ");const actions=document.createElement("div");actions.className="item-actions";const restore=editButton(()=>restoreTrash(table,x.id));restore.textContent="복구";const del=document.createElement("button");del.className="delete-button";del.textContent="완전 삭제";del.onclick=()=>deleteForever(table,x.id);actions.append(restore,del);row.append(body,actions);box.append(row)})
}
async function restoreTrash(table,id){const {error}=await sb.from(table).update({deleted_at:null}).eq("id",id);if(error)return toast("복구하지 못했습니다.");await loadAll();await renderTrash();toast("복구했습니다.")}
async function deleteForever(table,id){if(!confirm("완전히 삭제하면 되돌릴 수 없습니다. 삭제할까요?"))return;const {error}=await sb.from(table).delete().eq("id",id);if(error)return toast("삭제하지 못했습니다.");await renderTrash();toast("완전히 삭제했습니다.")}
function downloadFile(name,text,type){if(window.AndroidBridge){if(AndroidBridge.saveFile(name,type.split(";")[0],text))return true;toast("파일을 저장하지 못했습니다.");return false}const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);return true}
async function backupJson(){const tables=["couple_items","schedule_events","shopping_items","travel_plans","travel_day_plans","couple_settings","schedule_categories","expense_categories","parking_records"];const res=await Promise.all(tables.map(t=>sb.from(t).select("*")));if(res.some((r,i)=>r.error&&tables[i]!=="travel_day_plans"))return toast("백업하지 못했습니다.");const data={app:"우리둘",exported_at:new Date().toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t,res[i].error?[]:res[i].data]))};if(downloadFile(`우리둘_백업_${iso()}.json`,JSON.stringify(data,null,2),"application/json"))toast("백업 파일을 저장했습니다.")}
function backupCsv(){const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;const rows=state.records.filter(x=>x.category==="가계부"&&x.amount!=null).sort((a,b)=>(a.event_date||"").localeCompare(b.event_date||""));const lines=[["날짜","내용","카테고리","작성자","금액"].join(","),...rows.map(x=>[x.event_date,x.content,x.expense_group||"미분류",x.writer,Number(x.amount||0)].map(q).join(","))];if(downloadFile(`우리둘_가계부_${iso()}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8"))toast("가계부 파일을 저장했습니다.")}
async function deleteEditingItem(){const e=state.editing;if(!e)return;const map={shopping:["shopping_items","이 장보기 항목을 삭제할까요?"],travel:["travel_plans","여행 계획을 삭제할까요?"],schedule:["schedule_events","이 일정을 삭제할까요?"],money:["couple_items","이 지출 내역을 삭제할까요?"]};const [table,msg]=map[e.type];if(await removeRow(table,e.item.id,msg)){if(e.type==="schedule")localStorage.removeItem(localCalendarKey({...e.item,source:"schedule"}));$("#editDialog").close();state.editing=null}}
function renderShopping(){
  const q=(document.querySelector("#shoppingSearch")?.value||"").trim().toLowerCase(),status=document.querySelector("#shoppingStatusFilter")?.value||"all";
  const list=state.shopping.filter(x=>(!q||(x.item_name||"").toLowerCase().includes(q))&&(status==="all"||(status==="open"&&!x.completed)||(status==="done"&&x.completed)));
  els.shoppingList.innerHTML="";if(!list.length){els.shoppingList.innerHTML='<div class="empty">조건에 맞는 장보기 항목이 없습니다.</div>';return}
  list.forEach(x=>{const row=document.createElement("div");row.className=`list-item ${x.completed?"done":""}`;const check=document.createElement("button");check.className="check-button";check.textContent=x.completed?"✓":"";check.onclick=()=>toggleShopping(x);const body=document.createElement("div");body.innerHTML="<strong></strong><div class='meta'></div>";body.querySelector("strong").textContent=x.item_name;body.querySelector(".meta").textContent=[x.quantity,x.store,x.writer].filter(Boolean).join(" · ");const actions=document.createElement("div");actions.className="item-actions";const edit=editButton(()=>editShopping(x));const del=document.createElement("button");del.className="delete-button";del.textContent="삭제";del.onclick=()=>removeRow("shopping_items",x.id);actions.append(edit,del);row.append(check,body,actions);els.shoppingList.append(row)})
}
/* 비행기·숙소·교통편, 여행 전체 메모, 날짜별 메모, 지출 내용은 모두 한 줄이라
   예전에 여러 줄로 저장된 값은 줄바꿈을 공백 한 칸으로 펴서 보여 줍니다. */
function oneLine(v){return String(v==null?"":v).replace(/\s*[\r\n]+\s*/g," ").trim()}
/* ── 여행 추가 폼: 공통 정보 + 일일 정보(접기/펼치기) ──────────────────────────
   일일 정보는 처음엔 접혀 있고, 시작일~종료일로 Day1~DayN 칸을 만듭니다.
   입력한 값은 state.tripDayDraft 에 날짜별로 남겨 두어 날짜를 바꿔도 지워지지 않습니다. */
function tripDayDraft(date){const all=state.tripDayDraft||(state.tripDayDraft={});return all[date]||(all[date]={memo:"",expenses:[{content:"",amount:""}]})}
function captureTripDayDraft(){
  $$("#tripDayInputs .trip-day-input").forEach(card=>{
    const date=card.dataset.date;if(!date)return;
    const d=tripDayDraft(date);
    d.memo=card.querySelector(".trip-day-input-memo")?.value||"";
    const rows=[...card.querySelectorAll(".trip-day-input-expense")].map(row=>({content:row.querySelector(".trip-exp-content")?.value||"",amount:row.querySelector(".trip-exp-amount")?.value||""}));
    d.expenses=rows.length?rows:[{content:"",amount:""}];
  })
}
function tripDayInputExpense(row,list){
  const box=document.createElement("div");box.className="trip-expense-add trip-day-input-expense";
  const content=document.createElement("input");content.className="trip-exp-content";content.placeholder="지출 내용 (예: 점심)";content.value=row.content||"";
  const amount=document.createElement("input");amount.className="trip-exp-amount";amount.type="number";amount.min="0";amount.step="100";amount.inputMode="numeric";amount.placeholder="금액(원)";amount.value=row.amount||"";
  const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="삭제";del.onclick=()=>box.remove();
  const grid=document.createElement("div");grid.className="trip-exp-inline-grid";grid.append(amount,del);
  box.append(content,grid);list.append(box);return box;
}
function tripDayInputCard(date,index){
  const d=tripDayDraft(date);
  const card=document.createElement("section");card.className="trip-day trip-day-input";card.dataset.date=date;
  const head=document.createElement("div");head.className="trip-day-head";
  const left=document.createElement("div");left.innerHTML="<strong></strong><div class='meta'></div>";
  left.querySelector("strong").textContent=`Day ${index+1}`;left.querySelector(".meta").textContent=fmtDate(date);
  head.append(left);card.append(head);
  const memo=document.createElement("input");memo.type="text";memo.className="trip-day-memo trip-day-input-memo";memo.placeholder="이날 일정·메모 (한 줄)";memo.value=oneLine(d.memo);
  card.append(memo);
  const list=document.createElement("div");list.className="trip-day-expenses";card.append(list);
  d.expenses.forEach(row=>tripDayInputExpense(row,list));
  const add=document.createElement("button");add.type="button";add.className="small-button trip-day-add-expense";add.textContent="＋ 지출 추가";
  add.onclick=()=>{const row={content:"",amount:""};d.expenses.push(row);tripDayInputExpense(row,list)};
  card.append(add);return card;
}
function renderTripDayInputs(){
  const panel=$("#tripDaysPanel"),box=$("#tripDayInputs"),toggle=$("#toggleTripDays"),guide=$("#tripDaysGuide");
  if(!panel||!box||!toggle)return;
  const open=!!state.tripDaysOpen;
  toggle.setAttribute("aria-expanded",open?"true":"false");toggle.classList.toggle("open",open);
  toggle.textContent=open?"일일 정보 접기  ▴":"일일 정보 입력하기  ▾";
  panel.hidden=!open;box.innerHTML="";
  if(!open)return;
  const start=$("#tripStart").value,end=$("#tripEnd").value||start;
  if(start&&end&&end<start){if(guide)guide.textContent="종료일이 시작일보다 빨라요. 날짜를 다시 선택해 주세요.";return}
  const dates=tripDayDates({start_date:start,end_date:end});
  if(!dates.length){if(guide)guide.textContent="시작일과 종료일을 먼저 선택하면 Day 1부터 입력 칸이 생깁니다.";return}
  if(guide)guide.textContent=`${dates.length}일치 칸입니다. 메모와 지출은 여행을 저장할 때 함께 저장됩니다.`;
  dates.forEach((date,i)=>box.append(tripDayInputCard(date,i)));
}
function resetTripForm(){
  ["#tripTitle","#tripFlight","#tripFlightCost","#tripLodging","#tripLodgingCost","#tripTransport","#tripTransportCost","#tripMemo"].forEach(s=>{const el=$(s);if(el)el.value=""});
  // 출발·도착은 비우지 않고 오늘 날짜(KST)로 채워 둡니다.
  ["#tripStart","#tripEnd"].forEach(s=>{const el=$(s);if(el)el.value=iso()});
  state.tripDayDraft={};state.tripDaysOpen=false;renderTripDayInputs();
}
/* 일일 정보 초안을 저장합니다. travel_plans 를 먼저 넣어 받은 여행 id 로 묶습니다.
   allowed(시작일~종료일) 밖의 날짜는 날짜를 바꾸며 남은 초안이라 저장하지 않습니다. */
async function saveTripDayDraft(tripId,allowed){
  const planRows=[],expenseRows=[];
  Object.keys(state.tripDayDraft||{}).sort().forEach(date=>{
    if(allowed&&!allowed.has(date))return;
    const d=state.tripDayDraft[date];if(!d)return;
    const memo=(d.memo||"").trim();
    if(memo)planRows.push({trip_id:tripId,day_date:date,memo,writer:currentName(),deleted_at:null});
    (d.expenses||[]).forEach(row=>{
      const content=(row.content||"").trim(),amount=Number(row.amount);
      if(content&&amount>0)expenseRows.push({content,category:"가계부",expense_group:"여행",writer:currentName(),completed:false,event_date:date,amount,trip_id:tripId});
    });
  });
  let failed=false,sql=false;
  if(planRows.length){
    const {error}=await sb.from("travel_day_plans").upsert(planRows,{onConflict:"trip_id,day_date"});
    if(error){failed=true;sql=/relation|does not exist|schema|permission/i.test(error.message||"");if(sql){state.tripSqlNeed=true;state.tripSqlChecked=true}}
  }
  if(expenseRows.length){
    const {error}=await sb.from("couple_items").insert(expenseRows);
    if(error){failed=true;if(/trip_id|column|schema/i.test(error.message||"")){sql=true;state.tripSqlNeed=true;state.tripSqlChecked=true}}
  }
  return {failed,sql};
}
async function addTrip(){
  const title=$("#tripTitle").value.trim();
  if(!title)return toast("여행 이름이나 목적지를 입력하세요.");
  const start=$("#tripStart").value||null,end=$("#tripEnd").value||start;
  if(start&&end&&end<start)return toast("종료 날짜를 확인하세요.");
  if(state.tripDaysOpen)captureTripDayDraft();
  const btn=$("#addTrip");if(btn)btn.disabled=true;
  const base={title,start_date:start,end_date:end,memo:$("#tripMemo").value.trim()||null,writer:currentName()};
  const payload={...base,...tripInfoPayload(TRIP_INFO_INPUTS.add),...tripInfoCostPayload(TRIP_INFO_INPUTS.add)};
  let droppedInfo=false,droppedCost=false;
  let res=await sb.from("travel_plans").insert(payload).select();
  // setup_v11/v12.sql 을 아직 실행하지 않은 DB: 없는 칸 묶음만 빼고 다시 저장합니다.
  if(res.error){
    const hit=tripMissingColumns(res.error);
    if(hit){droppedInfo=!!hit.info;droppedCost=!!hit.cost;dropTripColumns(payload,hit);res=await sb.from("travel_plans").insert(payload).select()}
  }
  if(btn)btn.disabled=false;
  if(res.error)return toast("여행 계획을 추가하지 못했습니다.");
  const trip=Array.isArray(res.data)?res.data[0]:res.data;
  let dayNote="";
  if(trip&&trip.id!=null){
    if(!droppedCost)await syncTripCosts(trip,payload);
    // 접어 둔 상태라도 이미 적어 둔 내용은 잃지 않게 저장합니다.
    const day=await saveTripDayDraft(trip.id,new Set(tripDayDates({start_date:start,end_date:end})));
    if(day.failed)dayNote=day.sql?" 일일 정보는 setup_v10.sql 실행 후 다시 저장해 주세요.":" 일일 정보 일부를 저장하지 못했습니다.";
  }
  resetTripForm();
  await loadAll();
  toast((droppedInfo?"여행 계획은 추가했습니다. 비행기·숙소·교통편은 setup_v11.sql 실행 후 다시 저장해 주세요.":(droppedCost?"여행 계획은 추가했습니다. 금액은 setup_v12.sql 실행 후 다시 저장해 주세요.":"여행 계획을 추가했습니다."))+dayNote);
}
function renderTrips(){
  const q=(document.querySelector("#travelSearch")?.value||"").trim().toLowerCase(),status=document.querySelector("#travelStatusFilter")?.value||"all",today=iso();
  const list=state.trips.filter(x=>{const hit=!q||`${x.title||""} ${x.memo||""} ${x.flight_info||""} ${x.lodging_info||""} ${x.transport_info||""}`.toLowerCase().includes(q);const st=!x.start_date||x.start_date>today?"upcoming":((x.end_date||x.start_date)>=today?"ongoing":"past");return hit&&(status==="all"||status===st)});
  els.tripList.innerHTML="";if(!list.length){els.tripList.innerHTML='<div class="empty">조건에 맞는 여행 계획이 없습니다.</div>';return}
  list.forEach(x=>{
    const card=document.createElement("article");card.className="trip-card trip-card-tap";card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label",`${x.title} 상세 열기`);
    const title=document.createElement("strong");title.textContent=x.title;
    const meta=document.createElement("div");meta.className="meta";meta.textContent=[fmtDate(x.start_date),fmtDate(x.end_date),x.writer].filter(Boolean).join(" ~ ");
    const memo=document.createElement("p");memo.textContent=x.memo||"메모 없음";
    const info=[["✈",x.flight_info,x.flight_cost],["🏨",x.lodging_info,x.lodging_cost],["🚌",x.transport_info,x.transport_cost]].filter(([,v,c])=>v||Number(c||0)>0);
    card.append(title,meta);
    if(info.length){const line=document.createElement("div");line.className="trip-card-info";line.textContent=info.map(([icon,v,c])=>[icon,String(v||"").split("\n")[0],Number(c||0)>0?`(${money(c)})`:""].filter(Boolean).join(" ")).join(" · ");card.append(line)}
    card.append(memo);
    /* 카드 아래 버튼 두 개: 왼쪽 '일정 및 지출'(여행 상세), 오른쪽 '추천 정보'(피클이 정리한 정보). */
    const open=document.createElement("button");open.type="button";open.className="trip-open-button";open.textContent="일정 및 지출";open.setAttribute("aria-label",`${x.title} 일정 및 지출 보기`);open.onclick=e=>{e.stopPropagation();openTripDetail(x)};
    const recommend=document.createElement("button");recommend.type="button";recommend.className="trip-open-button trip-recommend-button";recommend.textContent="추천 정보";recommend.setAttribute("aria-label",`${x.title} 추천 정보 보기`);recommend.onclick=e=>{e.stopPropagation();openTripRecommend(x)};
    const buttons=document.createElement("div");buttons.className="trip-card-buttons";buttons.onclick=e=>e.stopPropagation();buttons.append(open,recommend);
    const actions=document.createElement("div");actions.className="card-actions";actions.onclick=e=>e.stopPropagation();
    const cal=calendarButton({...x,source:"travel",category:"여행",all_day:true});const edit=editButton(()=>editTrip(x));
    const del=document.createElement("button");del.className="delete-button";del.textContent="삭제";del.onclick=()=>removeRow("travel_plans",x.id,"여행 계획을 삭제할까요?");
    actions.append(cal,edit,del);
    card.append(buttons,actions);card.onclick=()=>openTripDetail(x);card.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openTripDetail(x)}};els.tripList.append(card)})
}
/* ── 여행 상세: 일자별 메모와 지출 ─────────────────────────────────────────────
   지출은 가계부와 같은 couple_items 한 곳에만 저장합니다(category:'가계부', trip_id:여행).
   그래서 여행 상세의 지출은 가계부 화면·이번 달 합계에도 그대로 나옵니다.
   일자별 메모는 travel_day_plans, 여행 카드의 메모는 travel_plans.memo(여행 전체 메모)입니다.
   공통정보(비행기·숙소·교통편)는 travel_plans.flight_info / lodging_info / transport_info 로
   나눠 저장하고 전체 메모와 따로 보여줍니다. (setup_v11.sql)
   여행 일정·메모·지출은 캘린더에는 넣지 않습니다. (캘린더에는 지금처럼 '✈ 제목' 한 줄만) */
const TRIP_SQL_HINT="일자별 일정·지출을 쓰려면 Supabase SQL Editor에서 setup_v10.sql을 먼저 실행해 주세요. 여행 메모와 다른 화면(장보기·일정·가계부·주차)은 지금도 그대로 쓸 수 있습니다.";
const TRIP_INFO_KEYS=[["flight","flight_info","flight_cost"],["lodging","lodging_info","lodging_cost"],["transport","transport_info","transport_cost"]];
const TRIP_INFO_INPUTS={add:{flight:"#tripFlight",lodging:"#tripLodging",transport:"#tripTransport"},edit:{flight:"#editFlight",lodging:"#editLodging",transport:"#editTransport"},detail:{flight:"#tripDetailFlight",lodging:"#tripDetailLodging",transport:"#tripDetailTransport"}};
const TRIP_INFO_LABEL={flight:"비행기",lodging:"숙소",transport:"교통편"};
const TRIP_INFO_EXAMPLE={flight:"예: 12/5 09:20 KE1201 인천→제주, 12/8 18:40 KE1202",lodging:"예: 성산 바다펜션 2박 (2인실, 조식 포함)",transport:"예: 렌터카 12/5 10:00 제주공항 픽업"};
const TRIP_INFO_SQL_HINT="비행기·숙소·교통편 칸을 쓰려면 Supabase SQL Editor에서 setup_v11.sql을 먼저 실행해 주세요. 다른 여행 정보와 화면은 지금도 그대로 쓸 수 있습니다.";
/* setup_v11.sql 을 아직 실행하지 않은 DB 에서는 이 세 칸만 조용히 빼고 저장합니다. */
async function checkTripInfoSql(){
  if(state.tripInfoSqlChecked)return state.tripInfoSqlNeed;
  state.tripInfoSqlChecked=true;
  const {error}=await sb.from("travel_plans").select("flight_info,lodging_info,transport_info").limit(1);
  state.tripInfoSqlNeed=!!error;return state.tripInfoSqlNeed;
}
/* v12 의 금액 칸(flight_cost·lodging_cost·transport_cost)도 같은 방식으로 따로 검사합니다.
   금액 칸이 없으면 금액 입력만 숨기고, 한 줄 내용은 그대로 쓸 수 있습니다. */
const TRIP_COST_SQL_HINT="금액 칸을 쓰려면 Supabase SQL Editor에서 setup_v12.sql을 먼저 실행해 주세요. 한 줄 내용과 다른 화면은 지금도 그대로 쓸 수 있습니다.";
async function checkTripCostSql(){
  if(state.tripCostSqlChecked)return state.tripCostSqlNeed;
  state.tripCostSqlChecked=true;
  const {error}=await sb.from("travel_plans").select("flight_cost,lodging_cost,transport_cost").limit(1);
  state.tripCostSqlNeed=!!error;return state.tripCostSqlNeed;
}
function isMissingColumnError(error){return /column|schema cache|flight_info|lodging_info|transport_info|flight_cost|lodging_cost|transport_cost/i.test(String(error?.message||""))}
/* PostgREST 오류 메시지에 적힌 칸 이름으로, 어떤 묶음(내용/금액)이 없는지 가립니다. */
function tripMissingColumns(error){
  if(!isMissingColumnError(error))return null;
  const msg=String(error?.message||""),hit={};
  TRIP_INFO_KEYS.forEach(([,col,costCol])=>{if(msg.includes(costCol))hit.cost=true;else if(msg.includes(col))hit.info=true});
  return (hit.cost||hit.info)?hit:{info:true,cost:true};
}
/* 없는 칸 묶음만 payload 에서 빼고, 이 화면에서는 그 칸을 숨깁니다. */
function dropTripColumns(payload,hit){
  if(hit.info){state.tripInfoSqlNeed=true;state.tripInfoSqlChecked=true;TRIP_INFO_KEYS.forEach(([,col])=>{delete payload[col]})}
  if(hit.cost){state.tripCostSqlNeed=true;state.tripCostSqlChecked=true;TRIP_INFO_KEYS.forEach(([,,costCol])=>{delete payload[costCol]})}
  return payload;
}
function capKey(key){return key[0].toUpperCase()+key.slice(1)}
function readTripInfo(ids){
  const out={};
  TRIP_INFO_KEYS.forEach(([key,col])=>{const el=ids[key]?$(ids[key]):null;out[col]=el?el.value.trim()||null:null});
  return out;
}
/* 금액 칸은 비어 있으면 null(금액 없음), 1원 미만은 null 로 보냅니다. */
function readTripCosts(ids){
  const out={};
  TRIP_INFO_KEYS.forEach(([key,,costCol])=>{
    const el=ids[key]?$(ids[key]+"Cost"):null;
    const n=el?Math.round(Number(String(el.value).replace(/[,\s]/g,""))):0;
    out[costCol]=n>0?n:null;
  });
  return out;
}
function tripInfoPayload(ids){return state.tripInfoSqlNeed?{}:readTripInfo(ids)}
function tripInfoCostPayload(ids){return state.tripCostSqlNeed?{}:readTripCosts(ids)}
/* 공통 금액 합계 (비행기 + 숙소 + 교통편) */
function tripCommonTotal(trip){
  return TRIP_INFO_KEYS.reduce((s,[,,costCol])=>s+Number(trip?.[costCol]||0),0);
}
/* ── 공통 금액을 가계부(couple_items)에도 한 줄씩 맞춰 둡니다 ─────────────────
   비행기·숙소·교통편 금액은 travel_plans 컬럼이 원본이고, 가계부에는 trip_cost_key
   ('flight'/'lodging'/'transport')를 달아 1:1 로 맞춘 사본을 둡니다.
   가계부 행은 trip_cost_key 가 있는 것만 공통 경비라서, 여행 상세의 일별 지출과
   합산할 때 겹치지 않습니다. 금액을 지우면 사본은 휴지통으로 보냅니다. */
function tripCostContent(key,info){
  const text=String(info||"").trim();
  return (text?`${TRIP_INFO_LABEL[key]} · ${text}`:TRIP_INFO_LABEL[key]).slice(0,80);
}
async function syncTripCosts(trip,values){
  if(!trip||trip.id==null||state.tripCostSqlNeed)return false;
  let failed=false;
  for(const [key,infoCol,costCol] of TRIP_INFO_KEYS){
    const amount=Number(values?.[costCol]||0);
    try{
      const {data,error}=await sb.from("couple_items").select("id,deleted_at").eq("trip_id",trip.id).eq("trip_cost_key",key).limit(1);
      if(error){if(isMissingColumnError(error)){state.tripCostSqlNeed=true;state.tripCostSqlChecked=true}failed=true;continue}
      const row=Array.isArray(data)?data[0]:data;
      if(amount>0){
        const payload={content:tripCostContent(key,values?.[infoCol]),category:"가계부",expense_group:"여행",completed:false,event_date:trip.start_date||null,amount,trip_id:trip.id,trip_cost_key:key,deleted_at:null};
        const res=row?await sb.from("couple_items").update(payload).eq("id",row.id):await sb.from("couple_items").insert({...payload,writer:currentName()});
        if(res.error)failed=true;
      }else if(row&&!row.deleted_at){
        const {error:delErr}=await sb.from("couple_items").update({deleted_at:new Date().toISOString()}).eq("id",row.id);
        if(delErr)failed=true;
      }
    }catch(e){failed=true}
  }
  return failed;
}
/* 수정창의 공통정보 한 줄: [한 줄 입력] [금액(원)] */
function tripInfoEditField(key,infoValue,costValue){
  const lab=document.createElement("label");lab.textContent=TRIP_INFO_LABEL[key];
  const row=document.createElement("div");row.className="trip-info-row";
  const text=document.createElement("input");text.type="text";text.id="edit"+capKey(key);text.placeholder=TRIP_INFO_EXAMPLE[key];text.value=infoValue||"";
  const cost=document.createElement("input");cost.type="number";cost.inputMode="numeric";cost.min="0";cost.step="1000";cost.className="trip-info-cost";cost.id="edit"+capKey(key)+"Cost";cost.placeholder="금액(원)";cost.value=costValue==null?"":costValue;
  row.append(text);if(!state.tripCostSqlNeed)row.append(cost);lab.append(row);return lab;
}
/* 추가 폼의 세 칸도 SQL 미적용이면 숨기고 안내만 보여줍니다(적어도 저장되지 않는 일이 없게). */
function syncTripInfoForm(){
  const infoNeed=!!state.tripInfoSqlNeed,costNeed=!!state.tripCostSqlNeed;
  $$("[data-trip-info]").forEach(row=>{row.hidden=infoNeed});
  $$("[data-trip-cost]").forEach(el=>{el.hidden=infoNeed||costNeed});
  const hint=$("#tripInfoHint");if(hint){const msg=infoNeed?TRIP_INFO_SQL_HINT:(costNeed?TRIP_COST_SQL_HINT:"");hint.hidden=!msg;hint.textContent=msg}
}
function tripById(id){return state.trips.find(t=>String(t.id)===String(id))}
function tripDayDates(trip){
  if(!trip||!trip.start_date)return [];
  const start=String(trip.start_date).slice(0,10),end=String(trip.end_date||trip.start_date).slice(0,10);
  if(end<start)return [];
  const out=[],d=new Date(start+"T00:00:00"),last=new Date(end+"T00:00:00");
  while(d<=last&&out.length<366){out.push(iso(d));d.setDate(d.getDate()+1)}
  return out;
}
function tripExpenses(trip){return trip?state.records.filter(x=>x.category==="가계부"&&x.amount!=null&&x.trip_id!=null&&String(x.trip_id)===String(trip.id)&&!x.trip_cost_key):[]}
function sumAmount(list){return list.reduce((s,x)=>s+Number(x.amount||0),0)}
function tripDayRow(trip,date){return state.dayPlans.find(p=>String(p.trip_id)===String(trip.id)&&String(p.day_date||"").slice(0,10)===date)}
function tripDayMemo(trip,date){return tripDayRow(trip,date)?.memo||""}
/* setup_v10.sql 을 아직 실행하지 않은 DB 에서는 여행 상세의 일자별 기능만 숨깁니다. */
async function checkTripSql(){
  if(state.tripSqlChecked)return state.tripSqlNeed;
  state.tripSqlChecked=true;
  let need=!!state.dayPlansError;
  if(!need){const {error}=await sb.from("couple_items").select("trip_id").limit(1);need=!!error}
  state.tripSqlNeed=need;return need;
}
async function openTripDetail(trip){
  const dlg=$("#tripDetailDialog");if(!dlg)return;
  if(String(state.tripDetailId)!==String(trip.id))state.tripDayCollapsed=new Set();
  state.tripDetailId=trip.id;$("#tripDetailTitle").textContent=trip.title;
  $("#tripDetailBody").innerHTML='<div class="empty">불러오는 중…</div>';
  if(!dlg.open)dlg.showModal();
  await checkTripSql();await checkTripInfoSql();await checkTripCostSql();syncTripInfoForm();renderTripDetail();
}
/* 실시간 반영으로 다시 그릴 때, 입력 중이면 키보드·커서가 끊기지 않게 미룹니다. */
function refreshTripDetail(){
  const dlg=$("#tripDetailDialog");if(!dlg||!dlg.open||!state.tripDetailId)return;
  const ae=document.activeElement;
  if(ae&&dlg.contains(ae)&&/^(TEXTAREA|INPUT|SELECT)$/.test(ae.tagName))return;
  renderTripDetail();
}
/* 공통 정보(비행기·숙소·교통편 + 전체 메모) 카드 */
function tripCommonCard(trip){
  const sec=document.createElement("section");sec.className="trip-common";
  const h=document.createElement("h3");h.textContent="공통 정보";
  const cap=document.createElement("p");cap.className="trip-cell-caption";cap.textContent="내가 적는 칸";
  sec.append(h,cap);
  if(state.tripInfoSqlNeed||state.tripCostSqlNeed){
    const hint=document.createElement("p");hint.className="trip-sql-hint";hint.textContent=state.tripInfoSqlNeed?TRIP_INFO_SQL_HINT:TRIP_COST_SQL_HINT;sec.append(hint);
  }
  if(!state.tripInfoSqlNeed){
    TRIP_INFO_KEYS.forEach(([key,col,costCol])=>{
      const lab=document.createElement("label");lab.className="trip-info-label";lab.textContent=TRIP_INFO_LABEL[key];
      const row=document.createElement("div");row.className="trip-info-row";
      const input=document.createElement("input");input.type="text";input.className="trip-info-input";input.id=`tripDetail${capKey(key)}`;input.placeholder=TRIP_INFO_EXAMPLE[key];input.value=trip[col]||"";
      const cost=document.createElement("input");cost.type="number";cost.inputMode="numeric";cost.min="0";cost.step="1000";cost.className="trip-info-cost";cost.id=`tripDetail${capKey(key)}Cost`;cost.placeholder="금액(원)";cost.value=trip[costCol]==null?"":trip[costCol];
      row.append(input);if(!state.tripCostSqlNeed)row.append(cost);lab.append(row);sec.append(lab);
    });
  }
  const memoLabel=document.createElement("label");memoLabel.className="trip-info-label";memoLabel.textContent="여행 전체 메모";
  const memo=document.createElement("input");memo.type="text";memo.id="tripDetailMemo";memo.className="trip-detail-memo";memo.placeholder="준비물처럼 여행 전체에 해당하는 메모 (한 줄)";memo.value=oneLine(trip.memo);
  memoLabel.append(memo);sec.append(memoLabel);
  const save=document.createElement("button");save.type="button";save.className="secondary-button";save.textContent="공통 정보 저장";
  save.onclick=()=>saveTripCommon(trip.id,save);sec.append(save);
  return sec;
}
/* ── 여행 상세 위쪽 두 번째 칸: 피클이 정리한 정보 ───────────────────────────
   피클이 travel_plans.pickle_notes 에 정리해 둔 글을 그대로 보여 줍니다.
   - 줄바꿈은 white-space:pre-wrap 으로 살립니다.
   - http(s) 주소는 눌러서 지도·가게 페이지를 바로 열 수 있게 <a> 로 만듭니다.
   - 저장된 글은 textContent 로만 넣습니다(HTML 로 해석하지 않음).
     그래서 글이 <script> 나 onclick 같은 걸 담고 있어도 실행되지 않고 글자로만 보입니다.
   - pickle_notes 컬럼이 아직 없는 DB(setup_v13.sql 미적용)에서도 값이 비어 있을 뿐이라
     화면은 그대로 뜨고, 안내 문구만 보입니다. */
const TRIP_PICKLE_EMPTY="아직 피클이 정리한 정보가 없어요. 공항 이동편, 숙소 주변 맛집, 일정 등을 물어보면 여기에 채워집니다.";
/* http/https 주소만 링크로 만듭니다. javascript: 같은 다른 스킴은 글자로 남습니다. */
const TRIP_URL_PATTERN=/https?:\/\/[^\s<>"'`]+/gi;
/* 주소 끝에 붙은 마침표·괄호는 링크에서 뺍니다. (예: "...지도)." 처럼 문장 끝에 붙은 경우) */
function tripLinkHref(url){return String(url).replace(/[.,;:!?)\]}>'"]+$/,"")}
/* 글을 [글자]·[링크] 조각으로 나눕니다. */
function tripNoteParts(text){
  const src=String(text==null?"":text),parts=[];let last=0;
  src.replace(TRIP_URL_PATTERN,(match,offset)=>{
    const href=tripLinkHref(match);
    if(offset>last)parts.push({text:src.slice(last,offset)});
    if(href)parts.push({text:match.slice(0,href.length),href});
    else parts.push({text:match});
    if(href&&href.length<match.length)parts.push({text:match.slice(href.length)});
    last=offset+match.length;
    return match;
  });
  if(last<src.length)parts.push({text:src.slice(last)});
  return parts;
}
function tripPickleBody(notes){
  const box=document.createElement("div");box.className="trip-pickle-body";
  const text=String(notes==null?"":notes).trim();
  if(!text){const empty=document.createElement("p");empty.className="trip-pickle-empty";empty.textContent=TRIP_PICKLE_EMPTY;box.append(empty);return box}
  tripNoteParts(text).forEach(part=>{
    if(!part.href){box.append(document.createTextNode(part.text));return}
    const a=document.createElement("a");a.setAttribute("href",part.href);a.textContent=part.text;a.target="_blank";a.rel="noopener noreferrer";box.append(a);
  });
  return box;
}
/* ── 추천 정보 전용 화면 ─────────────────────────────────────────────────────
   여행 카드 오른쪽 '추천 정보' 버튼으로 따로 열리는 화면입니다. 여행 상세(일정 및 지출)와
   섞이지 않게, 피클이 travel_plans.pickle_notes 에 정리해 둔 글만 보여 줍니다.
   글이 길어도 화면 폭을 넘지 않게 CSS(.trip-pickle-body)에서 줄바꿈을 강제합니다. */
function openTripRecommend(trip){
  const dlg=$("#tripRecommendDialog"),body=$("#tripRecommendBody");if(!dlg||!body)return;
  const t=tripById(trip&&trip.id)||trip||null;
  state.tripRecommendId=t&&t.id!=null?t.id:null;
  const title=$("#tripRecommendTitle");if(title)title.textContent=t?`${t.title} · 추천 정보`:"추천 정보";
  body.innerHTML="";
  const meta=document.createElement("p");meta.className="trip-recommend-meta";
  meta.textContent=[t?[fmtDate(t.start_date),fmtDate(t.end_date)].filter(Boolean).join(" ~ "):"","피클이 정리한 공항 이동·맛집·일정"].filter(Boolean).join(" · ");
  const box=document.createElement("section");box.className="trip-pickle-notes";
  box.append(tripPickleBody(t?t.pickle_notes:null));
  body.append(meta,box);
  if(!dlg.open)dlg.showModal();
}
/* 실시간 반영으로 여행 정보가 바뀌면, 열려 있는 추천 정보 화면도 다시 그립니다. (읽기 전용) */
function refreshTripRecommend(){
  const dlg=$("#tripRecommendDialog");if(!dlg||!dlg.open||state.tripRecommendId==null)return;
  const t=tripById(state.tripRecommendId);if(t)openTripRecommend(t);
}
async function saveTripCommon(tripId,btn){
  const trip=tripById(tripId);
  const payload={memo:$("#tripDetailMemo")?.value.trim()||null};
  Object.assign(payload,tripInfoPayload(TRIP_INFO_INPUTS.detail),tripInfoCostPayload(TRIP_INFO_INPUTS.detail));
  if(btn)btn.disabled=true;
  let {error}=await sb.from("travel_plans").update(payload).eq("id",tripId);
  if(error){
    const hit=tripMissingColumns(error);
    if(hit){dropTripColumns(payload,hit);({error}=await sb.from("travel_plans").update(payload).eq("id",tripId))}
  }
  if(btn)btn.disabled=false;
  if(error)return toast("공통 정보를 저장하지 못했습니다.");
  await syncTripCosts({id:tripId,title:trip?.title,start_date:trip?.start_date},payload);
  await loadAll();toast(state.tripInfoSqlNeed?"메모는 저장했습니다. 비행기·숙소·교통편은 setup_v11.sql 실행 후 다시 저장해 주세요.":(state.tripCostSqlNeed?"저장했습니다. 금액은 setup_v12.sql 실행 후 다시 저장해 주세요.":"공통 정보를 저장했습니다."));
}
/* 일자별 접기/펼치기: 접힌 날짜는 state.tripDayCollapsed 에 남겨 다시 그려도 유지합니다. */
function tripDayBodyOpen(card){const b=card?.querySelector(".trip-day-body");return !!b&&!b.hidden}
function updateTripDayAllLabel(btn){
  const b=btn||$("#toggleAllTripDays");if(!b)return;
  const cards=[...document.querySelectorAll("#tripDetailBody .trip-day:not(.trip-outside)")];
  b.textContent=cards.some(c=>tripDayBodyOpen(c))?"전체 접기":"전체 펼치기";
}
function setTripDayCardOpen(card,open){
  const body=card.querySelector(".trip-day-body"),head=card.querySelector(".trip-day-head"),caret=card.querySelector(".trip-day-caret");
  if(!body||!head)return;
  body.hidden=!open;head.setAttribute("aria-expanded",open?"true":"false");if(caret)caret.textContent=open?"▾":"▸";
  const date=card.dataset.date;
  if(date){open?state.tripDayCollapsed.delete(date):state.tripDayCollapsed.add(date)}
  updateTripDayAllLabel();
}
function toggleAllTripDays(){
  const cards=[...document.querySelectorAll("#tripDetailBody .trip-day:not(.trip-outside)")];if(!cards.length)return;
  const open=!cards.some(c=>tripDayBodyOpen(c));
  cards.forEach(c=>setTripDayCardOpen(c,open));
}
function tripDaysToolbar(){
  const bar=document.createElement("div");bar.className="trip-days-toolbar";
  const h=document.createElement("h3");h.textContent="일자별 일정·지출";
  const btn=document.createElement("button");btn.type="button";btn.className="text-button";btn.id="toggleAllTripDays";btn.onclick=toggleAllTripDays;
  bar.append(h,btn);updateTripDayAllLabel(btn);return bar;
}
function renderTripDetail(){
  const dlg=$("#tripDetailDialog"),body=$("#tripDetailBody");if(!dlg||!body)return;
  const trip=tripById(state.tripDetailId);
  if(!trip){if(dlg.open)dlg.close();state.tripDetailId=null;return}
  $("#tripDetailTitle").textContent=trip.title;body.innerHTML="";
  const dates=tripDayDates(trip),expenses=tripExpenses(trip),inRange=new Set(dates);
  const outside=dates.length?expenses.filter(x=>!inRange.has(String(moneyDate(x)).slice(0,10))):[];
  const head=document.createElement("section");head.className="trip-detail-head";
  const meta=document.createElement("p");meta.className="trip-detail-meta";
  meta.textContent=[fmtDate(trip.start_date),fmtDate(trip.end_date)].filter(Boolean).join(" ~ ")||"날짜 없음";
  if(dates.length)meta.textContent+=` · ${dates.length}일`;
  /* 여행 상세는 내가 적는 칸(공통 정보)·지출·Day1~N 만. 피클이 정리한 정보는
     카드의 '추천 정보' 버튼으로 따로 열리는 화면에서 봅니다. */
  const pair=document.createElement("div");pair.className="trip-top-pair";
  pair.append(tripCommonCard(trip));
  const recommendLink=document.createElement("button");recommendLink.type="button";recommendLink.className="text-button trip-recommend-link";recommendLink.textContent="추천 정보 보기 ›";recommendLink.onclick=()=>openTripRecommend(trip);
  pair.append(recommendLink);
  head.append(meta,pair);
  const total=document.createElement("div");total.className="trip-total-card";
  total.innerHTML="<span>여행 전체 지출</span><strong></strong><small></small>";
  // 공통 경비(비행기·숙소·교통편)는 travel_plans 컬럼에서, 일별 지출은 trip_cost_key 가 없는
  // 가계부 항목에서 더합니다. 가계부에 1:1 로 둔 공통 경비 사본은 여기서 빼 이중 합산을 막습니다.
  const commonTotal=tripCommonTotal(trip),dayTotal=sumAmount(expenses);
  total.querySelector("strong").textContent=money(commonTotal+dayTotal);
  total.querySelector("small").textContent=[`공통 ${money(commonTotal)} + 일별 ${money(dayTotal)} (${expenses.length}건)`,outside.length?`기간 밖 ${outside.length}건`:null,"가계부 합계에 포함"].filter(Boolean).join(" · ");
  head.append(total);body.append(head);
  if(state.tripSqlNeed){
    const hint=document.createElement("p");hint.className="trip-sql-hint";hint.textContent=TRIP_SQL_HINT;body.append(hint);
  }else if(!dates.length){
    const hint=document.createElement("p");hint.className="trip-sql-hint";hint.textContent="시작·종료 날짜를 넣으면 Day1~DayN 칸이 생깁니다. 지금은 공통 정보만 쓸 수 있습니다.";body.append(hint);
  }else{
    body.append(tripDaysToolbar());
    dates.forEach((date,i)=>body.append(tripDayCard(trip,date,i,expenses)));
  }
  if(!state.tripSqlNeed&&outside.length)body.append(tripOutsideCard(outside));
}
function tripDayCard(trip,date,index,allExpenses){
  const dayExpenses=allExpenses.filter(x=>String(moneyDate(x)).slice(0,10)===date);
  const open=!state.tripDayCollapsed.has(date);
  const card=document.createElement("section");card.className="trip-day";card.dataset.date=date;
  const head=document.createElement("button");head.type="button";head.className="trip-day-head";head.setAttribute("aria-expanded",open?"true":"false");
  const left=document.createElement("div");const strong=document.createElement("strong");strong.textContent=`Day ${index+1}`;
  const when=document.createElement("div");when.className="meta";when.textContent=fmtDate(date);left.append(strong,when);
  const right=document.createElement("span");right.className="trip-day-head-right";
  const sum=document.createElement("span");sum.className="trip-day-total";sum.textContent=money(sumAmount(dayExpenses));
  const caret=document.createElement("span");caret.className="trip-day-caret";caret.textContent=open?"▾":"▸";
  right.append(sum,caret);head.append(left,right);card.append(head);
  const body=document.createElement("div");body.className="trip-day-body";body.hidden=!open;card.append(body);
  head.onclick=()=>setTripDayCardOpen(card,!tripDayBodyOpen(card));
  const memo=document.createElement("input");memo.type="text";memo.className="trip-day-memo";memo.placeholder="이날 일정·메모 (한 줄)";memo.value=oneLine(tripDayMemo(trip,date));
  body.append(memo);
  const save=document.createElement("button");save.type="button";save.className="small-button trip-day-memo-save";save.textContent="이날 메모 저장";
  save.onclick=()=>saveTripDayMemo(trip.id,date,card,save);body.append(save);
  const listBox=document.createElement("div");listBox.className="trip-day-expenses";
  if(!dayExpenses.length){const empty=document.createElement("p");empty.className="meta trip-day-empty";empty.textContent="이날 지출 없음";listBox.append(empty)}
  dayExpenses.forEach(x=>listBox.append(tripExpenseRow(x)));
  body.append(listBox,tripExpenseForm(trip,date));
  return card;
}
function tripExpenseRow(x,showDate){
  const row=document.createElement("div");row.className="trip-expense-row";
  const main=document.createElement("button");main.type="button";main.className="trip-expense-main";
  main.innerHTML="<strong></strong><span class='meta'></span>";
  main.querySelector("strong").textContent=x.content;
  main.querySelector(".meta").textContent=[showDate?fmtDate(String(moneyDate(x)).slice(0,10)):null,x.expense_group||"미분류",x.writer].filter(Boolean).join(" · ");
  main.onclick=()=>editMoney(x);
  const amount=document.createElement("span");amount.className="amount";amount.textContent=money(x.amount);
  const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="삭제";
  del.onclick=async()=>{if(await removeRow("couple_items",x.id,"이 여행 지출을 삭제할까요? 가계부에서도 함께 사라집니다."))refreshTripDetail()};
  row.append(main,amount,del);return row;
}
function fillExpenseCatSelect(sel,preferred){
  const names=state.expenseCategories.length?state.expenseCategories.map(c=>c.name):["미분류"];
  sel.innerHTML="";names.forEach(n=>sel.add(new Option(n,n)));
  sel.value=names.includes(preferred)?preferred:(names.includes("여행")?"여행":names[0]);
}
function tripExpenseForm(trip,date){
  const form=document.createElement("div");form.className="trip-expense-add";
  const content=document.createElement("input");content.className="trip-exp-content";content.placeholder="이날 지출 내용 (예: 점심)";
  /* 금액과 여행(카테고리) 칸은 줄을 나누지 않고, 금액 오른쪽에 작은 칸으로 붙입니다. */
  const grid=document.createElement("div");grid.className="trip-exp-amount-row";
  const amount=document.createElement("input");amount.className="trip-exp-amount";amount.type="number";amount.min="0";amount.step="100";amount.inputMode="numeric";amount.placeholder="금액(원)";
  const cat=document.createElement("select");cat.className="trip-exp-cat";cat.setAttribute("aria-label","지출 카테고리");fillExpenseCatSelect(cat,"여행");
  grid.append(amount,cat);
  const add=document.createElement("button");add.type="button";add.className="primary-button";add.textContent="이날 지출 추가";
  add.onclick=()=>addTripExpense(trip.id,date,form,add);
  form.append(content,grid,add);return form;
}
function tripOutsideCard(list){
  const card=document.createElement("section");card.className="trip-day trip-outside";
  const head=document.createElement("div");head.className="trip-day-head";
  const left=document.createElement("div");left.innerHTML="<strong>기간 밖 날짜 지출</strong><div class='meta'></div>";
  left.querySelector(".meta").textContent="여행 기간을 줄여 화면에 칸이 없는 날짜의 지출입니다. 가계부 합계에는 들어 있습니다.";
  const sum=document.createElement("span");sum.className="trip-day-total";sum.textContent=money(sumAmount(list));
  head.append(left,sum);card.append(head);
  const box=document.createElement("div");box.className="trip-day-expenses";
  [...list].sort((a,b)=>String(moneyDate(a)).localeCompare(String(moneyDate(b)))).forEach(x=>box.append(tripExpenseRow(x,true)));
  card.append(box);return card;
}
async function saveTripDayMemo(tripId,date,card,btn){
  const memo=card.querySelector(".trip-day-memo").value.trim();
  if(!memo&&!tripDayRow(tripById(tripId),date))return toast("이날 메모가 비어 있습니다.");
  btn.disabled=true;
  // 한 여행의 같은 날짜 칸은 한 줄만: unique(trip_id, day_date) 기준 upsert
  const {error}=await sb.from("travel_day_plans").upsert({trip_id:tripId,day_date:date,memo:memo||null,writer:currentName(),deleted_at:null},{onConflict:"trip_id,day_date"});
  btn.disabled=false;
  if(error){state.tripSqlNeed=true;renderTripDetail();return toast("이날 메모를 저장하지 못했습니다. setup_v10.sql 적용을 확인해 주세요.")}
  await loadAll();toast(memo?"이날 메모를 저장했습니다.":"이날 메모를 지웠습니다.");
}
async function addTripExpense(tripId,date,form,btn){
  const content=form.querySelector(".trip-exp-content").value.trim(),amount=Number(form.querySelector(".trip-exp-amount").value),group=form.querySelector(".trip-exp-cat").value||"여행";
  if(!content)return toast("지출 내용을 입력하세요.");
  if(!amount||amount<=0)return toast("금액을 확인하세요.");
  btn.disabled=true;
  const {error}=await sb.from("couple_items").insert({content,category:"가계부",expense_group:group,writer:currentName(),completed:false,event_date:date,amount,trip_id:tripId});
  btn.disabled=false;
  if(error){
    if(/trip_id/i.test(error.message||"")){state.tripSqlNeed=true;renderTripDetail();return toast("지출을 저장하지 못했습니다. setup_v10.sql 적용을 확인해 주세요.")}
    return toast("지출을 저장하지 못했습니다.");
  }
  form.querySelector(".trip-exp-content").value="";form.querySelector(".trip-exp-amount").value="";
  toast("가계부에 저장했습니다.");await loadAll();
}
async function addSchedule(){const title=$("#scheduleTitle").value.trim(),start=$("#scheduleStartDate").value,end=$("#scheduleEndDate").value||start;if(!title)return toast("일정 제목을 입력하세요.");if(!start)return toast("시작 날짜를 선택하세요.");if(end<start)return toast("종료 날짜를 확인하세요.");const all=$("#scheduleAllDay").checked;const {error}=await sb.from("schedule_events").insert({title,start_date:start,end_date:end,all_day:all,start_time:all?null:$("#scheduleStartTime").value||null,end_time:all?null:$("#scheduleEndTime").value||null,target_person:$("#scheduleTarget").value||currentName(),category:$("#scheduleCategory").value||"미분류",location:$("#scheduleLocation").value.trim()||null,memo:$("#scheduleMemo").value.trim()||null,writer:currentName()});if(error)return toast("일정을 저장하지 못했습니다.");["#scheduleTitle","#scheduleStartDate","#scheduleEndDate","#scheduleStartTime","#scheduleEndTime","#scheduleLocation","#scheduleMemo"].forEach(s=>$(s).value="");$("#scheduleAllDay").checked=true;$("#scheduleTimeRow").hidden=true;fillScheduleTargetSelect(currentName());await loadAll();closeScheduleForm();toast("일정을 저장했습니다.")}
function scheduleMatches(x,q){return !q||`${x.title||""} ${x.memo||""} ${x.location||""}`.toLowerCase().includes(q)}
function scheduleCategoryMatches(x){return state.scheduleFilter==="전체"||(x.category||"미분류")===state.scheduleFilter}
function scheduleCard(x){
  const card=document.createElement("article");card.className=`schedule-card ${x.source==="travel"?"travel-linked":""}`;
  const top=document.createElement("div");top.className="schedule-card-top";const title=document.createElement("strong");title.textContent=x.title;const badge=document.createElement("span");badge.className="category-badge";badge.textContent=x.category||"미분류";top.append(title,badge);
  const meta=document.createElement("div");meta.className="meta schedule-meta";
  const date=document.createElement("span");date.textContent=dateRangeText(x);meta.append(date);
  const target=x.target_person||x.writer;if(target){const sep=document.createElement("span");sep.textContent=" · ";const targetEl=document.createElement("span");targetEl.className="schedule-target-display";targetEl.textContent=target;meta.append(sep,targetEl)}
  if(x.location){const sep=document.createElement("span");sep.textContent=" · ";const loc=document.createElement("span");loc.textContent=x.location;meta.append(sep,loc)}
  const memo=document.createElement("p");memo.textContent=x.memo||"";
  const actions=document.createElement("div");actions.className="card-actions";
  if(x.source==="device"){const hint=document.createElement("small");hint.className="device-hint";hint.textContent=`📱 ${x.external_calendar||"폰 캘린더"} · 읽기 전용`;actions.append(hint)}
  else{actions.append(calendarButton(x));if(x.source==="schedule"){const edit=editButton(()=>editSchedule(x));const del=document.createElement("button");del.className="delete-button";del.textContent="삭제";del.onclick=()=>removeRow("schedule_events",x.id,"이 일정을 삭제할까요?");actions.append(edit,del)}else{const hint=document.createElement("small");hint.textContent="여행 메뉴와 자동 연결됨";actions.append(hint)}}
  card.append(top,meta,memo,actions);return card
}
function renderScheduleCards(container,list,emptyText){container.innerHTML="";if(!list.length){container.innerHTML=`<div class="empty">${emptyText}</div>`;return}list.forEach(x=>container.append(scheduleCard(x)))}
function renderSchedules(){
  const all=unifiedSchedules(),q=(document.querySelector("#scheduleSearch")?.value||"").trim().toLowerCase(),period=document.querySelector("#scheduleDateFilter")?.value||"future",today=iso();
  els.scheduleFilters.innerHTML="";["전체","여행","폰 캘린더",...state.scheduleCategories.map(c=>c.name).filter(n=>n!=="여행")].filter((v,i,a)=>a.indexOf(v)===i).forEach(name=>{const b=document.createElement("button");b.className=`chip ${state.scheduleFilter===name?"active":""}`;b.textContent=name;b.onclick=()=>{state.scheduleFilter=name;renderSchedules()};els.scheduleFilters.append(b)});
  const td=new Date(today+"T00:00:00"),weekEnd=new Date(td);weekEnd.setDate(td.getDate()+6-td.getDay()),monthEnd=new Date(td.getFullYear(),td.getMonth()+1,0);const wEnd=iso(weekEnd),mStart=`${today.slice(0,7)}-01`,mEnd=iso(monthEnd);
  const common=x=>scheduleCategoryMatches(x)&&scheduleMatches(x,q),future=all.filter(x=>common(x)&&(x.end_date||x.start_date)>=today).filter(x=>{const sd=x.start_date||"",ed=x.end_date||sd;if(period==="today")return sd<=today&&ed>=today;if(period==="week")return sd<=wEnd&&ed>=today;if(period==="month")return sd<=mEnd&&ed>=mStart;return true});
  const past=all.filter(x=>common(x)&&(x.end_date||x.start_date)<today).sort((a,b)=>(b.end_date||b.start_date).localeCompare(a.end_date||a.start_date));
  renderScheduleCards(els.scheduleList,future,"다가오는 일정이 없습니다.");renderScheduleCards(els.pastScheduleList,past,"지난 일정이 없습니다.");const count=document.querySelector("#pastScheduleCount");if(count)count.textContent=`(${past.length}건)`;renderScheduleCalendar()
}
function placeScheduleForm(){const panel=document.querySelector("#scheduleFormPanel"),list=document.querySelector("#scheduleListSection"),calendar=document.querySelector("#scheduleCalendarSection");if(!panel||!list||!calendar)return;if(state.scheduleViewMode==="list")list.prepend(panel);else calendar.append(panel)}
function showScheduleMode(mode){state.scheduleViewMode=mode;const calendar=mode==="calendar";document.querySelector("#scheduleCalendarSection").hidden=!calendar;document.querySelector("#scheduleListSection").hidden=calendar;document.querySelector("#calendarViewButton").classList.toggle("active",calendar);document.querySelector("#listViewButton").classList.toggle("active",!calendar);localStorage.setItem("schedule_view_mode",mode);placeScheduleForm();if(calendar)renderScheduleCalendar();else renderSchedules()}
function openScheduleForm(date){const panel=document.querySelector("#scheduleFormPanel");fillScheduleTargetSelect(currentName());placeScheduleForm();if(date){document.querySelector("#scheduleStartDate").value=date;document.querySelector("#scheduleEndDate").value=date}panel.hidden=false;requestAnimationFrame(()=>{panel.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>document.querySelector("#scheduleTitle")?.focus(),250)})}
function closeScheduleForm(){const panel=document.querySelector("#scheduleFormPanel");if(panel)panel.hidden=true}
function eventsOnDate(date){return unifiedSchedules().filter(x=>(x.start_date||"")<=date&&(x.end_date||x.start_date||"")>=date)}
function renderScheduleCalendar(){
  if(!els.scheduleCalendar)return;const cursor=state.calendarCursor instanceof Date?state.calendarCursor:new Date();const y=cursor.getFullYear(),m=cursor.getMonth();document.querySelector("#calendarMonthTitle").textContent=`${y}년 ${m+1}월`;
  const first=new Date(y,m,1),gridStart=new Date(y,m,1-first.getDay()),today=iso();els.scheduleCalendar.innerHTML="";
  for(let i=0;i<42;i++){const d=new Date(gridStart);d.setDate(gridStart.getDate()+i);const key=iso(d),events=eventsOnDate(key);const cell=document.createElement("button");cell.type="button";cell.className=`calendar-day ${d.getMonth()!==m?"other-month":""} ${key===today?"today":""} ${key===state.selectedCalendarDate?"selected":""}`;const num=document.createElement("span");num.className="day-number";num.textContent=d.getDate();cell.append(num);events.slice(0,2).forEach(ev=>{const dot=document.createElement("span");dot.className=`calendar-event-dot ${ev.source==="travel"?"travel":ev.source==="device"?"device":""}`;dot.textContent=ev.title;cell.append(dot)});if(events.length>2){const more=document.createElement("span");more.className="calendar-more";more.textContent=`+${events.length-2}개`;cell.append(more)}cell.onclick=()=>{state.selectedCalendarDate=key;if(d.getMonth()!==m){state.calendarCursor=new Date(d.getFullYear(),d.getMonth(),1)}renderScheduleCalendar()};els.scheduleCalendar.append(cell)}
  renderCalendarDayEvents(state.selectedCalendarDate||today)
}
function renderCalendarDayEvents(date){if(!els.calendarDayEvents)return;const events=eventsOnDate(date);els.calendarDayEvents.innerHTML=`<h3 class="calendar-day-title">${fmtDate(date)} 일정</h3>`;if(!events.length){els.calendarDayEvents.innerHTML+='<div class="empty">이 날짜의 일정이 없습니다.</div>';return}events.forEach(x=>{const box=document.createElement("article");box.className="calendar-day-event";const title=document.createElement("strong");title.textContent=x.title;const meta=document.createElement("div");meta.className="meta";meta.textContent=[x.category,dateRangeText(x),x.location,x.target_person||x.writer||"모두"].filter(Boolean).join(" · ");box.append(title,meta);const calActions=document.createElement("div");calActions.className="calendar-day-event-actions";if(x.source==="device"){const hint=document.createElement("small");hint.className="device-hint";hint.textContent=`📱 ${x.external_calendar||"폰 캘린더"}`;calActions.append(hint)}else{const cal=calendarButton(x);cal.onclick=e=>{e.stopPropagation();addToDeviceCalendar(x,cal)};calActions.append(cal)}box.append(calActions);if(x.source==="schedule"){const actions=calActions;const edit=editButton(e=>{e.stopPropagation();editSchedule(x)});const del=document.createElement("button");del.className="delete-button";del.textContent="삭제";del.onclick=e=>{e.stopPropagation();removeRow("schedule_events",x.id,"이 일정을 삭제할까요?")};actions.append(edit,del);box.append(actions)}box.onclick=()=>{if(x.source==="schedule")editSchedule(x)};els.calendarDayEvents.append(box)})}
function goToScheduleDate(date,scroll=true){if(state.scheduleViewMode!=="calendar")showScheduleMode("calendar");const [y,m]=date.split("-").map(Number);state.calendarCursor=new Date(y,m-1,1);state.selectedCalendarDate=date;renderScheduleCalendar();if(scroll)requestAnimationFrame(()=>document.querySelector("#calendarDayEvents")?.scrollIntoView({behavior:"smooth",block:"start"}))}
function renderScheduleSearch(){
  const input=$("#scheduleQuickSearch"),box=$("#scheduleSearchResults");if(!input||!box)return;const q=input.value.trim().toLowerCase();if(!q){box.hidden=true;box.innerHTML="";return}
  const today=iso(),isPast=x=>(x.end_date||x.start_date)<today;
  const list=unifiedSchedules().filter(x=>`${x.title||""} ${x.location||""} ${x.memo||""} ${x.category||""}`.toLowerCase().includes(q)).sort((a,b)=>isPast(a)!==isPast(b)?(isPast(a)?1:-1):isPast(a)?b.start_date.localeCompare(a.start_date):a.start_date.localeCompare(b.start_date)).slice(0,30);
  box.hidden=false;box.innerHTML="";if(!list.length){box.innerHTML='<div class="empty">검색 결과가 없습니다.</div>';return}
  list.forEach(x=>{const b=document.createElement("button");b.type="button";b.className=`schedule-search-item${isPast(x)?" past":""}`;b.innerHTML="<strong></strong><small></small>";b.querySelector("strong").textContent=x.title;b.querySelector("small").textContent=[dateRangeText(x),x.category,x.location].filter(Boolean).join(" · ");b.onclick=()=>{box.hidden=true;input.blur();goToScheduleDate(x.start_date)};box.append(b)});
}
function hm(t){return t?String(t).slice(0,5):""}
function dateRangeText(x){const d=x.start_date===x.end_date||!x.end_date?fmtDate(x.start_date):`${fmtDate(x.start_date)} ~ ${fmtDate(x.end_date)}`;return x.all_day!==false?d:`${d} ${hm(x.start_time)}${x.end_time?`~${hm(x.end_time)}`:""}`}
function calendarButton(item){if(autoCalendarSync()){const s=document.createElement("span");s.hidden=true;return s}const b=document.createElement("button");b.className=isCalendarSaved(item)?"calendar-button saved":"calendar-button";b.textContent=isCalendarSaved(item)?"✓ 저장 완료":"📅 휴대폰 캘린더에 추가";b.onclick=()=>addToDeviceCalendar(item,b);return b}
function calendarDates(item){const start=item.start_date||iso(),end=item.end_date||start;if(item.all_day!==false){const next=new Date(end+"T00:00:00");next.setDate(next.getDate()+1);return `${ymdCompact(start)}/${ymdCompact(iso(next))}`}return `${dtCompact(start,item.start_time||"09:00")}/${dtCompact(end,item.end_time||item.start_time||"10:00")}`}
function googleCalendarUrl(item){return `https://calendar.google.com/calendar/render?${new URLSearchParams({action:"TEMPLATE",text:item.title||"일정",dates:calendarDates(item),details:item.memo||"",location:item.location||"",ctz:"Asia/Seoul"}).toString()}`}
function icsText(item){const start=item.start_date||iso(),end=item.end_date||start;let ds,de;if(item.all_day!==false){const next=new Date(end+"T00:00:00");next.setDate(next.getDate()+1);ds=`DTSTART;VALUE=DATE:${ymdCompact(start)}`;de=`DTEND;VALUE=DATE:${ymdCompact(iso(next))}`}else{ds=`DTSTART;TZID=Asia/Seoul:${dtCompact(start,item.start_time||"09:00")}`;de=`DTEND;TZID=Asia/Seoul:${dtCompact(end,item.end_time||item.start_time||"10:00")}`}return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//우리둘//V10//KO","BEGIN:VEVENT",`UID:${item.source||"schedule"}-${item.id||Date.now()}@our-couple-app`,ds,de,`SUMMARY:${escapeICS(item.title||"일정")}`,`DESCRIPTION:${escapeICS(item.memo||"")}`,`LOCATION:${escapeICS(item.location||"")}`,"END:VEVENT","END:VCALENDAR"].join("\r\n")}
function markCalendarSaved(){if(!state.calendarItem)return;localStorage.setItem(localCalendarKey(state.calendarItem),"1");if(state.calendarButton){state.calendarButton.textContent="✓ 저장 완료";state.calendarButton.classList.add("saved")}}
function addToDeviceCalendar(item,button){if(isCalendarSaved(item)&&!confirm("이미 이 휴대폰에서 추가한 일정입니다. 다시 추가하면 중복될 수 있습니다. 다시 추가할까요?"))return;state.calendarItem=item;state.calendarButton=button;if(window.AndroidBridge){const [b,e,all]=calendarMillis(item);AndroidBridge.addCalendarEvent(item.title||"일정",b,e,all,item.location||"",item.memo||"");markCalendarSaved();toast("캘린더 화면에서 저장을 눌러주세요.")}else if(/Android/i.test(navigator.userAgent))openGoogleCalendar();else document.querySelector("#calendarDialog").showModal()}
function calendarMillis(item){const all=item.all_day!==false,start=item.start_date||iso(),end=item.end_date||start,p=v=>v.split("-").map(Number);if(all){const [y,m,d]=p(start),[y2,m2,d2]=p(end);return [Date.UTC(y,m-1,d),Date.UTC(y2,m2-1,d2+1),true]}const t=(date,time)=>{const [y,m,d]=p(date),[hh,mm]=(time||"09:00").split(":").map(Number);return new Date(y,m-1,d,hh,mm).getTime()};const b=t(start,item.start_time),e=t(end,item.end_time||item.start_time);return [b,e>b?e:b+3600000,false]}

function showMoneyMode(mode){
  state.moneyViewMode=mode;
  $("#moneyListSection").hidden=mode!=="list";
  $("#moneySummarySection").hidden=mode!=="summary";
  $("#moneyListViewButton").classList.toggle("active",mode==="list");
  $("#moneySummaryViewButton").classList.toggle("active",mode==="summary");
  if(mode==="summary")renderMoneySummary(state.records.filter(x=>x.category==="가계부"&&x.amount!=null));
}
function setMoneySummaryMonth(offset=0){
  const [y,m]=state.moneySummaryMonth.split("-").map(Number),d=new Date(y,m-1+offset,1);
  state.moneySummaryMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
  const input=$("#moneySummaryMonth");if(input)input.value=state.moneySummaryMonth;
  renderMoney(state.records.filter(x=>x.category==="가계부"&&x.amount!=null));renderMoneySummary(state.records.filter(x=>x.category==="가계부"&&x.amount!=null));
}
function renderSummaryRows(container,items,total){
  container.innerHTML="";
  if(!items.length){container.innerHTML='<div class="empty">이 달의 지출 내역이 없습니다.</div>';return}
  items.forEach(([name,amount,count])=>{const row=document.createElement("div");row.className="summary-row";const pct=total?Math.round(amount/total*100):0;row.innerHTML=`<div class="summary-row-top"><strong></strong><span>${money(amount)} · ${count}건</span></div><div class="summary-bar"><i style="width:${pct}%"></i></div>`;row.querySelector("strong").textContent=name;container.append(row)});
}
function renderMoneySummary(all){
  const prefix=state.moneySummaryMonth||iso().slice(0,7),list=all.filter(x=>moneyDate(x).startsWith(prefix)).sort((a,b)=>moneyDate(b).localeCompare(moneyDate(a))||String(b.created_at||"").localeCompare(String(a.created_at||"")));
  const box=$("#moneySummaryList");if(box)renderMoneyFlatList(box,list);
  const total=list.reduce((sum,x)=>sum+Number(x.amount||0),0);
  $("#moneySummaryTotal").textContent=money(total);$("#moneySummaryCount").textContent=`${list.length}건`;
  const groupBy=key=>{const map=new Map();list.forEach(x=>{const name=x[key]||"미분류",v=map.get(name)||[0,0];map.set(name,[v[0]+Number(x.amount||0),v[1]+1])});return [...map.entries()].map(([name,[amount,count]])=>[name,amount,count]).sort((a,b)=>b[1]-a[1])};
  renderSummaryRows(els.moneyCategorySummary,groupBy("expense_group"),total);renderSummaryRows(els.moneyWriterSummary,groupBy("writer"),total);
}
async function shareDeviceCalendar(){const item=state.calendarItem;if(!item)return;const file=new File([icsText(item)],`${(item.title||"일정").replace(/[\/:*?"<>|]/g,"_")}.ics`,{type:"text/calendar"});try{if(navigator.canShare?.({files:[file]})){await navigator.share({title:item.title||"일정",files:[file]});markCalendarSaved();document.querySelector("#calendarDialog").close();toast("공유 목록에서 삼성 캘린더 또는 기본 캘린더를 선택해 저장하세요.");return}}catch(e){if(e.name==="AbortError")return}const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);markCalendarSaved();document.querySelector("#calendarDialog").close();toast("캘린더 파일을 받았습니다. 알림에서 파일을 누르면 캘린더에 추가됩니다.")}
function openGoogleCalendar(){const item=state.calendarItem;if(!item)return;const opened=window.open(googleCalendarUrl(item),"_blank");if(!opened)location.href=googleCalendarUrl(item);markCalendarSaved();document.querySelector("#calendarDialog").close();toast("Google 캘린더에서 저장을 누르면 삼성 캘린더에도 표시됩니다.")}
async function addMoney(){const amount=Number($("#moneyAmount").value),content=$("#moneyContent").value.trim();if(!amount||amount<=0)return toast("금액을 입력하세요.");if(!content)return toast("사용한 곳이나 내용을 입력하세요.");const {error}=await sb.from("couple_items").insert({content,category:"가계부",writer:els.moneyWriter.value,completed:false,event_date:$("#moneyDate").value||iso(),amount,expense_group:$("#moneyCategory").value||"미분류"});if(error)return toast("지출을 저장하지 못했습니다.");$("#moneyAmount").value="";$("#moneyContent").value="";$("#moneyDate").value=iso();toast("지출을 저장했습니다.");await loadAll()}
function payBridge(){return !!(window.AndroidBridge&&typeof AndroidBridge.getPendingPayments==="function")}
const CATEGORY_HINTS=[["식비",/카페|커피|스타벅스|투썸|이디야|메가|빽다방|배달|요기요|쿠팡이츠|식당|김밥|맥도날드|버거|롯데리아|치킨|피자|베이커리|파리바게뜨|뚜레쥬르|GS25|CU|세븐일레븐|이마트24|편의점|국밥/i],["교통",/택시|카카오T|모빌리티|주유|에너지|칼텍스|S-OIL|오일|버스|지하철|코레일|SRT|티머니|하이패스|주차/i],["쇼핑",/쿠팡|무신사|올리브영|다이소|11번가|G마켓|옥션|지그재그|에이블리|29CM|스마트스토어/i],["생활용품",/이마트|홈플러스|롯데마트|코스트코|트레이더스|노브랜드/i],["의료",/약국|병원|의원|치과/i],["주거",/관리비|전기요금|가스|수도|월세/i]];
function guessExpenseCategory(text){const names=state.expenseCategories.map(c=>c.name);for(const [n,re] of CATEGORY_HINTS)if(re.test(text)&&names.includes(n))return n;return names.includes("미분류")?"미분류":(names[0]||"미분류")}
function ignoredPayments(){try{return typeof AndroidBridge.getIgnoredPayments==="function"?JSON.parse(AndroidBridge.getIgnoredPayments()).sort((a,b)=>b.time-a.time):[]}catch(e){return []}}
function pendingPayments(){try{return JSON.parse(AndroidBridge.getPendingPayments()).sort((a,b)=>b.time-a.time)}catch(e){return []}}
function renderAutoPay(force){
  const panel=$("#autoPayPanel");if(!panel)return;if(!payBridge()){panel.hidden=true;return}
  const access=AndroidBridge.hasPaymentAccess(),items=access?pendingPayments():[],ignored=access?ignoredPayments():[],sig=`${access}|${items.map(x=>x.id).join(",")}|${ignored.map(x=>x.id).join(",")}|${state.expenseCategories.length}`;
  if(!force&&sig===state.autoPaySig)return;state.autoPaySig=sig;
  if(!access){panel.hidden=false;panel.innerHTML='<div class="section-heading"><h2>결제 알림 자동 인식</h2></div><p class="help-text">은행·카드·페이 앱의 결제 알림을 모아두면, 검토해서 가계부에 저장하거나 무시할 수 있어요.</p><button type="button" class="secondary-button" id="autoPayEnable">알림 접근 허용하러 가기</button>';$("#autoPayEnable").onclick=()=>AndroidBridge.openPaymentAccessSettings();return}
  if(!items.length&&!ignored.length){panel.hidden=true;panel.innerHTML="";return}
  panel.hidden=false;panel.innerHTML=`<div class="section-heading"><h2>자동으로 찾은 지출 ${items.length}건</h2>${items.length?'<button type="button" class="text-button" id="autoPayDismissAll">모두 무시</button>':""}</div><div class="auto-pay-list"></div>`;
  if(ignored.length){const box=document.createElement("details");box.className="auto-pay-ignored";box.open=!!state.autoPayIgnoredOpen;box.ontoggle=()=>state.autoPayIgnoredOpen=box.open;box.innerHTML=`<summary>인식 못 한 결제 알림 ${ignored.length}건</summary><div class="auto-pay-ignored-head"><p class="help-text">결제인데 지출로 못 잡은 알림이 있으면 [지출로 추가]를 누르세요. 자주 놓치면 아래에서 이 앱을 절전에서 빼주세요.</p><button type="button" class="text-button ap-clear">목록 비우기</button></div><div class="auto-pay-ignored-list"></div><div class="auto-pay-ignored-actions"><button type="button" class="secondary-button ap-battery">배터리 설정 열기</button></div>`;const il=box.querySelector(".auto-pay-ignored-list");ignored.forEach(it=>{const d=new Date(it.time),row=document.createElement("div");row.className="auto-pay-ignored-row";row.innerHTML='<div><div class="auto-pay-source"></div><div class="auto-pay-raw"></div></div><button type="button" class="small-button">지출로 추가</button>';row.querySelector(".auto-pay-source").textContent=`${it.app} · ${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")} · ${it.reason||""}`;row.querySelector(".auto-pay-raw").textContent=it.text;row.querySelector("button").onclick=()=>{AndroidBridge.restoreIgnoredPayment(it.id);renderAutoPay(true)};il.append(row)});box.querySelector(".ap-battery").onclick=()=>AndroidBridge.openBatterySettings();box.querySelector(".ap-clear").onclick=()=>{if(!confirm("인식 못 한 알림 목록을 비울까요?"))return;AndroidBridge.clearIgnoredPayments();renderAutoPay(true)};panel.append(box)}
  const list=panel.querySelector(".auto-pay-list"),cats=state.expenseCategories.length?state.expenseCategories:[{name:"미분류"}];
  items.forEach(it=>{const d=new Date(it.time),row=document.createElement("div");row.className="auto-pay-item";
    row.innerHTML='<div class="auto-pay-source"></div><div class="auto-pay-raw"></div><div class="auto-pay-fields"><input class="ap-content" placeholder="사용처"><input class="ap-amount" type="number" inputmode="numeric" placeholder="금액"><select class="ap-cat"></select><input class="ap-date" data-date-field="date" placeholder="날짜"></div><div class="auto-pay-actions"><button type="button" class="secondary-button ap-skip">무시</button><button type="button" class="primary-button ap-save">저장</button></div>';
    setupDateFields(row);
    row.querySelector(".auto-pay-source").textContent=`${it.app} · ${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
    row.querySelector(".auto-pay-raw").textContent=it.text;row.querySelector(".ap-content").value=it.merchant||"";row.querySelector(".ap-amount").value=it.amount||"";row.querySelector(".ap-date").value=iso(d);
    const sel=row.querySelector(".ap-cat");cats.forEach(c=>sel.add(new Option(c.name,c.name)));sel.value=guessExpenseCategory(`${it.merchant} ${it.text}`);
    row.querySelector(".ap-skip").onclick=()=>{AndroidBridge.removePendingPayments(JSON.stringify([it.id]));renderAutoPay(true)};
    row.querySelector(".ap-save").onclick=async e=>{const content=row.querySelector(".ap-content").value.trim(),amount=Number(row.querySelector(".ap-amount").value);if(!content)return toast("사용처를 입력하세요.");if(!amount||amount<=0)return toast("금액을 확인하세요.");e.target.disabled=true;const {error}=await sb.from("couple_items").insert({content,category:"가계부",writer:currentName(),completed:false,event_date:row.querySelector(".ap-date").value||iso(),amount,expense_group:sel.value||"미분류"});if(error){e.target.disabled=false;return toast("저장하지 못했습니다.")}AndroidBridge.removePendingPayments(JSON.stringify([it.id]));toast("가계부에 저장했습니다.");renderAutoPay(true);await loadAll()};
    list.append(row)});
  if(items.length)$("#autoPayDismissAll").onclick=()=>{if(!confirm(`${items.length}건을 모두 무시할까요?`))return;AndroidBridge.removePendingPayments(JSON.stringify(items.map(x=>x.id)));renderAutoPay(true)};
}
function checkPendingPayments(){if(!payBridge()||els.app.hidden)return;const before=state.autoPaySig;renderAutoPay(false);const n=AndroidBridge.hasPaymentAccess()?pendingPayments().length:0;if(n&&state.autoPaySig!==before&&!$("#moneyView").classList.contains("active"))toast(`결제 알림 ${n}건이 검토를 기다려요. 가계부에서 확인하세요.`)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkPendingPayments()});setInterval(checkPendingPayments,30000);
function moneyDate(x){return x.event_date||iso(new Date(x.created_at))}
/* 여행에 묶인 지출(가계부의 공통 경비·일별 지출)은 가계부 목록에 여행 이름을 함께 보여줍니다. */
function moneyTripTitle(x){const t=x&&x.trip_id?tripById(x.trip_id):null;return t?t.title:""}
function moneyRow(x){const row=document.createElement("button");row.type="button";row.className="money-row money-row-tap";const body=document.createElement("div");body.innerHTML="<strong></strong><div class='meta'></div>";body.querySelector("strong").textContent=x.content;body.querySelector(".meta").textContent=[x.expense_group||"미분류",moneyTripTitle(x),x.writer].filter(Boolean).join(" · ");const amount=document.createElement("div");amount.className="amount";amount.textContent=money(x.amount);row.onclick=()=>editMoney(x);row.append(body,amount);return row}
function moneyGroupHeader(cls,label,total,count){const h=document.createElement("div");h.className=cls;const l=document.createElement("strong");l.textContent=label;const r=document.createElement("span");r.textContent=`${count}건 · ${money(total)}`;h.append(l,r);return h}
function renderMoney(all){
  const q=(document.querySelector("#moneySearch")?.value||"").trim().toLowerCase(),mode=document.querySelector("#moneyPeriodFilter")?.value||"month",cat=document.querySelector("#moneyCategoryFilter")?.value||"all",prefix=state.moneySummaryMonth||iso().slice(0,7),[py,pm]=prefix.split("-").map(Number);
  const nav=$("#moneyMonthNav");if(nav)nav.hidden=mode!=="month";const title=$("#moneyListMonthTitle");if(title)title.textContent=`${py}년 ${pm}월`;
  const list=all.filter(x=>(mode==="all"||moneyDate(x).startsWith(prefix))&&(cat==="all"||(x.expense_group||"미분류")===cat)&&(!q||(x.content||"").toLowerCase().includes(q))).sort((a,b)=>moneyDate(b).localeCompare(moneyDate(a))||String(b.created_at||"").localeCompare(String(a.created_at||"")));
  const total=list.reduce((s,x)=>s+Number(x.amount||0),0),summary=$("#moneyListSummary");
  if(summary){const today=iso(),days=mode!=="month"?0:prefix===today.slice(0,7)?Number(today.slice(8,10)):prefix<today.slice(0,7)?new Date(py,pm,0).getDate():0;summary.innerHTML="<strong></strong><span></span>";summary.querySelector("strong").textContent=`${mode==="month"?`${pm}월`:"전체 기간"} ${money(total)}`;summary.querySelector("span").textContent=[`${list.length}건`,days?`하루 평균 ${money(Math.round(total/days))}`:""].filter(Boolean).join(" · ")}
  renderMoneyDayGroups(els.moneyList,list,mode==="all",mode==="month"?"이 달의 지출 내역이 없습니다.":"조건에 맞는 지출 내역이 없습니다.");
  if(state.moneyViewMode==="summary")renderMoneySummary(all);
}
function renderMoneyFlatList(container,list){
  container.innerHTML="";if(!list.length){container.innerHTML='<div class="empty">이 달의 지출 내역이 없습니다.</div>';return}
  const card=document.createElement("div");card.className="money-flat-list";
  list.forEach(x=>{const d=moneyDate(x),[,m,dd]=d.split("-").map(Number),day=["일","월","화","수","목","금","토"][new Date(d+"T00:00:00").getDay()];const row=document.createElement("button");row.type="button";row.className="money-flat-row";row.innerHTML="<span class='money-flat-date'></span><span class='money-flat-body'><strong></strong><small></small></span><span class='money-flat-amount'></span>";row.querySelector(".money-flat-date").textContent=`${m}/${dd} (${day})`;row.querySelector("strong").textContent=x.content;row.querySelector("small").textContent=[x.expense_group||"미분류",moneyTripTitle(x),x.writer].filter(Boolean).join(" · ");row.querySelector(".money-flat-amount").textContent=money(x.amount);row.onclick=()=>editMoney(x);card.append(row)});
  container.append(card);
}
function renderMoneyDayGroups(container,list,monthHeaders,emptyText){
  container.innerHTML="";if(!list.length){container.innerHTML=`<div class="empty">${emptyText}</div>`;return}
  const sum=arr=>arr.reduce((s,x)=>s+Number(x.amount||0),0);const byDate=new Map();list.forEach(x=>{const d=moneyDate(x);if(!byDate.has(d))byDate.set(d,[]);byDate.get(d).push(x)});
  let lastMonth="";byDate.forEach((items,d)=>{if(monthHeaders&&d.slice(0,7)!==lastMonth){lastMonth=d.slice(0,7);const monthItems=list.filter(x=>moneyDate(x).startsWith(lastMonth)),[yy,mm]=lastMonth.split("-").map(Number);container.append(moneyGroupHeader("money-month-header",`${yy}년 ${mm}월`,sum(monthItems),monthItems.length))}
    const [,m,dd]=d.split("-").map(Number),day=["일","월","화","수","목","금","토"][new Date(d+"T00:00:00").getDay()];const group=document.createElement("div");group.className="money-day-group";group.append(moneyGroupHeader(`money-day-header${d===iso()?" today":""}`,`${m}월 ${dd}일 (${day})`,sum(items),items.length));items.forEach(x=>group.append(moneyRow(x)));container.append(group)})
}
function openCategoryManager(mode){state.categoryMode=mode;$("#categoryDialogTitle").textContent=mode==="schedule"?"일정 카테고리 관리":"가계부 카테고리 관리";$("#newCategoryName").value="";renderCategoryManager();$("#categoryDialog").showModal()}
function categoryConfig(){return state.categoryMode==="schedule"?{table:"schedule_categories",items:state.scheduleCategories,recordTable:"schedule_events",field:"category"}:{table:"expense_categories",items:state.expenseCategories,recordTable:"couple_items",field:"expense_group"}}
function renderCategoryManager(){const c=categoryConfig(),box=$("#categoryManageList");box.innerHTML="";c.items.forEach((item,index)=>{const row=document.createElement("div");row.className="category-manage-row";const input=document.createElement("input");input.value=item.name;input.disabled=item.name==="미분류";const order=document.createElement("div");order.className="category-order-buttons";const up=document.createElement("button");up.type="button";up.className="order-button";up.textContent="↑";up.title="위로 이동";up.disabled=index===0;up.onclick=()=>moveCategory(index,-1);const down=document.createElement("button");down.type="button";down.className="order-button";down.textContent="↓";down.title="아래로 이동";down.disabled=index===c.items.length-1;down.onclick=()=>moveCategory(index,1);order.append(up,down);const save=document.createElement("button");save.type="button";save.className="small-button";save.textContent="수정";save.disabled=item.name==="미분류";save.onclick=()=>renameCategory(item,input.value.trim());const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="삭제";del.disabled=item.name==="미분류";del.onclick=()=>deleteCategory(item);row.append(input,order,save,del);box.append(row)})}
async function moveCategory(index,direction){const c=categoryConfig(),target=index+direction;if(target<0||target>=c.items.length)return;const ordered=[...c.items];[ordered[index],ordered[target]]=[ordered[target],ordered[index]];const updates=ordered.map((item,i)=>sb.from(c.table).update({sort_order:(i+1)*10}).eq("id",item.id));const results=await Promise.all(updates);if(results.some(r=>r.error))return toast("카테고리 순서를 저장하지 못했습니다.");await loadAll();renderCategoryManager();toast("카테고리 순서를 변경했습니다.")}
async function addCategory(){const name=$("#newCategoryName").value.trim();if(!name)return toast("카테고리 이름을 입력하세요.");const c=categoryConfig();if(c.items.some(x=>x.name===name))return toast("이미 있는 카테고리입니다.");const {error}=await sb.from(c.table).insert({name,sort_order:(c.items.at(-1)?.sort_order||0)+10});if(error)return toast("카테고리를 추가하지 못했습니다.");await loadAll();renderCategoryManager();$("#newCategoryName").value=""}
async function renameCategory(item,newName){if(!newName||newName===item.name)return;if(newName==="미분류")return toast("미분류 이름은 사용할 수 없습니다.");const c=categoryConfig();if(c.items.some(x=>x.name===newName))return toast("이미 있는 카테고리입니다.");let q=sb.from(c.recordTable).update({[c.field]:newName}).eq(c.field,item.name);if(state.categoryMode==="money")q=q.eq("category","가계부");const r=await q;if(r.error)return toast("사용 중인 항목을 수정하지 못했습니다.");const {error}=await sb.from(c.table).update({name:newName}).eq("id",item.id);if(error)return toast("카테고리 이름을 수정하지 못했습니다.");await loadAll();renderCategoryManager();toast("카테고리를 수정했습니다.")}
async function deleteCategory(item){if(!confirm(`'${item.name}' 카테고리를 삭제할까요? 사용 중인 항목은 미분류로 이동합니다.`))return;const c=categoryConfig();let q=sb.from(c.recordTable).update({[c.field]:"미분류"}).eq(c.field,item.name);if(state.categoryMode==="money")q=q.eq("category","가계부");const r=await q;if(r.error)return toast("사용 중인 항목을 이동하지 못했습니다.");const {error}=await sb.from(c.table).delete().eq("id",item.id);if(error)return toast("카테고리를 삭제하지 못했습니다.");await loadAll();renderCategoryManager();toast("카테고리를 삭제했습니다.")}
async function saveSettings(){const payload={id:1,partner_one:$("#partnerOneInput").value.trim()||"진성",partner_two:$("#partnerTwoInput").value.trim()||"성은"};const {error}=await sb.from("couple_settings").upsert(payload);if(error)return toast("설정을 저장하지 못했습니다.");state.settings={...state.settings,...payload};renderAll();toast("설정을 저장했습니다.")}
function openQuickMoney(){switchView("money");const panel=$(".quick-money-panel");panel?.classList.remove("quick-money-focus");requestAnimationFrame(()=>panel?.classList.add("quick-money-focus"));setTimeout(()=>$("#moneyAmount")?.focus(),150)}
const PARKING_CARS=["니로","제네시스"],PARKING_FLOORS={B3:"지하 3층",B4:"지하 4층",B5:"지하 5층"};
function parkingTime(v){const d=new Date(v);return `${fmtDate(iso(d))} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`}
function renderParking(){
  const box=$("#parkingCars"),history=$("#parkingHistory");if(!box||!history)return;const list=state.parking||[];box.innerHTML="";
  PARKING_CARS.forEach(car=>{const latest=list.find(x=>x.car===car),card=document.createElement("article");card.className="parking-card";card.innerHTML='<div class="parking-card-top"><strong></strong><span class="parking-floor"></span></div><div class="meta parking-when"></div><div class="parking-floor-buttons"></div>';card.querySelector("strong").textContent=car;card.querySelector(".parking-floor").textContent=latest?PARKING_FLOORS[latest.floor]||latest.floor:"기록 없음";card.querySelector(".parking-when").textContent=latest?[parkingTime(latest.recorded_at),latest.writer,latest.source].filter(Boolean).join(" · "):"아래에서 주차한 층을 누르세요.";const buttons=card.querySelector(".parking-floor-buttons");Object.entries(PARKING_FLOORS).forEach(([code,label])=>{const b=document.createElement("button");b.type="button";b.className=`parking-floor-button${latest?.floor===code?" active":""}`;b.textContent=label;b.onclick=()=>recordParking(car,code,"직접");buttons.append(b)});box.append(card)});
  history.innerHTML="";if(!list.length){history.innerHTML='<div class="empty">아직 주차 기록이 없습니다.</div>';return}
  list.slice(0,30).forEach(x=>{const row=document.createElement("div");row.className="parking-history-row";row.innerHTML="<div><strong></strong><div class='meta'></div></div>";row.querySelector("strong").textContent=`${x.car} · ${PARKING_FLOORS[x.floor]||x.floor}`;row.querySelector(".meta").textContent=[parkingTime(x.recorded_at),x.writer,x.source].filter(Boolean).join(" · ");const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="삭제";del.onclick=()=>deleteParking(x.id);row.append(del);history.append(row)});
}
async function recordParking(car,floor,source){const latest=(state.parking||[]).find(x=>x.car===car);if(latest&&latest.floor===floor&&Date.now()-new Date(latest.recorded_at).getTime()<60000){switchView("parking");return toast(`${car}: 방금 ${PARKING_FLOORS[floor]}로 기록했어요.`)}const {error}=await sb.from("parking_records").insert({car,floor,source,writer:currentName(),recorded_at:new Date().toISOString()});if(error)return toast("주차 위치를 저장하지 못했습니다.");await loadAll();switchView("parking");toast(`${car}: ${PARKING_FLOORS[floor]}로 기록했어요.`)}
async function deleteParking(id){if(!confirm("이 주차 기록을 삭제할까요?"))return;const {error}=await sb.from("parking_records").delete().eq("id",id);if(error)return toast("삭제하지 못했습니다.");await loadAll();toast("삭제했습니다.")}
function askParkingCar(floor,source){$("#parkingDialogTitle").textContent=`${PARKING_FLOORS[floor]}에 주차`;const box=$("#parkingDialogCars");box.innerHTML="";PARKING_CARS.forEach(car=>{const b=document.createElement("button");b.type="button";b.className="primary-button";b.textContent=car;b.onclick=()=>{$("#parkingDialog").close();recordParking(car,floor,source)};box.append(b)});$("#parkingDialog").showModal()}
function handleParkingRoute(){const params=new URLSearchParams(location.search),floor=params.get("parking");if(!floor)return;const car=params.get("car");params.delete("parking");params.delete("car");params.delete("k");const rest=params.toString();history.replaceState(null,"",location.pathname+(rest?`?${rest}`:"")+location.hash);if(!PARKING_FLOORS[floor])return;switchView("parking");if(PARKING_CARS.includes(car))recordParking(car,floor,"NFC");else askParkingCar(floor,"NFC")}
/** 로그인 안 된 브라우저(아이폰 사파리 등)에서 주차 스티커를 태그하면, 로그인 없이 주차 위치만 저장하고 결과만 보여줍니다. */
async function quickParkingNoLogin(){const p=new URLSearchParams(location.search),floor=p.get("parking"),car=p.get("car"),k=p.get("k");if(!floor||!k||!PARKING_FLOORS[floor]||!PARKING_CARS.includes(car))return false;history.replaceState(null,"",location.pathname);const box=$("#tagScreen"),title=$("#tagTitle"),text=$("#tagText");$("#loginScreen").hidden=true;els.profileScreen.hidden=true;els.app.hidden=true;box.hidden=false;title.textContent="저장 중…";text.textContent=`${car} · ${PARKING_FLOORS[floor]}`;let res=await sb.rpc("nfc_parking",{p_car:car,p_floor:floor,p_key:k});if(res.error){await new Promise(r=>setTimeout(r,1500));res=await sb.rpc("nfc_parking",{p_car:car,p_floor:floor,p_key:k})}if(res.error||res.data==="bad"){box.classList.add("fail");title.textContent="저장하지 못했어요";text.textContent=res.data==="bad"?"스티커 주소가 올바르지 않아요.":"인터넷 연결을 확인하고 다시 태그해 주세요.";return true}title.textContent="✓ 저장됐어요";text.textContent=`${car} · ${PARKING_FLOORS[floor]}${res.data==="dup"?" (방금 저장한 기록이 있어요)":""}\n이 창은 닫아도 돼요.`;return true}
function handleLaunchRoute(){const params=new URLSearchParams(location.search);if(params.get("quick")==="expense"||location.hash==="#expense")openQuickMoney();handleParkingRoute()}
$$('.profile-choice').forEach(b=>b.onclick=()=>chooseProfile(b.dataset.profile));$$('.nav-button').forEach(b=>b.onclick=()=>switchView(b.dataset.view));$$('[data-go]').forEach(b=>b.onclick=()=>switchView(b.dataset.go));$$('[data-go]').forEach(b=>b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();switchView(b.dataset.go)}}));$("#settingsShortcut").onclick=()=>switchView("settings");$("#addShop").onclick=addShopping;$("#clearBought").onclick=async()=>{const n=state.shopping.filter(x=>x.completed).length;if(!n)return toast("정리할 구매완료 항목이 없습니다.");if(!confirm(`구매완료 항목 ${n}개를 휴지통으로 옮길까요?`))return;const {error}=await sb.from("shopping_items").update({deleted_at:new Date().toISOString()}).eq("completed",true).is("deleted_at",null);if(error)return toast("정리하지 못했습니다.");await loadAll()};$("#addTrip").onclick=addTrip;$("#toggleTripDays").onclick=()=>{if(state.tripDaysOpen)captureTripDayDraft();state.tripDaysOpen=!state.tripDaysOpen;renderTripDayInputs()};$("#tripStart").onchange=e=>{const end=$("#tripEnd");if(!end.value||end.value<e.target.value)end.value=e.target.value};["#tripStart","#tripEnd"].forEach(s=>$(s).addEventListener("change",()=>{if(!state.tripDaysOpen)return;captureTripDayDraft();renderTripDayInputs()}));$("#addSchedule").onclick=addSchedule;$("#calendarViewButton").onclick=()=>showScheduleMode("calendar");$("#listViewButton").onclick=()=>showScheduleMode("list");$("#calendarPrev").onclick=()=>{state.calendarCursor=new Date(state.calendarCursor.getFullYear(),state.calendarCursor.getMonth()-1,1);renderScheduleCalendar()};$("#calendarNext").onclick=()=>{state.calendarCursor=new Date(state.calendarCursor.getFullYear(),state.calendarCursor.getMonth()+1,1);renderScheduleCalendar()};$("#calendarToday").onclick=()=>goToScheduleDate(iso(),false);$("#scheduleQuickSearch").addEventListener("input",renderScheduleSearch);$("#scheduleQuickSearch").addEventListener("focus",renderScheduleSearch);$("#scheduleQuickSearch").addEventListener("keydown",e=>{if(e.key==="Escape"){$("#scheduleSearchResults").hidden=true;e.target.blur()}});document.addEventListener("click",e=>{if(!e.target.closest(".schedule-search-wrap"))$("#scheduleSearchResults").hidden=true});$("#calendarAddSchedule").onclick=()=>openScheduleForm(state.selectedCalendarDate||iso());$("#listAddSchedule").onclick=()=>openScheduleForm(iso());$("#closeScheduleForm").onclick=closeScheduleForm;$("#scheduleStartDate").onchange=e=>{const end=$("#scheduleEndDate");if(!end.value||end.value<e.target.value)end.value=e.target.value};$("#scheduleAllDay").onchange=e=>$("#scheduleTimeRow").hidden=e.target.checked;$("#addMoney").onclick=addMoney;$("#openQuickMoney").onclick=openQuickMoney;$("#moneyListViewButton").onclick=()=>showMoneyMode("list");$("#moneySummaryViewButton").onclick=()=>showMoneyMode("summary");$("#moneySummaryPrev").onclick=()=>setMoneySummaryMonth(-1);$("#moneySummaryNext").onclick=()=>setMoneySummaryMonth(1);$("#moneySummaryMonth").value=state.moneySummaryMonth;$("#moneySummaryMonth").onchange=e=>{state.moneySummaryMonth=e.target.value||iso().slice(0,7);setMoneySummaryMonth(0)};$("#moneyListPrev").onclick=()=>setMoneySummaryMonth(-1);$("#moneyListNext").onclick=()=>setMoneySummaryMonth(1);$("#openScheduleCategories").onclick=()=>openCategoryManager("schedule");$("#openMoneyCategories").onclick=()=>openCategoryManager("money");$("#addCategoryButton").onclick=addCategory;$("#saveEditButton").onclick=saveEditedItem;$("#deleteEditButton").onclick=deleteEditingItem;$("#saveSettings").onclick=saveSettings;const deviceImportBtn=$("#deviceImportNow");if(deviceImportBtn)deviceImportBtn.onclick=()=>{if(!deviceReadBridge())return toast("이 앱 버전에서는 쓸 수 없습니다. 새 버전 앱을 설치해 주세요.");maybeImportDeviceCalendar(true);toast("폰 캘린더에서 일정을 읽는 중입니다.")};$("#loginButton").onclick=login;$("#logoutButton").onclick=logout;$("#openTrash").onclick=openTrash;$("#backupJson").onclick=backupJson;$("#backupCsv").onclick=backupCsv;$("#changeProfile").onclick=()=>{localStorage.removeItem("couple_profile");state.profile=null;els.app.hidden=true;els.profileScreen.hidden=false};
["#shoppingSearch","#shoppingStatusFilter"].forEach(id=>document.querySelector(id)?.addEventListener("input",renderShopping));["#travelSearch","#travelStatusFilter"].forEach(id=>document.querySelector(id)?.addEventListener("input",renderTrips));["#scheduleSearch","#scheduleDateFilter"].forEach(id=>document.querySelector(id)?.addEventListener("input",renderSchedules));["#moneySearch","#moneyPeriodFilter","#moneyCategoryFilter"].forEach(id=>document.querySelector(id)?.addEventListener("input",()=>renderMoney(state.records.filter(x=>x.category==="가계부"&&x.amount!=null))));
document.querySelectorAll("[data-close-dialog]").forEach(b=>b.addEventListener("click",()=>b.closest("dialog")?.close()));document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}));document.querySelector("#shareDeviceCalendar")?.addEventListener("click",shareDeviceCalendar);document.querySelector("#openGoogleCalendar")?.addEventListener("click",openGoogleCalendar);
const THEMES=[["pink","핑크(기본)","#fdf3f5"],["sky","하늘","#eaf4fd"],["mint","민트","#e8f7f1"],["lavender","라벤더","#f1edfb"],["cream","크림","#fbf5e6"],["gray","회색","#f0f0f2"],["white","흰색","#ffffff"]];
const NAV_DEFAULT=["home","shopping","travel","schedule","money","settings","parking"];
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}function lsSet(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}
function applyTheme(id){const t=THEMES.find(x=>x[0]===id)||THEMES[0];document.documentElement.dataset.theme=t[0];document.querySelector('meta[name="theme-color"]')?.setAttribute("content",t[2]);$$("#themeChoices .theme-swatch").forEach(b=>b.classList.toggle("active",b.dataset.theme===t[0]))}
function navOrder(){let o=[];try{o=JSON.parse(lsGet("nav_order")||"[]")}catch(e){}o=o.filter(v=>NAV_DEFAULT.includes(v));NAV_DEFAULT.forEach(v=>{if(!o.includes(v))o.push(v)});return o}
function applyNavOrder(){const nav=document.querySelector(".bottom-nav");if(!nav)return;navOrder().forEach(v=>{const b=nav.querySelector(`[data-view="${v}"]`);if(b)nav.appendChild(b)});renderNavOrderList()}
function moveNav(i,d){const o=navOrder(),j=i+d;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];lsSet("nav_order",JSON.stringify(o));applyNavOrder()}
function renderNavOrderList(){const box=$("#navOrderList");if(!box)return;const o=navOrder();box.innerHTML="";o.forEach((v,i)=>{const src=document.querySelector(`.bottom-nav [data-view="${v}"]`);const row=document.createElement("div");row.className="nav-order-row";row.innerHTML=`<span class="nav-order-icon">${src?.querySelector("span")?.textContent||""}</span><span class="nav-order-name">${src?.querySelector("small")?.textContent||v}</span><button type="button" class="nav-order-btn" aria-label="위로" ${i===0?"disabled":""}>▲</button><button type="button" class="nav-order-btn" aria-label="아래로" ${i===o.length-1?"disabled":""}>▼</button>`;const [up,down]=row.querySelectorAll("button");up.onclick=()=>moveNav(i,-1);down.onclick=()=>moveNav(i,1);box.appendChild(row)})}
function initLook(){const box=$("#themeChoices");if(box){box.innerHTML="";THEMES.forEach(([id,name,color])=>{const b=document.createElement("button");b.type="button";b.className="theme-swatch";b.dataset.theme=id;b.innerHTML=`<span style="background:${color}"></span><small>${name}</small>`;b.onclick=()=>{lsSet("bg_theme",id);applyTheme(id)};box.appendChild(b)})}applyTheme(lsGet("bg_theme")||"pink");applyNavOrder();const r=$("#resetNavOrder");if(r)r.onclick=()=>{lsSet("nav_order",null);applyNavOrder();toast("기본 순서로 되돌렸어요.")}}
initLook();
setupDateFields();
initDatePicker();
resetTripForm();
$("#moneyDate").value=iso();els.today.textContent=new Intl.DateTimeFormat("ko-KR",{year:"numeric",month:"long",day:"numeric",weekday:"long"}).format(new Date());initAuth();
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js"));

window.addEventListener("load",()=>setTimeout(()=>document.querySelector("#appSplash")?.classList.add("hide"),500));
setTimeout(()=>document.querySelector("#appSplash")?.classList.add("hide"),1800);
