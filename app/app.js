/* KEY114NET 기사 화면 17.8.15a · net175_index.html에서 만듦 (직접 고치지 말고 GAS 원본을 고친 뒤 다시 만들기) */

const VERSION='v17.5.1';
const $=s=>document.querySelector(s);let root=$('#app'),DEMO=false;
let mode=document.body.dataset.mode||'admin',token=document.body.dataset.token||'';
let QUICK=mode==='quick';if(QUICK)mode='admin';   /* v11.7 빠른 접수: 관리자 로그인 그대로 · 콜 등록 화면만 */
if(!['admin','job','ref','portal','join','intro','demo','area','driverPublic'].includes(mode))mode='admin';
let myName=((document.body.dataset.title||'').match(/^KEY114 (.+)$/)||[])[1]||'';if(myName==='관리자')myName='';
let portalToken='',portalData=null,portalList='',loaded=null,sel=null,pollTimer=null,cdTimer=null,draftTimer=null,draftSeq=0,lastCheck='';   /* 로그인 직후 첫 화면: 진행 중·입금 대기 콜이 있으면 실시간, 없으면 콜관리 (홈은 눌렀을 때만) */
let session='',data=null,view='calls',callTab='active',driverTab='all',cq='',dq='',setOpen='';

/* ───── 공통 ───── */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const val=id=>{const e=document.getElementById(id);return e?e.value:''};
const digits=s=>String(s||'').replace(/\D/g,'');
const fmtNum=s=>{const d=digits(s);return d?Number(d).toLocaleString('ko-KR'):''};
const pad=n=>String(n).padStart(2,'0');
const dt=s=>{if(!s)return null;const d=new Date(s);return isNaN(d)?null:d};
const hm=s=>{const d=dt(s);return d?pad(d.getHours())+':'+pad(d.getMinutes()):''};
const isToday=s=>{const d=dt(s);return !!d&&d.toDateString()===new Date().toDateString()};
/* v16.6.1 취소 → 다시 완료한 콜: 다시 완료한 날 하루 동안 노란 테두리 + 한 줄 설명 (출동 · 소개 · 관리자 공통) */
/* v16.6.2 콜이 속하는 날짜: 완료 → 완료한 때 · 취소 → 취소한 때 · 진행 중 → 받은 때 (월별 목록 · 정렬 공통 · 서버 resT_와 같음) */
const resT=(c,job)=>String(['COMPLETED','DEPOSITED','PAID'].includes(c.status)?(c.completedAt||c.updatedAt):c.status==='CANCELLED'?(c.cancelledAt||c.updatedAt):(job?(c.acceptedAt||c.createdAt):c.createdAt)||'');
const reHot=c=>!!(c&&c.reopenedAt&&['COMPLETED','DEPOSITED','PAID'].includes(c.status)&&isToday(c.reopenedAt));
function reNote(c){if(!reHot(c))return '';const d=dt(c.createdAt),cr=String(c.cancelReason||'').replace(/^(고객|기사|접수|기타) · /,'').replace(/^바통 · .*/,'');
  return `<div class="renote">🔁 다시 완료 · 원래 접수 ${d?(d.getMonth()+1)+'/'+d.getDate():'-'}${cr?' · 취소('+esc(cr)+')':''} → 오늘 ${hm(c.reopenedAt)} 다시 완료</div>`}
const when=s=>{const d=dt(s);if(!d)return '';return isToday(s)?hm(s):(d.getMonth()+1)+'/'+d.getDate()+' '+hm(s)};
const fmtPhone=p=>{const d=digits(p);if(d.length===11)return d.replace(/(\d{3})(\d{4})(\d{4})/,'$1-$2-$3');if(d.length===10)return d.startsWith('02')?d.replace(/(\d{2})(\d{4})(\d{4})/,'$1-$2-$3'):d.replace(/(\d{3})(\d{3})(\d{4})/,'$1-$2-$3');return d};
/* 전화 걸기: 누른 시각을 기록하고, 통화 후 화면으로 돌아오면 「통화 어떻게 됐나요?」 창을 띄움 */
/* 전화 걸기 → 통화 후 돌아오면 결과 칸이 깜빡임 (팝업 없음) · 전화 건 사실은 서버와 휴대폰 둘 다에 기록 */
let callPending='',resBuzzed='';
const callA=(p,cls,inner)=>DEMO?`<a class="${cls}" href="#" onclick="callTap();setTimeout(resCheck,400);return false">${inner}</a>`:`<a class="${cls}" href="tel:${esc(digits(p))}" target="_top" onclick="callTap()">${inner}</a>`;
const resPlain=j=>j&&j.status==='ACCEPTED'&&!j.reservedAt&&!wk(j),resAcc=j=>j&&j.status==='ACCEPTED';
const callKey=j=>'k114call_'+(j&&j.id||'');
function callLocal(j){try{const v=localStorage.getItem(callKey(j));return v?new Date(Number(v)).toISOString():''}catch(e){return ''}}
/* 깜빡일 때: 고객 통화 화면은 전화를 걸었고 결과가 없으면 · 예약/보류/연결 안 됨 화면은 그 상태가 된 뒤에 다시 전화를 걸었으면 */
const called=j=>{if(!resAcc(j))return false;const ts=Math.max(Date.parse(j.callAt||'')||0,Date.parse(callLocal(j)||'')||0,callPending===j.id?Date.now():0);if(!ts)return false;
  if(resPlain(j))return true;const since=Date.parse(j.reservedAt||j.waitAt||j.holdAt||'')||0;return ts>since+1000};
function callTap(){if(!loaded||!resAcc(loaded))return;const id=loaded.id;callPending=id;resBuzzed='';try{localStorage.setItem(callKey(loaded),String(Date.now()))}catch(e){}
  call('act',token,'CALLTAP',0,0).then(r=>{if(r&&r.callAt&&loaded&&loaded.id===id){loaded.callAt=r.callAt;if(mode==='job'&&document.visibilityState!=='hidden')draw(loaded)}}).catch(()=>{})}
function callClear(){try{if(loaded)localStorage.removeItem(callKey(loaded))}catch(e){}callPending=''}
function resGo(){const e=$('#resBox');if(e)e.scrollIntoView({behavior:'smooth',block:'center'})}
/* 화면으로 돌아왔을 때: 전화했고 결과가 없으면 다시 그리고(깜빡임) · 결과 칸으로 이동 · 짧은 진동 1번 */
function resCheck(){if(mode!=='job'||!loaded||!called(loaded))return;
  if(!loaded.callAt&&callLocal(loaded))call('act',token,'CALLTAP',0,0).then(r=>{if(r&&r.callAt&&loaded)loaded.callAt=r.callAt}).catch(()=>{});
  if(sel!==2){sel=2;selD=null}draw(loaded);const key=loaded.id+'|'+(loaded.callAt||callLocal(loaded));
  if(resBuzzed!==key){resBuzzed=key;setTimeout(resGo,250);try{navigator.vibrate&&navigator.vibrate(200)}catch(e){}}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(resCheck,300)});
window.addEventListener('focus',()=>setTimeout(resCheck,300));
window.addEventListener('pageshow',()=>setTimeout(resCheck,300));
/* v16.6.9 이름을 눌러도 전화 (옆 작은 전화 아이콘과 같음) */
const telNm=(nm,p)=>p?`<a class="tlnm" href="tel:${esc(digits(p))}" target="_top" onclick="event.stopPropagation()">${esc(nm)}</a>`:esc(nm);
const telI=p=>p?`<a class="tla" href="tel:${esc(digits(p))}" target="_top" onclick="event.stopPropagation()" aria-label="전화">${PH_SVG}</a>`:'';
function checkVersion(v){if(!v||v===VERSION)return;if(drvMode()){newVer=v;updBar();return}if(checkVersion.done)return;checkVersion.done=true;const b=document.createElement('div');b.className='notice err';b.style.cssText='margin:10px 12px 0';b.innerHTML='⚠️ 화면 파일(index '+VERSION+')과 서버 파일(Code.gs '+esc(v)+')의 버전이 다릅니다. 두 파일을 모두 새로 붙여넣고 「새 버전」으로 배포해 주세요.';document.body.insertBefore(b,document.querySelector('.wrap'))}
/* ───── v10.2 새 버전 알림 · 홈 화면 바로가기 (출동기사 · 소개기사 · 기사 전용 화면) ───── */
const PUB=document.body.dataset.pub||'',WRAP=document.body.dataset.wrap||'';let newVer='';
const drvMode=()=>['job','ref','portal'].includes(mode);
const isIOS=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* 감싸기 페이지(배너 없는 주소) 안에서 열렸나? 모르면 null */
function wrapped(){try{const ao=location.ancestorOrigins;if(!ao||!WRAP)return null;const w=new URL(WRAP).origin;for(let i=0;i<ao.length;i++)if(ao[i]===w)return true;return ao.length?false:null}catch(e){return null}}
const oldAddr=()=>wrapped()===false;
function selfUrl(){const k=mode==='job'?'j':mode==='ref'?'r':'d',t=mode==='portal'?portalToken:token,b=WRAP||PUB;return b&&t?b+'?'+k+'='+t+'&v=1':''}
function updBar(){const e=document.getElementById('updbar');if(!e)return;if(!newVer||!drvMode()){e.className='hidden';e.innerHTML='';return}
  let tried='';try{tried=localStorage.getItem('k114upd')||''}catch(x){}const u=selfUrl();e.className='';
  e.innerHTML=`<div class="updb"><div style="font-size:26px">🔄</div><div class="ut"><b style="font-size:15px">새 버전이 나왔어요</b><br>지금 ${esc(VERSION)} → 최신 <b>${esc(newVer)}</b>${tried===newVer?'<br><span style="font-weight:600">다시 열어도 그대로면 콜센터에 알려 주세요.</span>':''}</div>`
    +(u?`<a class="ub" href="${esc(u)}" target="_top" onclick="updMark()">업데이트</a>`:`<button class="ub" onclick="updMark();location.reload()">업데이트</button>`)+`</div>`}
function updMark(){try{localStorage.setItem('k114upd',newVer)}catch(e){}}
let verAt=0;function verCheck(){if(DEMO||!drvMode()||Date.now()-verAt<60e3)return;verAt=Date.now();call('appVer').catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(verCheck,800)});
/* 홈 화면 바로가기 카드 (기사 전용 홈) */
function scSeen(){try{return localStorage.getItem('k114sc')==='1'}catch(e){return false}}
function scDone(){try{localStorage.setItem('k114sc','1')}catch(e){}const c=$('#sccard');if(c)c.outerHTML=scMini();toast('좋아요! 홈 화면 아이콘으로 열면 늘 최신 버전입니다.')}
const scMini=()=>`<div class="center" style="margin:4px 0 8px"><button class="btn ghost minibtn" onclick="scGuide()">📌 홈 화면 바로가기 만드는 방법</button></div>`;
function scCard(){const u=selfUrl();
  if(oldAddr())return `<div class="sccard old" id="sccard"><div class="sh"><div class="se">📌</div><div><div class="st1">바로가기를 새 주소로 바꿔 주세요</div><div class="st2">지금 예전 주소로 열려 있어요.<br>① 새 주소로 열기 → ② 그 화면에서 홈 화면에 추가<br>예전 바로가기 아이콘은 지워 주세요.</div></div></div>`
    +`<div class="sb">${u?`<a class="sp" href="${esc(u)}" target="_top">🔗 새 주소로 열기</a>`:''}<button onclick="scGuide()">📱 만드는 방법</button></div></div>`;
  if(scSeen())return scMini();
  return `<div class="sccard" id="sccard"><div class="sh"><div class="se">📌</div><div><div class="st1">홈 화면에 바로가기 만들기</div><div class="st2">앱처럼 한 번에 열리고,<br>열 때마다 항상 최신 버전이 보여요</div></div></div><div class="sb"><button class="sp" onclick="scGuide()">📱 만드는 방법 보기</button><button onclick="scDone()">이미 만들었어요</button></div></div>`}
function scGuide(ios){if(ios==null)ios=isIOS();const S=(n,t,d,m)=>`<div class="sgs"><div class="sn">${n}</div><div style="flex:1"><div class="sx">${t}</div>${d?`<div class="sd">${d}</div>`:''}${m?`<div class="sm">${m}</div>`:''}</div></div>`,H=t=>`<span class="sgh">${t}</span>`;
  const A=S(1,`크롬 오른쪽 위 ${H('⋮')} 를 누르세요`,'','🔒 주소창 오른쪽 끝 '+H('⋮'))+S(2,`${H('홈 화면에 추가')} 를 누르세요`,'삼성 인터넷은 ≡ 메뉴 › 현재 페이지 추가 › 홈 화면')+S(3,`이름을 ${H('키114 기사')} 로 두고 <b>추가</b>`);
  const I=S(1,'<b>사파리</b>로 이 화면을 여세요','카톡·문자 안에서 열렸다면 오른쪽 아래 「사파리로 열기」')+S(2,`아래쪽 가운데 ${H('⬆︎ 공유')} 버튼을 누르세요`)+S(3,`아래로 내려 ${H('홈 화면에 추가')}`)+S(4,'오른쪽 위 <b>추가</b> 누르면 끝');
  sheet(`<h3>📌 홈 화면에 바로가기 만들기</h3><p class="hint" style="margin:0">한 번만 해 두면 앱처럼 바로 열려요</p><div class="sgtab"><button class="${ios?'':'on'}" onclick="scGuide(false)">🤖 갤럭시 · 안드로이드</button><button class="${ios?'on':''}" onclick="scGuide(true)">🍎 아이폰</button></div>${ios?I:A}`
    +`<div class="sgok">✅ 홈 화면에 🔑 키114 기사 아이콘이 생깁니다.<br>누르면 늘 <b>최신 버전</b>으로 열려요.</div>${oldAddr()?'<p class="hint">⚠ 지금은 예전 주소예요. 먼저 「새 주소로 열기」를 누른 뒤 추가해 주세요.</p>':''}<button class="btn full" style="margin-top:12px" onclick="closeSheet()">알겠어요</button>`)}
let BOOT=(()=>{try{const e=document.getElementById('k114boot'),s=e&&e.textContent.trim();return s?JSON.parse(s):null}catch(e){return null}})(),BOOTM=BOOT&&BOOT.more||{};let BOOTCL=Date.now();   /* v12.2 서버가 화면과 함께 보낸 첫 데이터 (한 번씩만 · 1분 안에만 씀) */
const call=(fn,...a)=>buttonTrack(()=>callCore(fn,...a));
const callCore=(fn,...a)=>{if(typeof window.admGate==='function'){const g=window.admGate(fn,a);if(g)return g.then(b=>call(fn,...b))}   /* v16.6.0 관리자 앱이 다시 열리는 중이면 로그인이 끝난 뒤에 보냄 */
  if(!DEMO&&a.length===1&&Date.now()-BOOTCL<60000){let r=null;if(BOOT&&BOOT.fn===fn&&a[0]===BOOT.tok){r=BOOT.data;BOOT=null}else if(fn==='view'&&BOOTM[a[0]]){r=BOOTM[a[0]];delete BOOTM[a[0]]}else if(fn==='portal'&&BOOTM['portal:'+a[0]]){r=BOOTM['portal:'+a[0]];delete BOOTM['portal:'+a[0]]}   /* v17.8.15 끝난 콜 링크 → 홈 목록도 첫 응답에서 */
  if(r){sbSeen(r,true);if(r.version)checkVersion(r.version);if(r.members>0)setMem(r.members);return Promise.resolve(r)}}return call0(fn,...a)};
let drvSb=null;   /* v16.6.1 기사 출동 상태: null 모름 · '' 출동가능 · 시각 = 출동불가능 */
let drvSbT=0,drvSbAt='';   /* 기사가 직접 바꾼 시각 · v16.6.5 서버에서 마지막으로 바뀐 때 */
const sbSeen=(r,boot)=>{if(r&&typeof r==='object'&&'standby' in r&&mode!=='admin'){const v=String(r.standby||''),at=String(r.sbAt||'');if(boot&&drvSb!=null)return;if(v!==drvSb&&Date.now()-drvSbT<8000)return;
    if(at&&drvSbAt&&at<drvSbAt)return;if(at)drvSbAt=at;   /* v16.6.5 지금 가진 것보다 옛날에 바뀐 정보면 무시 (출동불가능이 풀려 보이던 문제) */   /* 화면을 열 때 미리 받아 둔 자료(옛 상태)나, 바꾸기 전에 보낸 요청의 답이 방금 바꾼 상태를 덮지 않게 */
    if(v!==drvSb){drvSb=v;const e=document.getElementById('sbChip');if(e)setTimeout(header,0)}}};
const DRIVER_RPC=new Set(['view','act','saveDraft','refFixPhone','refCancel','refEditReq','portal','portalAll','portalMonth','portalPreview','portalCreateCall','profileSave','profileAreas','noticeImg','noticeList','noticeGet','pushTestMe','pushSave','pushOff','pushPrefSet','driverStatusSet','watch','poll']);
let driverSession='',driverEntry=null,driverAuthBusy=false,driverRelog=false;
/* v17.4.6: keep sessions separately per authenticated driver in this TEST project.
   The server matches the link owner, not the browser's most recently used driver.
   No PIN, call data or session token is put in URLs or logs. */
const driverLegacyKey=()=> 'k114v168driver:'+PUB;
const driverStoreKey=()=>document.body.dataset.authscope?'k114driver:'+document.body.dataset.authscope:driverLegacyKey();
const driverKeys=()=>Array.from(new Set([driverStoreKey(),driverLegacyKey()]));
const driverIdOf=s=>{const m=/^([A-Za-z0-9_-]{1,40})\.([a-f0-9]{64})$/i.exec(String(s||''));return m?m[1]:''};
const driverAccountKey=s=>driverStoreKey()+':'+driverIdOf(s);
function driverStorageRead(){
  const out=[];
  for(const where of ['sessionStorage','localStorage']){
    try{
      const st=window[where],keys=driverKeys(),prefix=driverStoreKey()+':';
      for(let i=0;i<st.length;i++){const key=st.key(i);if(key&&key.startsWith(prefix))keys.push(key)}
      for(const key of keys){const value=st.getItem(key)||'';if(driverIdOf(value)&&(driverKeys().includes(key)||key===driverAccountKey(value)))out.push({value,where,key})}
    }catch(e){}
  }
  return out;
}
function driverStored(){return Array.from(new Set(driverStorageRead().map(x=>x.value))).slice(0,40)}
function driverForget(expected,wholeAccount=false){
  if(!driverIdOf(expected))return;
  framePost({k114sessForget:String(expected)});   // v17.7.2 GitHub 기사 화면에 저장된 같은 로그인 정보도 지움
  for(const x of driverStorageRead()){
    if(x.value===expected||(wholeAccount&&driverIdOf(x.value)===driverIdOf(expected)))try{const st=window[x.where];if(st.getItem(x.key)===x.value)st.removeItem(x.key)}catch(e){}
  }
}
function driverWrite(s,where){
  if(!driverIdOf(s))return false;
  try{
    const st=window[where],key=driverAccountKey(s),prefix=driverStoreKey()+':';
    st.setItem(key,s);if(st.getItem(key)!==s)return false;
    const list=[];for(let i=0;i<st.length;i++){const k=st.key(i);if(k&&k.startsWith(prefix)&&k!==key)list.push(k)}
    // Bound the number of retained accounts, without evicting the account just saved.
    while(list.length>15)st.removeItem(list.shift());
    return true;
  }catch(e){return false}
}
function driverStore(s,remember){
  if(!driverIdOf(s))return '';
  driverForget(s,true);
  const local=remember&&driverWrite(s,'localStorage');
  const tab=driverWrite(s,'sessionStorage');
  return local?'localStorage':tab?'sessionStorage':'';
}
function driverMigrate(s){
  const matches=driverStorageRead().filter(x=>x.value===s);
  for(const x of matches){
    if(x.key!==driverAccountKey(s)&&driverWrite(s,x.where)){
      try{const st=window[x.where];if(st.getItem(x.key)===s)st.removeItem(x.key)}catch(e){}
    }
  }
  // Pin the validated account to this tab too, if this browser allows it.
  if(matches.some(x=>x.where==='localStorage'))driverWrite(s,'sessionStorage');
}
let driverAutoPaused=false;
/* v17.4.5 TEST: use Firebase only as a wake-up signal, never as call/settlement data. */
const RT_CONFIG={"apiKey":"AIzaSyCx_mulgUwviuNlqGQ2CA-0r0clcaEdrOw","authDomain":"key114-realtime-prod.firebaseapp.com","databaseURL":"https://key114-realtime-prod-default-rtdb.asia-southeast1.firebasedatabase.app","projectId":"key114-realtime-prod","storageBucket":"key114-realtime-prod.firebasestorage.app","messagingSenderId":"263196570982","appId":"1:263196570982:web:1fdea84533aa569fcec4a7"};
const RT={key:'',gen:0,ready:false,connecting:false,retry:0,until:0,app:null,auth:null,mods:null,off:[],renew:0,seq:0};
function rtStop(){
  RT.gen++;RT.key='';RT.ready=false;RT.connecting=false;RT.retry=0;RT.until=0;clearTimeout(RT.renew);
  RT.off.splice(0).forEach(f=>{try{f()}catch(e){}});
  const app=RT.app,auth=RT.auth,mods=RT.mods;RT.app=null;RT.auth=null;
  if(app&&mods){if(auth)mods[1].signOut(auth).catch(()=>{}).finally(()=>mods[0].deleteApp(app).catch(()=>{}));else mods[0].deleteApp(app).catch(()=>{})}
}
function rtReady(){return RT.ready&&RT.until>Date.now()&&!document.hidden&&navigator.onLine!==false;}
function rtEnsure(kind,s,wake){
  if(DEMO||!s||document.hidden||navigator.onLine===false)return;
  const key=kind+':'+s;
  if(RT.key!==key){rtStop();RT.key=key;}
  if(RT.connecting||RT.app||Date.now()<RT.retry)return;
  RT.connecting=true;const gen=RT.gen;
  const valid=()=>RT.gen===gen&&RT.key===key&&!document.hidden;
  const failed=()=>{if(!valid())return;rtStop();RT.key=key;RT.retry=Date.now()+60000;wake();console.warn('[RT PROD] 주기 확인 모드');};
  (async()=>{
    try{
      const t=await driverRaw(kind==='admin'?'rtAdminTicket':'rtDriverTicket',s);
      if(!valid())return;
      if(!t||!t.enabled){failed();return;}
      const base='https://www.gstatic.com/firebasejs/13.5.1/';
      const mods=RT.mods||await Promise.race([Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-database.js')]),new Promise((_,reject)=>setTimeout(()=>reject(Error('SDK timeout')),12000))]);
      if(!valid())return;RT.mods=mods;
      const [a,h,d]=mods;const app=a.initializeApp(RT_CONFIG,'k114rt'+(++RT.seq));RT.app=app;
      const auth=h.initializeAuth(app,{persistence:h.inMemoryPersistence});RT.auth=auth;
      await Promise.race([h.signInWithCustomToken(auth,t.token),new Promise((_,reject)=>setTimeout(()=>reject(Error('auth timeout')),12000))]);
      if(!valid())return;
      RT.until=t.expires;const db=d.getDatabase(app);
      let connected=false,seen=false;
      const mark=()=>{if(!valid())return;const was=RT.ready;RT.ready=connected&&seen&&Date.now()<RT.until;if(was!==RT.ready){console.info('[RT PROD] '+(RT.ready?'실시간 연결':'주기 확인'));wake();}};
      RT.off.push(d.onValue(d.ref(db,'.info/connected'),snap=>{connected=snap.val()===true;mark();},failed));
      RT.off.push(d.onValue(d.ref(db,'signals/'+t.uid),()=>{if(!valid())return;seen=true;mark();wake();},failed));
      RT.renew=setTimeout(()=>{if(!valid())return;rtStop();wake();rtEnsure(kind,s,wake);},Math.max(1000,t.expires-Date.now()-60000));
      // If listeners never become ready, use ordinary polling and retry later.
      setTimeout(()=>{if(valid()&&!seen)failed();},15000);
    }catch(e){failed();}
    finally{if(valid())RT.connecting=false;}
  })();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)rtStop();});
window.addEventListener('offline',rtStop);
window.addEventListener('pagehide',rtStop);
function driverRaw(fn,...args){return buttonTrack(()=>new Promise((res,rej)=>google.script.run.withSuccessHandler(res).withFailureHandler(e=>rej(new Error((e&&e.message)||String(e)))).net175Rpc(fn,args)));}
const call1=(fn,...a)=>{
  const isDrv=DRIVER_RPC.has(fn)&&!(fn==='pushSave'&&a[0]==='admin');
  const sentSession=driverSession;
  const r=isDrv?driverRaw('driverRpc',sentSession,fn,a):(/^admin[A-Za-z0-9]+$/.test(fn)?driverRaw('prodAdminRpc',document.body.dataset.sv,fn,a):driverRaw(fn,...a));
  return r.then(r=>{sbSeen(r);if(r&&r.version)checkVersion(r.version);if(r&&r.members>0)setMem(r.members);return r}).catch(e=>{
    if(isDrv&&sentSession&&sentSession===driverSession&&/DRIVER_AUTH:/.test(e.message)&&!driverRelog){driverRelog=true;driverForget(sentSession);rtStop();driverSession='';setTimeout(()=>location.reload(),100)}throw e;
  });
};
function driverLoginForm(first,msg){
  header(); $('#bnav').classList.add('hidden');
  root.innerHTML=`<div class="card" style="max-width:420px;margin:30px auto"><h2>🔐 기사 로그인</h2><p class="hint">${first?'처음 로그인하셨네요. 기사님만 아는 새 비밀번호를 설정해 주세요.':'기사님의 개인정보와 수익 보호를 위해 본인 확인이 필요합니다.'}</p><label>비밀번호 (숫자 8자리)</label><input id="dpin" type="password" inputmode="numeric" maxlength="8" autocomplete="current-password" oninput="this.value=this.value.replace(/\\D/g,'').slice(0,8)" onkeydown="if(event.key==='Enter')driverLoginSubmit()">${first?'<label>새 비밀번호 (숫자 8자리)</label><input id="dnewpin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"><label>새 비밀번호 확인</label><input id="dconfpin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password">':''}<label class="row" style="margin-top:14px"><input id="dremember" type="checkbox" checked style="width:24px;height:24px;min-height:24px;margin:0"> 이 기기에서 30일간 로그인 유지</label><button class="btn full" style="margin-top:14px" onclick="driverLoginSubmit()">로그인</button><p class="hint center">개인 휴대폰·PC에서만 로그인 유지를 선택하세요. 문자 링크는 같은 브라우저에서 열어 주세요.</p><p class="hint center">비밀번호를 잊으셨다면 등록된 휴대전화로 다시 인증하세요.</p>${first?'':'<button class="btn light full" style="margin-top:8px" onclick="driverEnrollForm()">처음 이용 · 본인 인증</button><button class="btn light full" style="margin-top:8px" onclick="driverEnrollForm(true)">비밀번호 재설정</button>'}${msg?'<div class="notice err">'+esc(msg)+'</div>':''}</div>`;
  k114Ready();
}
let driverResetMode=false,driverTestEnroll=false;
function driverEnrollForm(reset=false){
  driverResetMode=reset;
  if(driverAuthBusy)return;
  driverAutoPaused=true;
  root.innerHTML='<div class="card" style="max-width:420px;margin:30px auto"><h2>처음 이용 · 본인 인증</h2><p class="hint">아래 <b>인증번호 요청</b>을 누르시면 등록된 휴대전화로 인증번호를 발송해 드립니다. 인증번호를 입력하고 본인만 아는 비밀번호를 설정하세요.</p><button id="enrollRequest" class="btn full net-enroll-pulse" onclick="driverEnrollRequestUI()">인증번호 요청</button><p id="enrollStatus" class="hint" role="status"></p><label>인증번호 (6자리)</label><input id="enrollCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><label>새 비밀번호 (8자리)</label><input id="enrollPin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"><label>새 비밀번호 확인</label><input id="enrollAgain" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"><label class="row" style="margin-top:14px"><input id="enrollRemember" type="checkbox" checked style="width:24px;height:24px;min-height:24px;margin:0"> 이 기기에서 30일간 로그인 유지</label><button id="enrollConfirm" class="btn full" style="margin-top:14px" onclick="driverEnrollConfirmUI()">인증 및 로그인</button><button class="btn light full" style="margin-top:8px" onclick="if(!driverAuthBusy)driverLoginForm(false)">기존 로그인</button></div>';
  if(reset)root.querySelector('h2').textContent='비밀번호 재설정';
  if(driverTestEnroll){root.querySelector('p.hint').textContent='테스트1 전용 · 관리자에게 받은 인증번호를 입력하고 비밀번호를 설정하세요. 실제 문자는 발송하지 않습니다.';const b=$('#enrollRequest');if(b)b.remove();}
  k114Ready();
}
async function driverEnrollRequestUI(){
  if(driverAuthBusy)return;driverAuthBusy=true;
  const button=$('#enrollRequest');if(button){button.disabled=true;button.classList.remove('net-enroll-pulse');button.textContent='인증번호 요청 중…';}
  try{const r=await driverRaw(driverResetMode?'driverResetRequest':'driverEnrollRequest',driverEntry.kind,driverEntry.token);$('#enrollStatus').textContent=r.test?'TEST 문자 기록 생성 · 5분 이내 입력해 주세요.':'등록된 번호로 인증 문자 접수 · 5분 이내 입력해 주세요.';if(button)button.textContent='인증번호 다시 요청';}
  catch(e){if($('#enrollStatus'))$('#enrollStatus').textContent=e.message;if(button)button.textContent='인증번호 다시 요청';}
  finally{driverAuthBusy=false;if(button)button.disabled=false;}
}
async function driverEnrollConfirmUI(){
  if(driverAuthBusy)return;
  const code=val('enrollCode'),pin=val('enrollPin'),again=val('enrollAgain'),remember=$('#enrollRemember').checked;
  if(!/^\d{6}$/.test(code)||!/^\d{8}$/.test(pin)||pin!==again){toast('인증번호 6자리와 동일한 새 비밀번호 8자리를 입력하세요.',true);return;}
  driverAuthBusy=true;
  let ok=false;
  try{await driverRaw(driverResetMode?'driverResetConfirm':'driverEnrollConfirm',driverEntry.kind,driverEntry.token,code,pin);ok=true;}
  catch(e){if($('#enrollStatus'))$('#enrollStatus').textContent=e.message;}
  finally{driverAuthBusy=false;}
  if(ok){driverLoginForm(false);await driverEnter(pin,'',remember,'');}
}
let driverRetryTimer=0,driverRetryN=0;
function driverResumeRetry(){if(driverAutoPaused||driverAuthBusy||driverSession||!driverEntry||document.hidden||navigator.onLine===false)return;const saved=driverStored();clearTimeout(driverRetryTimer);driverRetryTimer=0;driverEnter('','',true,saved);}
function driverPauseAuthRetry(){
  clearTimeout(driverRetryTimer);driverRetryTimer=0;driverRetryN=0;driverAutoPaused=true;
}
function driverMigrationForm(){
  driverPauseAuthRetry();
  header();$('#bnav').classList.add('hidden');
  const jobNote=driverEntry&&driverEntry.kind!=='d'?'<p class="hint">인증 후에는 받으신 콜 문자 링크를 다시 열어 주세요.</p>':'';
  root.innerHTML='<div class="card pub-auth-card"><h2>협력기사 로그인</h2><div class="pub-intro"><b>신규 버전을 처음 이용하시나요?</b><p class="hint">기존 회원도 최초 1회 휴대전화 본인 인증과 새 비밀번호 설정이 필요합니다. 기존 회원 정보와 콜·정산 내역은 그대로 유지됩니다. 다시 회원가입하실 필요는 없습니다.</p></div><button type="button" class="btn full pub-yellow pub-pulse" onclick="driverOpenPublicAuth(true)">새 비밀번호 설정하기</button><div class="pub-sep">이미 비밀번호를 설정하신 기사님</div><button type="button" class="btn light full" onclick="driverOpenPublicAuth(false)">기존 로그인</button>'+jobNote+'</div>';
  k114Ready();window.scrollTo(0,0);
}
function driverOpenPublicAuth(enroll){
  if(driverAuthBusy)return;
  driverPauseAuthRetry();
  // Only the existing phone authentication RPC can create a session.
  // Never bind the current link to a phone number submitted by the visitor.
  driverEntry=null;mode='driverPublic';token='';
  publicDriverForm(enroll?'enroll':'login','',enroll?1:0);
}
function driverInvalidLinkForm(){
  driverPauseAuthRetry();
  root.innerHTML='<div class="card pub-auth-card"><h2>기사 링크 확인</h2><p class="hint">주소가 올바르지 않거나 사용할 수 없는 기사 링크입니다. 받은 링크를 다시 확인하거나 콜센터로 문의해 주세요.</p><button class="btn light full" onclick="driverOpenPublicAuth(false)">협력기사 로그인 열기</button></div>';k114Ready();
}
function driverRetryNow(){
  if(driverAuthBusy||!driverEntry)return;
  clearTimeout(driverRetryTimer);driverRetryTimer=0;driverRetryN=0;driverAutoPaused=false;
  driverEnter('','',true,driverStored());
}
function driverResumeError(){
  root.innerHTML='<div class="card center"><p>서버 연결을 확인하지 못했습니다. 기존 로그인 정보는 삭제하지 않았습니다.</p><button class="btn light full" onclick="driverRetryNow()">다시 연결</button><button class="btn ghost full" onclick="driverOpenPublicAuth(false)">협력기사 로그인 열기</button></div>';k114Ready();
  clearTimeout(driverRetryTimer);driverRetryTimer=0;
  if(driverRetryN<5){driverRetryN++;driverRetryTimer=setTimeout(driverResumeRetry,Math.min(30000,1000*Math.pow(2,driverRetryN)));}
}
window.addEventListener('online',()=>{driverRetryN=0;driverResumeRetry()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)driverResumeRetry()});
async function driverEnter(pin='',newPin='',remember=true,oldSession=''){
  if(driverAuthBusy)return;driverAuthBusy=true;const began=performance.now();const candidates=Array.isArray(oldSession)?oldSession:oldSession?[oldSession]:[];
  try{
    const E=window.K114E,early=E&&E.p&&!E.used&&!pin&&!newPin&&remember===true&&E.kind===driverEntry.kind&&E.token===driverEntry.token&&E.sig===JSON.stringify(candidates);
    if(E)E.used=true;   // v17.7.0 미리 보낸 자동 로그인 결과는 처음 한 번만 (다시 연결 · 재시도는 늘 새로 요청)
    const r=early?await buttonTrack(()=>E.p):await driverRaw('driverAccess',driverEntry.kind,driverEntry.token,pin,newPin,remember,candidates);
    if(r&&r.migrationRequired){driverMigrationForm();return;}
    if(r.testEnroll)driverTestEnroll=true;
    if(r.enroll){driverPauseAuthRetry();driverAuthBusy=false;driverEnrollForm();return;}
    if(r.login||r.needPin){clearTimeout(driverRetryTimer);driverRetryN=0;driverAutoPaused=true;if(candidates.length)console.info('[LOGIN TEST] '+(r.sessionStatus==='other'?'현재 기사 저장 정보 없음':'현재 기사 세션 만료 또는 해제'));driverLoginForm(!!r.needPin);return}
    if(!r.session||!r.boot)throw Error('기사 인증 결과를 확인할 수 없습니다.');
    driverSession=r.session;driverAutoPaused=false;clearTimeout(driverRetryTimer);driverRetryN=0;
    let storageWarning='';
    if(!candidates.includes(r.session)){
      const saved=driverStore(driverSession,remember);
      console.info('[LOGIN TEST] '+(saved==='localStorage'?'30일 로그인 저장':saved==='sessionStorage'?'탭 로그인 저장':'브라우저 저장 불가'));
      if(remember&&saved!=='localStorage')storageWarning='이 브라우저는 30일 로그인 저장을 허용하지 않습니다. 같은 기본 브라우저에서 열어 주세요.';
    }else{
      driverMigrate(r.session);
      console.info('[LOGIN TEST] '+driverEntry.mode+' 자동 로그인·첫 자료 '+((performance.now()-began)/1000).toFixed(2)+'초'+(early?' · 미리 요청 사용 · 화면 시작부터 요청까지 '+(E.at/1000).toFixed(2)+'초 · 화면 시작부터 자료 도착까지 '+(performance.now()/1000).toFixed(2)+'초':' · 미리 요청 안 씀'));
    }
    BOOT=r.boot;BOOTM=r.boot.more||{};BOOTCL=Date.now();
    if(window.K114PL==null)window.K114PL=Math.round(performance.now()-began);   // v17.8.4 속도 띠: 로그인 확인 기다린 시간 (처음 한 번)
    if(remember)framePost({k114sess:r.session});   // v17.7.2 다음부터 한 번에 열기 (30일 로그인을 고른 경우만)
    mode=driverEntry.mode;token=driverEntry.token;start();if(storageWarning)setTimeout(()=>toast(storageWarning,true),500);
  }catch(e){
    const msg=String(e&&e.message||e);
    // Also handle earlier server deployments that returned the old error string.
    if(/관리자에게 신규 버전 전환 안내를 요청해 주세요/.test(msg)){driverMigrationForm();}
    else if(/기사 링크(?: 종류를|를|를 다시) 확인/.test(msg)){driverInvalidLinkForm();}
    else if(!pin&&!driverSession){driverAutoPaused=false;driverResumeError();}
    else{driverLoginForm(!!$('#dnewpin'),msg);}
  }finally{driverAuthBusy=false;root.classList.remove('loader')}
}
function driverLoginSubmit(){const pin=val('dpin'),np=$('#dnewpin')?val('dnewpin'):'';
  if(!/^\d{8}$/.test(pin)||($('#dnewpin')&&(!/^\d{8}$/.test(np)||np!==val('dconfpin')))){toast('비밀번호 8자리와 새 비밀번호 확인을 입력하세요.',true);return}
  return buttonTrack(()=>driverEnter(pin,np,!!$('#dremember').checked,''),PB.intent||actionIntent(root.querySelector('button[onclick="driverLoginSubmit()"]')));
}
// Production wrapper: require an origin-verified acknowledgement from the top wrapper before authenticating.
let frameVerified=false,frameChecking=false;
const FRAME_ORIGIN='https://sunncho75-ctrl.github.io';
function framePost(m){if(document.body.dataset.embed==='1'&&frameVerified)try{window.top.postMessage(m,FRAME_ORIGIN)}catch(e){}}
function verifyTestFrame(){
  if(frameChecking)return;
  /* v17.7.0 맨 앞에서 이미 같은 확인 절차를 시작했으면 그 결과를 씀 (실패하면 아래 원래 절차로 한 번 더) */
  const E=window.K114E;
  if(E&&!E.reuseTried&&E.fv!==-1){E.reuseTried=true;const go=ok=>{if(ok){frameVerified=true;frameChecking=false;secureStart()}else{frameChecking=false;verifyTestFrame()}};if(E.fv===1){go(true);return}frameChecking=true;E.cb.push(go);return}
  frameChecking=true;
  const origin=FRAME_ORIGIN;
  const k=mode==='job'?'j':mode==='ref'?'r':'d';
  const dest=['intro','area','demo'].includes(mode)?PUB+'?'+mode+'=1':mode==='driverPublic'?PUB+'?driver=1':mode==='admin'?(QUICK?PUB+'?q=1':PUB):PUB+'?'+k+'='+encodeURIComponent(token)+'&v=1';
  const fallback=()=>{frameChecking=false;root.innerHTML='<div class="card center"><p>안전한 연결을 확인하지 못했습니다.</p><p>직접 연결로 다시 열어 주세요.</p><a class="btn full" target="_top" rel="noreferrer" href="'+esc(dest)+'">직접 연결</a></div>';};
  if(window.top===window){fallback();return;}
  let nonce;try{const a=new Uint32Array(4);crypto.getRandomValues(a);nonce=Array.from(a).join('-')}catch(e){fallback();return;}
  const done=e=>{if(e.source!==window.top||e.origin!==origin||!e.data||e.data.k114FrameAck!==nonce)return;clearTimeout(timer);window.removeEventListener('message',done);frameVerified=true;frameChecking=false;secureStart()};
  window.addEventListener('message',done);
  const timer=setTimeout(()=>{window.removeEventListener('message',done);fallback()},5000);
  window.top.postMessage({k114FrameCheck:nonce},origin);
}
function secureStart(){if(document.body.dataset.embed==='1'&&!frameVerified){verifyTestFrame();return}if(mode==='driverPublic'){publicDriverStart();return}if(!drvMode()){start();return}driverEntry={mode:mode,kind:mode==='portal'?'d':mode==='ref'?'r':'j',token:token};
  if(driverFastUse())return;
  header();const saved=driverStored();if(!saved.length){driverAutoPaused=true;console.info('[LOGIN TEST] '+driverEntry.mode+' 브라우저 저장 세션 없음');driverEnter();return}root.innerHTML='<div class="card center">🔐 자동 로그인 중…</div>';driverEnter('','',true,saved);}

/* v17.7.2 기사 화면 한 번에 열기: 서버가 숨김 전송된 로그인 정보(세션)를 확인하고 첫 화면 자료를 화면과 함께 보낸 경우
   · 감싸기 페이지 확인(frameVerified)이 끝난 뒤에만 씀 · 같은 링크일 때만 · 한 번만 */
function driverFastUse(){
  const f=BOOT;
  if(!f||f.fast!==1||!frameVerified||!driverEntry||f.kind!==driverEntry.kind||f.token!==driverEntry.token||!driverIdOf(f.session)||!f.boot)return false;
  BOOT=null;
  driverSession=f.session;driverAutoPaused=false;
  if(driverStored().includes(f.session))driverMigrate(f.session);else driverStore(f.session,true);
  framePost({k114sess:f.session});framePost({k114fast:1});   // v17.7.3 래퍼에 「빠른 열기」 표시용 신호
  console.info('[LOGIN TEST] '+driverEntry.mode+' 한 번에 열기 · 화면 시작부터 '+(performance.now()/1000).toFixed(2)+'초');
  BOOT=f.boot;BOOTM=f.boot.more||{};BOOTCL=Date.now();
  mode=driverEntry.mode;token=driverEntry.token;start();
  return true;
}
/* Public driver entry: no personal link is requested or stored until login succeeds. */
let publicScreen='login',publicPhone='',publicBusy=false,publicStage=0,publicTimer=0;
const publicRequests=new Map(); // browser-only UX clocks; server still enforces OTP expiry and rate limits.
function publicRequestState(){return publicRequests.get(digits(publicPhone))||null;}
function publicTime(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function publicTick(){
  const c=$('#pubCard');if(!c||!publicStage){clearInterval(publicTimer);publicTimer=0;return;}
  const r=publicRequestState(),remaining=r?Math.max(0,Math.ceil((r.next-Date.now())/1000)):0;
  const request=$('#pubRequest'),again=$('#pubResend'),back=$('#pubExistingCode'),clock=$('#pubClock');
  if(request){request.disabled=publicBusy||remaining>0;request.textContent=remaining?'다시 요청 가능 '+publicTime(remaining):'인증번호 요청하기';}
  if(again){again.disabled=publicBusy||remaining>0;again.textContent=remaining?'재요청 '+publicTime(remaining):'인증번호 재요청';}
  if(back)back.hidden=!(r&&r.purpose===publicScreen&&r.expires>Date.now());
  if(clock){const sec=r?Math.max(0,Math.ceil((r.expires-Date.now())/1000)):0;clock.textContent=sec?'남은 시간(안내) '+publicTime(sec):'유효시간 경과 · 다시 요청하세요';}
}
function publicDriverForm(screen='login',msg='',stage=0){
  clearInterval(publicTimer);publicTimer=0;
  publicScreen=screen;publicStage=screen==='login'?0:(stage===2?2:1);
  const reset=screen==='reset',otp=publicStage!==0;
  header();$('#bnav').classList.add('hidden');
  const phoneInput='<label for="pubPhone">휴대전화번호</label><input id="pubPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" value="'+esc(publicPhone)+'" placeholder="010-0000-0000" oninput="publicPhoneInput()">';
  const remember='<label class="row" style="margin-top:14px"><input id="pubRemember" type="checkbox" checked style="width:24px;height:24px;min-height:24px;margin:0"> 이 기기에서 30일간 로그인 유지</label>';
  const pin='<label for="pubPin">'+(otp?'새 비밀번호':'비밀번호')+' (숫자 8자리)</label><input id="pubPin" type="password" inputmode="numeric" maxlength="8" autocomplete="'+(otp?'new-password':'current-password')+'" placeholder="비밀번호 입력">';
  const message='<p id="pubMessage" class="hint" role="status">'+esc(msg)+'</p>';
  const steps='<div class="pub-step"><span>'+publicStage+'단계 / 2단계</span><span>'+(publicStage===1?'본인 인증':'비밀번호 설정')+'</span></div><div class="pub-bars" aria-hidden="true"><i class="on"></i><i class="'+(publicStage===2?'on':'')+'"></i></div>';
  let content;
  if(!otp){
    content='<h2>협력기사 로그인</h2><div class="pub-intro"><b>신규 버전을 처음 이용하시나요?</b><p class="hint">기존 회원도 최초 1회 본인 인증과 새 비밀번호 설정이 필요합니다. 다시 회원가입하실 필요는 없습니다.</p></div><button type="button" class="btn full pub-yellow pub-pulse" onclick="publicChange(\'enroll\')">새 비밀번호 설정하기</button><div class="pub-sep">이미 비밀번호를 설정하신 기사님</div>'+phoneInput+pin+remember+'<button class="btn full" type="button" style="margin-top:14px" onclick="publicSubmitUI()">로그인</button>'+message+'<button class="btn ghost full" type="button" onclick="publicChange(\'reset\')">비밀번호 재설정</button>';
  }else if(publicStage===1){
    content=steps+'<h2>인증번호 요청하기</h2><p class="hint">기존에 등록하신 휴대전화번호를 입력해 주세요. 등록된 번호로 인증번호 발송을 요청합니다.</p>'+phoneInput+'<button id="pubRequest" type="button" class="btn full pub-yellow pub-pulse" onclick="publicRequestUI()">인증번호 요청하기</button><button id="pubExistingCode" type="button" class="btn light full" hidden onclick="publicUseExisting()">받은 인증번호 입력하기</button>'+message+'<button type="button" class="btn ghost full" onclick="publicChange(\'login\')">‹ 기존 로그인으로 돌아가기</button>';
  }else{
    content=steps+'<h2>'+ (reset?'비밀번호 재설정':'새 비밀번호 설정')+'</h2><p class="hint">문자로 받은 인증번호를 입력하고 본인만 아는 숫자 8자리 비밀번호를 설정하세요.</p><p class="pub-phone-note">인증 요청 번호: '+esc(fmtPhone(publicPhone))+'</p><label for="pubCode">인증번호 (6자리)</label><input id="pubCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="인증번호 입력"><div class="pub-time"><span id="pubClock"></span><button id="pubResend" type="button" class="btn light" onclick="publicRequestUI()">인증번호 재요청</button></div>'+pin+'<label for="pubAgain">새 비밀번호 확인</label><input id="pubAgain" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="비밀번호 다시 입력">'+remember+'<button type="button" class="btn full" style="margin-top:14px" onclick="publicSubmitUI()">인증 및 로그인</button>'+message+'<button type="button" class="btn ghost full" onclick="publicBackPhone()">‹ 휴대전화번호 다시 입력하기</button>';
  }
  root.innerHTML='<div id="pubCard" class="card pub-auth-card">'+content+'</div>';
  if(otp){publicTick();publicTimer=setInterval(publicTick,1000);}
  k114Ready();window.scrollTo(0,0);
}
function publicPhoneInput(){if(publicBusy)return;publicPhone=val('pubPhone');publicTick();}
function publicChange(screen){if(publicBusy)return;const f=$('#pubPhone');if(f)publicPhone=f.value;publicDriverForm(screen);}
function publicBackPhone(){if(!publicBusy)publicDriverForm(publicScreen,'',1);}
function publicUseExisting(){const r=publicRequestState();if(!publicBusy&&r&&r.purpose===publicScreen&&r.expires>Date.now())publicDriverForm(publicScreen,'',2);}
function publicMessage(msg){const el=$('#pubMessage');if(el)el.textContent=msg;}
function publicSetBusy(b){
  publicBusy=b;const e=$('#pubCard');if(e)e.querySelectorAll('button,input').forEach(x=>x.disabled=b);if(!b)publicTick();
}
async function publicRequestUI(){
  if(publicBusy||!publicStage||publicScreen==='login')return;
  if(publicStage===1)publicPhone=val('pubPhone');
  const number=digits(publicPhone),screen=publicScreen,stage=publicStage;
  if(!/^010\d{8}$/.test(number)){publicMessage('휴대전화번호 11자리를 입력하세요.');return;}
  const previous=publicRequests.get(number);
  if(previous&&previous.next>Date.now()){publicTick();publicMessage('인증번호는 3분에 한 번 요청할 수 있습니다.');return;}
  const started=Date.now();
  publicSetBusy(true);publicMessage('인증 요청 중…');
  try{
    const r=await driverRaw('publicOtpRequest',number,screen==='reset');
    if(!r||!r.ok)throw Error('인증 요청을 확인할 수 없습니다. 잠시 후 다시 시도하세요.');
    const expires=Math.min(300,Math.max(0,Number(r.expiresIn)||300));
    publicRequests.set(number,{purpose:screen,next:started+180000,expires:started+expires*1000});
    publicPhone=number;
    const info='인증을 요청했습니다. 문자가 도착하면 5분 이내 입력하세요. 받지 못했다면 번호와 가입 상태를 확인해 주세요.';
    if(stage===1)publicDriverForm(screen,info,2);
    else{const code=$('#pubCode');if(code)code.value='';publicMessage(info);}
  }catch(e){publicMessage(e.message);}
  finally{publicSetBusy(false);}
}
function publicEnterResult(r,remember,resume=false){
  if(!r||!r.session||!r.boot||!r.boot.tok)throw Error('로그인 정보를 확인할 수 없습니다.');
  driverSession=r.session;driverEntry={mode:'portal',kind:'d',token:r.boot.tok};driverAutoPaused=false;
  const saved=resume?(driverMigrate(driverSession),'localStorage'):driverStore(driverSession,remember);
  BOOT=r.boot;BOOTM=r.boot.more||{};BOOTCL=Date.now();mode='portal';token=r.boot.tok;start();
  if(!resume&&remember&&saved!=='localStorage')setTimeout(()=>toast('이 브라우저는 30일 로그인 저장을 허용하지 않습니다.',true),500);
}
async function publicSubmitUI(){
  if(publicBusy||publicStage===1)return;
  const otp=publicStage===2;
  if(!otp)publicPhone=val('pubPhone');
  const number=digits(publicPhone),pin=val('pubPin'),code=val('pubCode'),remember=$('#pubRemember').checked;
  if(!/^010\d{8}$/.test(number)||!/^\d{8}$/.test(pin)||(otp&&(!/^\d{6}$/.test(code)||pin!==val('pubAgain')))){publicMessage('휴대전화번호와 인증번호·비밀번호 입력 내용을 확인하세요.');return;}
  publicSetBusy(true);publicMessage('확인 중…');
  try{
    const r=otp?await driverRaw('publicOtpConfirm',number,publicScreen==='reset',code,pin,remember):await driverRaw('publicLogin',number,pin,remember);
    clearInterval(publicTimer);publicTimer=0;publicEnterResult(r,remember);
  }catch(e){publicMessage(e.message);}
  finally{publicSetBusy(false);}
}
async function publicDriverStart(){
  const saved=driverStored();if(!saved.length){publicDriverForm();return;}
  publicBusy=true;header();root.innerHTML='<div class="card center">자동 로그인 확인 중…</div>';k114Ready();
  try{const r=await driverRaw('publicResume',saved);if(r&&r.session){publicEnterResult(r,true,true);return;}}
  catch(e){}
  finally{publicBusy=false;}
  publicDriverForm();
}
async function driverSignOut(){if(!confirm('이 기기에서 로그아웃할까요?'))return;try{await driverRaw('driverLogout',driverSession)}catch(e){toast('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.',true);return}driverForget(driverSession,true);rtStop();driverSession='';location.reload();}

/* v15.6 「다른 처리가 진행 중」(서버가 아직 다른 저장을 하는 중 · 이 요청은 실행 전에 멈춘 것)이면 3초 뒤 저절로 한 번 더 */
/* v15.8 관리자 자료는 바뀐 콜만 받음: 가진 콜의 지문(_h)을 보내고, 받은 콜만 바꿔 끼운 뒤 서버가 준 순서대로 다시 맞춤 */
function admSig(a){try{if(typeof data==='undefined'||!data||!Array.isArray(data.calls)||!data.calls.length)return a;const sig={};data.calls.forEach(c=>{if(c._h)sig[c.id]=c._h});const o=Object.assign({},a[1]||{},{sig:sig,smsH:data.smsH||'',drvH:data.drvH||''});return [a[0],o].concat(a.slice(2))}catch(e){return a}}
function admMerge(r){if(!r||!r.delta||!Array.isArray(r.callIds))return r;const m={};(data&&data.calls||[]).forEach(c=>m[c.id]=c);(r.calls||[]).forEach(c=>m[c.id]=c);
  const L=r.callIds.map(id=>m[id]);if(L.some(x=>!x))return null;r.calls=L;if(r.sms==null)r.sms=(data&&data.sms)||[];if(r.drivers==null){if(!data||!data.drivers)return null;r.drivers=data.drivers}return r}
const callA0=(fn,...a)=>call1(fn,...a).catch(e=>{if(!/다른 처리가 진행 중/.test(e.message))throw e;try{toast('서버가 다른 일을 마치는 중이라 3초 뒤 다시 보냅니다…')}catch(x){}return new Promise(r=>setTimeout(r,3000)).then(()=>call1(fn,...a))});
const call0=(fn,...a)=>{if(DEMO)return dCall(fn,a);if(fn!=='adminData')return callA0(fn,...a);
  return callA0(fn,...admSig(a)).then(r=>{const m=admMerge(r);return m||callA0(fn,...a)})};   /* 맞지 않으면 전체로 한 번 더 */
/* v17.4.6: 실제 비동기 요청의 수명에 맞춘 공통 버튼 상태.
   화면/다른 버튼의 색상·투명도는 변경하지 않는다. 서버 응답 전에는
   성공 표시를 하지 않고, 단순 탭/모달/전화 링크에는 가짜 대기 시간을 주지 않는다. */
let PB={intent:null,done:0,active:null,sheetAnchor:null};
const ACTION_SELECTOR='button,.btn,.hb,.hchip,[role="button"],[onclick]';
const isAction=b=>!!b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!b.matches('input,textarea,select,label')&&(!b.matches('a[href]')||b.hasAttribute('onclick')||b.matches('.btn'));
function actionIntent(b){
  if(!isAction(b))return null;
  const sheet=b.closest('#sheetbg');
  return {b,id:b.id||'',handler:b.getAttribute('onclick')||'',sheet:!!sheet,anchor:sheet?PB.sheetAnchor:null};
}
function actionSource(i){
  if(!i)return null;
  if(i.b&&i.b.isConnected)return i.b;
  // Some button handlers redraw their own row or close the confirmation sheet.
  if(i.id){const b=document.getElementById(i.id);if(b&&isAction(b)&&b.getAttribute('onclick')===(i.handler||null))return b}
  if(i.handler&&!i.sheet){const matches=[...document.querySelectorAll('[onclick]')].filter(b=>isAction(b)&&b.getAttribute('onclick')===i.handler);if(matches.length===1)return matches[0]}
  return i.anchor&&i.anchor.isConnected?i.anchor:null;
}
document.addEventListener('click',e=>{
  if(!e.isTrusted)return; // programmatic file downloads etc. are not new user actions
  const b=e.target&&e.target.closest&&e.target.closest(ACTION_SELECTOR);
  if(!isAction(b))return;
  if(PB.active||foregroundRPC){e.preventDefault();e.stopImmediatePropagation();return}
  const i=actionIntent(b);PB.intent=i;PB.done=0;
  // The event's synchronous handler can claim this intent. Polling/timers cannot claim stale clicks.
  setTimeout(()=>{if(PB.intent===i)PB.intent=null},0);
},true);
document.addEventListener('keydown',e=>{if((PB.active||foregroundRPC)&&['Enter',' '].includes(e.key)&&e.target&&e.target.closest&&isAction(e.target.closest(ACTION_SELECTOR))){e.preventDefault();e.stopImmediatePropagation()}},true);
function actionWheel(){const n=document.createElement('span');n.className='k114-action-wheel';n.setAttribute('aria-hidden','true');return n}
function actionDetach(o){
  if(o.mark)o.mark.remove();if(o.badge)o.badge.remove();o.mark=o.badge=null;
  const b=o.b;if(b){b.classList.remove('k114-action-busy','k114-action-pos','k114-action-small');
    if(o.aria==null)b.removeAttribute('aria-busy');else b.setAttribute('aria-busy',o.aria)}
  o.b=null;
}
function actionPaint(o){
  if(PB.active!==o)return;
  const b=actionSource(o.intent);
  if(b===o.b&&((b&&o.mark&&o.mark.parentNode===b)||(!b&&o.badge&&o.badge.isConnected)))return;
  actionDetach(o);o.b=b;
  if(b){
    o.aria=b.getAttribute('aria-busy');b.setAttribute('aria-busy','true');
    if(getComputedStyle(b).position==='static')b.classList.add('k114-action-pos');
    b.classList.add('k114-action-busy');if(b.offsetWidth<60)b.classList.add('k114-action-small');
    o.mark=actionWheel();b.appendChild(o.mark);
  }else{
    const n=document.createElement('div');n.className='k114-action-status';n.setAttribute('role','status');n.append(actionWheel(),document.createTextNode('처리 중…'));document.body.appendChild(n);o.badge=n;
  }
}
function pbStart(intent=PB.intent, fallback=false){
  if(PB.active){PB.active.refs++;return PB.active;}
  if(!intent&&!fallback)return null;
  PB.intent=null;
  const o={intent,b:null,mark:null,badge:null,aria:null,mo:null,refs:1,failed:false,report:false};
  PB.active=o;actionPaint(o);
  o.mo=new MutationObserver(()=>actionPaint(o));o.mo.observe(document.body,{childList:true,subtree:true});
  return o;
}
function pbEnd(o,ok,report=false){
  if(!o||PB.active!==o)return;
  if(!ok)o.failed=true;if(report)o.report=true;if(--o.refs>0)return;
  PB.active=null;o.mo&&o.mo.disconnect();actionDetach(o);
  if(!o.failed&&o.report&&o.intent&&o.intent.b){const t=o.intent.b.innerText||'';
    if(!/(홈|보기|새로고침|최신|내역|열기|실시간|돌아가|명세|목록|직전 콜|지금 콜)/.test(t))PB.done=Date.now()}
}
function buttonTrack(fn,intent=PB.intent){
  // busy() already owns the spinner for the entire multi-request operation.
  if(PB.active||!intent)return fn();
  const o=pbStart(intent);if(!o)return fn();
  foregroundRPC++;foregroundSeq++;
  const end=ok=>{foregroundRPC--;pbEnd(o,ok)};
  try{return Promise.resolve(fn()).then(v=>{end(true);return v},e=>{end(false);throw e})}
  catch(e){end(false);throw e}
}
function pbBand(m){const r=root;if(!r)return;const old=document.getElementById('pbband');if(old)old.remove();const d=document.createElement('div');d.id='pbband';d.className='pbband';const i=m.search(/[.!·] /);
  d.innerHTML=i>0?`✅ ${esc(m.slice(0,i+1).replace(/\s*[.·]$/,''))}<small>${esc(m.slice(i+2))}</small>`:`✅ ${esc(m.replace(/[.]$/,''))}`;r.insertBefore(d,r.firstChild);window.scrollTo({top:0,behavior:'smooth'});setTimeout(()=>{d.classList.add('out');setTimeout(()=>d.remove(),400)},3000)}
function toast(m,err){if(!err&&PB.done&&Date.now()-PB.done<4000&&mode!=='admin'){PB.done=0;setTimeout(()=>pbBand(m),30);return}const t=$('#toast');t.textContent=m;t.className='toast show'+(err?' err':'');clearTimeout(toast.t);toast.t=setTimeout(()=>t.className='toast',err?5000:3000)}
let foregroundRPC=0,foregroundSeq=0;
async function busy(f){
  foregroundRPC++;foregroundSeq++;
  const pb=pbStart(PB.intent,!!k114Ready.d);
  try{await f();pbEnd(pb,true,true);return true}
  catch(e){pbEnd(pb,false);const m=(e&&e.message)||String(e);
    if(mode==='admin'&&/로그인 시간이 지났/.test(m)){session='';try{sessionStorage.removeItem('k114net175')}catch(_){}if(typeof sessDrop==='function')sessDrop();autoLogin();return false}
    toast(m,true);
    if(root.textContent.includes('화면을 준비하고'))root.innerHTML=`<div class="card"><h2>⚠️ 화면을 불러오지 못했습니다</h2><div class="notice err">${esc(m)}</div><button class="btn full" style="margin-top:14px" onclick="location.reload()">다시 시도</button></div>`;
    return false}
  finally{foregroundRPC--;root.classList.remove('loader');k114Ready()}
}
/* v12.2 첫 화면을 다 그리면 감싸기 페이지에 알림 → 감싸기 페이지의 로딩 화면이 사라짐 (한 번만) */
function k114Ready(){if(window.k114SplashCheck)window.k114SplashCheck();if(k114Ready.d)return;setTimeout(()=>{if(k114Ready.d||foregroundRPC||root.classList.contains('loader'))return;k114Ready.d=1;try{const sv=parseInt(document.documentElement.dataset.k114v,10);const KT=window.K114T;let cd=null,jc='';if(KT&&typeof KT.code==='number'&&typeof KT.h0==='number'){cd=Math.max(0,Math.round(KT.code-KT.h0));try{const en=performance.getEntriesByType('resource').find(x=>/\/app\.js/.test(x.name));jc=en?(en.transferSize===0&&en.decodedBodySize>0?'저장본':'새로'):''}catch(_){}}   /* v17.8.6 GitHub 화면: 코드 읽기 시간 · 저장본 여부 */
  framePost({k114perf:{sv:sv>=0?sv:null,lg:typeof window.K114PL==='number'?window.K114PL:null,cd:cd,jc:jc}});framePost('k114ready')}catch(e){}k114Home()},30)}
/* v16.4.0 설치형 앱: 감싸기 페이지에 「이 휴대폰의 내 화면」을 알려 줌 → 앱 아이콘으로 열면 문자 링크(j · r)가 아니라 내 기사 전용 화면(d)으로 바로 들어감 · 관리자는 'admin' · 빠른 접수는 'q' */
/* v16.4.7 푸시 알림: 알림 허용 · 등록은 감싸기 페이지(설치형 앱)가 하고, 받은 등록 정보만 여기서 서버에 저장 (화면 속도에 영향 없음) */
let pushAsked=0,pushLast='',pushPending='',pushSeq=0,pushSt='',pushPerm='',pushErr='';   /* v16.4.8 pushSt = 감싸기 페이지가 알려 준 이 휴대폰의 알림 상태 (on · off · blocked · app · err · 빈칸=알 수 없음) */
function pushCtx(on){if(!on||pushAsked||DEMO)return;pushAsked=1;try{framePost({k114pushCtx:mode==='admin'?(QUICK?'q':'admin'):'drv'})}catch(e){}}
function pushKey(){if(mode==='admin')return ['admin',session];if(portalToken)return ['d',portalToken];if(token)return [loaded&&loaded.role==='ref'?'r':'j',token];return ['','']}
window.addEventListener('message',e=>{
  const d=e.data;if(!d||e.source!==window.top||e.origin!==FRAME_ORIGIN||!frameVerified)return;
  if(d.k114pushState){
    pushPerm=String(d.perm||'');pushErr=String(d.err||'');
    const state=String(d.k114pushState);
    if(state==='on'){if(pushLast&&!pushPending)pushSt='on';}
    else if(state==='mute'){if(!pushLast&&!pushPending)pushSt='mute';}
    else {pushSt=state;}pushChipUpd();return;
  }
  if(!d.k114pushOff&&!d.k114push)return;
  const remove=!!d.k114pushOff,tok=String(remove?d.k114pushOff:d.k114push);
  const req=typeof d.k114pushReq==='string'&&/^[0-9a-f]{32}$/.test(d.k114pushReq)?d.k114pushReq:'';
  const result=(ok)=>{if(req)framePost({k114pushResult:req,ok:!!ok})};
  if(!/^[\w:\-]{40,512}$/.test(tok)){result(false);return}
  const [kind,key]=pushKey();if(!key){result(false);return}
  if(!remove&&tok===pushLast){result(true);return}
  if(!remove&&tok===pushPending){result(false);return}
  const seq=++pushSeq;pushPending=tok;
  const fn=kind==='admin'?(remove?'adminPushRemove':'adminPushRegister'):(remove?'pushOff':'pushSave');
  const args=kind==='admin'?[key,tok]:[kind,key,tok];
  call(fn,...args).then(r=>{
    if(seq!==pushSeq){result(false);return}pushPending='';
    if(!r||r.ok!==true)throw Error('알림 등록 결과를 확인할 수 없습니다.');
    pushLast=remove?'':tok;pushSt=remove?'mute':'on';pushErr='';pushChipUpd();result(true);
  }).catch(e=>{
    if(seq!==pushSeq){result(false);return}pushPending='';pushSt='err';pushErr=String(e.message||'알림 등록 오류').slice(0,200);pushChipUpd();result(false);
  });
});
let pushOpenOn=0,pushPrefL=null;
const PUSH_ROWS=[['출동할 때','🚗',[['offer','새 출동요청','놓치면 안 돼서 끌 수 없어요'],['remind','통화 결과를 눌러 주세요',''],['phone','고객 번호가 바뀌었어요',''],['cancel','콜 취소 · 배정 취소','']]],
  ['소개할 때','📨',[['rAssign','출동기사 배정 · 수락',''],['rDisp','출동했어요',''],['rDone','작업 완료',''],['rCancel','콜 취소 · 번호 확인 요청','']]]];
const PUSH_DEF={offer:'s',remind:'s',phone:'s',cancel:'q',rAssign:'q',rDisp:'q',rDone:'s',rCancel:'s'};
function pushData(){return (portalToken&&portalData)||loaded||{}}
function pushPrefNow(){return pushPrefL||pushData().pushPref||PUSH_DEF}
/* v16.6.1 머리글 「출동가능 / 출동불가능」 (알림 표시 왼쪽) · 기사가 직접 바꿀 때까지 유지 */
function sbChip(){if(mode==='admin'||drvSb==null||!pushKey()[0])return '<span id="sbChip"></span>';
  return `<button type="button" id="sbChip" class="pchip ${drvSb?'sb-off':'sb-on'}" onclick="event.stopPropagation();sbSheet()">${drvSb?'출동불가능':'출동가능'}</button>`}
function sbSheet(){sheet(`<h3>🚗 지금 출동할 수 있나요?</h3>
  <button class="btn green sbopt" onclick="sbSet(0)"><b>🟢 출동가능${drvSb?'':' · 지금 상태'}</b><small>새 출동요청을 받아요</small></button>
  <button class="btn orange sbopt" onclick="sbSet(1)"><b>🚫 출동불가능${drvSb?' · 지금 상태':''}</b><small>잠깐 못 가요 · 새 출동요청이 자동으로 오지 않아요</small></button>
  <p class="hint">출동불가능은 직접 「출동가능」으로 바꿀 때까지 그대로예요. 진행 중인 콜은 상태와 상관없이 그대로 진행되고, 콜센터도 새 콜을 배정할 수 없어요. 휴가 · 개인 일정 때 모두 이 버튼 하나면 돼요 (「내 프로필」 스위치와 같아요).</p>
  <button class="btn ghost full" onclick="closeSheet()">닫기</button>`)}
async function sbSet(on){const [k,key]=pushKey();if(!k){closeSheet();return}if(!!drvSb===!!on){closeSheet();return}let r=null;
  if(await busy(async()=>{r=await call('driverStatusSet',k,key,!!on)})){drvSb=String(r&&r.standby||'');drvSbT=Date.now();if(r&&r.sbAt)drvSbAt=String(r.sbAt);try{if(portalData&&portalData.profile)portalData.profile.vacation=!!drvSb}catch(e){}closeSheet();header();toast(on?'출동불가능으로 바꿨어요. 새 출동요청이 자동으로 오지 않아요.':'출동가능으로 바꿨어요.')}}
function pushChip(){if(mode==='admin'||!pushSt||!['on','mute','off','blocked','app','err'].includes(pushSt))return '<span id="pushChip"></span>';
  if(pushSt!=='app'){const on=pushSt==='on';   /* v16.7.4 「알림 ON | OFF」 두 칸 버튼 (누르면 바로 바뀜 · 「알림」 글자를 누르면 상황별 설정) */
    return `<span id="pushChip" class="pswz" role="group" aria-label="알림"><button type="button" class="l" onclick="event.stopPropagation();pushSheet()">알림</button><button type="button" class="${on?'on':''}" onclick="event.stopPropagation();pushSet(1)">ON</button><button type="button" class="${on?'':'off'}" onclick="event.stopPropagation();pushSet(0)">OFF</button></span>`}
  const L={on:['pc-on','알림 켜짐'],mute:['pc-off','알림 꺼짐'],off:['pc-off','알림 켜기'],err:['pc-off','알림 확인'],blocked:['pc-off','알림 켜기'],app:['pc-app','앱 설치']}[pushSt];
  return `<button type="button" id="pushChip" class="pchip ${L[0]}" onclick="event.stopPropagation();pushTap()">${L[1]}</button>`}
function pushChipUpd(){const e=$('#pushChip');if(e)e.outerHTML=pushChip();
  if($('#pushSheet')||(pushOpenOn&&pushSt==='on')){pushOpenOn=0;pushSheet()}}
function pushTop(m){try{framePost(m)}catch(e){}}
function pushTap(){
  if(pushSt==='app'){pushTop({k114installAsk:1});return}
  if(pushSt==='off'||pushSt==='mute'){pushOpenOn=1;pushTop({k114pushAsk:1});return}   /* 바로 켜고 → 켜지면 「내 알림」 창 */
  pushSheet()}
function pushSheet(){
  if(pushSt==='blocked'){sheet(`<div id="pushSheet"><h3>🔕 알림이 막혀 있어요</h3><p class="hint" style="margin-top:0">예전에 「차단」을 눌러서, 앱에서는 다시 켤 수 없어요. 휴대폰 설정에서 켜 주세요.</p>
    <ol style="margin:6px 0 0;padding-left:22px;line-height:1.9;font-size:15px"><li>휴대폰 <b>설정</b> → <b>애플리케이션</b> (아이폰: 설정 → 알림)</li><li><b>KEY114</b>를 누르세요</li><li><b>알림</b> → <b>「알림 허용」</b>을 켜세요</li></ol>
    <p class="hint">켜고 이 앱으로 돌아오면 자동으로 등록돼요.</p><button class="btn ghost full" style="margin-top:10px" onclick="closeSheet()">닫기</button></div>`);return}
  if(pushSt==='err'){sheet(`<div id="pushSheet"><h3>⚠️ 알림 등록이 안 됐어요</h3><p class="hint" style="margin-top:0">${pushPerm==='granted'?'알림은 <b>허용되어 있어요</b>. 이 휴대폰을 알림 받을 곳으로 등록하는 데서 막혔어요.':'알림 허용이 아직 안 됐어요.'}</p>
    <div class="panel" style="font-size:12.5px;word-break:break-all;margin-top:6px">허용 상태: ${esc(pushPerm||'-')}<br>오류: ${esc(pushErr||'-')}</div>
    <button class="btn full" style="margin-top:10px" onclick="closeSheet();pushTop({k114pushAsk:1})">🔄 다시 시도</button>
    <p class="hint">다시 시도해도 안 되면 이 화면을 캡처해서 콜센터에 보내 주세요. 그동안 출동요청은 문자로 와요.</p><button class="btn ghost full" style="margin-top:6px" onclick="closeSheet()">닫기</button></div>`);return}
  const on=pushSt==='on',d=pushData(),at=d.pushAt||'',t=at?new Date(at):null,
    ts=t&&!isNaN(t)?(t.getMonth()+1)+'/'+t.getDate()+' '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0')+' 등록 · ':'',P=pushPrefNow();
  const seg=(k,lock)=>`<span class="nfseg">${[['s','소리'],['q','조용히'],['x','끔']].map(([v,l])=>`<button type="button" class="${P[k]===v?'on '+v:''}" ${lock&&v==='x'?'disabled':''} onclick="pushPref('${k}','${v}')">${l}</button>`).join('')}</span>`;
  const sc=$('#pushSheet .nfbody'),top=sc?sc.scrollTop:0;
  sheet(`<div id="pushSheet"><h3>${on?'🔔':'🔕'} 내 알림</h3>
    <div class="nfmst ${on?'on':'off'}"><span class="nfmi">${on?'✅':'🔕'}</span><div class="nfmt"><b>${on?'알림 켜짐':'알림 꺼짐'}</b><small>${on?'이 휴대폰 · '+ts+(d.pushBoth===false?'알림으로만 받아요':'문자도 같이 와요'):'출동요청은 문자로만 와요 · 다시 켜면 바로 받아요'}</small></div>
      <button type="button" class="nfsw ${on?'on':''}" aria-label="${on?'알림 끄기':'알림 켜기'}" onclick="pushSwitch()"><i></i></button></div>
    <button class="btn full" style="margin-top:10px" ${on?'':'disabled'} onclick="pushTestMe()">📨 시험 알림 받아 보기</button>
    <div class="nfbody ${on?'':'dim'}">${PUSH_ROWS.map(([g,ic,R])=>`<div class="nfgrp">${ic} ${g}</div><div class="nfbox">${R.map(([k,l,sub])=>`<div class="nfrow"><span class="nfn">${l}${sub?`<small>${sub}</small>`:''}</span>${seg(k,k==='offer')}</div>`).join('')}</div>`).join('')}
      ${on?'':'<p class="hint center" style="margin:8px 0 0">상황별 설정은 알림을 켜면 쓸 수 있어요</p>'}</div>
    <p class="hint" style="margin-top:10px">누르는 즉시 저장돼요 · 소리 종류는 휴대폰 설정 → 알림 → <b>KEY114</b> → 소리</p>
    <button class="btn ghost full" style="margin-top:6px" onclick="closeSheet()">닫기</button></div>`);
  const sc2=$('#pushSheet .nfbody');if(sc2)sc2.scrollTop=top}
function pushSet(v){if(v){if(pushSt==='on')return;if(pushSt==='blocked'||pushSt==='err'){pushSheet();return}pushOpenOn=0;pushTop({k114pushAsk:1});return}
  if(pushSt!=='on')return;pushTop({k114pushOffAsk:1});toast('알림 해제 요청 중입니다.')}   /* v16.7.4 머리글 알림 ON / OFF */
function pushSwitch(){if(pushSt==='on'){pushTop({k114pushOffAsk:1});return}pushTop({k114pushAsk:1})}
async function pushPref(k,v){if(pushSt!=='on')return;const P=Object.assign({},pushPrefNow());if(P[k]===v)return;if(k==='offer'&&v==='x')return;
  const was=pushPrefL;P[k]=v;pushPrefL=P;pushSheet();const [kind,key]=pushKey();
  try{pushPrefL=await call('pushPrefSet',kind,key,k,v);if(portalData)portalData.pushPref=pushPrefL;if(loaded)loaded.pushPref=pushPrefL}catch(e){pushPrefL=was;toast('저장하지 못했어요. 다시 눌러 주세요.',true)}
  if($('#pushSheet'))pushSheet()}
async function pushTestMe(){const [k,key]=pushKey();if(!key)return;let r=null;if(await busy(async()=>{r=await call('pushTestMe',k,key)}))toast('시험 알림을 보냈어요. 휴대폰 알림을 확인해 보세요.')}
// v17.4.7: report an authenticated app home route only, never the PIN or session.
function k114Home(){try{if(DEMO)return;let h='';if(mode==='admin'){if(session&&data)h=QUICK?'q':'admin'}else if(driverSession&&portalToken)h=portalToken;if(h)framePost({k114home:h})}catch(e){}}
function copyText(t,ok){return buttonTrack(()=>copyTextCore(t,ok))}
async function copyTextCore(t,ok){t=String(t||'');if(!t)return;try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(t);toast(ok||'복사했습니다.');return}}catch(e){}
  const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();let r=false;try{r=document.execCommand('copy')}catch(e){}a.remove();r?toast(ok||'복사했습니다.'):prompt('길게 눌러 복사하세요',t)}

/* ───── 상태 이름 (한글) ───── */
const ST={UNASSIGNED:['배정 기사 없음','red'],OFFERED:['수락 대기','blue'],ACCEPTED:['수락 · 고객 통화','blue'],DISPATCHED:['출동 중','blue'],COMPLETED:['완료 · 콜센터 입금 대기','orange'],DEPOSITED:['입금 확인 · 월말 정산 대기','blue'],PAID:['정산 완료','green'],CANCELLED:['취소','gray'],TAKEN:['다른 기사 배정','gray'],DROPPED:['다른 기사로 넘김','gray']};
const pill=s=>{const x=ST[s]||[s,'gray'];return `<span class="pill p-${x[1]}">${esc(x[0])}</span>`};
const FIN=['COMPLETED','DEPOSITED','PAID'],ACTIVE=['OFFERED','ACCEPTED','DISPATCHED'];
/* 형제 콜: 관리자 화면에서만 「형제/형제x」 이름을 보여 줌 · v16.5.5 형제 콜도 콜센터 입금 (받은 금액의 10%) → 입금 확인 → 월말 소개비
   isD = 예전 방식(소개기사에게 직접 입금 · 완료보고로 종료)으로 끝난 형제 콜 · isB = 형제 콜 (관리자 표시) · isS = 받은 금액(매출)의 10% 콜 (기사 화면 · 「형제」라는 말은 쓰지 않음) */
/* 보류 대기 (고객 답변 기다림) · 30분이 지나면 자동 종료 */
const HOLD_MS=30*60e3,wk=c=>c&&c.status==='ACCEPTED'&&!c.reservedAt?(c.waitKind||(c.holdAt?'HOLD':'')):'',wUntil=c=>Date.parse(c.waitUntil||'')||(Date.parse(c.holdAt)+HOLD_MS);
const isHold=c=>wk(c)==='HOLD',isNoAns=c=>wk(c)==='NOANS',holdOld=c=>false;   /* 시간이 지나면 서버가 자동 종료 → 콜센터 「처리할 일」 없음 */
const hms=ms=>{const s=Math.max(0,Math.floor(ms/1000));return pad(Math.floor(s/3600))+':'+pad(Math.floor(s%3600/60))+':'+pad(s%60)};
const wLeft=c=>{const s=Math.max(0,Math.floor((wUntil(c)-Date.now())/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+pad(m):m+'분')+' 남음'};
const isD=c=>!!(c&&(c.direct||(c.direct===undefined&&c.feeMode==='BRO')||c.refMode==='BRO'));
const isB=c=>!!(c&&(c.bro||c.s10||isD(c))),isS=c=>!!(c&&c.s10);
const pctL=c=>isB(c)&&!isD(c)?'10%':'15%';   // 콜센터 입금 비율 글자
const ruleChip=j=>'';   /* v16.6.4 따로 띄우던 「🧾 이 콜 정산」 줄은 뺌 → 요청 카드 아랫줄 기타 옆에 (feeTag) */
const feeTag=j=>j&&j.role==='worker'&&!isD(j)&&(AFTER_A.includes(j.status)||j.status==='OFFERED')?`<b class="rqf ${isS(j)?'r10':''}">🧾 콜 정산: ${isS(j)?'받은 금액의 10%':'순이익의 15%'}</b>`:'';   /* v16.5.5 수락할 때부터 늘 보임 */
const AFTER_A=['ACCEPTED','DISPATCHED','COMPLETED','DEPOSITED','PAID'];
const broTag=(c,sm)=>c&&c.modeTbd?`<span class="pill p-brox ${sm?'sm':''}">배정 후 결정</span>`:isB(c)?`<span class="pill p-bro ${sm?'sm':''}">형제</span>`:`<span class="pill p-brox ${sm?'sm':''}">형제x</span>`;
const wNet=c=>isD(c)?(c.profit||0)-(c.fee||c.refFee||0):(c.profit||0)-(c.wFee||0);   // 출동기사 수익
const wPay=c=>isD(c)?(c.fee||c.refFee||0):(c.wFee||0);

/* ───── 상단 ───── */
/* 맨 위 오른쪽 「🏠 홈」: 홈이면 표시만, 다른 화면이면 누르는 버튼 */
function homeMark(){const e=$('#homeBtn');if(!e)return;const at=mode==='portal'&&!portalList;
  e.outerHTML=at?`<span id="homeBtn" class="homeb2 at">홈</span>`:`<button id="homeBtn" class="homeb2" type="button" onclick="event.stopPropagation();openPortal('home')">홈</button>`}
/* v11.1 기사 화면 맨 위 「👥 22명 사용 중」 (지금 활동 중인 기사·파트너 수) */
let memN=0;const memPill=()=>memN>0?`<span id="memPill" title="지금 ${memN}명 사용 중">회원 ${memN}명</span>`:'';   /* v16.5.0 머리글이 잘리지 않게 짧게 */
function setMem(n){n=Number(n)||0;if(n===memN)return;memN=n;const e=$('#memPill');if(e)e.textContent='회원 '+n+'명';else if(mode!=='admin'&&mode!=='join'&&mode!=='intro'&&mode!=='area')header()}
function header(){
  document.body.className=mode==='admin'?'admin':'';
  const h=$('#top');h.classList.remove('home','t2');h.onclick=null;
  if(mode==='admin'&&QUICK&&data){const lv=view==='live'||view==='prog',n=data.calls.filter(needAttn).length;
    h.innerHTML=`<div class="logo" style="background:#ffd84d">⚡</div><div class="ttl">KEY114 빠른 접수<div class="tsub">${VERSION}${thmSeg('sm')}</div></div><div class="qseg"><button class="${lv?'':'on'}" onclick="quickGo('calls')">⚡ 접수</button><button class="${lv?'on':''}" onclick="quickGo('live')">📡 실시간${n?`<b>${n}</b>`:''}</button></div>`;document.title='KEY114 접수';renderTabs();return}
  if(mode==='admin'&&view==='prog'&&data){const n=data.calls.filter(needAttn).length;h.classList.add('home','t2');h.innerHTML=`<div class="hr"><b class="hnm hnm3">KEY114 관리자</b>${n?`<button class="homeb2" onclick="go('live')">알림 ${n}</button>`:''}</div><div class="hr hr2"><span class="hmeta3">${VERSION}</span><span class="hsp"></span>${thmSeg()}</div>`;document.title='KEY114 관리자';}
  else if(mode==='admin'){const n=data?data.calls.filter(needAttn).length:0;
    h.innerHTML=`<div class="logo">🚗</div><div class="ttl">전국24시 <span class="y">KEY114</span><div class="tsub">관리자 페이지 · ${VERSION}${thmSeg('sm')}</div></div>${data?`<button class="bell" aria-label="알림" onclick="go('live')">🔔${n?`<b>${n}</b>`:''}</button>`:''}`;}
  else if(mode==='intro'){h.innerHTML='';document.title='전국24시 KEY114 · 서비스 소개';}
  else if(mode==='area'){h.innerHTML='';document.title='전국24시 KEY114 · 협력기사 모집';}   /* v16.7.1 */
  else if(mode==='join'){h.innerHTML=`<div class="logo">🔑</div><div class="ttl">KEY114 회원 가입<small>전국24시 자동차키 협력 네트워크 · ${VERSION}</small></div>`;document.title='KEY114 회원 가입';}
  else if(mode==='find'){h.innerHTML=`<div class="logo">🔑</div><div class="ttl">KEY114 기사<small>전국24시 자동차키 협력 네트워크 · ${VERSION}</small></div>`;document.title='KEY114 기사';}
  else{const nm=myName||'';   /* v16.7.4 머리글 1안: 노란 아이콘 · KEY114 · 출동/소개 글자 없이 이름만 크게 (처음 열 때 이름이 잘리던 문제 고침) */
    h.classList.add('home','t2');h.onclick=()=>{if(portalToken)openPortal('home')};
    h.innerHTML=`<div class="hr"><b class="hnm hnm3">${nm?esc(nm):'KEY114'}</b>${sbChip()}${pushChip()}</div>`
      +`<div class="hr hr2"><span class="hmeta3">${memN?memPill()+' · ':portalToken?'':'전국24시 자동차키 협력 네트워크 · '}${VERSION}</span><span class="hsp"></span>${portalToken?'<span id="homeBtn"></span>':''}${thmSeg()}</div>`+(drvSb?`<div class="hr"><span class="sbline">출동불가능 상태 · 새 출동요청이 자동으로 오지 않아요</span></div>`:'');homeMark();
    document.title=nm?'KEY114 '+nm:'KEY114';}
  renderTabs();updBar();navSoon();
}
/* ───── v16.4.4 다크 모드 (밤에 눈 편하게) ─────
   · 머리글의 「☀️ 밝게 | 🌙 어둡게」 로 바꿈 (v16.4.5) · 고른 값은 이 휴대폰에 기억 (처음엔 휴대폰 설정을 따라감)
   · 화면 CSS의 색은 미리 만든 다크 규칙(k114dark)으로, 화면 코드 안에 직접 적힌 색(style="…")은 여기서 그때그때 어둡게 */
const THM_K='k114theme';
function isDark(){return document.documentElement.classList.contains('dark')}
/* v16.4.5 「☀️ 밝게 | 🌙 어둡게」 두 칸 버튼 (지금 쓰는 쪽이 하얗게 켜짐) */
function thmSeg(sz){const d=isDark();return `<span class="thseg${sz?' '+sz:''}" role="group" aria-label="화면 밝기"><button type="button" class="${d?'':'on'}" data-th="0" onclick="event.stopPropagation();thmSet(false)">밝게</button><button type="button" class="${d?'on':''}" data-th="1" onclick="event.stopPropagation();thmSet(true)">어둡게</button></span>`}
function thmSet(d){d=!!d;if(d!==isDark()){document.documentElement.classList.toggle('dark',d);darkAll()}try{localStorage.setItem(THM_K,d?'dark':'light')}catch(e){}document.querySelectorAll('.thseg button').forEach(b=>b.classList.toggle('on',(b.dataset.th==='1')===d))}
function thmToggle(){thmSet(!isDark())}
const DK_COL=/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g,DK_C={};
function dkHls(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;if(mx===mn)return [0,l,0];const d=mx-mn,s=l<=.5?d/(mx+mn):d/(2-mx-mn);let h=mx===r?(g-b)/d:mx===g?2+(b-r)/d:4+(r-g)/d;h=(h/6)%1;if(h<0)h+=1;return [h,l,s]}
function dkRgb(h,l,s){if(!s)return [l,l,l].map(x=>x*255);const m2=l<=.5?l*(1+s):l+s-l*s,m1=2*l-m2,f=hh=>{hh=((hh%1)+1)%1;return hh<1/6?m1+(m2-m1)*hh*6:hh<.5?m2:hh<2/3?m1+(m2-m1)*(2/3-hh)*6:m1};return [f(h+1/3),f(h),f(h-1/3)].map(x=>x*255)}
function dkParse(c){c=c.trim().toLowerCase();if(c==='white')return [255,255,255,1];if(c==='black')return [0,0,0,1];if(c[0]==='#'){let h=c.slice(1);if(h.length<5)h=h.split('').map(x=>x+x).join('');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length>=8?parseInt(h.slice(6,8),16)/255:1]}const m=/rgba?\(([^)]*)\)/.exec(c);if(!m)return null;const p=m[1].split(/[,\s\/]+/).filter(Boolean);return [+p[0],+p[1],+p[2],p[3]!=null?(/%$/.test(p[3])?parseFloat(p[3])/100:+p[3]):1]}
function dkFmt(r,g,b,a){const q=x=>Math.max(0,Math.min(255,Math.round(x)));return a>=.999?'#'+[r,g,b].map(x=>('0'+q(x).toString(16)).slice(-2)).join(''):`rgba(${q(r)},${q(g)},${q(b)},${+a.toFixed(3)})`}
function dkCol(c,k){const key=k+c;if(key in DK_C)return DK_C[key];const t=dkParse(c);let out=c;if(t){const [r,g,b,a]=t,[h,l,s]=dkHls(r,g,b);let nl=null,ns=s,hh=h;
  if(k==='shadow')out=l<.5?dkFmt(0,0,0,Math.min(.6,a*2.2)):dkFmt(0,0,0,a*.5);
  else if(k==='fg'){if(l<.5){if(l<.3){nl=.90;ns=Math.min(s,.35)}else if(s<.25){nl=.93-l*.55}else{nl=Math.max(l+.22,.70);ns=Math.min(s,.85)}}}
  else{if(!(s>.55&&l>=.42&&l<=.82)){if(l>=.9){nl=.14+(1-l)*.9;ns=s*.55;if(s<.12){hh=.6;ns=.30}}else if(l>=.55){nl=.22+(.9-l)*.55;ns=s*.6;if(s<.12){hh=.6;ns=.22}}else if(l<.25){nl=l*.75}}}
  if(nl!=null){const [r2,g2,b2]=dkRgb(hh,Math.max(0,Math.min(1,nl)),Math.max(0,Math.min(1,ns)));out=dkFmt(r2,g2,b2,a)}}
  return DK_C[key]=out}
const dkKind=p=>{p=p.toLowerCase();return /^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|accent-color)$/.test(p)?'fg':/shadow/.test(p)?'shadow':'bg'};
function dkNorm(c){const t=dkParse(c);return t?dkFmt(t[0],t[1],t[2],t[3]):c}
const DK_REV={};   /* 어둡게 바꾼 색 → 원래 색 (다시 밝게 할 때 · 두 번 어둡게 하지 않게) */
function dkStyle(st){return String(st).replace(/([a-zA-Z-]+)\s*:\s*([^;]+)/g,(m,p,v)=>(/url\(/.test(v)||!/#|rgb|white|black/i.test(v))?m:p+':'+v.replace(DK_COL,x=>{const n=dkNorm(x);if(DK_REV[n]!=null)return x;const o=dkCol(x,dkKind(p));if(o!==x)DK_REV[dkNorm(o)]=x;return o}))}
function unStyle(st){return String(st).replace(DK_COL,x=>{const r=DK_REV[dkNorm(x)];return r!=null?r:x})}
function darkEl(e){const cur=e.getAttribute('style')||'';const d=isDark()?dkStyle(cur):unStyle(cur);if(d!==cur){e._dk=d;e.setAttribute('style',d)}}
function darkAll(r){(r||document).querySelectorAll('[style]').forEach(darkEl)}
let dkQ=[],dkT=0;
new MutationObserver(ms=>{if(!isDark())return;ms.forEach(m=>{if(m.type==='attributes'){if(m.target._dk!==m.target.getAttribute('style'))dkQ.push(m.target)}else m.addedNodes.forEach(n=>{if(n.nodeType===1)dkQ.push(n)})});
  if(!dkT)dkT=requestAnimationFrame(()=>{dkT=0;const q=dkQ;dkQ=[];q.forEach(n=>{if(n.hasAttribute&&n.hasAttribute('style'))darkEl(n);if(n.querySelectorAll)n.querySelectorAll('[style]').forEach(darkEl)})})})
  .observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
if(isDark())document.addEventListener('DOMContentLoaded',()=>darkAll());
/* 3단계 진행 표시 (지난 단계를 누르면 기록 보기) */
/* 맨 위 3단계 표시: ① 고객 통화(수락 대기 · 수락 후 통화) → ② 출동 중 → ③ 완료 보고
   화면 안쪽 단계(sel: 1 수락 · 2 통화 · 3 출동/완료)는 그대로 두고 표시만 바꿈 */
let selD=null,curI=1;
function stepTrack(labels,cur,allDone,cancel){
  if(sel===null){sel=cur;selD=null}if(sel>cur)sel=cur;curI=cur;
  const dm=i=>i<=2?1:(allDone?3:2),dc=allDone?3:dm(cur),ds=selD!=null&&selD<=dc?selD:(allDone&&sel===3?3:dm(sel));
  const dots=labels.map((l,i)=>{const n=i+1,done=allDone||n<dc,isCur=!allDone&&n===dc;
    return `<button type="button" class="st ${done?'done':''} ${isCur?(cancel?'cxl':'cur'):''} ${n===ds?'sel':''}" ${n<=dc?`onclick="pickD(${n})"`:'disabled'}><span class="dot">${done?'✓':(isCur&&cancel?'✕':n)}</span><span class="lb">${esc(l)}</span></button>`}).join('');
  const bar=cancel?`<div class="curbar cxlbar">⛔ <b>취소로 종료되었습니다</b></div>`:`<div class="curbar">현재 단계:<span class="n">${allDone?'✓':dc}</span><b>${allDone?'모든 단계 완료':esc(labels[dc-1])}</b></div>`;
  return `<div class="trk"><div class="steps">${dots}</div>${bar}${ds<dc?`<div class="histnote">📜 ${ds}단계 기록을 보고 있습니다 · <a href="#" onclick="pickD(${dc});return false">현재 단계로 ↩</a></div>`:''}</div>`;
}
function pickD(n){sel=n===1?(curI===1?1:2):3;selD=n;if(loaded)draw(loaded);window.scrollTo(0,0)}
function pick(n){sel=n;selD=null;if(loaded)draw(loaded);window.scrollTo(0,0)}
const kv=(i,k,v)=>`<div class="kv"><span class="i">${i}</span><span class="k">${esc(k)}</span><span class="v">${esc(v||'-')}</span></div>`;
const nextBtn=(n,l)=>`<button class="btn light full" style="margin-top:12px" onclick="pick(${n})">${l} →</button>`;
const timeOk=(ic,t,tm)=>`<div class="notice ok" style="display:flex;justify-content:space-between;gap:8px"><span>${ic} ${t}</span><b>${esc(when(tm))}</b></div>`;
const carText=j=>[j.vehicle,j.year?j.year+'년식':''].filter(Boolean).join(' ');
const SHORTJOB={'스마트키 전체 분실':'키분실','스마트키 추가 제작':'키추가','차문 잠김':'차문잠김','스마트키 제작':'키제작'};
const reqText=j=>[j.location,j.vehicle,j.year?String(j.year).slice(-2)+'년식':'',SHORTJOB[j.jobType]||(j.jobType&&j.jobType!=='기타'?j.jobType:'')].filter(Boolean).join(' ');
/* 출동요청: 지역 · 차종 연식 · 요청 · 기타를 한 줄로 · 그 아래 접수번호 (+ 수정) */
const SHORTJOB2={'스마트키 전체 분실':'스마트키 분실','스마트키 추가 제작':'추가키','차문 잠김':'차문 열기','기타':''};
/* 출동요청 카드 (소개기사 · 출동기사 모든 화면 같은 모양): ① 동 · 차종 연식 · 짧은 작업명 (+ 수정) ② 기타 내용 (있을 때만) */
const reqLine=j=>{const w=String(j.location||'').trim().split(/\s+/).filter(Boolean),di=w.map(x=>/[동읍면리가]$/.test(x)&&!/[시군구]$/.test(x)).lastIndexOf(true),dong=di>=0?w[di]:(w[w.length-1]||'');
  const car=[j.vehicle,j.year?String(j.year).slice(-2)+'년':''].filter(Boolean).join(' '),job=j.jobType in SHORTJOB2?SHORTJOB2[j.jobType]:j.jobType;return [dong,car,job].filter(Boolean).join(' · ')||'-'};
const reqBody=(j,ed)=>{const etc=String(j.notes||'').split(/\s+/).filter(w=>w&&!String(j.jobType||'').includes(w)).join(' ');
  return `<div class="rqa2"><span>🔑 ${esc(reqLine(j))}</span>${ed?`<button class="reqed" onclick="${ed}">✏️ 수정</button>`:''}</div>${(()=>{const f=feeTag(j),inl=f&&etc.length<=18,rqe=j.reqEditedAt?`<i class="rqe">✏️ 수정됨 ${esc(hm(j.reqEditedAt))}</i>`:'';   /* v16.6.7 콜 정산은 기타 바로 뒤에 · 기타가 길면 아랫줄(3줄) */
    if(!etc&&!rqe&&!f)return '';
    return `<div class="rqb"><span class="rqn">${esc(etc)}${inl||(!etc&&f)?(etc?' · ':'')+f:''}</span>${rqe}</div>${f&&!inl&&etc?`<div class="rqf3">${f}</div>`:''}`})()}`};   /* v13.3 모든 화면 같은 모양: ① 지역 · 차종 연식 · 요청 (진하게) ② 기타는 있을 때만 아랫줄 (없으면 1줄 카드) · 접수번호는 시스템에만 */
/* v16.6.3 내 프로필: 사업장 시·군(자동 포함) 칩 · 이미 적혀 있으면 안 보임 */
function bizChip(p){const b=String(p&&p.bizArea||''),k=b.split(' ').pop(),kk=k.length>2?k.replace(/[시군]$/,''):k;if(!kk||areasOf(p.primaryAreas).some(a=>a.replace(/\s/g,'').includes(kk)))return '';return `<span class="chip" style="background:var(--blue-l);color:#17407f">🏢 ${esc(b)} · 사업장 자동</span>`}
/* v16.7.2 출동기사 화면: 요청 내용을 항목마다 한 줄씩 (지역이 길어도 잘리지 않고 아래로) */
const reqDetail=(j,ed)=>{const f=feeTag(j),rqe=j.reqEditedAt?`<i class="rqe">✏️ 수정됨 ${esc(hm(j.reqEditedAt))}</i>`:'';
  const R=[['지역',j.location,''],['차종',j.vehicle,''],['연식',j.year?String(j.year)+'년식':'',''],['요청',j.jobType&&j.jobType!=='기타'?j.jobType:'','rqj'],['기타',j.notes,'rqt']].filter(x=>String(x[1]||'').trim());
  return `<div class="rqd"><div class="rqdh"><b>🔑 상담요청 내용</b>${rqe}${ed?`<button class="reqed" onclick="${ed}">✏️ 수정</button>`:''}</div>${R.map(([k,v,c])=>`<div class="rqdr"><span>${k}</span><b${c?` class="${c}"`:''}>${esc(v)}</b></div>`).join('')}${f?`<div class="rqf3">${f}</div>`:''}</div>`};
const reqCard=(j,ed)=>j&&j.role==='worker'?`<div class="req req2">${reqDetail(j,ed)}</div>`+ruleChip(j):`<div class="req">${reqBody(j,ed)}</div>`+ruleChip(j);   /* v16.7.2 출동기사 카드: 항목별 줄 */
const reqToggle=(j,ed)=>reqCard(j,ed);   // 「보기」 버튼 없이 항상 보임
const backBtn=()=>portalToken?`<button class="btn ghost full" style="margin-top:10px" onclick="openPortal('home')">🏠 홈으로 (최근 내역 · 명세)</button>`:'';
const refreshBtn=()=>`<button class="btn light full" style="margin-top:14px" onclick="sel=null;load()">⟳ 최신 진행 상태 보기</button>`;

/* 남은 시간 카운트다운 (1분 30초) · v13.3 줄어드는 막대 (초록 → 주황 45초 → 빨강 15초)
   움직임은 CSS 애니메이션 하나로 (1초마다 숫자와 색 단계만 바꿈 → 부하 없음) */
const CD_TOTAL=90;
function startCountdown(deadline,onEnd){
  clearInterval(cdTimer);const end=Date.parse(deadline);if(isNaN(end))return;
  const box=$('#cdBox'),f=document.querySelector('#accBtn .cdf')||(box&&box.querySelector('.cdf')),left0=Math.max(0,(end-Date.now())/1000);   /* v16.7.2 수락하기 버튼 안 막대 */
  if(f){f.style.animationDuration=CD_TOTAL+'s';f.style.animationDelay=-Math.max(0,CD_TOTAL-left0)+'s'}
  const tick=()=>{const el=$('#cd');if(!el){clearInterval(cdTimer);return}const left=Math.max(0,Math.ceil((end-Date.now())/1000));
    el.textContent=Math.floor(left/60)+':'+pad(left%60);const e2=$('#cd2');if(e2)e2.textContent=el.textContent+' 남음';[$('#cdBox'),$('#accBtn')].forEach(b=>{if(b){b.classList.toggle('mid',left<=45&&left>15);b.classList.toggle('hot',left<=15)}})
    if(left<=0){clearInterval(cdTimer);onEnd&&onEnd()}};
  tick();cdTimer=setInterval(tick,1000);
}
/* ═════ v16.5.7 자동 새로고침 엔진 (개별 콜 + 위쪽 콜 탭을 하나로) ═════
   · 한 번의 서버 확인(watch)으로 「내 콜」 도장과 「나(기사)」 도장을 함께 봄 → 시트를 읽지 않는 아주 가벼운 확인
   · 내 콜이 바뀌었을 때만 콜 화면(view), 내 관련 콜·공지가 바뀌었을 때만 탭·홈(portal)을 다시 불러옴 (다른 지역 콜이 바뀌어도 안 불러옴)
   · 바뀐 게 없어도 60초마다 한 번은 전체를 다시 불러옴 · 진행 단계마다 확인 간격이 다름 (아래 POLL_MS 한 곳에서 관리)
   · 앞 확인이 끝나기 전엔 새 확인을 안 보냄 · 오류가 나면 간격을 늘려 다시 · 여러 기기가 같은 순간에 몰리지 않게 ±10% 흩뜨림
   · 앱이 뒤에 있으면 확인을 멈추고, 돌아오면(전화 · 은행 앱 · 화면 켜기 · 인터넷 복구) 바로 한 번 확인 · 문자 · 푸시는 그대로 */
const POLL_MS={   /* 단위: 초 · null = 그 콜은 자동 확인 끝 (새 콜 · 다시 열림은 홈 확인으로 계속 감지) */
  ref:{wait:2,offer:1.5,call:1.5,phone:1.5,hold:3,noans:3,resv:3,go:5,done:5,notice:5,dep:10,paid:60,cx:5},
  job:{wait:null,offer:2,call:3,phone:2,hold:5,noans:5,resv:5,go:20,done:10,notice:10,dep:null,paid:null,cx:null},
  home:30,readyHome:8,full:60,errMax:60,jitter:.1,kick:300};
/* 콜 한 건의 지금 단계 → 확인 간격(초) */
function stageKey(c,role){const s=c.status;
  if(['PAID'].includes(s))return 'paid';if(['CANCELLED','TAKEN','DROPPED'].includes(s))return 'cx';
  if(s==='UNASSIGNED')return 'wait';if(s==='OFFERED')return 'offer';
  const ph=!!c.phoneCheckAt&&(!c.phoneFixedAt||String(c.phoneCheckAt)>String(c.phoneFixedAt));   /* 고객 번호 수정 기다리는 중 */
  if(s==='ACCEPTED'){if(ph)return 'phone';const k=c.waitKind||(c.holdAt&&!c.reservedAt?'HOLD':'');if(k==='HOLD')return 'hold';if(k==='NOANS')return 'noans';if(c.reservedAt)return 'resv';return 'call'}
  if(s==='DISPATCHED')return ph?'phone':'go';
  if(s==='COMPLETED')return c.depositNoticeAt?'notice':'done';if(s==='DEPOSITED')return 'dep';return 'call'}
function stageSec(c,role){const t=POLL_MS[role==='worker'||role==='job'?'job':'ref'];const v=t[stageKey(c,role)];return v===undefined?t.call:v}
const ENG={t:0,busy:false,callOn:false,tabOn:false,gen:0,err:0,cs:'',ds:'',fullC:0,fullD:0,kickT:0,held:null,heldWarn:''};
let pollStamp='',pollFull=0,tabStamp='',tabFull=0;   /* 예전 이름 (다른 곳에서 씀) */
/* 지금 확인 간격 (가장 급한 콜 기준) */
function engMs(){
  const L=[];
  if(ENG.callOn&&loaded&&['job','ref'].includes(mode)){const v=stageSec(loaded,loaded.role||mode);if(v)L.push(v)}
  if(ENG.tabOn&&portalToken&&mode!=='admin'){L.push(portalData&&portalData.canWork&&!drvSb?POLL_MS.readyHome:POLL_MS.home);(tabList||[]).forEach(c=>{const v=stageSec(c,c.kind);if(v)L.push(v)})}
  const critical=ENG.callOn&&mode==='ref'&&loaded&&['DISPATCHED','COMPLETED','DEPOSITED'].includes(loaded.status);
  return L.length?Math.max(rtReady()?(critical?3:5):0,Math.min.apply(null,L))*1000:0}
function engSched(after){clearTimeout(ENG.t);ENG.t=0;if(DEMO||document.hidden||navigator.onLine===false)return;if(mode!=='admin'&&driverSession&&(ENG.callOn||ENG.tabOn)&&(typeof k114Ready!=='function'||k114Ready.d||document.body.dataset.embed!=='1'))rtEnsure('driver',driverSession,rtDriverWake);   /* v17.8.13 실시간 연결은 첫 화면이 뜬 뒤에 */const ms=engMs();if(!ms)return;
  let w=ms*Math.pow(2,Math.min(ENG.err,4));w=Math.min(w,Math.max(ms,POLL_MS.errMax*1000));w=w*(1+(Math.random()*2-1)*POLL_MS.jitter);   /* 오류 때 늘림 · ±10% */
  ENG.t=setTimeout(engTick,Math.max(500,w-(after||0)))}
/* 화면으로 돌아오면 바로 한 번 (여러 신호가 한꺼번에 와도 한 번만) */
let rtDriverPending=0;
function rtDriverWake(){clearTimeout(rtDriverPending);if(document.hidden||!driverSession||mode==='admin')return;
  rtDriverPending=setTimeout(()=>{rtDriverPending=0;if(document.hidden||!driverSession)return;if(ENG.busy||foregroundRPC||refreshTabs.busy){rtDriverWake();return}clearTimeout(ENG.t);engTick(true);},180);
}
function engKick(){if(DEMO||document.hidden)return;clearTimeout(ENG.kickT);ENG.kickT=setTimeout(()=>{if(ENG.busy)return;clearTimeout(ENG.t);engTick()},POLL_MS.kick)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')engKick();else{clearTimeout(ENG.t);ENG.t=0}});
['focus','pageshow'].forEach(e=>window.addEventListener(e,engKick));
window.addEventListener('offline',()=>{clearTimeout(ENG.t);ENG.t=0});
window.addEventListener('online',()=>{ENG.err=0;ENG.fullC=0;ENG.fullD=0;engKick()});
document.addEventListener('focusout',()=>{if(ENG.held)setTimeout(engKick,400)});   /* 입력을 마치면 미뤄 둔 새 소식을 반영 */
const inputBusy=()=>userTyping()||!!$('#sheetbg');
function liveTxt(){const lb=$('#live');if(lb&&!lb.dataset.lv&&lastCheck)lb.textContent='🔄 자동 새로고침 중 · '+pad(lastCheck.getHours())+':'+pad(lastCheck.getMinutes())+':'+pad(lastCheck.getSeconds())+' 확인';lvCk()}
/* 화면에 받은 콜 화면 자료 반영 (오래된 응답 · 입력 중이면 미룸) */
function engApply(j){
  if(!loaded||j.id!==loaded.id)return;
  if(j.updatedAt&&loaded.updatedAt&&String(j.updatedAt)<String(loaded.updatedAt))return;   /* 버튼으로 먼저 바뀐 최신 화면을 옛 응답으로 되돌리지 않음 */
  if(j.updatedAt===loaded.updatedAt&&j.status===loaded.status&&['depositNoticeAt','depositedAt','paidAt','completedAt','reopenedAt','amount','fee','profit','partsCost'].every(k=>String(j[k]??'')===String(loaded[k]??''))){loaded.ws=j.ws;return}
  if(inputBusy()){ENG.held=j;if(j.status!==loaded.status&&ENG.heldWarn!==j.status){ENG.heldWarn=j.status;toast('⚠️ 이 콜의 상태가 바뀌었어요 ('+(ST[j.status]||[j.status])[0]+') · 입력을 마치면 최신 화면으로 바뀝니다',true)}return}
  ENG.held=null;ENG.heldWarn='';
  if(mode==='job'&&j.phoneFixedAt&&j.phoneFixedAt!==loaded.phoneFixedAt)setTimeout(()=>toast('📞 고객 번호가 수정되었습니다: '+fmtPhone(j.customerPhone)),400);
  const wasCur=sel===stageOf(loaded);loaded=j;if(wasCur)sel=null;draw(j);toast(mode==='ref'?'진행 상황이 바뀌었습니다: '+(ST[j.status]||[j.status])[0]:'상태가 바뀌었습니다.')}
async function engTick(urgent){
  ENG.t=0;if(DEMO||document.hidden||navigator.onLine===false||driverRelog)return;if(ENG.busy||foregroundRPC){engSched();return}
  const wantC=ENG.callOn&&loaded&&['job','ref'].includes(mode)&&!!stageSec(loaded,loaded.role||mode)&&loaded.wk,wantD=ENG.tabOn&&portalToken&&mode!=='admin';
  if(!wantC&&!wantD)return;
  // v17.4.6: fetch the visible referral detail first; update tabs/home separately.
  const priority=urgent===true&&!!wantC&&mode==='ref'&&rtReady();
  ENG.busy=true;const g=ENG.gen,fg=foregroundSeq,t0=Date.now();
  try{
    if(ENG.held&&!inputBusy()&&loaded&&ENG.held.id===loaded.id){const h=ENG.held;ENG.held=null;engApply(h)}
    const w={d:wantD&&portalData&&portalData.wd?[portalData.wd]:[],c:wantC?loaded.wk.c:''};
    const now=Date.now(),tk=wantC?token:'',pt=wantD&&!priority&&!refreshTabs.busy?portalToken:'';
    const r=await call('poll',{watch:w,callToken:tk,portalToken:pt,detailOnly:!!(tk&&portalData&&portalData.wd),cs:ENG.cs,ds:ENG.ds,forceC:!!(wantC&&(priority||now-ENG.fullC>=POLL_MS.full*1000)),forceD:!!(pt&&now-ENG.fullD>=POLL_MS.full*1000)});if(g!==ENG.gen||fg!==foregroundSeq||foregroundRPC||(tk&&tk!==token)||(pt&&pt!==portalToken))return;
    lastCheck=new Date();
    if(r.call){const j=r.call;ENG.cs=j.ws?j.ws.c:'';ENG.fullC=Date.now();pollStamp=j.stamp||'';pollFull=ENG.fullC;engApply(j);if(mode==='ref'&&priority)console.info('[RT PROD] 소개 상세 '+j.status+' · '+((Date.now()-t0)/1000).toFixed(2)+'초');}
    if(r.portal&&!refreshTabs.busy)await refreshTabs(false,r.portal)
    if(!r.call)liveTxt();
    ENG.err=0;
  }catch(e){ENG.err++}
  finally{ENG.busy=false;engSched(Date.now()-t0);if(priority&&wantD&&g===ENG.gen)engKick();}}
/* 예전 이름 그대로 (화면 곳곳에서 부름) */
function pollMs(j){return j?(stageSec(j,j.role||mode)||0)*1000:0}
function startPoll(){if(DEMO)return;ENG.callOn=true;pollTimer=1;engSched()}
function stopPoll(){ENG.callOn=false;pollTimer=null;ENG.held=null;ENG.gen++;engSched()}
/* 받은 화면 자료를 기준 도장으로 (버튼 응답 · 처음 열기 · 자동 확인 모두) */
function engMark(j){if(j&&j.ws){ENG.cs=j.ws.c||'';ENG.fullC=Date.now()}}

/* ───── 진행 중인 콜 탭 (여러 콜을 동시에) ─────
   소개기사: 「+ 새 콜」 + 내가 등록한 진행 중 콜 / 출동기사: 새 출동요청(빨강) + 내가 수락한 진행 중 콜 */
let tabNew={},autoOpen=null,tabList=[],tabSeen=null,tabTimer=null,tabClock=null,tabFlash={};
const tabStatus=(c)=>{const s=c.status,k=c.kind;
  if(s==='ACCEPTED'&&c.reservedAt)return [k==='job'?'출동 예약':'방문 예약','#1d5fd6'];
  if(isHold(c))return [k==='job'?'결정 보류':'고객 답변 대기','#64748b'];
  if(isNoAns(c))return [k==='job'?'연결 안 됨':'고객 연락 중','#64748b'];
  if(k==='ref'&&s==='OFFERED')return ['수락 대기','#e08a00',1];
  if(k==='job')return {OFFERED:['새 요청','#d93b3b',1],ACCEPTED:['고객 통화','#1d5fd6'],DISPATCHED:['출동 중','#1d5fd6'],COMPLETED:['완료','#14934a'],DEPOSITED:['완료','#14934a'],PAID:['완료','#14934a'],CANCELLED:['취소','#94a3b8'],DROPPED:['넘김','#94a3b8'],TAKEN:['마감','#94a3b8']}[s]||['진행','#94a3b8'];
  return {UNASSIGNED:['배정 안 됨','#d93b3b'],OFFERED:['수락 대기','#e08a00',1],ACCEPTED:['수락','#1d5fd6'],DISPATCHED:['출동 중','#1d5fd6'],COMPLETED:[c.depositNoticeAt?'입금 확인 중':'완료','#14934a'],DEPOSITED:['입금 확인','#14934a'],PAID:['지급 완료','#14934a'],CANCELLED:['취소','#94a3b8']}[s]||[s,'#94a3b8'];};
function tabItems(d){
  const day=Date.now()-24*3600e3,live=c=>['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(c.status)||Date.parse(c.completedAt||c.cancelledAt||c.updatedAt||c.createdAt)>day;
  const L=[],seen={};const add=(c,k)=>{const key=k+c.id;if(seen[key])return;seen[key]=1;L.push(Object.assign({},c,{kind:k,key}))};
  (d.offers||[]).forEach(c=>add(c,'job'));(d.accepted||[]).filter(live).forEach(c=>add(c,'job'));(d.registered||[]).filter(live).forEach(c=>add(c,'ref'));
  const lv=c=>['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(c.status)?1:0;   /* v11.9 진행 중인 콜이 끝난 콜보다 앞 (지금 콜 · 직전 콜) */
  return L.sort((a,b)=>((b.kind==='job'&&b.status==='OFFERED')-(a.kind==='job'&&a.status==='OFFERED'))||(lv(b)-lv(a))||String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt))).slice(0,12);
}
const shortLoc=l=>{const w=String(l||'').trim().split(/\s+/);return (w[w.length-1]||'콜').slice(0,14)};
const leftTxt=dl=>{const t=Math.max(0,Math.ceil((Date.parse(dl)-Date.now())/1000));return Math.floor(t/60)+':'+pad(t%60)};
function renderTabs(){
  const el=$('#ctabs');if(!el)return;
  if(mode==='admin'&&view==='prog'&&typeof admProgTabs==='function'&&data){admProgTabs(el);return}
  if(mode==='admin'||(mode==='portal'&&!['live',''].includes(portalList))||(mode==='portal'&&portalList===''&&!tabList.length)||!portalToken||!portalData){el.classList.add('hidden');return}   /* v11.9 홈에도 위쪽 탭 (오늘·최근 콜이 있을 때) */
  el.classList.remove('hidden');el.classList.add('four');
  const formOn=false;
  const t=(c,i,name)=>{   /* v16.7.4 위 3칸: 이름 띠 · 지역 크게 · 상태 (아이콘 없이) */
    if(!c)return `<button class="ctab ct3" disabled><span class="cb">${name}</span><b class="cl">없음</b><span class="cs cs-n">&nbsp;</span></button>`;
    const [lb,col,timed]=tabStatus(c),cur=(mode==='job'||mode==='ref')&&token===c.token,red=c.kind==='job'&&c.status==='OFFERED';
    const sc=lb==='취소'?'cs-x':red||col==='#d93b3b'?'cs-r':col==='#14934a'?'cs-g':col==='#e08a00'?'cs-o':col==='#1d5fd6'?'cs-b':'cs-n';
    const tm=timed&&c.deadlineAt&&!c.urgedAt?` <span class="n" data-dl="${esc(c.deadlineAt)}">${leftTxt(c.deadlineAt)}</span>`:'';
    return `<button class="ctab ct3 ${cur?'on':''} ${red?'red':''} ${tabFlash[c.key]?'flash':''} ${tabNew[c.key]&&Date.now()-tabNew[c.key]<13000?'newev':''}" onclick="delete tabNew['${c.key}'];openTab(${i})"><span class="cb">${name}</span><b class="cl mq"><span>${esc(shortLoc(c.location))}</span></b><span class="cs ${sc}">${c.kind==='job'?'출동':'소개'} · ${lb}${tm}</span></button>`}
  const nAll=(portalData.accepted||[]).length+(portalData.registered||[]).length;
  el.innerHTML=t(tabList[0],0,'최근 콜')+t(tabList[1],1,'그 전 콜')
    +`<button class="ctab ct3 ${mode==='portal'&&portalList==='live'?'on':''}" onclick="openLiveTab()"><span class="cb">오늘 전체</span><b class="cl">진행 ${liveItems().A.length}건</b><span class="cs cs-b">목록 보기</span></button>`;
  tabFlash={};
  el.querySelectorAll('.mq').forEach(m=>{const s=m.firstElementChild;if(s&&s.scrollWidth>m.clientWidth+2)m.classList.add('run')});
}
function openTab(i){const c=tabList[i];if(!c)return;stopPoll();clearInterval(cdTimer);mode=c.kind;token=c.token;sel=null;loaded=null;window.scrollTo(0,0);load()}
async function refreshTabs(quiet,preloaded){
  if(!portalToken||mode==='admin')return;
  if(refreshTabs.busy){ENG.fullD=0;return}
  refreshTabs.busy=true;
  try{
    const g=ENG.gen,fg=foregroundSeq,pt=portalToken;let d=preloaded||await call('portal',pt);if(g!==ENG.gen||fg!==foregroundSeq||pt!==portalToken){ENG.fullD=0;return;}const changedStamp=ENG.ds!==String(d.ws||'');const partial=d.liveOnly===true;if(partial){if(!portalData||portalData.wd!==d.wd){ENG.fullD=0;return}d=Object.assign({},portalData,d);delete d.liveOnly;}portalData=d;pushCtx(d.pushCfg);myName=d.name||myName;tabStamp=d.stamp||'';ENG.ds=d.ws||'';if(!partial){tabFull=Date.now();ENG.fullD=tabFull;}   /* v16.5.7 기사 도장 기준 */
    const sig=c=>c.status+'|'+(c.updatedAt||''),L=tabItems(d),now={};L.forEach(c=>now[c.key]=sig(c));
    if(tabSeen&&!quiet)L.forEach(c=>{const old=tabSeen[c.key],cur=(mode===c.kind)&&token===c.token;
      if(old===undefined&&c.kind==='job'&&c.status==='OFFERED'){
        if(!userTyping()&&!(mode==='portal'&&$('#regForm')&&!$('#regForm').classList.contains('hidden'))){autoOpen=c;toast('🔔 새 출동요청이 들어왔습니다')}
        else{tabFlash[c.key]=1;toast('🔔 새 출동요청: '+shortLoc(c.location)+' · 「지금 콜」을 눌러 수락하세요')}}
      else if(c.kind==='ref'&&old!==now[c.key]&&!cur){   // 소개기사: 출동기사가 버튼을 누르는 등 새 소식
        tabNew[c.key]=Date.now();
        toast('🔔 새 소식 · '+shortLoc(c.location)+' : '+(old===undefined?'출동기사 수락':tabStatus(c)[0]));
        if(!userTyping()&&!$('#sheetbg')&&!(mode==='portal'&&['month','wmonth','all'].includes(portalList)))autoOpen=autoOpen||c;}
      else if(old!==undefined&&old.split('|')[0]!==c.status&&!cur){tabFlash[c.key]=1;toast(shortLoc(c.location)+' 콜: '+tabStatus(c)[0])}});
    tabSeen=now;tabList=L;if(changedStamp)Object.keys(monCache).forEach(k=>delete monCache[k]);renderTabs();
    if(autoOpen){const k=autoOpen.key;autoOpen=null;const i=tabList.findIndex(x=>x.key===k);if(i>=0){openTab(i);return}}
    if(mode==='portal'&&($('#feedBox')||$('#liveBox'))&&!userTyping())rePortal();
    if(mode==='portal'&&['month','wmonth','all'].includes(portalList)&&(changedStamp||!partial))await refreshHistory146();
  }catch(e){ENG.fullD=0}finally{refreshTabs.busy=false}
}
// Refresh only the currently open history view, preserve month/filter/page/scroll.
async function refreshHistory146(){
  if(mode!=='portal'||userTyping()||$('#sheetbg')){ENG.fullD=0;return;}
  const g=ENG.gen,fg=foregroundSeq,pt=portalToken,v=portalList,ym=v==='all'?allData.ym:monYm,kind=monKind;
  if(!ym)return;
  const r=v==='all'?await call('portalAll',pt,ym):await call('portalMonth',pt,kind,ym);
  if(g!==ENG.gen||fg!==foregroundSeq||mode!=='portal'||v!==portalList||pt!==portalToken||ym!==(v==='all'?allData.ym:monYm)||kind!==monKind||userTyping()||$('#sheetbg')){ENG.fullD=0;return;}
  const y=window.scrollY;
  if(v==='all'){allData=r;drawAll();}
  else{const key=kind+'|'+ym;monCache[key]=r.list||[];monData={key,list:monCache[key]};drawMonth();}
  window.scrollTo(0,y);
}
function userTyping(){const a=document.activeElement;return a&&['INPUT','TEXTAREA','SELECT'].includes(a.tagName)}
function startTabs(){
  if(tabTimer||!portalToken||mode==='admin')return;
  if(tabFull&&portalData&&Date.now()-tabFull<20000){ENG.fullD=tabFull;ENG.ds=String(portalData.ws||'')}else refreshTabs(true);   // v17.8.13 방금 받은 홈 자료를 곧바로 또 받지 않음 (첫 화면 늦어지던 겹친 요청)
  tabTimer=1;ENG.tabOn=true;engSched();   /* v16.5.7 콜 화면 확인과 함께 하나의 엔진에서 */
  tabClock=setInterval(()=>document.querySelectorAll('#ctabs [data-dl]').forEach(e=>e.textContent=leftTxt(e.dataset.dl)),1000);
}

/* ───── 링크 화면 (출동기사 / 소개기사) ───── */
let bootLand=false;
async function load(){if(DEMO){dRender(dcur);dChrome();return}header();await busy(async()=>{const j=await call('view',token);loaded=j;pushCtx(j.pushCfg);lastCheck=new Date();pollStamp=j.stamp||'';pollFull=Date.now();if(j.portal)portalToken=j.portal;k114Home();
    if(bootLand){bootLand=false;const fin=['DEPOSITED','PAID','CANCELLED','TAKEN','DROPPED'].includes(j.status)||(mode==='ref'&&j.status==='COMPLETED');if(fin&&portalToken){setTimeout(()=>openPortal(''),0);return}}   /* v11.9 끝난 콜 문자 링크 → 진행 중 콜 또는 홈 */if(j.myName){myName=j.myName;header()}draw(j);renderTabs();startTabs();
  if(mode==='ref'||['OFFERED','ACCEPTED','DISPATCHED','COMPLETED'].includes(j.status))startPoll();else stopPoll()})}
function stageOf(j){return j.role==='worker'?wStage(j):rStage(j)}
function draw(j){
  clearInterval(cdTimer);engMark(j);
  if(j.role==='worker')drawWorker(j);else drawRef(j);
}

/* v16.7.3 출동기사 · 소개기사 진행 화면 (아이콘 없이): 지금 단계 → 요청 → 연락처 한 줄 → 할 일 → 진행 기록 점 */
const EMO3=/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]+ ?/gu;
const noIc=s=>String(s||'').replace(EMO3,'');
const now3=(k,t,s,cls)=>`<div class="v3c now3 ${cls||''}"><span class="k">${k}</span><b>${t}</b>${s?`<span class="s">${s}</span>`:''}</div>`;
const lv3=t=>t?`<span class="lvt" data-t="${esc(t)}">${lvFmt(t)}</span>째`:'';
function req3(j,ed){const etc=String(j.notes||'').split(/\s+/).filter(w=>w&&!String(j.jobType||'').includes(w)).join(' '),wkr=j.role==='worker',s=j.status;
  const line=wkr?[j.location,[j.vehicle,j.year?String(j.year).slice(-2)+'년':''].filter(Boolean).join(' '),j.jobType in SHORTJOB2?SHORTJOB2[j.jobType]:j.jobType].filter(Boolean).join(' · '):reqLine(j);
  let f='';if(wkr&&!isD(j))f=s==='CANCELLED'?'콜 정산: 없음':['COMPLETED','DEPOSITED','PAID'].includes(s)&&j.fee?'콜 정산: '+money(j.fee)+(['DEPOSITED','PAID'].includes(s)?' · 입금 확인':''):'콜 정산: '+(isS(j)?'받은 금액의 10%':'순이익의 15%');
  return `<div class="v3c rq3"><div class="rq3h"><b>${esc(line||'-')}</b>${ed?`<button type="button" class="sb b" onclick="${ed}">수정</button>`:''}</div>${etc?`<span class="rq3n">${esc(etc)}</span>`:''}${j.reqEditedAt?`<span class="rq3e">${esc(hm(j.reqEditedAt))} 수정됨</span>`:''}${f?`<span class="rq3f">${f}</span>`:''}</div>`}
const ph3=(p,mid,right,below,admin)=>p?`<div class="v3c ph3">${admin?`<a class="ph3n" href="tel:${esc(digits(p))}" target="_top">${esc(fmtPhone(p))}</a>`:callA(p,'ph3n',esc(fmtPhone(p)))}<span class="ph3k">고객</span>${mid||''}<span class="sp"></span>${right||''}${below||''}</div>`:'';
const d3=rows=>rows.map((r,i)=>`<div class="d3 ${r[3]}${i===rows.length-1?' last':''}"><i></i><div><div class="d3h"><b>${r[0]}</b><span>${r[1]||''}</span></div>${r[2]?`<span class="d3d">${r[2]}</span>`:''}</div></div>`).join('');
const tl3=(rows,btn)=>`<div class="v3c tl3"><div class="tl3h"><b>진행 기록</b>${btn||''}</div><div>${d3(rows)}</div></div>`;
/* 출동기사 */
let wRep='';
const wRepOn=j=>j.status==='DISPATCHED'&&(wRep===j.id||!!j.draftAmount);
function wRepOpen(){wRep=loaded?loaded.id:'';if(loaded)draw(loaded);setTimeout(()=>{const a=$('#amount');if(a){a.scrollIntoView({behavior:'smooth',block:'center'});a.focus({preventScroll:true})}},200)}
function wRows(j){const s=j.status,acc=s==='ACCEPTED',dsp=s==='DISPATCHED',fin=['COMPLETED','DEPOSITED','PAID'].includes(s),k=wk(j),hot=acc&&called(j),rep=wRepOn(j),T=t=>t?esc(when(t)):'';
  const R=[['수락',T(j.acceptedAt),'상담요청 수락','done']];
  if(acc&&!j.reservedAt)R.push(['상담',lv3(k&&j.holdAt?j.holdAt:j.acceptedAt),k==='NOANS'?'고객 연락 안 됨 · 다시 걸어 보세요':k==='HOLD'?'고객 고민 중 · 결정 기다리는 중':hot?'통화 결과를 눌러 주세요':'고객에게 전화해 주세요','now']);
  else R.push(['상담',T(j.reservedAt||j.dispatchedAt),j.reservedAt?'통화 완료 · 방문 예약':'고객과 통화 · 즉시 출동','done']);
  if(j.reservedAt)R.push(['예약',acc?esc(j.visitDate?visitTxt(j):'날짜 미정'):T(j.reservedAt),acc?'고객과 약속한 날':'방문 예약',acc?'now':'done']);
  if(dsp&&!rep)R.push(['출동',lv3(j.dispatchedAt),'현장으로 이동 중','now']);
  else if(dsp||fin)R.push(['출동',esc(hm(j.dispatchedAt))+(j.completedAt?' ~ '+esc(hm(j.completedAt)):''),'현장 도착 · 작업','done']);
  else R.push(['출동','','현장으로 이동','todo']);
  if(fin)R.push(['완료보고',T(j.completedAt),isS(j)||!j.profit?'받은 금액 '+money(j.amount):'받은 '+money(j.amount)+' · 부품 '+money(j.partsCost),'done']);
  else R.push(['완료보고',rep?'지금':'',isS(j)?'받은 금액 입력':'받은 금액 · 부품비 입력',rep?'now':'todo']);
  if(isD(j))return R;
  if(['DEPOSITED','PAID'].includes(s))R.push(['입금',T(j.depositedAt),money(j.fee)+' · 확인됨','ok']);
  else if(s==='COMPLETED')R.push(['입금',j.depositNoticeAt?T(j.depositNoticeAt):'지금',j.depositNoticeAt?'이체 완료 알림 · 콜센터 확인 기다리는 중':money(j.fee)+' 보내기','now']);
  else R.push(['입금','','콜센터 계좌로 '+(isS(j)?'받은 금액의 10%':'순이익의 15%')+' 입금','todo']);
  return R}
function rep3(j){const d=isS(j);
  return `<div class="v3c rep3"><b class="v3t">완료보고</b><label for="amount">${d?'고객에게 받은 전체 금액 (매출)':'받은 금액'}</label><input id="amount" class="amount-in" inputmode="numeric" autocomplete="off" value="${esc(fmtNum(j.draftAmount))}" placeholder="예: 100,000" oninput="onAmount(this)">
    ${d?noIc(salesTip()):`<label for="cost">부품비 <span class="muted">· 키 · 리모컨 등 · 없으면 0</span></label><input id="cost" class="amount-in" inputmode="numeric" autocomplete="off" value="${esc(j.draftCost===''||j.draftCost==null?'':(fmtNum(j.draftCost)||'0'))}" placeholder="예: 30,000" oninput="onAmount(this)">`}
    <div class="hint" id="draftStatus">${j.draftAmount?'임시 저장된 금액을 불러왔어요.':'입력한 금액은 자동으로 임시 저장돼요.'}</div><div class="fcalc" id="feePreview"></div></div><button type="button" class="btn green full big3" onclick="complete()">보고 보내기</button>`}
function pay3(j){const d=isS(j);
  let h=`<div class="v3c pay3"><span class="k">보낼 금액 · ${d?'받은 금액의 10%':'순이익의 15%'}</span><b class="pay3v">${money(j.fee)}</b>`;
  if(j.centerAccount)h+=`<div class="pay3a"><span>${esc(j.centerBank)} ${esc(j.centerAccount)}${j.centerHolder?` <i>${esc(j.centerHolder)}</i>`:''}</span><button type="button" class="sb" onclick="copyText(loaded.centerBank+' '+loaded.centerAccount+' '+money(loaded.fee),'계좌·금액을 복사했습니다. 은행 앱에 붙여넣으세요.')">복사</button></div>`;
  h+=`<span class="pay3x">${d||!j.profit?'받은 금액 '+money(j.amount)+(d?'의 10%':''):'받은 '+money(j.amount)+' − 부품 '+money(j.partsCost)+' = 순이익 '+money(j.profit)+'의 15%'}</span></div>`;
  h+=j.depositNoticeAt?`<div class="v3ok">이체 완료를 콜센터에 알렸어요 · ${esc(when(j.depositNoticeAt))}<br>콜센터가 입금을 확인하면 이 콜은 끝나요.</div>`
    :`<button type="button" class="btn green full big3 pnsh" onclick="act('PAIDNOTICE')">입금했어요<small>은행 앱에서 보낸 뒤 눌러 주세요</small></button>`;
  return h+`<div class="v3r"><button type="button" class="sb" onclick="fixSheet()">보고 금액 고치기</button></div>`}
function wV3(j){const s=j.status,acc=s==='ACCEPTED',dsp=s==='DISPATCHED',k=wk(j),res=acc&&!!j.reservedAt,plain=acc&&!res&&!k,hot=acc&&called(j),rep=wRepOn(j),ph=j.customerPhone,K=n=>'지금 단계 · '+n+'/3';
  sel=acc?2:3;
  let st;
  if(acc)st=res?now3(K(1),'방문 예약',(j.visitDate?esc(visitTxt(j))+' 방문':'방문 날짜 미정')+' · 출발할 때 「지금 출동」')
    :k==='HOLD'?now3(K(1),'결정 보류','고객이 고민 중 · 시간이 지나면 자동 종료','o')
    :k==='NOANS'?now3(K(1),'연결 안 됨','부재중 · 다시 걸어 보세요','o')
    :now3(K(1),'고객 통화',(hot?'통화하고 결과를 눌러 주세요':'고객에게 전화해 주세요')+' · '+lv3(j.acceptedAt),'o');
  else if(dsp)st=rep?now3(K(3),'완료보고','작업 끝 · 금액만 넣어 주세요','g'):now3(K(2),'출동 중','현장으로 가는 중 · '+lv3(j.dispatchedAt));
  else if(s==='COMPLETED'&&!isD(j))st=j.depositNoticeAt?now3(K(3),'입금 확인 기다리는 중','이체 완료를 알렸어요 · 콜센터가 확인하면 끝나요','g'):now3(K(3),'입금 대기','보고 완료 · 콜 정산 금액을 보내 주세요','o');
  else st=now3('이번 콜 끝','수고하셨어요',isD(j)?'정산이 끝난 콜이에요.':'콜센터가 입금을 확인했어요.<br>다음 상담요청은 문자 · 앱 알림으로 와요.','done');
  let p='',a='',btn='';
  if(acc||dsp)p=ph3(ph,j.phoneFixedAt?`<span class="ph3t">${esc(hm(j.phoneFixedAt))} 수정됨</span>`:'',plain&&!j.phoneCheckAt?`<button type="button" class="sb" onclick="act('PHONECHECK')">번호 틀림</button>`:'',plain&&j.phoneCheckAt?`<span class="ph3w">번호 확인을 요청했어요. 번호가 고쳐지면 이 화면이 바로 바뀌어요.</span>`:'')
    +(plain&&!hot&&ph?callA(ph,'btn green full big3','고객에게 전화 걸기'):'');
  if(acc){a=(j.dupN>0?`<div class="dupnote"><b>중복 접수된 콜입니다</b><br><span>같은 고객에게 다른 기사도 연락 중일 수 있습니다.<br>먼저 「즉시 출동」을 누른 기사가 우선입니다.</span></div>`:'')+noIc(w2(j,1));btn=`<button type="button" class="sb r" onclick="endSheet()">중도 취소</button>`}
  else if(dsp){a=rep?rep3(j):`<div class="cxpair"><button type="button" class="btn green full big3" onclick="wRepOpen()">작업 끝 · 완료보고<small>${isS(j)?'받은 금액만':'받은 금액 · 부품비만'} 넣으면 돼요</small></button><button type="button" class="btn full big3 cxbig" onclick="midCancel()">중도 취소<small>사유만 고르면 돼요</small></button></div>`;btn=rep?`<button type="button" class="sb r" onclick="midCancel()">중도 취소</button>`:''}   /* v17.7.8 완료보고 2/3 + 중도 취소 1/3 · 진행 기록 옆 작은 버튼은 뺌 */
  else if(s==='COMPLETED'&&!isD(j))a=pay3(j);
  else if(isD(j))a=noIc(directDone(j));
  return `<div class="v3">${st}${req3(j)}${p}${a}${tl3(wRows(j),btn)}</div>`}
function wCx3(j){const why=String(j.cancelReason||'').replace(' (자동 종료)',''),dup=j.cancelStage==='DUP',T=t=>t?esc(when(t)):'';
  const R=[];if(j.acceptedAt)R.push(['수락',T(j.acceptedAt),'상담요청 수락','done']);
  if(j.reservedAt)R.push(['예약',T(j.reservedAt),'방문 예약','done']);
  if(j.dispatchedAt)R.push(['출동',T(j.dispatchedAt),'현장으로 이동','done']);
  R.push(['취소',T(j.cancelledAt),why&&!dup?'사유: '+esc(why):esc(cancelHead(j)),'cx']);
  return `<div class="v3">${now3('이번 콜 종료',esc(cancelHead(j)),dup?'기사님 잘못이 아니라 성사율에 들어가지 않아요':(why?'사유: '+esc(why)+' · ':'')+'정산 없음','cx')}${req3(j)}${tl3(R)}</div>`}
/* 소개기사 */
function rNow3(j){const s=j.status,K=n=>'지금 단계 · '+n+'/3';
  if(s==='CANCELLED'){const why=String(j.cancelReason||'').replace(' (자동 종료)','');return now3('이번 콜 종료',esc(cancelHead(j)),why&&j.cancelStage!=='DUP'?'사유: '+esc(why):'','cx')}
  if(s==='UNASSIGNED')return now3(K(1),'배정 중',j.reassignedAt||j.offerAt?'콜센터가 다른 출동기사를 고르는 중':'콜센터가 출동기사를 고르는 중');
  if(s==='OFFERED')return now3(K(1),'수락 대기',(j.urging?'콜센터가 수락 독촉 중':'출동기사 수락 기다리는 중')+(j.offerAt?' · '+lv3(j.offerAt):''));
  if(s==='ACCEPTED'){if(j.reservedAt)return now3(K(1),'방문 예약',j.visitDate?esc(visitTxt(j))+' 방문 예정':'방문 날짜 미정');
    const hd=isHold(j),na=isNoAns(j);return now3(K(1),'고객 통화',(na?'출동기사가 고객 연락 중':hd?'고객 답변 기다리는 중':'출동기사가 고객과 통화 중')+' · '+lv3(hd&&j.holdAt?j.holdAt:j.acceptedAt))}
  if(s==='DISPATCHED')return now3(K(2),'출동 중','현장으로 가는 중 · '+lv3(j.dispatchedAt));
  if(s==='COMPLETED')return now3(K(3),'작업 완료',isD(j)?'소개비는 출동기사가 직접 입금해요':j.depositNoticeAt?'출동기사 이체 알림 접수 · 콜센터 입금 확인 중':'완료보고 접수 · 콜센터 입금 확인 기다리는 중','g');
  if(s==='DEPOSITED')return now3(K(3),'작업 완료','콜센터 입금 확인 · 소개비는 월말 합산 지급','g');
  return now3('이번 콜 끝','수고하셨어요',isSelfC(j)?'본인 소개 콜 · 이체 없음':'소개비 정산이 끝났어요','done')}
function rTl3(j,opt){opt=opt||{};const s=j.status,cx=s==='CANCELLED',fin=['COMPLETED','DEPOSITED','PAID'].includes(s),dr=isD(j),me0=isSelfC(j),rf=Number(opt.admin?j.refFee:j.fee)||0,mo=j.completedAt?Number(ymOf(j.completedAt).slice(5))+'월':'',T=t=>t?esc(when(t)):'';
  const R=[['접수',T(j.createdAt),'콜센터 접수','done']];
  if(j.reassignedAt)R.push(['재배정',T(j.reassignedAt),(Number(j.reassignN)>1?j.reassignN+'번째 ':'')+'다시 배정 · 이전 기사 수락 안 함','done']);
  R.push(s==='UNASSIGNED'?['배정','',j.reassignedAt||j.offerAt?'콜센터가 다른 출동기사를 고르는 중':'콜센터가 출동기사를 고르는 중','now']
    :s==='OFFERED'?['배정',lv3(j.offerAt),'출동기사에게 수락 요청 · '+(j.urging?'콜센터가 수락 독촉 중':'수락 기다리는 중'),'now']
    :['배정',T(j.offerAt||j.acceptedAt),'출동기사에게 수락 요청',j.offerAt||j.acceptedAt?'done':'todo']);
  if(s==='ACCEPTED'){const hd=isHold(j),na=isNoAns(j);R.push(j.reservedAt?['상담',esc(j.visitDate?visitTxt(j):'날짜 미정'),'출동기사가 수락 · 방문 예약','now']:['상담',lv3(hd&&j.holdAt?j.holdAt:j.acceptedAt),'출동기사가 수락 · '+(na?'고객 연락 중':hd?'고객 답변 기다리는 중':'고객과 통화 중'),'now'])}
  else R.push(['상담',T(j.acceptedAt),j.acceptedAt?'출동기사가 수락 · 고객과 통화':'고객과 통화',j.acceptedAt?'done':'todo']);
  R.push(s==='DISPATCHED'?['출동',lv3(j.dispatchedAt),esc(kmTxt(j.distKm))+`<span class="lvmsg" data-t="${esc(j.dispatchedAt)}">${lvMsg(j.dispatchedAt)}</span>`,'now']:['출동',T(j.dispatchedAt),'현장으로 이동',j.dispatchedAt?'done':'todo']);
  R.push(['완료',T(j.completedAt||(fin?j.reopenedAt:'')),j.reopenedAt&&fin?'취소 후 다시 완료보고':fin?'완료보고 접수':'작업 끝 · 완료보고',fin?'done':'todo']);
  if(fin){if(dr)R.push(['소개비',s==='PAID'?T(j.completedAt||j.paidAt):'',money(rf)+' · 출동기사가 직접 입금',s==='PAID'?'ok':'now']);
    else{R.push(['입금확인',T(j.depositedAt),j.depositedAt?'콜센터 입금 확인':j.depositNoticeAt?'출동기사 이체 알림 접수 · 입금 확인 중':'콜센터 입금 확인 기다리는 중',j.depositedAt?'done':'now']);
      R.push(me0?['소개비',T(j.completedAt),money(rf)+' · 본인 소개비 · 이체 없음','ok']:j.paidAt?['소개비',T(j.paidAt),money(rf)+' · 지급 완료','ok']:['소개비','',money(rf)+' 지급 예정 · '+mo+' 월말 합산',s==='DEPOSITED'?'now':'todo'])}}
  let rows=R;
  if(cx){rows=R.filter(r=>r[3]==='done'&&r[1]);rows.push(['취소',T(j.cancelledAt||j.updatedAt),noIc(esc(cxRow(j))).replace(' | ','<br>'),'cx'])}
  const canCx=['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(s);
  return tl3(rows,canCx?`<button type="button" class="sb r" onclick="${opt.cancel||"cxAsk('ref')"}">취소하기</button>`:'')}
/* 출동기사: ① 출동 수락 → ② 고객 통화 → ③ 완료보고 */
function wStage(j){const s=j.status;if(s==='OFFERED'||s==='UNASSIGNED')return 1;if(s==='ACCEPTED')return 2;if(s==='CANCELLED')return j.cancelStage==='WORK'?3:(j.acceptedAt?2:1);return 3}
function drawWorker(j){
  const s=j.status;let h='';
  if(s==='TAKEN')h=`<div class="card center"><div style="font-size:44px">🙏</div><h2>다른 기사에게 배정된 콜입니다</h2><p class="muted">이번 출동요청은 마감되었습니다.</p></div>`;
  else if(s==='DROPPED')h=`<div class="card center"><div style="font-size:40px">↷</div><h2>이 콜은 다른 기사에게 넘어갔습니다</h2><p class="muted">패스했거나 「출동 안 함」으로 보고한 콜입니다.</p></div>`;
  else if(s==='CANCELLED'&&j.reopenable){   /* v16.3.2 공통 순서: ① 콜 정보 → ② 연락처 → ③ 상황 공유(취소) → ④ 세부(다시 완료보고) */
    const why=String(j.cancelReason||'').replace(' (자동 종료)',''),auto=roAuto===j.id;roAuto='';
    h=reqCard(j,'')+(j.customerPhone?`<div class="ph1"><span>${callA(j.customerPhone,'ph1a','📞 <b>'+esc(fmtPhone(j.customerPhone))+'</b>')}</span></div>`:'')
    +`<div class="cxc cxbig" id="roCx" ${auto?'style="display:none"':''}><div class="cxh">⛔ 이 콜은 취소되어 더 할 일이 없어요</div><div class="cxw">${esc(when(j.cancelledAt))} · ${esc(why||cancelHead(j))} · 새 콜이 오면 문자로 알려 드려요.</div></div>`
    +`<div class="card" id="roLnk" ${auto?'style="display:none"':''}><div class="roq">🔁 취소됐지만, 나중에 고객이 다시 불러서 작업하셨나요?</div><div class="muted" style="font-size:13.5px;line-height:1.5;margin-top:3px">작업했다면 금액을 넣어 완료로 바꿔요.</div><div class="rorow"><button class="btn green ropill" onclick="roOpen()">✏️ 다시 완료보고</button><span class="rodt">⏳ ${roUntil(j)}까지</span></div></div>`
    +`<div id="roWrap" ${auto?'':'style="display:none"'}>${reopenCard(j)}</div>`;
    if(auto)setTimeout(()=>{const a=$('#ro_a');if(a)a.focus({preventScroll:true})},120)}
  else if(s==='CANCELLED')h=wCx3(j)+reopenCard(j);   /* v16.7.3 아이콘 없이 · 진행 기록 점 (빨간 점 = 멈춘 자리) */
  else if(['ACCEPTED','DISPATCHED','COMPLETED','DEPOSITED','PAID'].includes(s))h=wV3(j);   /* v16.7.3 수락 뒤: 지금 단계 → 요청 → 연락처 한 줄 → 할 일 → 진행 기록 점 */
  else{h=stepTrack(['고객 통화','출동 중','완료 보고'],wStage(j),FIN.includes(s),s==='CANCELLED');
    const sub=s==='ACCEPTED'?(j.reservedAt?' · 📅 출동 예약':isHold(j)?' · ⏸️ 결정 보류':isNoAns(j)?' · 📵 연결 안 됨':''):'';if(sub)h=h.replace('<b>고객 통화</b>','<b>고객 통화'+sub+'</b>');
    h+=[w1,w2,w3][sel-1](j)}
  root.innerHTML=h+(j.status==='DISPATCHED'?'<div class="livebar" id="live" data-lv="1"></div>':'')+refreshBtn()+backBtn();lvCk();   /* v15.0 출동 중: 「n초 전 확인」 */
  if(sel===2&&called(j)&&resBuzzed!==j.id+'|'+(j.callAt||callLocal(j))){resBuzzed=j.id+'|'+(j.callAt||callLocal(j));setTimeout(resGo,250)}
  clearInterval(waitTimer);if(sel===2&&wk(j))startWait(j);
  if(sel===3&&s==='DISPATCHED')feePreview();
  if(sel===1&&s==='OFFERED'&&j.deadlineAt&&!j.urgedAt)startCountdown(j.deadlineAt,()=>{const a=$('#accBtn');if(a){a.classList.remove('acct','mid','hot');const s2=$('#cd2');if(s2)s2.remove()}const b=$('#cdBox');if(!b)return;b.className='notice warn';b.innerHTML='⏱ 1분 30초가 지났습니다. 지금 수락해도 배정됩니다. <b>바로 수락해 주세요.</b>'});
  setTimeout(mqFit,30);
}
/* 취소된 콜 다시 작업 · 완료보고 (취소한 날부터 30일 이내 · 승인 없이 바로 완료) */
/* v13.4 다시 완료보고 안에는 금액만 (콜 내용 · 고객 연락처는 위 카드 · 사유는 위 취소 카드) */
function roInfo(j){const why=String(j.cancelReason||'').replace(' (자동 종료)','');return `<div class="rocx">${esc(cancelHead(j))}${why?'<br>⛔ 사유: '+esc(why):''}</div>`}
/* 흐르는 글자: 칸보다 길 때만 움직임 (transform 애니메이션 · 화면 부하 없음) */
function mqFit(){document.querySelectorAll('.rmq').forEach(m=>{const t=m.firstElementChild;if(!t)return;const over=t.scrollWidth-m.clientWidth;m.classList.toggle('run',over>4);if(over>4){m.style.setProperty('--mqx',-(over+12)+'px');m.style.setProperty('--mqs',Math.max(5,(over+12)/28)+'s')}})}
let roAuto='';
const roUntil=j=>{const d=new Date(Date.parse(j.cancelledAt)+(j.reopenDays||30)*864e5+9*36e5);return (d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일'};
/* v16.3.3 다시 완료보고 화면: 취소 카드 · 질문 카드 없이 콜 정보 → 연락처 → 금액 입력 */
function roOpen(){const w=$('#roWrap'),l=$('#roLnk'),x=$('#roCx');if(w)w.style.display='';if(l)l.style.display='none';if(x)x.style.display='none';window.scrollTo({top:0});setTimeout(()=>{const a=$('#ro_a');if(a)a.focus({preventScroll:true})},350)}
function reopenCard(j){
  if(!j.reopenable)return '';
  const d=isS(j),left=Math.max(0,Math.ceil(((j.reopenDays||30)*864e5-(Date.now()-Date.parse(j.cancelledAt)))/864e5));
  return `<div class="card reopen" id="reopenCard"><div class="ctitle"><span class="ic">✏️</span><span>다시 완료보고<div class="csub">취소했던 콜을 실제로 작업했다면 금액을 넣고 완료보고 해주세요. (${left}일 남음)</div></span></div>${roInfo(j)}
    <div class="rulec ${d?'r10':'r15'}" style="margin:2px 0 8px">🧾 이 콜 정산: <b>${d?'받은 금액의 10%':'순이익의 15%'}</b></div>
    <label for="ro_a">고객에게 받은 전체 금액 (원)${d?' <span class="muted">· 매출</span>':''}</label><input id="ro_a" class="amount-in" inputmode="numeric" autocomplete="off" placeholder="예: 100,000" oninput="roIn(this)">
    ${d?salesTip():`<label for="ro_c">부품비 (키 · 리모컨 등) <span class="muted">· 없으면 0</span></label><input id="ro_c" class="amount-in" inputmode="numeric" autocomplete="off" placeholder="예: 30,000" oninput="roIn(this)">`}
    <div class="fcalc" id="ro_p"></div>
    <button class="btn green full big" style="margin-top:10px" onclick="reopenGo()">➤ 완료보고 전송</button></div>`}
function roIn(el){if(el){const d=digits(el.value).slice(0,9);el.value=d?Number(d).toLocaleString('ko-KR'):''}
  const e=$('#ro_p');if(!e)return;e.innerHTML=feeCalc(Number(digits(val('ro_a'))),Number(digits(val('ro_c'))||0),isS(loaded))}
async function reopenGo(){
  const d=isS(loaded),a=Number(digits(val('ro_a'))),cr=digits(val('ro_c')),c=Number(cr||0);
  if(!(a>0)){toast('고객에게 받은 금액을 입력해 주세요.',true);return}
  if(!d&&cr===''){toast('부품비를 입력해 주세요. 없으면 0을 입력하세요.',true);return}
  if(!d&&c>=a){toast('부품비가 받은 금액보다 크거나 같습니다.',true);return}
  const msg=feeMsg(a,c,d)+'\n\n취소된 콜을 완료로 바꿀까요?';
  if(!confirm(msg))return;
  let r=null;if(!await busy(async()=>{r=await call('act',token,'REOPEN',a,d?0:c)}))return;
  loaded=r;sel=null;draw(r);refreshTabs(true);toast('다시 완료보고를 했습니다.');
}
function w1(j){
  let h=reqCard(j);
  if(j.status==='OFFERED'){
    const cd=j.deadlineAt&&!j.urgedAt;
    h+=!cd?`<div class="notice warn">⏱ 아직 수락하지 않았습니다. <b>지금 수락하면 바로 배정됩니다.</b></div>`
      :`<div class="cdB cdK" id="cdBox"><div class="cdt"><span>⏱ 수락 남은 시간</span><b id="cd" class="cdnum">1:30</b></div><div class="cdbar"><i class="cdf"></i></div></div>`;   /* v16.7.2 밝은 연두 막대 */
    return h+`<div class="btn2 eq2"><button class="btn ghost psb" onclick="act('REJECT')">↷ 패스<small>다른 기사에게</small></button><button class="btn green acc" id="accBtn" onclick="act('ACCEPT')">✓ 수락하기<small>바로 배정돼요</small></button></div>`;   /* v16.7.2 두 버튼 같은 크기 */
  }
  if(!j.acceptedAt)return h+`<div class="notice err">⛔ 취소된 콜입니다.</div>`;
  return h+timeOk('✓','출동 수락',j.acceptedAt)+nextBtn(2,'1단계 고객 통화');
}
function w2(j,v3){   /* v16.7.3 v3 = 통화 결과 상자만 돌려줌 (요청 · 연락처는 새 화면이 그림) */
  const s=j.status,ph=j.customerPhone,live=['ACCEPTED','DISPATCHED'].includes(s),k=wk(j),res=s==='ACCEPTED'&&!!j.reservedAt,plain=s==='ACCEPTED'&&!res&&!k;
  let h='';
  if(res)h+=`<div class="stbox res rs2"><div class="vline"><span>${j.visitDate?`📅 <b>${esc(visitTxt(j))}</b> 방문 예정`:'📅 <b>방문 날짜 미정</b>'}</span><button class="btn ghost minibtn" onclick="rsvSheet()">${j.visitDate?'변경':'날짜 정하기'}</button></div><div class="rs2b">출동 대기 중 · ${esc(hm(j.reservedAt))} 예약 (${esc(ago(j.reservedAt).replace('째',''))} 전)</div></div>`;   // v13.2 2줄
  else if(k)h+=waitBox(j);
  const hot=s==='ACCEPTED'&&called(j),top=(plain&&hot)||res||!!k;   // v10.9 통화 직후 · 출동 예약 · 결정 보류 · 연결 안 됨: 결과 상자를 맨 위로 (안내 제목 없음)
  let h0=h;h='';
  if(hot&&!top)h0=`<button class="rban" onclick="resGo()">🔔 통화 결과를 눌러 주세요 ↓</button>`+h0;
  if(plain&&!hot)h+=`<div class="ctitle"><span class="ic">📞</span><span>고객에게 전화해 주세요<div class="csub">통화를 마치면 아래 「통화 어떻게 됐나요?」에서 결과를 눌러 주세요.</div></span></div>`;
  else if(!live)h+=`<div class="ctitle"><span class="ic">📞</span><span>고객 통화</span></div>`;
  h+=reqCard(j);
  if(j.dupN>0)h+=`<div class="dupnote">🔁 <b>중복 접수된 콜입니다</b><br><span>같은 고객에게 다른 기사도 연락 중일 수 있습니다.<br>먼저 「즉시 출동」을 누른 기사가 우선입니다.</span></div>`;
  if(ph){
    h+=`<div class="phonebox sm"><div class="lbl">고객 연락처${j.phoneFixedAt?` <span class="tag ok">✓ ${esc(hm(j.phoneFixedAt))} 번호 수정됨</span>`:''}</div>${callA(ph,'pnum',esc(fmtPhone(ph)))}</div>${callA(ph,'btn green full'+(hot?' dim':''),k||hot||res?'📞 고객에게 다시 전화 걸기':'📞 고객에게 전화 걸기')}`;
    if(plain)h+=j.phoneCheckAt?`<div class="notice warn" style="font-size:13.5px">⚠ 번호 확인을 요청했습니다. 번호가 고쳐지면 이 화면이 바로 바뀝니다.</div>`
      :`<div class="center" style="margin-top:8px"><button class="btn ghost minibtn" onclick="act('PHONECHECK')">⚠ 번호 틀림 확인요청</button></div>`;
  }else h+='<div class="notice">수락하면 고객 연락처가 표시됩니다.</div>';
  const info=h;h='';
  const T=(ic,l,sm,on,cls)=>`<button class="rt ${cls||''}" onclick="${on}"><span class="i">${ic}</span>${l}<small>${sm}</small></button>`;
  const X=(l,sm,on,cls)=>`<button class="rx ${cls||''}" onclick="${on}">${l}${sm?`<small>${sm}</small>`:''}</button>`;
  const GO=(l,sm)=>`<button class="rmain" onclick="act('DISPATCH')">🚗 ${l}<small>${sm}</small></button>`;
  if(plain){const t=j.callAt||callLocal(j);h+=`<div id="resBox" class="resbox hot"><div class="rhd">${hot?'<span class="rbell">🔔</span>':'📞 '}<span>통화 어떻게 됐나요?<small>${hot?(t?esc(hm(t))+' 고객에게 전화했어요 · ':'')+'결과를 눌러 주세요':'통화를 마치면 아래에서 골라 주세요'}</small></span></div>
    ${GO('즉시 출동','가격 협의 끝 · 지금 현장으로')}<div class="rg3">${T('📅','출동 예약','나중에 가기로',"rsvSheet()")}${T('⏸️','결정 보류','고객 고민 · 30분',"act('HOLD')")}${T('📵','연결 안 됨','부재중 · 30분',"act('NOANS')")}</div>
    ${X('✋ 지금 콜 끝내기 · 넘기기','가격 문의만 · 키 찾음 · 기사 재배정','endSheet()','r w')}</div>`}
  const HD=(ic,t,sm)=>{const tt=j.callAt||callLocal(j);return `<div id="resBox" class="resbox ${hot?'hot':''}"><div class="rhd">${hot?'<span class="rbell">🔔</span>':ic+' '}<span>${hot?'통화 어떻게 됐나요?':t}<small>${hot?(tt?esc(hm(tt))+' 고객에게 다시 전화했어요 · ':'')+'결과를 눌러 주세요':sm}</small></span></div>`};
  if(res)h+=HD('📅','출동할 때','출동할 때 지금 출동을 눌러 주세요')+`${GO('지금 출동','현장으로 이동 · 출동 중으로 바뀜')}
    <div class="rl">✋ 고객 사정이 바뀌었을 때</div><div class="rg3">${T('⏸️','결정 보류','다시 고민 · 30분',"act('HOLD')")}${T('🔄','기사 재배정','다른 기사에게',"noGo('CALL')")}${T('⛔','콜 취소','고객 사유','endSheet()','r')}</div></div>`;
  else if(k==='HOLD')h+=HD('⏸️','고객이 결정했나요?','결정했다면 아래에서 골라 주세요')+`${GO('즉시 출동','고객이 결정함')}
    <div class="rg2">${X('📅 출동 예약','',"rsvSheet()")}${X('⏱ 30분 연장','',"act('EXTEND')")}${X('⛔ 지금 콜 종료','가격 문의만 · 키 찾음 · 재배정','endSheet()','r w')}</div></div>`;
  else if(k==='NOANS')h+=HD('📵','통화가 됐나요?','통화가 되면 아래를 눌러 주세요')+`<button class="rmain o" onclick="act('RESUME')">✅ 통화됨 · 결과 고르기<small>고객 통화 결과 화면으로</small></button>
    <div class="rg2">${X('⏱ 30분 연장','',"act('EXTEND')")}${X('🔄 기사 재배정','',"noGo('CALL')")}${X('⛔ 지금 콜 종료','가격 문의만 · 키 찾음 · 고객 사유','endSheet()','r w')}</div></div>`;
  else if(s==='CANCELLED'&&j.cancelStage!=='WORK')h+=`<div class="notice err">⛔ ${esc(cancelText(j))}</div>`;
  else if(j.dispatchedAt)h+=(j.reservedAt?timeOk('📅','출동 예약',j.reservedAt):'')+timeOk('🚗','출동',j.dispatchedAt);
  if(v3)return h0+h;
  h=h0+`<div class="card">`+(top?h+'<div style="height:12px"></div>'+info:info+h)+'</div>';
  return h+(j.dispatchedAt?nextBtn(3,'2단계 출동 중'):'');
}
/* 결정 보류 · 연결 안 됨: 남은 시간 (10분 전 빨간 경고 · 0이 되면 서버가 자동 종료) */
function waitBox(j){const hold=wk(j)==='HOLD';
  return `<div class="wwarn" id="wwarn" hidden>🔔 10분 뒤 이 콜은 자동으로 종료됩니다</div><div class="stbox wait" id="wbox"><b>${hold?'⏸️ 결정 보류 · 고객 고민 중':'📵 전화 연결 안 됨 · 부재중'}</b><div class="wcd" id="wcd">${hms(wUntil(j)-Date.now())}</div><div class="wpr"><i id="wpr"></i></div><div class="t">${hold?'':'다시 걸어 보세요 · '}시간이 지나면 <b style="color:#c81e1e">자동으로 콜이 종료</b>됩니다</div></div>`}
let waitTimer=null;
function startWait(j){clearInterval(waitTimer);if(!wk(j))return;const end=wUntil(j),tot=Math.max(30*60e3,(end-Date.parse(j.updatedAt||j.holdAt))||0);
  const f=()=>{const e=$('#wcd');if(!e){clearInterval(waitTimer);return}const left=end-Date.now();e.textContent=hms(left);const p=$('#wpr');if(p)p.style.width=Math.max(0,Math.min(100,left*100/Math.max(tot,left)))+'%';
    const warn=left<10*60e3;e.classList.toggle('red',warn);if(p)p.classList.toggle('red',warn);const w=$('#wwarn');if(w)w.hidden=!warn;
    if(left<=0){clearInterval(waitTimer);setTimeout(()=>{if(mode==='job')load()},1500)}};
  f();waitTimer=setInterval(f,1000)}
const cancelHead=j=>j.cancelStage==='DUP'?'다른 기사가 먼저 출동했어요':j.cancelStage==='REF'?'소개기사가 취소했습니다.':j.cancelStage==='ADMIN'?'콜센터가 취소했습니다.':j.cancelStage==='AUTO'?'자동 종료되었습니다.':cxBase(j.cancelReason)==='가격 문의만'?'가격 문의만 · 콜이 종료되었습니다.':j.cancelStage==='WORK'?'출동 후 작업을 못 해 취소했습니다.':'취소로 종료되었습니다.';
const cancelText=j=>j.cancelStage==='DUP'?'같은 고객에게 다른 기사가 먼저 출동해서 이 콜은 종료되었습니다. 기사님 잘못이 아니라 성사율에 들어가지 않아요.':j.cancelStage==='REF'?'소개기사가 이 콜을 취소했습니다.'+(j.cancelReason?' ('+j.cancelReason+')':''):j.cancelStage==='ADMIN'?'콜센터가 이 콜을 취소했습니다.'+(j.cancelReason?' ('+j.cancelReason+')':''):j.cancelStage==='AUTO'?'자동 종료 · '+String(j.cancelReason||'').replace(' (자동 종료)',''):cxBase(j.cancelReason)==='가격 문의만'?'가격 문의만 · 콜이 종료되었습니다.':cxBase(j.cancelReason)==='고객이 취소함'?'콜 취소 · 고객이 취소했습니다.':'취소 보고를 했습니다.'+(j.cancelReason?' ('+j.cancelReason+')':'');
/* v12.1 취소 사유: 갈래(고객 · 기사 · 접수) + 사유로 저장 · 「기타」는 한 줄 필수 */
const CX_CUST=['가격 문의만','키 찾음','가격이 안 맞음','다른 업체로','고객 일정 변경'];
const CX_IC={'가격 문의만':'💬','키 찾음':'🔑','가격이 안 맞음':'💸','다른 업체로':'🏢','고객 일정 변경':'📅','고객이 취소함':'🙅','기술·장비 불가':'🛠','부품 없음':'📦','일정이 안 맞아요':'📅','거리가 멀어요':'🚗','배정할 기사 없음':'⏰','중복 접수':'🔁','잘못 접수':'🗂'};
const CX_SUB={'가격 문의만':'견적만 물어봤어요','키 찾음':'고객이 키를 찾았어요'};
const cxBase=r=>String(r||'').replace(/^(고객|기사|접수|기타) · /,'');
const cxWho=r=>/^바통 · /.test(r||'')?'🤝 바통 터치 · '+String(r).slice(5):cxBase(r);   /* v16.4.6 관리자 「다시 배정」 표시 */
let rsnCb=null,rsnEtc='';
/* o: {title, hint, groups:[[갈래 제목, 갈래, 사유들]], def:'갈래 · 사유', etc:기타 갈래, ok:버튼 글, okStyle, after:아래에 붙일 html, cb:(사유)=>{}} */
function rsnSheet(o){rsnCb=o.cb;rsnEtc=o.etc;
  const one=(cat,r)=>{const v=cat+' · '+r,on=v===o.def,big=on&&o.big;
    return `<label class="opt ${big?'big':''} ${on?'on':''}"><input type="radio" name="rsn" value="${esc(v)}" ${on?'checked':''} onchange="optOn('rsn')"><span class="rsn">${CX_IC[r]||''} ${esc(r)}${big&&CX_SUB[r]?`<small>${esc(CX_SUB[r])}</small>`:''}</span>${big&&r==='가격 문의만'?'<em class="rtag">가장 많음</em>':''}</label>`};
  let h=`<h3>${o.title}</h3><p class="hint" style="margin-top:0">${o.hint}</p>`;
  o.groups.forEach(([lb,cat,L],gi)=>{if(lb)h+=`<div class="rsl">${lb}</div>`;const bigOne=o.big&&L.find(r=>cat+' · '+r===o.def);
    if(bigOne)h+=one(cat,bigOne);h+=`<div class="rsg">`+L.filter(r=>r!==bigOne).map(r=>one(cat,r)).join('')+(gi===o.groups.length-1?`<label class="opt etc"><input type="radio" name="rsn" value="" id="rsnEtcR" onchange="optOn('rsn');$('#rsnEtc').focus()"><span class="rsn">✏️ 기타 (직접 입력)</span></label>`:'')+`</div>`});
  h+=`<input id="rsnEtc" class="rsnin" maxlength="40" placeholder="기타를 고르면 한 줄 적어 주세요 (40자)" oninput="$('#rsnEtcR').checked=true;optOn('rsn')">`;
  h+=`<div class="btn2 eq" style="margin-top:10px"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" style="${o.okStyle||'background:#d93b3b;color:#fff'}" onclick="rsnOk()">${o.ok}</button></div>`+(o.after||'');
  sheet(h)}
function rsnOk(){let v=(document.querySelector('input[name=rsn]:checked')||{}).value;
  if(!v){const t=val('rsnEtc').trim();if(!t){toast('기타 사유를 한 줄 적어 주세요.',true);$('#rsnEtc').focus();return}v=rsnEtc+' · '+t}
  const cb=rsnCb;closeSheet();cb&&cb(v)}
/* 출동기사 고객 통화 단계 「지금 콜 끝내기」 · 출동 예약 「콜 취소」 · 보류 · 연결 안 됨 공통 */
function endSheet(){rsnSheet({title:'⛔ 콜을 끝낼까요?',hint:'고객 쪽 사유를 골라 주세요. 다른 기사에게 넘어가지 않습니다.<br>나중에 실제로 작업하면 30일 안에 「다시 작업 · 완료보고」를 할 수 있어요.',
  groups:[['','고객',CX_CUST]],def:'고객 · 가격 문의만',big:true,etc:'고객',ok:'콜 끝내기',cb:r=>act('CANCEL',r),
  after:`<div class="rsalt-sep"></div><button class="rsalt" onclick="closeSheet();noGo('CALL')">🔄 <span>제가 못 가요 · 기사 재배정<small>콜은 계속 · 다른 기사에게 넘깁니다 (거리 · 일정 · 기술)</small></span></button>`})}
/* ───── v12.7 출동 예약: 방문 날짜(오늘 · 내일 · 모레 · 다른 날) + 시간대(오전 · 오후 · 저녁 · 아직 모름) ───── */
const VSLOT={AM:'오전',PM:'오후',EVE:'저녁'};
function kstDay(n){const k=new Date(Date.now()+9*3600e3+(n||0)*864e5);return k.toISOString().slice(0,10)}
function visitTxt(j){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(j&&j.visitDate||''));if(!m)return '';const w='일월화수목금토'[new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).getUTCDay()];
  return (+m[2])+'/'+(+m[3])+' ('+w+')'+(VSLOT[j.visitSlot]?' '+VSLOT[j.visitSlot]:'')}
let rsv={d:'',s:'',other:false};
function rsvSheet(){const j=loaded||{},ed=!!j.reservedAt;rsv={d:j.visitDate||kstDay(1),s:j.visitSlot||'',other:false};if(![0,1,2].some(n=>kstDay(n)===rsv.d))rsv.other=true;
  sheet(`<h3>📅 언제로 방문 예약하셨나요?</h3><p class="hint" style="margin-top:0">고객과 정한 방문 날짜와 시간대를 골라 주세요.</p><div id="rsvBody"></div>
  <div class="btn2 eq" style="margin-top:10px"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" style="background:#1d5fd6;color:#fff" onclick="rsvGo()">${ed?'예약 변경':'예약하기'}</button></div>`);rsvDraw()}
function rsvDraw(){const el=$('#rsvBody');if(!el)return;const d0=kstDay(0),day=n=>visitTxt({visitDate:kstDay(n)});
  const o=(on,click,html,cls)=>`<label class="opt ${on?'on':''} ${cls||''}" onclick="event.preventDefault();${click}"><input type="radio" ${on?'checked':''}><span class="rsn">${html}</span></label>`;
  el.innerHTML=`<div class="rsl">날짜</div><div class="rsg rsv3">`+[['오늘',0],['내일',1],['모레',2]].map(([t,n])=>o(!rsv.other&&rsv.d===kstDay(n),`rsv.other=false;rsv.d='${kstDay(n)}';rsvDraw()`,`${t}<small class="rsvd">${day(n)}</small>`)).join('')
    +o(rsv.other,`if(!rsv.other){rsv.other=true;rsvDraw();setTimeout(()=>{const e=$('#rsvD');if(e){try{e.showPicker()}catch(x){e.focus()}}},50)}`,'📅 다른 날 고르기 (달력)','etc')+`</div>`
    +(rsv.other?`<input type="date" id="rsvD" min="${d0}" value="${rsv.d}" onchange="rsv.d=this.value;rsvDraw()" style="margin-top:6px">`:'')
    +`<div class="rsl">시간대</div><div class="rsg rsv4">`+[['AM','🌅 오전'],['PM','☀️ 오후'],['EVE','🌙 저녁'],['','아직 모름']].map(([k,t])=>o(rsv.s===k,`rsv.s='${k}';rsvDraw()`,t)).join('')+`</div>`
    +`<div class="notice" style="margin:10px 0 0;font-size:13.5px">📅 <b>${rsv.d?esc(visitTxt({visitDate:rsv.d,visitSlot:rsv.s})):'날짜를 골라 주세요'}</b> 방문으로 예약합니다</div>`}
function rsvGo(){if(!/^\d{4}-\d{2}-\d{2}$/.test(rsv.d)){toast('방문 날짜를 골라 주세요.',true);return}if(rsv.d<kstDay(0)){toast('지난 날짜는 고를 수 없습니다.',true);return}
  closeSheet();act('RESERVE',rsv.d,rsv.s)}
/* 출동 안 함(기사 재배정) / 중도 취소: 갈래 + 사유 · 기타는 한 줄 */
function noGo(stage){
  if(stage==='WORK')return midCancel();
  rsnSheet({title:'🔄 다른 기사에게 넘길까요?',hint:'사유를 고르면 콜센터가 바로 다른 기사에게 배정합니다.',
    groups:[['','기사',['거리가 멀어요','일정이 안 맞아요','기술·장비 불가']]],def:'기사 · 거리가 멀어요',etc:'기사',ok:'넘기기',okStyle:'background:#7c4dbb;color:#fff',cb:r=>act('CANCEL',r)});
}
/* v16.4.6 중도 취소 (출동 후): 고객 사유 = 콜 종료 · 「바통 터치」 = 콜은 살리고 콜센터가 다른 기사님께 다시 배정 (어떤 점이 안 맞았는지는 콜센터만 봄) */
const MC_CUST=[['🔑','키 찾음','고객이 키를 찾았어요'],['📵','현장 왔는데 고객 연락 안 됨','도착했는데 고객이 없거나 전화를 안 받아요'],['🏢','다른 업체가 먼저 해결','오는 사이 고객이 다른 곳을 불렀어요'],['🙅','고객이 취소함','그 밖의 고객 사정']];
const MC_BATON=[['🛠','기술·장비 불가',''],['📦','부품 없음',''],['🚗','차종·연식이 달라요','접수 정보와 다름'],['🪪','차주·핀코드 확인 불가',''],['⚡','차량 고장 의심','키 문제가 아님']];
function midCancel(){
  const row=(v,ic,t,sub,ex,nm)=>`<label class="mcrow mco"><input type="radio" name="${nm||'mcs'}" value="${esc(v)}" ${ex||''} onchange="mcPick()"><span class="mcr"></span><span class="mci">${ic}</span><span class="mcl">${esc(t)}${sub?`<small>${esc(sub)}</small>`:''}</span></label>`;
  const o=(nm,v,ic,t,sub,cls)=>`<label class="opt mco ${cls||''}"><input type="radio" name="${nm}" value="${esc(v)}" onchange="mcPick()"><span class="rsn">${ic} ${esc(t)}${sub?`<small>${esc(sub)}</small>`:''}</span></label>`;
  sheet(`<h3>✕ 중도 취소 사유</h3><p class="hint" style="margin-top:0">작업을 하지 못한 이유를 골라 주세요.</p>
    <div class="rsl">🙋 고객 사유 · 콜 종료</div><div class="mcbox cu">${MC_CUST.map(([i,t,s])=>row('고객 · '+t,i,t,s,'','mc')).join('')}</div>
    <div class="rsl">🤝 콜은 살리고 바통 터치</div><div class="mcbox bt">${row('바통','🤝','더 잘 맞는 기사님께 부탁해요','누르면 이유를 고를 수 있어요 · 콜센터가 재배정','','mc').replace('class="mcrow mco"','class="mcrow mco mcb"')}</div>
    <div id="mcSub" style="display:none"><div class="mcq">어떤 점이 안 맞았나요? · 콜센터만 봐요</div><div class="mcbox">${MC_BATON.map(([i,t,s])=>row(t,i,t,s)).join('')}${row('','✏️','기타 (직접 입력)','','id="mcEtcR"')}</div><input id="mcEtc" class="rsnin" maxlength="40" placeholder="어떤 점인지 한 줄 적어 주세요 (40자)" style="display:none" oninput="$('#mcEtcR').checked=true;mcPick()"></div>
    <div class="btn2 eq" style="margin-top:10px"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn mcok" id="mcOk" onclick="mcOk()">콜 종료 보고</button></div>`);
  const f=document.querySelector('input[name=mc]');if(f)f.checked=true;mcPick()}
function mcPick(){const v=(document.querySelector('input[name=mc]:checked')||{}).value,b=v==='바통';
  document.querySelectorAll('.mco').forEach(l=>{const i=l.querySelector('input');l.classList.toggle('on',!!(i&&i.checked))});
  const s=$('#mcSub'),k=$('#mcOk'),e=$('#mcEtc'),er=$('#mcEtcR');if(s)s.style.display=b?'':'none';if(e){const on=!!(er&&er.checked);if(on&&e.style.display==='none'){e.style.display='';e.focus()}else if(!on)e.style.display='none'}if(k){k.textContent=b?'🤝 바통 넘기기':'콜 종료 보고';k.classList.toggle('bat',b)}}
function mcOk(){const v=(document.querySelector('input[name=mc]:checked')||{}).value;if(!v){toast('사유를 골라 주세요.',true);return}
  if(v!=='바통'){closeSheet();act('CANCEL',v);return}
  const s=document.querySelector('input[name=mcs]:checked');if(!s){toast('어떤 점이 안 맞았는지 골라 주세요.',true);return}
  let r=s.value;if(!r){r=val('mcEtc').trim();if(!r){toast('기타 사유를 한 줄 적어 주세요.',true);$('#mcEtc').focus();return}}
  closeSheet();act('CANCEL','바통 · '+r)}
function fixSheet(){const j=loaded,d=isS(j);
  sheet(`<h3>✏️ ${d?'받은 금액 수정':'받은 금액·부품비 수정'}</h3><label>고객에게 받은 전체 금액 (원)</label><input id="fx_a" class="amount-in" inputmode="numeric" value="${fmtNum(j.amount)}" oninput="fxIn(this)">${d?'':`<label>부품비 (원) <span class="muted">· 없으면 0</span></label><input id="fx_c" class="amount-in" inputmode="numeric" value="${fmtNum(j.partsCost)||'0'}" oninput="fxIn(this)">`}<div class="fcalc" id="fx_p"></div><p class="hint">고치면 콜센터와 소개기사 화면에 바로 반영되고, 콜센터에 문자로 알립니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn green" onclick="fixGo()">수정 저장</button></div>`);fxIn()}
function fxIn(el){if(el){const d=digits(el.value).slice(0,9);el.value=d?Number(d).toLocaleString('ko-KR'):''}const e=$('#fx_p');if(!e)return;
  e.innerHTML=feeCalc(Number(digits(val('fx_a'))),Number(digits(val('fx_c'))||0),isS(loaded))+`<div class="hint center" style="margin:4px 0 0">지금 입금액 ${money(loaded.fee)}</div>`}
function fixGo(){const d=isS(loaded),a=Number(digits(val('fx_a'))),c=d?0:Number(digits(val('fx_c'))||0);if(!(a>0)||c>=a){toast('금액을 확인하세요.',true);return}closeSheet();act('FIX',a,c)}
function optOn(name){document.querySelectorAll('input[name='+name+']').forEach(r=>{const o=r.closest('.opt');if(o)o.classList.toggle('on',r.checked)})}
/* v16.5.8 금액 줄: 이름이 긴 것은 2줄 카드(1줄 이름 · 2줄 금액 오른쪽) · 받은 금액 − 부품비 = 순이익은 계산표 */
const moneyRows=j=>isS(j)||(isB(j)&&!isD(j))?`<div class="mrow mrow2"><span class="k">받은 금액 (매출 · 부품값 포함)</span><span class="v">${money(j.amount)}</span></div>`:j.amount?`<div class="fsteps" style="margin-top:8px"><div class="fr"><span>받은 금액</span><span>${money(j.amount)}</span></div><div class="fr"><span>− 부품비</span><span>${money(j.partsCost)}</span></div><div class="fr ln"><span>= 순이익</span><span>${money(j.profit)}</span></div></div>`:`<div class="mrow"><span class="k">작업금액</span><span class="v">${money(j.amount)}</span></div><div class="mrow"><span class="k">부품비</span><span class="v">− ${money(j.partsCost)}</span></div><div class="mrow"><span class="k">순익</span><span class="v">${money(j.profit)}</span></div>`;
function w3(j){
  const s=j.status,pct=Math.round((j.feeRate||.15)*100);
  if(s==='DISPATCHED')return `<div class="stbox" style="background:#f0fbf4;border:1.5px solid #86d3a4;color:#14532d;margin:0 0 10px"><span class="lvdot"></span><b>출동 중 · ${lvT(j.dispatchedAt)}</b><div class="lvb"><i></i></div>작업을 마치면 금액을 넣고 완료보고 해주세요.</div><div class="card"><div class="ctitle"><span class="ic">📋</span><span>작업 완료보고<div class="csub">${isS(j)?'고객에게 받은 전체 금액을 입력해 주세요.':'고객에게 받은 금액과 부품비를 입력해 주세요.'}</div></span></div><div class="minfo" style="margin:0 0 6px">🔑 ${esc(reqText(j))}</div>${ruleChip(j)}
    <label for="amount">고객에게 받은 전체 금액 (원)${isS(j)?' <span class="muted">· 매출</span>':''}</label><input id="amount" class="amount-in" inputmode="numeric" autocomplete="off" value="${esc(fmtNum(j.draftAmount))}" placeholder="예: 100,000" oninput="onAmount(this)">
    ${isS(j)?salesTip():`<label for="cost">부품비 (키 · 리모컨 등) <span class="muted">· 없으면 0</span></label><input id="cost" class="amount-in" inputmode="numeric" autocomplete="off" value="${esc(j.draftCost===''?'':(fmtNum(j.draftCost)||'0'))}" placeholder="예: 30,000" oninput="onAmount(this)">`}
    <div class="hint" id="draftStatus">${j.draftAmount?'✓ 임시 저장된 금액을 불러왔습니다.':'입력한 금액은 자동으로 임시 저장됩니다.'}</div>
    <div class="fcalc" id="feePreview"></div>
    <div class="btn2"><button class="btn ghost" onclick="noGo('WORK')">✕ 중도 취소<small>(작업 취소)</small></button><button class="btn green" onclick="complete()">➤ 완료보고 전송</button></div></div>`;
  if(s==='CANCELLED')return `<div class="card"><div class="notice err">⛔ 취소 보고를 했습니다.</div></div>`;
  if(isD(j))return directDone(j);
  if(s==='COMPLETED'){
    let h=`<div class="card"><div class="ctitle"><span class="ic">✅</span><span>완료 처리되었습니다 · ${esc(when(j.completedAt))}<div class="csub">수고하셨습니다.<br>아래 금액을 콜센터에 입금해 주세요.</div></span></div>${reqToggle(j)}${moneyRows(j)}
      <div class="payamt p2" style="margin-top:10px"><div class="k">🪙 콜센터 입금액 (${isS(j)?'받은 금액의 10%':'순이익의 '+pct+'%'})</div><div class="v">${money(j.fee)}</div></div>`;
    if(!j.depositNoticeAt)h+=`<div class="paystep"><div><b>①</b> 아래 계좌·금액을 복사하세요</div><div><b>②</b> 은행 앱에서 <b>${money(j.fee)}</b>을 보내세요</div><div><b>③</b> 보낸 뒤에 <b>「이체 완료했어요」</b>를 눌러 주세요</div></div>`;   /* v15.1 입금 순서 안내 */
    if(j.centerAccount)h+=`<div class="acct"><div class="k">🏦 콜센터 계좌</div><div class="bank">${esc(j.centerBank)}${j.centerHolder?' · 예금주 '+esc(j.centerHolder):''}</div><div class="num">${esc(j.centerAccount)}</div><button class="btn light full" onclick="copyText(loaded.centerBank+' '+loaded.centerAccount+' '+money(loaded.fee),'계좌·금액을 복사했습니다. 은행 앱에 붙여넣으세요.')">📋 계좌·금액 복사</button></div>`;
    h+=`<div class="center" style="margin-top:8px"><button class="btn ghost minibtn" onclick="fixSheet()">✏️ ${isS(j)?'받은 금액 수정':'받은 금액·부품비 수정'}</button></div>`;
    h+=j.depositNoticeAt?`<div class="notice ok">✓ 이체 완료를 콜센터에 알렸습니다 · ${esc(when(j.depositNoticeAt))}<br><span style="font-weight:500">콜센터가 입금을 확인하면 이 콜은 끝나요.</span></div>`
      :`<button class="btn green full big pnsh" style="margin-top:12px" onclick="act('PAIDNOTICE')">✓ 이체 완료했어요 · 콜센터에 알리기</button><div class="hint center" style="margin-top:6px">은행 앱에서 보낸 뒤에 눌러 주세요</div>`;
    return h+'</div>';
  }
  return `<div class="card"><div class="ctitle"><span class="ic">🎉</span><span>콜센터 입금 확인 완료<div class="csub">수고하셨습니다.</div></span></div>${kv('🚗','차종·연식',carText(j))}${moneyRows(j)}<div class="mrow mrow2"><span class="k">입금한 금액 (${isS(j)?'받은 금액의 10%':'순이익의 '+pct+'%'})</span><span class="v o">${money(j.fee)}</span></div><p class="hint">금액이 잘못되었으면 콜센터에 알려 주세요.<br>입금 확인 뒤에는 콜센터에서 고칩니다.</p></div>`;
}
function amounts(){return {amt:Number(digits(val('amount'))),cost:Number(digits(val('cost'))||0),costRaw:digits(val('cost'))}}
function onAmount(el){const d=digits(el.value).slice(0,9);el.value=d?Number(d).toLocaleString('ko-KR'):'';feePreview();
  const seq=++draftSeq;clearTimeout(draftTimer);$('#draftStatus').textContent='입력 중 · 잠시 후 자동 저장';
  draftTimer=setTimeout(async()=>{try{await call('saveDraft',token,digits(val('amount')),digits(val('cost')));if(seq===draftSeq&&$('#draftStatus'))$('#draftStatus').textContent='✓ 임시 저장됨 · 화면을 닫아도 유지됩니다'}catch(e){}},900)}
function feePreview(){const el=$('#feePreview');if(!el)return;const {amt,cost}=amounts();el.innerHTML=noIc(feeCalc(amt,cost,isS(loaded)))}
/* v16.5.5 완료보고 입금 안내: 단계별 계산 (받은 금액의 10% · 순이익의 15%) */
const salesTip=()=>`<div class="stip"><b class="s1">💡 매출이란?</b><div class="s2">고객에게 받은 돈 <b>전부</b>예요. <b>부품값도 포함</b>해요.</div><div class="stx">예) 공임 70,000 + 부품값 30,000 = <b>매출 100,000원</b></div></div>`;   /* v16.5.8 3줄 고정 */
function feeCalc(a,c,s10){
  const r=(x,y,cls)=>`<div class="fr ${cls||''}"><span>${x}</span><span>${y}</span></div>`;
  if(!(a>0))return `<div class="fwait">금액을 넣으면 콜센터에 입금할 금액이 바로 계산돼요.</div>`;
  if(s10){const f=Math.round(a*.1);return `<div class="fsteps">${r('받은 금액 (매출)',money(a))+r('× 10%','<b>'+money(f)+'</b>','hl')}</div><div class="fpay"><div class="k">🪙 콜센터에 입금할 금액</div><div class="v">${money(f)}</div></div>`}
  if(c>=a)return `<div class="ferr">부품비가 받은 금액보다 크거나 같아요. 다시 확인해 주세요.</div>`;
  const p=a-c,f=Math.round(p*.15);
  return `<div class="fsteps">${r('받은 금액',money(a))+r('− 부품비',money(c))+r('= 순이익',money(p),'ln')+r('× 15%','<b>'+money(f)+'</b>','hl')}</div><div class="fpay"><div class="k">🪙 콜센터에 입금할 금액</div><div class="v">${money(f)}</div></div>`}
const feeMsg=(a,c,s10)=>s10?'받은 금액(매출) '+money(a)+'\n× 10% = 콜센터 입금액 '+money(Math.round(a*.1)):'받은 금액 '+money(a)+'\n부품비 '+money(c)+'\n순이익 '+money(a-c)+'\n× 15% = 콜센터 입금액 '+money(Math.round((a-c)*.15));
async function act(a,reason,cost){
  const msg={REJECT:'이 콜을 패스할까요?\n콜센터가 다른 기사에게 넘깁니다.',DISPATCH:'고객과 통화를 마쳤고, 지금 현장으로 출동할까요?',PHONECHECK:'고객 번호가 틀렸나요?\n소개기사와 콜센터에 번호 확인을 요청합니다.',PAIDNOTICE:(loaded&&loaded.fee?money(loaded.fee)+'을 ':'')+'콜센터 계좌로 이미 보내셨나요?\n아직이면 「취소」를 누르고 먼저 보내 주세요.'}[a];
  if(msg&&!confirm(msg))return;
  let r=null;if(!await busy(async()=>{r=await call('act',token,a,reason||0,cost||0)}))return;
  if(['DISPATCH','RESERVE','HOLD','NOANS','CANCEL','EXTEND','RESUME'].includes(a))callClear();
  refreshTabs(true);
  if(a==='REJECT'){stopPoll();root.innerHTML=`<div class="card center"><div style="font-size:44px">👌</div><h2>패스했습니다</h2><p class="muted">콜센터가 다른 기사에게 넘깁니다.</p></div>`+backBtn();return}
  if(r&&r.status==='DROPPED'&&/^바통 · /.test(r.cancelReason||'')){stopPoll();clearInterval(waitTimer);root.innerHTML=`<div class="card center"><div style="font-size:44px">🤝</div><h2>바통을 넘겼어요</h2><p class="muted">콜센터가 더 잘 맞는 기사님께 연결합니다.<br>고객에게 더 연락하지 않으셔도 됩니다.<br>수고하셨습니다.</p></div>`+backBtn();return}   /* v16.4.6 */
  if(r&&r.status==='DROPPED'){stopPoll();clearInterval(waitTimer);root.innerHTML=`<div class="stbox" style="background:#f8fafc;border:1.5px dashed #94a3b8;color:#334155;margin:0 0 10px">🔄 <b>이 콜은 다른 기사에게 넘어갔어요</b><br>사유: ${esc(r.cancelReason||'')} · 내 작업 내역에는 남지 않습니다.</div><div class="card center"><div style="font-size:40px">👍</div><h2>알려 주셔서 감사합니다</h2><p class="muted">다음 출동요청이 오면 문자로 알려 드려요.</p></div>`+backBtn();return}
  loaded=r;sel=null;draw(r);
  if(r.stamp){pollStamp=r.stamp;pollFull=Date.now()}if(['ACCEPTED','DISPATCHED','COMPLETED'].includes(r.status))startPoll();else stopPoll();
  toast({ACCEPT:'수락했습니다. 고객에게 전화해 주세요.',DISPATCH:'출동! 작업을 마치면 완료보고를 해 주세요.',CANCEL:'콜을 종료했습니다.',PHONECHECK:'번호 확인을 요청했습니다.',FIX:'금액을 고쳤습니다. 콜센터에 알렸습니다.',PAIDNOTICE:'콜센터에 이체 완료를 알렸습니다.',RESERVE:'출동 예약을 했습니다. 출동할 때 「지금 출동」을 누르세요.',HOLD:'결정 보류 · 30분 안에 고객이 결정하지 않으면 자동 종료됩니다.',NOANS:'연결 안 됨 · 30분 안에 다시 전화해 보세요.',EXTEND:'시간을 연장했습니다.',RESUME:'고객 통화 결과를 골라 주세요.',REOPEN:'다시 완료보고를 했습니다.'}[a]||'처리했습니다.');
}
async function complete(){
  const {amt,cost,costRaw}=amounts();
  if(!(amt>0)){toast('고객에게 받은 금액을 입력해 주세요.',true);return}
  const dd=isS(loaded);
  if(!dd){if(costRaw===''){toast('부품비를 입력해 주세요. 없으면 0을 입력하세요.',true);return}
    if(cost>=amt){toast('부품비가 받은 금액보다 크거나 같습니다.',true);return}}
  if(!confirm(feeMsg(amt,cost,dd)+'\n\n완료보고를 전송할까요?'))return;
  clearTimeout(draftTimer);draftSeq++;
  let r=null;if(!await busy(async()=>{r=await call('act',token,'COMPLETE',amt,dd?0:cost)}))return;
  loaded=r;sel=null;draw(r);refreshTabs(true);toast('완료보고를 전송했습니다.');
}

/* 공통: 아래에서 올라오는 선택 창 */
function sheet(html){if(PB.intent&&!PB.intent.sheet)PB.sheetAnchor=PB.intent.b;else if(!PB.intent&&!$('#sheetbg'))PB.sheetAnchor=null;closeSheet();const b=document.createElement('div');b.id='sheetbg';b.className='sheetbg';b.onclick=e=>{if(e.target===b)closeSheet()};b.innerHTML=`<div class="sheet">${html}</div>`;document.body.appendChild(b);navSoon()}
function closeSheet(){if(typeof regMapDispose==='function')regMapDispose();const b=$('#sheetbg');if(!b)return;const a=document.activeElement;if(a&&b.contains(a)&&a.blur)a.blur();b.remove();navSoon()}
/* ═════ v16.6.3 휴대폰 「뒤로 가기」(갤럭시 하단 ◁ · 옆으로 밀기) = 한 단계 전 화면 ═════
   · 뒤로 갈 곳이 있을 때만 기록을 하나 넣어 둠 → 뒤로 가기를 누르면 앱이 닫히지 않고 그 기록이 빠지면서 이전 화면으로
   · 열린 창(시트) → 닫기 / 기사 화면: 콜 · 프로필 · 목록 → 홈 / 관리자: 바로 전에 보던 메뉴
   · 맨 처음 화면(기사 홈 · 관리자 첫 화면)에서는 기록이 없으니 원래처럼 앱이 닫힘 */
let navG=false,navIgn=0,navT=0;
function navCanBack(){if(document.getElementById('sheetbg'))return true;
  if(mode==='admin')return typeof admCanBack==='function'&&!!session&&admCanBack();
  if(['portal','job','ref'].includes(mode))return !!portalToken&&!(mode==='portal'&&!portalList);
  return false}
function navSync(){try{const w=navCanBack();if(w&&!navG){history.pushState({k114:1},'');navG=true}else if(!w&&navG){navG=false;navIgn++;history.back()}}catch(e){}}
function navSoon(){clearTimeout(navT);navT=setTimeout(navSync,150)}
window.addEventListener('popstate',()=>{if(navIgn>0){navIgn--;return}navG=false;
  if(document.getElementById('sheetbg'))closeSheet();
  else if(mode==='admin'){if(typeof admBack==='function')admBack()}
  else if(portalToken&&['portal','job','ref'].includes(mode))openPortal('home');
  navSoon()});   /* v16.3.6 입력 중이던 칸의 키보드를 먼저 내리고 창을 닫음 (키보드가 떠 있는 채로 칸을 지우면 휴대폰에서 화면이 위아래로 안 움직이던 문제) */
/* v16.3.6 키보드를 내린 뒤 잠깐 기다렸다가 할 일 (휴대폰이 화면 크기를 원래대로 돌릴 시간) · 보던 위치 그대로 */
function afterKb(fn){const a=document.activeElement;if(a&&a.blur)a.blur();const y=window.scrollY;setTimeout(()=>{fn();window.scrollTo(0,y)},150)}
/* 예전 방식(v16.5.4까지)으로 끝난 형제 콜: 완료보고로 종료된 콜 · 보기만 */
function directDone(j){
  let h=`<div class="card"><div class="ctitle"><span class="ic">✅</span><span>완료 · 종료되었습니다 · ${esc(when(j.completedAt))}<div class="csub">${j.reopenedAt?'취소했던 콜을 다시 완료보고했습니다. ':''}수고하셨습니다.</div></span></div>${reqToggle(j)}
    <div class="mrow"><span class="k">작업금액</span><span class="v">${money(j.amount)}</span></div>
    <div class="mrow"><span class="k">정산 (받은 금액의 10%)</span><span class="v">${money(j.refFee)}</span></div><div class="notice ok">✓ 정산이 끝난 콜이에요.</div>`;   /* v16.5.5 예전 방식으로 끝난 콜 · 계좌는 보여 주지 않음 */
  return h+`<div class="mrow" style="margin-top:6px"><span class="k">내 수익</span><span class="v">${money(wNet(j))}</span></div></div>`;
}
function phoneSheet(cur,fn){phoneSheet.fn=fn;
  sheet(`<h3>📞 고객 번호 수정</h3><input id="ps_in" type="tel" inputmode="numeric" value="${esc(fmtPhone(cur))}" style="font-size:22px;font-weight:800"><p class="hint">고치면 출동기사 화면에 바로 바뀌고 문자로도 알려 줍니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" onclick="const p=digits(val('ps_in'));if(!/^0\\d{8,10}$/.test(p)){toast('번호를 확인하세요.',true);return}closeSheet();phoneSheet.fn(p)">저장</button></div>`);
  setTimeout(()=>{const e=$('#ps_in');if(e){e.focus();e.select()}},50)}

/* 소개기사: 처음부터 끝까지 진행 기록 (관리자 진행 화면도 같은 모양) */
function rStage(j){return wStage(j)}
function refTimeline(j,cxFn){
  const s=j.status,cx=s==='CANCELLED';
  const L=[['📝','접수','콜센터 접수',j.createdAt],
    ['📨','배정',s==='UNASSIGNED'?(j.reassignedAt||j.offerAt?'콜센터가 다른 출동기사를 고르는 중':'콜센터가 출동기사를 고르는 중'):s==='OFFERED'?(j.urging?'출동기사에게 수락 요청 | 📞 콜센터가 수락 독촉 중':'출동기사에게 수락 요청 | ⏳ 수락 기다리는 중'):'출동기사에게 수락 요청',s!=='UNASSIGNED'?(j.offerAt||j.acceptedAt||''):''],
    ['📞','상담',s!=='ACCEPTED'?(j.acceptedAt?'출동기사가 수락 · 고객과 통화':'수락 대기'):isNoAns(j)?'출동기사가 수락 | 📵 고객 연락 중':isHold(j)?'출동기사가 수락 | ⏸️ 고객 답변 기다리는 중':j.reservedAt?'출동기사가 수락 | 📅 방문 예약 · '+(j.visitDate?visitTxt(j):'날짜 미정'):'출동기사가 수락 | 📞 고객과 통화 중',j.acceptedAt],
    ['🚗','출동',s==='DISPATCHED'?'현장으로 이동 | 🚗 지금 출동 중':'현장으로 이동',j.dispatchedAt],
    ['✅','완료','완료보고 접수',j.completedAt],
    ['🏦','입금확인','콜센터 입금 확인',j.depositedAt],
    ['💰','소개비','월말 합산 지급',j.paidAt]];
  const dr=isD(j);
  /* 완료보고 뒤에는 소개비 금액을 보여 줌 (소개기사 화면 = 받을 소개비 · 관리자 화면 = refFee) */
  const fin=['COMPLETED','DEPOSITED','PAID'].includes(s),rf=j.role==='ref'?Number(j.fee)||0:Number(j.refFee)||0,mo=j.completedAt?Number(ymOf(j.completedAt).slice(5))+'월':'',B=(v,col)=>`<b style="color:${col}">${money(v)}</b>`;
  const me0=isSelfC(j);
  if(fin&&!dr)L[6]=me0?['💰','소개비','',j.completedAt,1,B(rf,'#534AB7')+' 본인 소개비 · 이체 없음']:['💰','소개비','',j.paidAt,j.paidAt?1:0,j.paidAt?B(rf,'#15803d')+' 지급 완료':B(rf,'#b45309')+' 지급 예정 · '+mo+' 월말 합산'];
  if(dr){L.splice(5,2,fin?['💰','소개비','',s==='PAID'?(j.completedAt||j.paidAt):'',0,B(rf,'#7e22ce')+' · 출동기사가 직접 입금']:['💰','소개비','출동기사가 직접 입금','']);}
  if(j.reopenedAt){L[4]=['✅','완료','🔁 취소 후 다시 완료보고',j.completedAt||j.reopenedAt]}
  /* v15.0 지금 진행 중인 단계 안에서만 시간이 흐름 (깜빡이는 점 + 초) (수락 대기 · 고객 통화/답변 대기/연락 중 · 출동 중) · 방문 예약과 완료 뒤 단계는 흐르지 않음 */
  const lvRow=(a,lab,t,msg,pre)=>`${esc(a)}.<br><span class="d2"><span class="lvdot"></span><b>${lab} · ${pre||''}${lvT(t)}</b></span>${msg?'<br>'+msg:''}`;
  if(s==='OFFERED'&&j.offerAt)L[1]=['📨','배정','',j.offerAt,0,lvRow('출동기사에게 수락 요청',j.urging?'콜센터가 수락 독촉 중':'수락 기다리는 중',j.offerAt)];
  if(s==='ACCEPTED'&&!j.reservedAt&&j.acceptedAt){const hd=isHold(j),na=isNoAns(j);L[2]=['📞','상담','',j.acceptedAt,0,lvRow('출동기사가 수락',na?'고객 연락 중':hd?'고객 답변 기다리는 중':'고객과 통화 중',hd&&j.holdAt?j.holdAt:j.acceptedAt)]}
  if(s==='DISPATCHED'&&j.dispatchedAt)L[3]=['🚗','출동','',j.dispatchedAt,0,lvRow('현장으로 이동','지금 출동 중',j.dispatchedAt,`<span class="lvmsg" data-t="${esc(j.dispatchedAt)}">${lvMsg(j.dispatchedAt)}</span>`,kmTxt(j.distKm))];
  if(j.reassignedAt)L.splice(1,0,['🔁','재배정',(Number(j.reassignN)>1?j.reassignN+'번째 ':'')+'다시 배정 · 이전 기사 수락 안 함',j.reassignedAt,1]);
  let rows=L;
  if(cx){const done=L.filter(x=>x[3]);rows=done.concat([['⛔','취소 보고',cxRow(j),j.cancelledAt||j.updatedAt]])}
  // 지금 진행 중인 단계 = 콜 상태 기준 (수락 → 상담 · 출동 → 출동 · 완료보고 → 입금확인 · 입금확인 → 소개비)
  let cur=dr&&s==='PAID'?9:{UNASSIGNED:1,OFFERED:1,ACCEPTED:2,DISPATCHED:3,COMPLETED:5,DEPOSITED:6,PAID:7}[s];if(j.reassignedAt&&!cx)cur++;
  const canCx=cxFn&&['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(s);
  const mine=me0&&!dr?'':j.role==='ref'&&fin&&rf>0?(dr?`<div class="feecard bro"><div class="r"><span>💰 내 소개비</span><b>${money(rf)}</b></div><small>작업금액 ${money(j.amount)}의 10% · 출동기사가 내 계좌로 직접 입금</small></div>`
    :j.paidAt?`<div class="feecard ok"><div class="r"><span>💰 내 소개비</span><b>${money(rf)}</b></div><small>✓ ${mo} 월말 소개비 지급 완료 · ${esc(when(j.paidAt))}</small></div>`
    :`<div class="feecard"><div class="r"><span>💰 내 소개비</span><b>${money(rf)}</b></div><small>${mo} 월말에 합산해서 지급 예정${j.profit?(isS(j)?' · 받은 금액 ':' · 순익 ')+money(j.profit)+'의 10%':''}</small></div>`):'';
  return `<div class="card"><div class="ctitle"><span class="ic">📜</span>진행 기록</div>`+rows.map(([ic,t,d,tm,done,hd],k)=>{
    const isCx=cx&&k===rows.length-1;
    const st=isCx?'cx':cx||done?'ok':k<cur?'ok':k===cur?'now':'wait';
    const right=isCx?(tm?esc(when(tm)):''):st==='ok'?(tm?esc(when(tm)):'✓'):t==='소개비'?(fin&&!dr&&rf&&!me0?`<span style="color:#b45309">${money(rf)}<br>지급 예정</span>`:'지급 예정'):st==='now'?'진행 중':'대기';
    return `<div class="tli ${st}"><div class="ic">${isCx?'✕':st==='ok'?'✓':st==='now'?ic:'·'}</div><div><div class="b">${t}</div><div class="d">${hd||esc(d).split(' | ').map((x,i)=>i?`<span class="d2">${x}</span>`:x+(String(d).includes(' | ')?'.':'')).join('<br>')}</div></div><div class="t">${right}${canCx&&st==='now'?`<button class="tlx" onclick="${cxFn}">취소하기</button>`:''}</div></div>`}).join('')+mine+`</div>`;
}
/* v13.4 소개기사 진행 기록 취소 줄 (2줄): ① 누가 · 어떻게 ② 사유 (+ 소개비 없음) */
function cxRow(j){const st=j.cancelStage,why=String(j.cancelReason||'').replace(' (자동 종료)',''),R=why?'⛔ 사유: '+why:'';
  if(st==='DUP')return '같은 고객 중복 접수로 종료 | 다른 기사와 진행 · 소개비 없음';
  const a=st==='WORK'?'출동기사가 출동 후 작업을 못 해 취소':st==='CALL'?'출동기사가 고객 통화 후 취소':st==='AUTO'?'시간이 지나 자동 종료':st==='ADMIN'?'콜센터가 취소':st==='REF'?'소개기사님이 취소 · 출동기사와 콜센터에 알림':'콜이 취소됨';
  const b=[R,st==='WORK'?'소개비 없음':''].filter(Boolean).join(' · ');return b?a+' | '+b:a}
function drawRef(j){   /* v16.7.3 아이콘 없이 · 지금 단계 → 요청(작은 수정) → 「010-… 고객」 한 줄(작은 수정) → 진행 기록 점(작은 취소하기) */
  const s=j.status,cx=s==='CANCELLED',fin=FIN.includes(s),pct=Math.round((j.feeRate||.10)*100),live=!['PAID','CANCELLED'].includes(s);
  sel=null;
  const ed=['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(s)?"reqEdit('ref')":'';
  let h=rNow3(j)+req3(j,ed);
  if(j.phoneCheckAt&&live)h+=`<div class="alertr">출동기사가 고객 번호가 틀린 것 같다고 합니다.<br><span style="font-weight:600">고객에게 다시 확인한 뒤 번호를 고쳐 주세요.</span><button class="btn full" style="margin-top:10px;background:#d93b3b;color:#fff" onclick="refPhone()">고객 번호 수정하기</button></div>`;
  if(!fin)h+=ph3(j.customerPhone,j.phoneFixedAt?`<span class="ph3t">${esc(hm(j.phoneFixedAt))} 수정됨</span>`:'',live?`<button type="button" class="sb b" onclick="refPhone()">수정</button>`:'');
  if(fin&&isD(j))h+=`<div class="v3c fin3"><b class="v3t">완료 · ${esc(when(j.completedAt))}</b><span class="rq3n">${esc(carText(j)||'')}${j.reopenedAt?' · 취소 후 다시 완료':''}</span><div class="mrow"><span class="k">작업금액</span><span class="v">${money(j.amount)}</span></div><div class="mrow fee"><span class="k">소개비 (작업금액 10%)</span><span class="v">${money(j.fee)}</span></div><div class="v3ok">소개비 ${money(j.fee)} · 출동기사가 직접 입금</div></div>`;
  else if(fin&&!isSelfC(j))h+=`<div class="v3c fin3"><b class="v3t">작업 완료보고 접수 · ${esc(when(j.completedAt))}</b>${moneyRows(j)}<div class="mrow fee"><span class="k">소개비 (${isS(j)?'받은 금액의 10%':'순익 '+pct+'%'})</span><span class="v">${money(j.fee)}</span></div>${j.paidAt?`<div class="v3ok">${Number(ymOf(j.completedAt).slice(5))}월 월말 소개비 지급 완료 · ${esc(when(j.paidAt))}</div>`:j.payAccount?`<p class="hint">지급 계좌: ${esc(j.payBank)} ${esc(j.payAccount)} · 월말 합산 지급</p>`:'<div class="notice warn">소개비 받을 계좌가 등록되지 않았습니다. 콜센터에 알려 주세요.</div>'}</div>`;
  else if(fin)h+=`<div class="v3c fin3"><b class="v3t">작업 완료보고 접수 · ${esc(when(j.completedAt))}</b>${moneyRows(j)}<div class="v3ok">본인 소개 콜 · 소개비 ${money(j.fee)} 이체 없음</div></div>`;
  h+=rTl3(j);
  root.innerHTML='<div class="v3">'+h+'</div>'+`<div class="livebar" id="live"${live?' data-lv="1"':''}>${live?'출동기사가 버튼을 누르면 이 화면이 자동으로 바뀝니다':s==='CANCELLED'?'다시 완료보고가 접수되면 이 화면이 자동으로 바뀝니다':''}</div>`+refreshBtn()+backBtn();lvCk();
}
/* 진행 기록 [취소]: 사유 고르기 → 「정말로 취소하시겠습니까?」 → 예 */
function cxAsk(who,id){
  const G=[['🙋 고객 사유','고객',CX_CUST]];if(who==='adm')G.push(['🗂 접수 사유','접수',['배정할 기사 없음','중복 접수','잘못 접수']]);
  rsnSheet({title:'⛔ 콜 취소 · 사유를 골라 주세요',hint:`취소하면 출동기사${who==='ref'?'와 콜센터':''}에게 사유와 함께 문자가 갑니다.`,groups:G,def:'고객 · 가격 문의만',big:true,etc:who==='adm'?'기타':'고객',ok:'다음',cb:r=>cxNext(who,id,r)})}
function cxNext(who,id,r){
  sheet(`<h3>정말로 취소하시겠습니까?</h3><p style="font-size:16px;margin:6px 0 12px">사유: <b>${esc(r)}</b></p><p class="hint" style="margin-top:0">취소한 콜은 되돌릴 수 없습니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">아니오</button><button class="btn" style="background:#d93b3b;color:#fff" id="cxYes">예, 취소합니다</button></div>`);
  $('#cxYes').onclick=async()=>{closeSheet();if(who==='adm'){adminDo('adminCancel',[id,r],'콜을 취소했습니다 · 출동기사에게 알렸습니다.');return}
    let x=null;if(await busy(async()=>{x=await call('refCancel',token,r)})){loaded=x;draw(x);toast('콜을 취소했습니다. 출동기사와 콜센터에 알렸습니다.')}}}
/* 출동요청 내용 수정 (소개기사 · 관리자) */
const JOBS=['스마트키 전체 분실','스마트키 추가 제작','스마트키 제작','리모컨키 분실','리모컨키 추가','폴딩키 분실','폴딩키 추가','일반키 분실','일반키 추가','차문 잠김','기타'];   /* v16.4.2 키 종류별 */
function reqEdit(who,id){const j=who==='ref'?loaded:findCall(id);if(!j)return;
  sheet(`<h3>✏️ 출동요청 내용 수정</h3><p class="hint" style="margin-top:0">고친 내용은 출동기사 화면에 바로 반영됩니다.</p>
    <label>지역</label><input id="q_loc" value="${esc(j.location||'')}"><div class="grid2"><div><label>차종</label><input id="q_car" value="${esc(j.vehicle||'')}"></div><div><label>연식</label><input id="q_year" inputmode="numeric" value="${esc(j.year||'')}" placeholder="예: 2019"></div></div>
    <label>요청</label><select id="q_job">${JOBS.map(o=>`<option ${o===j.jobType?'selected':''}>${o}</option>`).join('')}</select>
    <label>기타</label><textarea id="q_notes" rows="2" maxlength="300">${esc(j.notes||'')}</textarea>
    <div class="btn2 eq" style="margin-top:10px"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" id="q_go">저장</button></div>`);
  $('#q_go').onclick=async()=>{const o={location:val('q_loc').trim(),vehicle:val('q_car').trim(),year:val('q_year').trim(),jobType:val('q_job'),notes:val('q_notes').trim()};if(!o.location){toast('지역을 넣어 주세요.',true);return}
    closeSheet();if(who==='adm'){adminDo('adminEditReq',[id,o],'출동요청 내용을 고쳤습니다.');return}
    let x=null;if(await busy(async()=>{x=await call('refEditReq',token,o)})){loaded=x;draw(x);toast('출동요청 내용을 고쳤습니다.')}}}
function refPhone(){phoneSheet(loaded.customerPhone,async p=>{let r=null;if(await busy(async()=>{r=await call('refFixPhone',token,p)})){loaded=r;draw(r);toast('고객 번호를 고쳤습니다. 출동기사에게 바로 알렸습니다.')}})}

/* ───── 기사 전용 링크 (내 콜 · 소개 명세 · 내 프로필) ───── */
let refYm='',refFilter='all',wYm='',wFilter='all',areaList=null;
async function openPortal(what){
  stopPoll();clearInterval(cdTimer);closeSheet();
  if(!portalToken){toast('기사 전용 링크가 없습니다.',true);return}
  mode='portal';token=portalToken;loaded=null;sel=null;portalList=['reg','acc','month','wmonth'].includes(what)?what:'';header();
  await busy(async()=>{portalData=await call('portal',token);pushCtx(portalData.pushCfg);k114Home();myName=portalData.name||myName;tabStamp=portalData.stamp||'';tabFull=Date.now();tabList=tabItems(portalData);tabSeen=null;
    let first=!what&&tabList.findIndex(c=>c.kind==='job'&&c.status==='OFFERED');
    if(first===-1)first=tabList.findIndex(c=>['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(c.status));   /* v11.9 진행 중인 콜이 있으면 그 진행 화면부터 · 없으면 홈 */
    if(first!==false&&first>=0){startTabs();openTab(first);return}
    header();if(what==='profile')drawProfile();else if(['month','reg'].includes(what))openMonth('ref');else if(['wmonth','acc'].includes(what))openMonth('work');else drawPortal();renderTabs();startTabs()});window.scrollTo(0,0);
}
/* v16.7.4 기사 홈: 아이콘 없이 · 최근 콜 · 이번 달 · 메뉴 목록 (1안) */
function hRow3(c,k,open,tm){const st=hState(c,k),cx=st.cls==='cx',badge=String(st.chip).replace(/^[^가-힣]+/,'');
  const sc=cx?'cs-x':st.cls==='alert'?'cs-r':st.cls==='ok'?'cs-g':'cs-b';
  const why=cx?noIc(String(st.ft&&st.ft[0]||'취소됨')).replace(/^사유:\s*/,''):noIc((st.ft?st.ft.filter(Boolean).join(' · '):st.warn?esc(st.warn):st.next||''));
  const re=st.top==='reopen'?`<div class="hr3r">${c.custPhone?`<a class="hr3p" href="tel:${esc(digits(c.custPhone))}" target="_top" onclick="event.stopPropagation()">고객 ${esc(fmtPhone(c.custPhone))}</a>`:''}<span class="sp"></span><button type="button" class="sb">다시 완료보고</button></div>`:'';
  return `<div class="v3c hr3" role="button" tabindex="0" onclick="${open}"><div class="hr3h"><b>${esc(locCar(c))}</b><span class="${sc}">${esc(badge)}</span></div><span class="hr3m">${k==='job'?'출동':'소개'}${tm?' · '+esc(String(tm)):''}</span>${why?`<span class="hr3w">${why}</span>`:''}${re}</div>`}
function hMenu3(rows){return `<div class="v3c hm3">${rows.filter(Boolean).join('')}</div>`}
const hItem3=(t,sub,on,dot)=>`<button type="button" class="hm3i" onclick="${on}"><span class="m"><b>${t}${dot?'<i class="hm3d" aria-label="안 읽은 공지 있음"></i>':''}</b>${sub?`<small>${sub}</small>`:''}</span><span class="ar">›</span></button>`;
function hMonth3(t,on,x,a,c){x=x||{};return `<button type="button" class="hmo3" onclick="${on}"><span class="hmo3h"><b>${t}</b><span class="ar">›</span></span><span class="hmo3g"><span><small>${a}</small><b>${x.n||0}건</b></span><span><small>성사율</small><b>${x.rate||0}%</b></span><span><small>${c}</small><b class="mo">${money(x.amt||0)}</b></span></span></button>`}
/* v16.7.4 홈 맨 위 「오늘 배정」 한 줄 띠 (2초마다 다음 배정) · 「보기」 = 오늘 배정 세부 · 「나도 콜 소개하기」 = 콜센터 통화 화면
   서버는 홈 데이터(portal)에 같이 실어 보냄 · 넘김과 경과 시간은 휴대폰 안에서만 (화면을 안 볼 때는 멈춤) */
const FD={i:0,k:0,t:null};
const fdL=()=>((portalData&&portalData.feed&&portalData.feed.list)||[]);
const fdN=()=>Number(portalData&&portalData.feed&&portalData.feed.n)||0;
const fdRt=x=>esc(x.f&&x.f!==x.t?x.f+' → '+x.t:(x.t||x.f||'-'));
function agoS(t){const s=Math.max(0,Math.floor((Date.now()-(Date.parse(t)||Date.now()))/1000));const ss=String(s%60).padStart(2,'0');if(s<60)return s+'초 전';const m=Math.floor(s/60);if(m<60)return m+'분 '+ss+'초 전';const h=Math.floor(m/60);return h+'시간 '+(m%60)+'분 '+ss+'초 전'}   /* 언제나 초까지 */
function tsHtml(){const L=fdL(),n=Math.min(5,L.length);if(!n)return `<div class="ts3" role="button" onclick="openFeed()"><span class="tsd"></span><span class="tsx">오늘 배정 <b class="tsn">${fdN()}건</b></span><span class="tsgo">보기 ›</span></div>`;const i=FD.i%n,x=L[i];
  return `<div class="ts3" role="button" onclick="openFeed()"><span class="tsd"></span><span class="tsx">오늘 배정 <b class="tsn">${fdN()}건</b> · <b>${fdRt(x)}</b> <span class="tstm" data-at="${esc(x.at)}">${agoS(x.at)}</span></span>${n>1?`<span class="tspg">${Array.from({length:n},(_,j)=>`<i class="${j===i?'on':''}"></i>`).join('')}</span>`:''}<span class="tsgo">보기 ›</span></div>`}
function feedTick(){if(document.hidden)return;const b=document.getElementById('tsBox');if(!b&&!document.getElementById('fdList'))return;
  FD.k++;if(FD.k%2===0){if(b){FD.i++;b.innerHTML=tsHtml()}fdStep()}
  document.querySelectorAll('[data-at]').forEach(e=>{e.textContent=agoS(e.getAttribute('data-at'))})}
function feedStart(){if(!FD.t)FD.t=setInterval(feedTick,1000)}
const NETSVG='<svg viewBox="0 0 120 110" width="96" height="88" aria-hidden="true"><g stroke="#3b82f6" stroke-opacity=".55" stroke-width="1.6" fill="none"><path d="M14 18 L100 10 L112 58 L92 98 L14 90 Z"/><path d="M14 18 L60 55 L100 10 M112 58 L60 55 L92 98 M14 90 L60 55"/></g><g fill="#60a5fa"><circle cx="14" cy="18" r="6"/><circle cx="100" cy="10" r="6"/><circle cx="112" cy="58" r="6"/><circle cx="92" cy="98" r="6"/><circle cx="14" cy="90" r="6"/></g><circle cx="60" cy="55" r="17" fill="#2563eb"/><circle cx="60" cy="55" r="7" fill="#dbeafe"/></svg>';
function openFeed(){const L=fdL(),n=fdN();
  sheet(`${memN>0?`<div class="nhero"><div><span class="nh1">전국에서 함께하는 협력기사</span><div class="nh2"><b>${memN}</b>명</div><span class="nh3">지역을 넘어, 함께 만드는 수익</span></div>${NETSVG}</div>`:''}
  <div class="tdh"><b id="fdN">오늘 배정 ${n}건</b><span class="tlv"><i></i>LIVE</span></div><p class="hint" style="margin:0">협력기사 네트워크로 연결된 오늘 콜 · 시·구까지만 보여요</p>
  <div class="tdl" id="fdList">${L.length?`<div id="fdIn">${fdRows(L)}</div>`:'<p class="muted center" style="margin:14px 0">오늘은 아직 배정된 콜이 없어요</p>'}</div>
  <div class="tdn">${L.length>FD_ROWS?'2초마다 한 줄씩 올라가요 · 누르고 있으면 멈춤':'시간은 초 단위로 계속 올라가요'}</div>
  ${portalData&&portalData.canRefer?'<button class="cbtn" onclick="openRefer()">＋ 나도 콜 소개하기</button>':''}<button class="btn ghost full" style="margin-top:8px" onclick="closeSheet()">닫기</button>`);
  FD.r=0;FD.sig=fdSig(L);FD.hold=false;setTimeout(fdFit,30)}
/* v16.7.4 오늘 배정 목록: 4줄 창 · 2초마다 한 줄씩 위로 · 마지막 콜 뒤에 처음 콜이 이어져 끊김 없이 돔 (4건 이하면 그대로) */
const FD_ROWS=4;
const fdRow=x=>`<div class="tdr2"><span class="ck">✓</span><span class="r">${fdRt(x)}</span><span class="ago3" data-at="${esc(x.at)}">${agoS(x.at)}</span></div>`;
const fdSig=L=>L.length+'|'+(L[0]?L[0].at:'');
function fdRows(L){return L.map(fdRow).join('')+(L.length>FD_ROWS?L.slice(0,FD_ROWS).map(fdRow).join(''):'')}   /* 뒤에 앞쪽 4줄을 한 번 더 붙여 꼬리를 묾 */
function fdFit(){const box=document.getElementById('fdList'),inn=document.getElementById('fdIn');if(!box||!inn)return;const r=inn.firstElementChild;if(!r)return;
  if(fdL().length>FD_ROWS){FD.h=r.offsetHeight;box.style.height=(FD.h*FD_ROWS)+'px';box.classList.add('fdroll');
    if(!box.dataset.on){box.dataset.on=1;const stop=()=>{FD.hold=true},go=()=>{FD.hold=false};box.addEventListener('pointerdown',stop);box.addEventListener('pointerup',go);box.addEventListener('pointerleave',go);box.addEventListener('pointercancel',go)}}
  else{box.style.height='';box.classList.remove('fdroll')}}
function fdStep(){const inn=document.getElementById('fdIn'),L=fdL();if(!inn||FD.hold||L.length<=FD_ROWS||!FD.h)return;
  FD.r++;inn.style.transition='transform .5s ease';inn.style.transform='translateY(-'+(FD.r*FD.h)+'px)';
  if(FD.r>=L.length)setTimeout(()=>{const i2=document.getElementById('fdIn');if(!i2)return;FD.r=0;i2.style.transition='none';i2.style.transform='translateY(0)';
    const L2=fdL(),sg=fdSig(L2);if(sg!==FD.sig){FD.sig=sg;i2.innerHTML=fdRows(L2);const nn=document.getElementById('fdN');if(nn)nn.textContent='오늘 배정 '+fdN()+'건';fdFit()}},560)}   /* 한 바퀴 돌면 처음 자리로 (같은 모양이라 티 안 남) · 새 배정이 있으면 이때 맨 앞에 넣음 */
function openRefer(){const cp=digits((portalData&&portalData.centerPhone)||'01024824859')||'01024824859';
  sheet(`<h3 style="margin-bottom:2px">＋ 나도 콜 소개하기</h3><p class="hint" style="margin-top:2px">콜센터로 문자만 보내면 접수돼요 · 기사 배정은 콜센터가 해요</p>
  <div class="exb"><span class="lb">이렇게 보내 주세요 (예시)</span>010-2222-3333<br>서울 마포구 합정동 제네시스 2020년 스마트키 분실</div>
  <p class="hint" style="margin:8px 2px 0">고객 번호 · 지역 · 차종 · 연식 · 요청사항만 있으면 돼요</p>
  <a class="cbtn" href="tel:${cp}" target="_top">콜센터 연결하기 ›<small>${esc(fmtPhone(cp))} · 누르면 통화 화면</small></a>
  <div class="stp">① 버튼을 누르면 휴대폰 <b>통화 화면</b>에 콜센터 번호가 떠요<br>② 통화 화면의 <b>문자(메시지)</b>를 눌러 예시처럼 보내면 접수</div>
  <button class="btn ghost full" style="margin-top:10px" onclick="closeSheet()">닫기</button>`)}
function homeMonth146(){
  const d=portalData||{},S=d.sum||{},mon=x=>x&&x.ym?Number(x.ym.slice(5))+'월':(new Date().getMonth()+1)+'월';
  const ms=[d.canRefer?hMonth3('소개 콜',"openMonth('ref')",S.ref,'소개','소개비'):'',!d.partner?hMonth3('출동 콜',"openMonth('work')",S.work,'출동','수익'):''].filter(Boolean);
  return ms.length?`<div class="hsec3"><b>이번 달 · ${mon(S.ref||S.work)}</b></div><div class="v3c hmo3w">${ms.join('<div class="hmo3l"></div>')}</div>`:'';
}
function drawPortal(){   /* v16.7.4 아이콘 없이: 최근 콜 → 이번 달 → 메뉴 목록 */
  const d=portalData;sel=1;portalList='';homeMark();
  let h=`<div id="tsBox">${tsHtml()}</div><div id="feedBox">${feedHtml()}</div>`;feedStart();
  if(!scSeen()||oldAddr())h+=scCard();     // 홈 화면 바로가기 안내 (처음 한 번)
  h+=`<div id="homeMonth146">${homeMonth146()}</div>`;
  if(d.canRefer&&!d.hasAccount)h+=`<div class="notice warn" onclick="openProfile()" style="cursor:pointer">소개비를 받을 계좌가 없습니다. <b>내 프로필 › 정산 계좌</b>에서 넣어 주세요. ›</div>`;
  h+=`<div id="nxBox">${nxLines()}</div>`;
  if(d.canRefer)h+=`<div class="rfb3" role="button" onclick="openRefer()"><div style="flex:1"><b>＋ 나도 콜 소개하기</b><small>고객 번호와 내용을 콜센터 문자로 보내면 접수</small></div><span>›</span></div>`;   /* v16.7.4 */
  h+=hMenu3([d.nAll?hItem3('전체 콜 내역','월별로 보기',"openAll()"):'',hItem3('내 프로필','출동가능 · 가능 차종 · 출동지역 · 계좌',"openProfile()"),scSeen()&&!oldAddr()?hItem3('홈 화면에 앱 만들기','처음 한 번만',"scGuide()"):'']);
  h+=`<button class="btn light full" onclick="openPortal('home')">새로고침</button>`;
  root.innerHTML='<div class="v3">'+h+'</div>';
}
/* 한 줄짜리 작업 내역 (오늘 내역 · 월별 명세) */
/* v13.6 완료 · 입금 콜도 같은 모양 (날짜시간은 제목 옆 작게) · v13.5 취소 콜 3줄 카드: ① 지역 · 차종 연식 + 날짜시간(작게) ② 출동/소개 · ⛔ 사유 ③ 다시 완료보고 · 고객 전화 */
function mRowCx(c,st,open,tag,tm){const why=st.ft&&st.ft[0]||'⛔ 취소됨';
  return `<div class="mrow1 cx3 c-cx" onclick="${open}"><span class="m"><span class="l1"><b>${esc(locCar(c))}</b><small>${esc(String(tm||''))}</small></span><span class="l2">${tag?tag+' · ':''}${why}</span>${st.top==='reopen'?`<span class="bt bt2"><span class="hb ro">✏️ 다시 완료보고</span>${c.custPhone?`<a class="ctel" href="tel:${esc(digits(c.custPhone))}" target="_top" onclick="event.stopPropagation()">📞 <i>고객</i> ${esc(fmtPhone(c.custPhone))}</a>`:''}</span>`:''}</span><span class="bd b-cx">취소</span></div>`}
function mRow(c,k,open,tag,tm){const st=hState(c,k),badge=String(st.chip).replace(/^[^가-힣]+/,'');if(st.cls==='cx')return mRowCx(c,st,open,tag,tm);const
    sub=(tag?tag+' · ':'')+(st.ft?st.ft.filter(Boolean).map(x=>'<i class="nw">'+x+'</i>').join(' · '):st.warn?esc(st.warn).split(' · ').map(x=>'<i class="nw">'+x+'</i>').join(' · '):st.next?st.next.replace('👉 ',''):'');
  return `<div class="mrow1 cx3 c-${st.cls} ${reHot(c)?'rehot':''}" onclick="${open}"><span class="m"><span class="l1"><b>${esc(locCar(c))}</b><small>${esc(String(tm||''))}</small></span>${reNote(c)}<span class="l2 wr">${sub}</span>${st.btn&&['wait','chk'].includes(st.cls)?`<span class="bt">${st.btn}</span>`:''}${st.top==='reopen'?`<span class="bt bt2"><span class="hb ro">✏️ 다시 완료보고</span>${c.custPhone?`<a class="ctel" href="tel:${esc(digits(c.custPhone))}" target="_top" onclick="event.stopPropagation()">📞 <i>고객</i> ${esc(fmtPhone(c.custPhone))}</a>`:''}</span>`:''}</span><span class="bd b-${st.cls}">${esc(badge)}</span></div>`}
/* 월별 명세 페이지: 누를 때만 그 달 콜을 서버에서 불러옴 */
let monKind='work',monYm='',monF='all',monP=1,monData={key:'',list:[]};const monCache={};
async function openMonth(kind,ym){
  stopPoll();clearInterval(cdTimer);monKind=kind;monYm=ym||ymOf(new Date().toISOString());monF='all';monP=1;mode='portal';token=portalToken;portalList=kind==='ref'?'month':'wmonth';header();
  const key=kind+'|'+monYm;
  {root.innerHTML=monShell('<div class="card muted center" style="padding:22px">불러오는 중…</div>');window.scrollTo(0,0);
    const r=await busy(async()=>{monCache[key]=(await call('portalMonth',portalToken,kind,monYm)).list});if(r===false&&!monCache[key])return}
  monData={key,list:monCache[key]||[]};drawMonth();window.scrollTo(0,0);
}
const homeBot=()=>`<button class="btn full homebot" onclick="openPortal('home')">🏠 홈으로</button>`;
function monShell(inner){const w=monKind==='work';return `<h2>${w?'🚗 월별 출동 콜':'📒 월별 소개 콜'}</h2>`+inner+homeBot()}
function monPage(p){monP=p;drawMonth();window.scrollTo(0,0)}
function monGo(f){monF=monF===f&&f!=='all'?'all':f;monP=1;drawMonth()}
function drawMonth(){
  /* v16.3.4 완료된 달 기준: 성사 = 그 달에 완료 · 취소 = 그 달에 취소 · 출동/소개 = 그 달에 들어온 콜 */
  const w=monKind==='work',k=w?'job':'ref',L0=monData.list,inY=t=>!!t&&ymOf(t)===monYm,M=L0.filter(c=>inY(resT(c,w)));   /* v16.6.2 그 달에 완료 · 취소된 콜 + 그 달에 받은 진행 중 콜 */
  const ok=L0.filter(c=>FIN.includes(c.status)&&inY(c.completedAt)),no=L0.filter(c=>c.status==='CANCELLED'&&inY(c.cancelledAt||c.updatedAt)),go=M.filter(c=>!FIN.includes(c.status)&&c.status!=='CANCELLED'),MA=L0.filter(c=>M.includes(c)||ok.includes(c)||no.includes(c)),rate=ok.length+no.length?Math.round(ok.length*100/(ok.length+no.length)):0;
  const T=(cls,f,n,v)=>`<button class="tile ${cls} ${monF===f?'sel':''}" onclick="monGo('${f}')"><div class="tn">${n}</div><div class="tv">${v}</div></button>`;
  const cur=ymOf(new Date().toISOString());
  let h=`<div class="card"><div class="mhead"><button onclick="openMonth('${monKind}',ymShift(monYm,-1))" aria-label="이전 달">‹</button><b>${ymLabel(monYm)}</b><button onclick="openMonth('${monKind}',ymShift(monYm,1))" aria-label="다음 달" ${monYm>=cur?'disabled':''}>›</button></div>`
    +`<div class="tiles t4">${T('t-blue','all',w?'출동':'소개',M.length+'<small>건</small>')}${T('t-green','ok','성사',ok.length+'<small>건</small>')}${T('t-red','no','취소',no.length+'<small>건</small>')}${T('t-gray','rate','성사율',rate+'<small>%</small>')}</div>`;
  if(w){const net=wNet;h+=`<div class="mrow fee"><span class="k">확정 수익</span><span class="v">${money(ok.filter(c=>c.depositedAt||isD(c)).reduce((a,c)=>a+net(c),0))}</span></div><div class="mrow"><span class="k">예상 수익 <span class="muted">(입금 확인 중 포함)</span></span><span class="v">${money(ok.reduce((a,c)=>a+net(c),0))}</span></div>`}
  else{const tot=ok.reduce((a,c)=>a+c.fee,0),paid=ok.filter(c=>c.paidAt||c.status==='PAID').reduce((a,c)=>a+c.fee,0);h+=`<div class="mrow fee"><span class="k">소개비 합계</span><span class="v">${money(tot)}</span></div><div class="mrow"><span class="k">지급 완료</span><span class="v">${money(paid)}</span></div>`}
  h+=`<p class="hint" style="margin-bottom:0">칸을 누르면 아래 목록이 그 콜만 보입니다${w?' · 수익 = 작업금액 − 부품비 − 입금액':''}</p></div>`;
  if(monF==='rate'){const R={};no.forEach(c=>{const r=String(c.cancelReason||'기타').replace(' (자동 종료)',' · 자동 종료');R[r]=(R[r]||0)+1});
    h+=`<div class="rate" style="margin-bottom:12px"><div class="big">${rate}<small>%</small></div><div class="bar"><i style="width:${rate}%"></i></div><div class="eq">성사 <b>${ok.length}</b> ÷ (성사 <b>${ok.length}</b> + 취소 <b>${no.length}</b>)${go.length?` · 진행 중 <b>${go.length}</b>건은 빼고 계산`:''}</div>`
      +(no.length?`<div class="why"><b>취소 이유</b>${Object.entries(R).sort((a,b)=>b[1]-a[1]).map(([r,n])=>`<div><span>${esc(r)}</span><b>${n}건</b></div>`).join('')}</div>`:'')+`</div>`}
  const L=(monF==='ok'?ok:monF==='no'?no:MA).slice().sort((a,b)=>resT(b,w).localeCompare(resT(a,w)));   /* v16.6.2 최근 완료가 맨 위 */
  const nm={all:'',ok:' 성사',no:' 취소',rate:''}[monF];
  h+=`<div class="hsec">${Number(monYm.slice(5))}월 ${w?'출동':'소개'} 콜${nm} ${L.length}건<span class="ln"></span>${monF!=='all'?`<button class="hclr" onclick="monGo('all')">전체 ✕</button>`:''}</div>`;
  if(!L.length)h+=`<div class="card muted center" style="padding:16px">이 달에 해당하는 콜이 없습니다.</div>`;
  const pages=Math.max(1,Math.ceil(L.length/10));monP=Math.min(monP,pages);
  h+=L.slice((monP-1)*10,monP*10).map(c=>{const t=resT(c,w),dd=dt(t);return mRow(c,k,`openItem('${k}','mon',${L0.indexOf(c)})`,'',dd?(dd.getDate()+'일'):'')}).join('');
  h+=pager(monP,pages,'monPage');
  root.innerHTML=monShell(h);
}
/* ───── 작업 내역 (출동기사·소개기사·콜센터 공통 모양) ─────
   줄마다 「지금 상태」 칩 + 글자로 된 진행 막대 + 다음 할 일 · 맨 위 「지금 진행 중」 → 오늘 → 어제 … */
const HSTEP={job:['요청','수락','출동','완료보고','입금'],ref:['접수','수락','출동','완료','소개비'],adm:['접수','배정','수락','출동','완료','입금']};
/* v15.0 초 단위로 흐르는 경과 시간 (화면 안에서만 1초마다 · 서버에 묻지 않음 · 화면을 안 볼 때는 멈춤) */
function lvFmt(t){const s=Math.max(0,Math.floor((Date.now()-Date.parse(t))/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'시간 ':'')+m+'분 <small>'+(s%60)+'초</small>'}
function lvT(t){return t?`<span class="lvt" data-t="${esc(t)}">${lvFmt(t)}</span>`:''}
/* v16.6.3 출동 거리 (출동기사 사업장 → 고객 위치 직선거리) · 이동 시간 바로 앞에 */
function kmTxt(k){return k==null||k===''||isNaN(k)?'':(Number(k)<1?'반경 1km 이내':'반경 약 '+Number(k)+'km')+' · '}
function lvMsg(t){const m=(Date.now()-Date.parse(t))/60000;return m<30?'출동기사가 현장으로 가고 있어요':m<90?'현장에서 작업 중일 수 있어요':'작업을 마무리하고 있을 수 있어요'}
function lvCk(){const lb=$('#live');if(!lb||!lb.dataset.lv||!lastCheck)return;const n=Math.max(0,Math.floor((Date.now()-lastCheck)/1000));lb.textContent='🔄 '+(n<2?'방금':n+'초 전')+' 확인 · 바뀐 내용 없음'}
setInterval(()=>{if(document.hidden)return;document.querySelectorAll('.lvt').forEach(e=>{e.innerHTML=lvFmt(e.dataset.t)});document.querySelectorAll('.lvmsg[data-t]').forEach(e=>{e.textContent=lvMsg(e.dataset.t)});lvCk()},1000);
/* v15.2 콜센터(관리자) 본인이 소개한 콜: 소개비 10%는 본인 몫으로 계산하지만 이체할 돈이 아님 (정산 요약 ③) · v15.3 테스트 콜도 모든 합계에 포함 (정산 시험용 · 필요 없으면 「테스트콜 삭제」) */
function isSelfC(c){if(!c)return false;if(c.selfRef)return true;try{const cp=digits(data&&data.settings&&data.settings.centerPhone||'');return !!cp&&!!c.referrerPhone&&digits(c.referrerPhone)===cp}catch(e){return false}}
const ago=t=>{const m=Math.max(0,Math.floor((Date.now()-Date.parse(t))/60000));return m<1?'방금':m<60?m+'분째':Math.floor(m/60)+'시간 '+(m%60)+'분째'};
/* 취소된 단계: 통화 중 취소 → 출동 칸, 출동 후 취소 → 완료 칸 */
function cxIdx(c,adm){const o=adm?1:0;return c.cancelStage==='WORK'?3+o:c.cancelStage==='CALL'?2+o:(c.dispatchedAt?3+o:c.acceptedAt?2+o:1)}
/* 한 줄의 상태 계산: cls(go 진행·wait 내 차례·alert 문제·ok 끝·cx 취소), chip, idx(지금 칸), now, cx, all, time, next, warn, btn, ft */
function hState(c,k){
  const s=c.status,d=isD(c),r={cls:'ok',chip:'',idx:0,now:false,cx:false,all:false,time:'',next:'',warn:'',btn:'',ft:null,top:''};
  const rs=c.reopenedAt&&FIN.includes(s)?'🔁 ':'';
  if(s==='CANCELLED'){Object.assign(r,{cls:'cx',chip:'⛔ 취소',idx:cxIdx(c,k==='adm'),cx:true,time:hm(c.cancelledAt)});
    const left=c.reopenable&&c.cancelledAt?Math.max(0,Math.ceil((30*864e5-(Date.now()-Date.parse(c.cancelledAt)))/864e5)):0;
    r.ft=[c.cancelReason?'⛔ 사유: '+esc(c.cancelReason):'⛔ 취소됨',left?left+'일 안에 다시 완료 가능':k==='adm'?telNm(c.referrerName||'-',c.referrerPhone)+telI(c.referrerPhone)+(c.workerName?' → '+telNm(c.workerName,c.workerPhone)+telI(c.workerPhone):''):''];
    if(k==='job'&&c.reopenable)r.top='reopen';return r}
  if(k==='job'){
    if(s==='OFFERED')return Object.assign(r,{cls:'alert',chip:'📨 새 출동요청',idx:0,now:true,time:c.deadlineAt?'남은 시간 '+leftTxt(c.deadlineAt):'',next:'👉 눌러서 수락해 주세요'});
    if(isHold(c))return Object.assign(r,{cls:'hold',chip:'⏸️ 결정 보류',idx:1,now:true,time:'<b>'+wLeft(c)+'</b>',next:'👉 고객이 결정하면 출동 · 예약 · 종료'});
    if(isNoAns(c))return Object.assign(r,{cls:'hold',chip:'📵 연결 안 됨',idx:1,now:true,time:'<b>'+wLeft(c)+'</b>',next:'👉 고객에게 다시 전화해 보세요'});
    if(s==='ACCEPTED')return Object.assign(r,{cls:'go',chip:c.reservedAt?'📅 출동 예약':'📞 고객 통화',idx:1,now:true,time:'<b>'+ago(c.acceptedAt)+'</b> · '+hm(c.acceptedAt)+' 수락',next:c.reservedAt?'👉 갈 때 「바로 출동」':'👉 다음 할 일: 고객 통화 후 출동'});
    if(s==='DISPATCHED')return Object.assign(r,{cls:'go',chip:'🚗 출동 중',idx:2,now:true,time:'<b>'+ago(c.dispatchedAt)+'</b> · '+hm(c.dispatchedAt)+' 출동',next:'👉 다음 할 일: 작업 후 완료보고'});
    const pay='💰 '+(d?'소개기사에게 직접 입금 ':'콜센터 입금 ')+money(wPay(c));
    /* v16.3.7 입금 3단계: ① 입금할 차례 · 「이체를 완료했나요? 예 / 아니요」 → ② 입금 확인 중 (이체 알림 보냄 · 기사가 할 일 없음) → ③ 정산 끝
       「아니요」는 카드를 여는 것과 같음 → 콜 화면에서 계좌·금액 복사 */
    if(s==='COMPLETED'&&c.depositNoticeAt)return Object.assign(r,{cls:'chk',chip:rs+'🏦 입금 확인 중',idx:4,time:hm(c.completedAt)+' 완료',warn:pay+' · 수익 '+money(wNet(c)),btn:`<span class="paydone">✓ ${hm(c.depositNoticeAt)} 이체 알림 보냄 · 콜센터가 확인하면 끝나요</span>`});
    if(s==='COMPLETED')return Object.assign(r,{cls:'wait',chip:rs+'🪙 입금할 차례',idx:4,now:true,time:hm(c.completedAt)+' 완료',warn:pay+' · 수익 '+money(wNet(c)),btn:`<span class="payq"><span class="q">콜센터로 ${money(wPay(c))} 이체를 완료했나요?</span><button class="hb green" onclick="event.stopPropagation();quickNotice('${esc(c.token)}')">예</button><button class="hb no">아니요</button></span>`});
    return Object.assign(r,{cls:'ok',chip:rs+(d?'✅ 완료':'✅ 정산 끝'),all:true,time:hm(c.depositedAt||c.completedAt),ft:[pay,'수익 <b>'+money(wNet(c))+'</b>']});
  }
  if(k==='ref'){
    if(s==='UNASSIGNED'||s==='OFFERED')return Object.assign(r,{cls:'go',chip:'⏳ 출동기사 찾는 중',idx:1,now:true,time:hm(c.createdAt)+' 접수'});
    if(ACTIVE.includes(s)&&c.phoneCheckAt)Object.assign(r,{cls:'alert',chip:'⚠ 번호 확인 필요',warn:'고객 번호가 틀린 것 같대요',btn:'<span class="hb red">번호 고치기</span>'});
    if(isHold(c)&&!r.warn)return Object.assign(r,{cls:'hold',chip:'⏸️ 고객 답변 대기',idx:1,now:true,time:'<b>'+ago(c.holdAt)+'</b>',next:'고객 답변을 기다리고 있어요'});
    if(isNoAns(c)&&!r.warn)return Object.assign(r,{cls:'hold',chip:'📵 고객 연락 중',idx:1,now:true,time:'<b>'+ago(c.acceptedAt)+'</b>',next:'출동기사가 고객에게 다시 연락하고 있어요'});
    if(s==='ACCEPTED')return Object.assign(r,{cls:r.cls==='alert'?'alert':'go',chip:r.chip||(c.reservedAt?'📅 방문 예약'+(c.visitDate?' · '+visitTxt(c).replace(' (','('):''):'📞 고객과 통화 중'),idx:1,now:true,time:'<b>'+ago(c.acceptedAt)+'</b> · '+hm(c.acceptedAt)+' 수락',next:r.warn?'':c.reservedAt?'출동기사가 방문을 예약했어요':'출동기사가 고객과 통화하고 있어요'});
    if(s==='DISPATCHED')return Object.assign(r,{cls:r.cls==='alert'?'alert':'go',chip:r.chip||'🚗 출동 중',idx:2,now:true,time:'<b>'+ago(c.dispatchedAt)+'</b> · '+hm(c.dispatchedAt)+' 출동',next:r.warn?'':'출동기사가 현장으로 가고 있어요'});
    if(s==='PAID')return Object.assign(r,{cls:'ok',chip:rs+'💰 소개비 받음',all:true,time:hm(c.paidAt||c.completedAt),ft:['소개비 <b>'+money(c.fee)+'</b>',d?'<span style="color:#15803d;font-weight:800">직접 받음</span>':'<span style="color:#15803d;font-weight:800">지급 완료</span>']});
    if(isSelfC(c)&&!d)return Object.assign(r,{cls:'ok',chip:rs+'✅ 완료',idx:4,time:hm(c.completedAt),ft:['본인 소개비 <b>'+money(c.fee)+'</b>','<span style="color:#534AB7;font-weight:800">이체 없음</span>']});   /* v15.2 */
    return Object.assign(r,{cls:'ok',chip:rs+(c.status==='DEPOSITED'?'✅ 입금 확인':c.depositNoticeAt?'🏦 입금 확인 중':'✅ 완료'),idx:4,time:hm(c.completedAt),ft:['소개비 <b>'+money(c.fee)+'</b>','<span style="color:#d97706;font-weight:800">월말 지급 예정</span>']});
  }
  /* 콜센터 */
  const who=k==='adm'?admWho(c):telNm(c.referrerName||'-',c.referrerPhone)+(k==='adm'&&c.refChangedAt&&canRef(c)?' <span class="tag ok">바뀜</span>':'')+telI(c.referrerPhone)+(c.workerName?' → '+telNm(c.workerName,c.workerPhone)+telI(c.workerPhone):'')+(k==='adm'&&c.customerPhone?' <span class="ctw">· </span>'+telNm('고객',c.customerPhone)+telI(c.customerPhone):'')+(!DEMO&&isD(c)?' '+broTag(c,1):'');   /* v14.1 실시간 카드도 소개 → 출동 · 고객 */
  if(s==='UNASSIGNED')return Object.assign(r,{cls:'alert',chip:'🚨 다시 배정',idx:1,now:true,time:hm(c.createdAt),ft:[who,'']});
  if(s==='OFFERED'){const late=lateOffer(c),sec=Math.max(0,Math.floor((Date.now()-Date.parse(c.offerAt))/1000));
    return Object.assign(r,{cls:late?'alert':'go',chip:late?'⏰ 수락 지연':'⏳ 수락 대기',idx:1,now:true,time:'<b>'+sec+'초째</b>',tk:[c.offerAt,60,'wait'],ft:[who,'']})}   /* v16.7.2 tk = [센 시작 시각, 제한 초, 칩 색] */
  if(ACTIVE.includes(s)&&c.phoneCheckAt)Object.assign(r,{cls:'alert',chip:'⚠ 번호 확인요청'});
  if(wk(c)&&r.cls!=='alert')return Object.assign(r,{cls:'hold',chip:isHold(c)?'⏸️ 보류':'📵 부재중',idx:2,now:true,time:'<b>'+wLeft(c)+'</b>',ft:[who,'시간이 지나면 자동 종료']});
  if(s==='ACCEPTED')return Object.assign(r,{cls:r.cls==='alert'?'alert':'go',chip:r.chip||(c.reservedAt?'📅 방문 예약'+(c.visitDate?' · '+visitTxt(c).replace(' (','('):''):'📞 고객 통화 중'),idx:2,now:true,time:'<b>'+ago(c.acceptedAt)+'</b>',tk:r.chip?null:c.reservedAt?[c.acceptedAt,0,'rsv']:[c.acceptedAt,600,'call'],ft:[who,'']});
  if(s==='DISPATCHED')return Object.assign(r,{cls:r.cls==='alert'?'alert':'go',chip:r.chip||'🚗 출동 중',idx:3,now:true,time:'<b>'+ago(c.dispatchedAt)+'</b>',tk:r.chip?null:[c.dispatchedAt,3600,'go'],ft:[who,'']});
  if(s==='COMPLETED')return Object.assign(r,{cls:'wait',chip:rs+'🏦 입금 확인할 차례',idx:5,now:true,time:hm(c.completedAt)+' 완료',ft:[who,'작업 '+money(c.amount)+' · '+pctL(c)+' <b>'+money(c.fee)+'</b>']});
  if(s==='DEPOSITED')return Object.assign(r,{cls:'ok',chip:rs+'✅ 입금 확인',all:true,time:hm(c.depositedAt),ft:[who,pctL(c)+' '+money(c.fee)+(isSelfC(c)?' · 본인 소개비 <b>'+money(c.refFee)+'</b> (이체 없음)':' · 소개비 <b>'+money(c.refFee)+'</b> 월말 지급')]});
  return Object.assign(r,{cls:'ok',chip:rs+(d?'✅ 완료 · 직접 입금':'✅ 정산 끝'),all:true,time:hm(c.paidAt||c.completedAt),ft:[who,d?'작업 '+money(c.amount)+' · 형제 소개비 '+money(c.refFee):'작업 '+money(c.amount)+' · '+pctL(c)+' '+money(c.fee)]});
}
function hBar(k,st){const L=HSTEP[k],n=L.length,cls=i=>st.all||i<st.idx?'ok':i===st.idx?(st.cx?'cx':st.now?'now '+st.cls:''):'';
  return `<div class="hbar" style="grid-template-columns:repeat(${n},1fr)">${L.map((l,i)=>`<i class="${cls(i)}"></i>`).join('')}</div><div class="hlb" style="grid-template-columns:repeat(${n},1fr)">${L.map((l,i)=>{const x=cls(i);return `<span class="${x}">${x==='cx'?'✕ ':''}${l}${x.startsWith('now')?' <b class="hdot">●</b>':''}</span>`}).join('')}</div>`}
/* 카드 한 장. k: job(출동)·ref(소개)·adm(콜센터) */
const LIVE_REQ=['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'];   /* v16.1 진행 중 카드(관리자 실시간 · 기사 화면)에 요청사항도 — 보통 글씨 */
/* v17.7.8 관리자 · 빠른 접수 실시간 카드: 소개 → 출동 · 고객을 누르면 바로 전화하는 칩
   · 수락 대기인데 출동기사가 아직 문자를 안 열었으면 「다시 보내기」 칩 (출동기사 상담요청 · 소개기사 진행 링크) */
function admWho(c){const id=esc(c.id),pc=(lab,nm,p)=>p?`<a class="pc" href="tel:${esc(digits(p))}" target="_top" onclick="event.stopPropagation()"><small>${lab}</small>${esc(nm)}</a>`:`<span class="pc"><small>${lab}</small>${esc(nm)}</span>`;
  let h=`<span class="pcw">${pc('소개',c.referrerName||'-',c.referrerPhone)}${c.refChangedAt&&canRef(c)?'<span class="tag ok">바뀜</span>':''}${c.workerName?'<span class="pca">→</span>'+pc('출동',c.workerName,c.workerPhone):''}${c.customerPhone?`<a class="pc pcu" href="tel:${esc(digits(c.customerPhone))}" target="_top" onclick="event.stopPropagation()">고객</a>`:''}${!DEMO&&isD(c)?broTag(c,1):''}</span>`;
  if(c.status==='OFFERED'&&!c.offerSeen&&c.workerName){const ctr=typeof data!=='undefined'&&data&&data.settings?digits(data.settings.centerPhone||''):'',refOk=c.referrerPhone&&digits(c.referrerPhone)!==ctr;
    h+=`<span class="pcn">출동기사가 아직 문자를 열지 않았어요</span><span class="pcw"><button type="button" class="rsc" onclick="event.stopPropagation();resendJob('${id}')">↻ 출동기사 상담요청 다시</button>${refOk?`<button type="button" class="rsc" onclick="event.stopPropagation();resendRef('${id}')">↻ 소개기사 링크 다시</button>`:''}</span>`}
  return h}
function hCard(c,k,open,extra,tag,isNew,pills){   /* v16.4.4 pills = 둘째 줄 버튼(소개 변경 · 출동 변경) */const st=hState(c,k),go=['go','alert','hold'].includes(st.cls)&&(ACTIVE.includes(c.status)||c.status==='UNASSIGNED')||(k!=='adm'&&st.cls==='alert');
  const chip=c.status==='DISPATCHED'?String(st.chip).replace('🚗','<span class="hcar">🚗</span>'):st.chip;   /* v16.0 출동 중이면 자동차가 깜빡임 */
  const tk=st.tk&&st.tk[0]?st.tk:null,tkS=tk?tkSec(tk[0]):0;   /* v16.7.2 관리자 실시간: 시간 초 단위 · 제한 시간이 지나면 칩 배경만 깜빡임 */
  return `<div class="hcard c-${st.cls} ${go?'hgo':''} ${isNew?'newrow':''} ${k!=='adm'&&reHot(c)?'rehot':''}" onclick="${open}"><div class="htop"><span class="hchip${tk?' tkc tk-'+tk[2]+(tk[1]&&tkS>=tk[1]?' tkover':''):''}"${tk?` data-tka="${esc(tk[0])}" data-tkl="${tk[1]}"`:''}>${chip}</span>${tag||''}<span class="htm">${tk?`<span class="tkt" data-tk="${esc(tk[0])}">${tkFmt(tkS)}째</span>`:st.time}</span>${st.top==='reopen'?`<span class="hb ro">✏️ 다시 완료보고</span>`:''}</div>${pills?`<div class="hpills">${pills}</div>`:''}
    <div class="htt"><svg class="hpin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>${esc(locCar(c))}${LIVE_REQ.includes(c.status)&&c.jobType&&c.jobType!=='기타'?`<span class="hreq"> · ${esc(c.jobType)}</span>`:''}</div>${reNote(c)}${hBar(k,st)}
    ${st.next?`<div class="hnext"><span>${st.next}</span><span class="o">${k==='adm'?'':'눌러서 열기 ›'}</span></div>`:''}
    ${st.warn?`<div class="hwarn ${st.cls==='alert'?'red':''}"><span>${esc(st.warn)}</span>${st.btn}</div>`:''}
    ${st.ft?`<div class="hft"><span>${st.ft[0]}</span><span>${st.ft[1]||''}</span></div>`:''}
    ${extra||''}${k!=='adm'&&!st.next?`<div class="hmore">자세히 보기 <span class="ar">›</span></div>`:''}</div>`}
async function quickNotice(tk){   /* v16.3.7 카드에 「이체를 완료했나요?」가 이미 있으니 확인 창 없이 바로 */
  if(await busy(async()=>{await call('act',tk,'PAIDNOTICE')})){toast('콜센터에 이체 완료를 알렸습니다.');refreshTabs(true)}}
/* 출동·소개를 한 목록으로 (최근에 바뀐 콜이 위) */
function histItems(){const d=portalData;if(!d)return [];const L=[],seen={};
  const add=(src,k)=>(d[src]||[]).forEach((c,i)=>{const key=k+c.id;if(seen[key])return;seen[key]=1;L.push({c,i,src,k,key,t:String(c.updatedAt||c.completedAt||c.cancelledAt||c.acceptedAt||c.createdAt)})});
  add('offers','job');add('accepted','job');add('registered','ref');
  return L.sort((a,b)=>b.t.localeCompare(a.t))}
let feedN=10,feedSeen=null,hFilt={k:'',f:''},hKind='';
/* v11.9 기사 「실시간」: 내 콜(출동·소개) 중 지금 진행 중 전부 + 오늘 끝난 콜 · 관리자 빠른 접수 실시간과 같은 카드 모양 */
function liveItems(){const L=portalData?histItems():[],live=x=>ACTIVE.includes(x.c.status)||(x.k==='ref'&&x.c.status==='UNASSIGNED')||(x.k==='job'&&x.c.status==='COMPLETED');return {A:L.filter(live),T:L.filter(x=>!live(x)&&isToday(x.t))}}
function liveViewHtml(){
  const d=portalData,both=!d.partner&&d.canRefer!==false,{A,T}=liveItems(),kt=x=>both?(x.k==='job'?'🔑 출동':'🤝 소개'):'';
  let h=`<div class="hsec"><span class="hlive"><span class="dotl"></span>지금 진행 중</span><span class="cnt">${A.length}</span><span class="ln"></span></div>`;
  h+=A.length?A.filter(x=>x.c.status!=='COMPLETED').map(x=>hCard(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,'',both?`<span class="hkind">${kt(x)}</span>`:'')).join('')
      +A.filter(x=>x.c.status==='COMPLETED').map(x=>mRow(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,kt(x),mdhm(x.c.completedAt))).join('')
    :'<div class="empty1">지금 진행 중인 콜이 없습니다.<small>새 콜이 오면 「지금 콜」에 바로 뜹니다.</small></div>';
  h+=`<div class="hsec">✅ 최근 종료된 콜 <span class="muted" style="font-weight:600">${T.length}건</span><span class="ln"></span></div>`
    +(T.length?T.map(x=>mRow(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,kt(x),mdhm(x.t))).join(''):'<div class="hint" style="margin:0 4px 8px">최근 종료된 콜이 없습니다.</div>');
  return h+`<button class="btn light full" style="margin:6px 0 4px;min-height:44px" onclick="openAll()">📋 전체 보기 · 월별 콜 내역 ›</button>`;
}
function openLiveTab(){stopPoll();clearInterval(cdTimer);closeSheet();mode='portal';token=portalToken;loaded=null;sel=null;portalList='live';header();
  root.innerHTML=`<h2>📡 실시간 <small>오늘 · 내 출동 · 소개 콜</small></h2><div id="liveBox">${liveViewHtml()}</div>`+homeBot();renderTabs();startTabs();window.scrollTo(0,0)}
function rePortal(){if(portalList==='live'){const b=$('#liveBox');if(b)b.innerHTML=liveViewHtml()}const f=$('#feedBox');if(f)f.innerHTML=feedHtml();const n=$('#nxBox');if(n)n.innerHTML=nxLines();const m=$('#homeMonth146');if(m)m.innerHTML=homeMonth146();renderTabs()}
/* v11.0 전체 보기: 한 달씩 (기본 이달) · ‹ 이전 달 · 다음 달 › · 「이달」 */
let allData={ym:'',cur:'',total:0,list:[]};
async function openAll(ym){
  stopPoll();clearInterval(cdTimer);mode='portal';token=portalToken;portalList='all';header();
  const y=typeof ym==='string'?ym:ymOf(new Date().toISOString());allData.ym=y;root.innerHTML=allShell('<div class="card muted center" style="padding:22px">불러오는 중…</div>');
  const r=await busy(async()=>{allData=await call('portalAll',portalToken,y)});if(r===false)return;drawAll();window.scrollTo(0,0);
}
function allShell(inner){const y=allData.ym||ymOf(new Date().toISOString()),cur=allData.cur||ymOf(new Date().toISOString());
  return `<h2>📋 전체 콜 내역</h2><div class="card" style="padding:10px 12px"><div class="mhead"><button onclick="openAll(ymShift('${y}',-1))" aria-label="이전 달">‹</button><b>${ymLabel(y)}</b><button onclick="openAll(ymShift('${y}',1))" aria-label="다음 달" ${y>=cur?'disabled':''}>›</button></div>`
    +(y<cur?`<div class="center" style="margin-top:6px"><button class="btn light minibtn" onclick="openAll('${cur}')">↩ 이달(${Number(cur.slice(5))}월)로</button></div>`:'')+`</div>`+inner+homeBot()}
function pager(cur,pages,fn){if(pages<=1)return '';   /* v16.6.9 쪽 번호는 5개씩 (11 12 13 14 15) · ‹ › 는 앞 · 뒤 5개 묶음으로 */
  const a=Math.floor((cur-1)/5)*5+1,b=Math.min(pages,a+4);
  let h=`<div class="pager"><button ${a<=1?'disabled':''} onclick="${fn}(${a-1})" aria-label="앞 5쪽">‹</button>`;
  for(let i=a;i<=b;i++)h+=`<button class="${i===cur?'on':''}" onclick="${fn}(${i})">${i}</button>`;
  return h+`<button ${b>=pages?'disabled':''} onclick="${fn}(${b+1})" aria-label="뒤 5쪽">›</button></div>`}
function drawAll(){const d=allData,both=!portalData.partner&&portalData.canRefer!==false,L=d.list||[],nj=L.filter(c=>c.k==='job').length,nr=L.length-nj;
  let h=`<div class="hsec">${Number(String(d.ym).slice(5))}월 콜 <span class="muted" style="font-weight:600">${L.length}건${both&&L.length?' · 출동 '+nj+' · 소개 '+nr:''}</span><span class="ln"></span></div>`;
  h+=L.length?L.map((c,i)=>mRow(c,c.k,`openItem('${c.k}','all',${i})`,both?(c.k==='job'?'🔑 출동':'🤝 소개'):'',mdhm(c.createdAt))).join(''):`<div class="card muted center" style="padding:16px">${ymLabel(d.ym)}에는 콜이 없습니다.<br><small>‹ 버튼으로 이전 달을 볼 수 있어요.</small></div>`;
  root.innerHTML=allShell(h)}
const mdhm=t=>{const d=dt(t);return !d?'':(d.getMonth()+1)+'/'+d.getDate()+' '+hm(t)};   // v11.0 오늘 콜도 「12/3 12:15」처럼 날짜+시간
function feedHtml(){
  const d=portalData;if(!d)return '';const both=!d.partner&&d.canRefer!==false;
  const L=histItems(),now={},first=!feedSeen;L.forEach(x=>now[x.key]=x.c.status+'|'+x.t);const seen=feedSeen||{};feedSeen=Object.assign({},seen,now);
  const live=x=>ACTIVE.includes(x.c.status)||(x.k==='ref'&&x.c.status==='UNASSIGNED')||(x.k==='job'&&x.c.status==='COMPLETED'),A=L.filter(live),T=L.filter(x=>!live(x));
  const kt=x=>both?(x.k==='job'?'🔑 출동':'🤝 소개'):'';
  let h=A.length?`<div class="hsec"><span class="hlive"><span class="dotl"></span>지금 진행 중</span><span class="cnt">${A.length}</span><span class="ln"></span></div>`:'';   // v10.9 진행 중 콜이 없으면 칸 자체를 숨김
  const big=A.filter(x=>x.c.status!=='COMPLETED'),pay=A.filter(x=>x.c.status==='COMPLETED');
  h+=big.map(x=>hCard(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,'',both?`<span class="hkind">${kt(x)}</span>`:'',!first&&seen[x.key]!==now[x.key])).join('')
    +pay.map(x=>mRow(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,kt(x),mdhm(x.c.completedAt))).join('');
  if(T.length){const R=T.slice(0,3);   // v11.0 「최근 콜 내역」: 최근 3건만 · 나머지는 「전체 보기」(월별) · v16.7.4 아이콘 없는 카드
    h+=`<div class="hsec3"><b>최근 콜</b>${d.nAll?'<button type="button" class="hsl" onclick="openAll()">전체 보기 ›</button>':''}</div>`
      +R.map(x=>hRow3(x.c,x.k,`openItem('${x.k}','${x.src}',${x.i})`,mdhm(x.t))).join('')}
  else if(d.nAll)h+=`<div class="hsec3"><b>최근 콜</b><button type="button" class="hsl" onclick="openAll()">전체 보기 ›</button></div>`;
  return h;
}
function row(c,kind,i,src){const fin=FIN.includes(c.status),tag=fin?(kind==='job'?' · 수익 '+money(wNet(c))+(isD(c)?' · 소개기사 직접 입금':''):c.fee?' · 소개비 '+money(c.fee)+(isD(c)?' · 직접 받음':c.paidAt?' · 지급 완료':' · 월말 지급'):''):'';
  const st=fin&&isD(c)?'<span class="pill p-green">완료</span>':pill(c.status);
  return `<button class="lrow" onclick="openItem('${kind}','${src}',${i})"><span style="font-size:22px">${kind==='job'?'🔑':'🚗'}</span><span class="m"><b>${esc(c.location)} · ${esc(c.vehicle||'')}</b><span>${esc(when(c.createdAt))}${tag}${c.reopenedAt?' · 🔁 다시 완료':''}${c.status==='CANCELLED'&&c.cancelReason?' · '+esc(c.cancelReason):''}</span></span>${st}<span class="go">›</span></button>`
    +(kind==='job'&&c.reopenable?`<button class="btn green full ropill" style="margin:-4px 0 10px;min-height:42px" onclick="roAuto='${esc(c.id||'')}';openItem('job','${src}',${i})">✏️ 다시 완료보고</button>`:'')}
function openItem(kind,src,i){const c=(src==='mon'?monData.list:src==='all'?allData.list:portalData[src]||[])[i];if(!c)return;mode=kind;token=c.token;sel=null;window.scrollTo(0,0);load()}

/* ───── 내 프로필 (출동기사 · 소개기사 · 협력업체 공통) ───── */
const areasOf=v=>String(v||'').split(/[,，\n;|]/).map(x=>x.trim()).filter(Boolean);
const yrTxt=b=>(b.from||b.to)?`${b.from?b.from+'년식':'처음'} ~ ${b.to?b.to+'년식':'현재'}`:'모든 연식';
function openProfile(){stopPoll();clearInterval(cdTimer);if(!portalData){openPortal('profile');return}mode='portal';token=portalToken;header();drawProfile();renderTabs();window.scrollTo(0,0)}
function drawProfile(){
  const p=portalData.profile||{},pc=v=>v==null?'-':v+'%',B=p.brands||[],P=p.pins||{};
  portalList='profile';homeMark();
  let h=`<h2>👤 내 프로필 <small>${esc(p.bizName||p.name||'')}</small></h2>`;
  h+=`<div class="card"><div class="tot3" style="grid-template-columns:1fr 1fr"><div>응답률<b>${pc(p.respRate)}</b></div><div>완료율<b>${pc(p.doneRate)}</b></div></div>
    ${(()=>{const sb=drvSb!=null?!!drvSb:!!p.vacation;return `<div class="switch" style="margin-top:14px"><span><b style="font-size:17px">🚫 출동불가능</b><div class="muted">휴가 · 개인 일정 등 · 켜 두면 새 출동요청이 오지 않아요. 머리글 버튼과 같은 스위치예요.</div></span><button class="tg ${sb?'on':''}" aria-label="출동불가능" onclick="saveProf({vacation:${!sb}},'${sb?'출동가능으로 바꿨어요. 다시 배정됩니다.':'출동불가능으로 바꿨어요. 새 출동요청이 오지 않아요.'}')"></button></div>`})()}</div>`;
  h+=`<div class="card"><div class="ctitle"><span class="ic">🪪</span><span>가입 유형<div class="csub">잘못 골랐으면 여기서 바꿀 수 있습니다.</div></span></div>`
    +[['DRIVER','🔑 출동·소개 기사','출동 + 소개'],['PARTNER','🤝 협력업체','소개만']].map(([k,l,m])=>{const on=(k==='PARTNER')===!!p.partner;return `<label class="opt ${on?'on':''}"><input type="radio" name="pk" ${on?'checked':''} onchange="setKind('${k}')"> ${l} <span class="muted" style="margin-left:auto">${m}</span></label>`}).join('')+`</div>`;
  h+=`<div class="card"><div class="ctitle"><span class="ic">🚗</span><span>가능 차종·연식<div class="csub">국산차는 지역 → 차종·연식, 수입차는 차종·연식 → 지역 순서로 배정됩니다.</div></span></div>`
    +(B.length?B.map((b,i)=>`<div class="brow"><span>${(p.imported||[]).includes(b.b)?'🌐':'🇰🇷'}</span><b>${esc(b.b)}</b><span class="muted">${esc(yrTxt(b))}</span><button class="btn ghost minibtn" aria-label="빼기" onclick="delBrand(${i})">✕</button></div>`).join(''):'<p class="muted">아직 설정하지 않았습니다. 설정해 두면 맞는 콜이 먼저 옵니다.</p>')
    +`<button class="btn light full" style="margin-top:10px" onclick="brandSheet()">＋ 가능 차종·연식 추가</button></div>`;
  h+=`<div class="card"><div class="ctitle"><span class="ic">🔑</span>현대·기아 핀코드</div>`+[['hk','<span>현대·기아 핀코드 발급<small style="display:block;font-weight:600;color:#64748b;font-size:13px;margin-top:2px">(자동차 제조사로 부터 핀코드 발급 가능한 경우에만 체크해주세요)</small></span>'],['self','자체 추출'],['ext','외부 의뢰']].map(([k,l])=>`<label class="opt ${P[k]?'on':''}"><input type="checkbox" id="pin_${k}" ${P[k]?'checked':''} onchange="savePins()"> ${l}</label>`).join('')+'</div>';
  h+=`<div class="card"><div class="ctitle"><span class="ic">📍</span><span>출동지역<div class="csub">사업장: ${esc(p.address||'미입력')}</div></span></div><div class="chips">${bizChip(p)}${areasOf(p.primaryAreas).map((a,i)=>`<span class="chip">${esc(a)}<button class="chipx" aria-label="${esc(a)} 빼기" onclick="delArea(${i})">✕</button></span>`).join('')}<button class="chip addc" onclick="addArea()">＋ 지역 추가</button></div>${bizChip(p)?'<p class="hint">🏢 사업장이 있는 시·군은 자동으로 출동지역에 들어갑니다 (뺄 수 없어요).</p>':''}${areasOf(p.primaryAreas).length||bizChip(p)?'<p class="hint">✕를 누르면 그 지역이 빠지고, ＋를 누르면 지역을 직접 넣을 수 있습니다.</p>':'<p class="hint">아직 출동지역이 없습니다. ＋로 직접 넣거나 아래 AI 추천을 눌러 주세요.</p>'}
    <button class="btn full" style="margin-top:12px" onclick="aiAreas()">🤖 출동지역 AI 추천 (사업장 40km 안)</button><div id="areaBox"></div></div>`;
  h+=`<div class="card"><div class="ctitle"><span class="ic">🏦</span><span>정산 계좌<div class="csub">소개비를 받을 계좌입니다.</div></span></div>${p.account?`<div class="acct" style="margin-top:0"><div class="bank">${esc(p.bank)} · 예금주 ${esc(p.holder||'-')}</div><div class="num">${esc(p.account)}</div></div>`:'<div class="notice warn" style="margin-top:0">아직 계좌가 없습니다. 소개비를 받으려면 계좌를 넣어 주세요.</div>'}<button class="btn light full" style="margin-top:10px" onclick="acctSheet()">✏️ 정산 계좌 ${p.account?'수정':'등록'}</button></div>`;
  root.innerHTML=h+`<button class="btn ghost full" onclick="driverSignOut()">로그아웃</button>`+homeBot();
}
function delArea(i){const L=areasOf(portalData.profile.primaryAreas),a=L.splice(i,1)[0];saveProf({primaryAreas:L.join(', ')},a+' 지역을 뺐습니다.')}
function addArea(){sheet(`<h3>＋ 출동지역 추가</h3><input id="aa_in" placeholder="예: 강남구 또는 구의동, 성수동" style="font-size:18px" onkeydown="if(event.key==='Enter')addAreaGo()"><p class="hint">여러 곳은 쉼표(,)로 나눠 적어 주세요. 시·구·동 어느 단위든 됩니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" onclick="addAreaGo()">추가</button></div>`);setTimeout(()=>{const e=$('#aa_in');if(e)e.focus()},50)}
function addAreaGo(){const L=areasOf(portalData.profile.primaryAreas),add=areasOf(val('aa_in')).filter(a=>!L.includes(a));if(!add.length){toast('추가할 지역을 적어 주세요.',true);return}closeSheet();saveProf({primaryAreas:L.concat(add).join(', ')},add.join(', ')+' 지역을 넣었습니다.')}
function acctSheet(){const p=portalData.profile||{};
  sheet(`<h3>🏦 정산 계좌 ${p.account?'수정':'등록'}</h3><label>은행</label><input id="pa_bank" value="${esc(p.bank||'')}" placeholder="예: 국민, 카카오뱅크"><label>계좌번호</label><input id="pa_acc" inputmode="numeric" placeholder="새 계좌번호를 모두 입력"><label>예금주</label><input id="pa_holder" value="${esc(p.holder||'')}" placeholder="통장 주인 이름">
    <label>기사 비밀번호 (본인 확인)</label><input id="pa_auth" type="password" inputmode="numeric" maxlength="8" autocomplete="current-password"><p class="hint">이후 지급되는 소개비부터 새 계좌로 들어갑니다. 이미 지급된 소개비에는 영향이 없습니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" onclick="acctGo()">저장</button></div>`);setTimeout(()=>{const e=$('#pa_acc');if(e)e.focus()},50)}
function acctGo(){const x={bank:val('pa_bank').trim(),account:val('pa_acc').trim(),holder:val('pa_holder').trim()};
  if(!x.bank||digits(x.account).length<6||!x.holder){toast('은행 · 계좌번호 · 예금주를 모두 넣어 주세요.',true);return}
  const authPin=val('pa_auth');if(!/^\d{8}$/.test(authPin)){toast('기사 비밀번호 8자리를 입력하세요.',true);return}
  if(!confirm(`정산 계좌를 바꿀까요?\n${x.bank} ${x.account} (${x.holder})`))return;closeSheet();saveProf({payAccount:x,authPin:authPin},'정산 계좌를 저장했습니다.')}
async function saveProf(x,m){let r=null;if(await busy(async()=>{r=await call('profileSave',portalToken,x)})){portalData.profile=r;portalData.partner=!!r.partner;portalData.hasAccount=!!r.account;drawProfile();if(m)toast(m)}else drawProfile()}
function setKind(k){if(!confirm(k==='PARTNER'?'협력업체(소개만)로 바꿀까요?\n출동요청 추천에서 빠집니다.':'출동·소개 기사로 바꿀까요?\n출동요청도 받게 됩니다.')){drawProfile();return}
  saveProf({kind:k},k==='PARTNER'?'협력업체(소개만)로 바꿨습니다.':'출동·소개 기사로 바꿨습니다.')}
function savePins(){saveProf({pins:{hk:$('#pin_hk').checked,self:$('#pin_self').checked,ext:$('#pin_ext').checked}},'핀코드 설정을 저장했습니다.')}
function delBrand(i){const B=(portalData.profile.brands||[]).slice(),b=B.splice(i,1)[0];if(confirm(b.b+' 을(를) 뺄까요?'))saveProf({brands:B},'뺐습니다.')}
function brandSheet(){
  const p=portalData.profile,have={};(p.brands||[]).forEach(b=>have[b.b]=b);
  const yrs=[];for(let y=new Date().getFullYear()+1;y>=1995;y--)yrs.push(y);
  const ys=(id,v,first)=>`<select id="${id}"><option value="">${first}</option>${yrs.map(y=>`<option ${Number(v)===y?'selected':''}>${y}</option>`).join('')}</select>`;
  const list=(L,k)=>L.map((b,i)=>{const o=have[b],id=k+i;return `<div class="bk"><label class="opt ${o?'on':''}" style="margin-top:6px"><input type="checkbox" data-b="${esc(b)}" data-i="${id}" ${o?'checked':''} onchange="const w=this.closest('.bk');w.querySelector('.yr').classList.toggle('hidden',!this.checked);w.querySelector('.opt').classList.toggle('on',this.checked)"> ${esc(b)}</label><div class="yr ${o?'':'hidden'}">${ys('yf_'+id,o&&o.from,'처음부터')}<span>~</span>${ys('yt_'+id,o&&o.to,'현재까지')}</div></div>`}).join('');
  sheet(`<h3>＋ 가능 차종·연식</h3><div class="seg" id="bseg"><button class="on" onclick="bTab('dom',this)">🇰🇷 국산</button><button onclick="bTab('imp',this)">🌐 수입</button></div><div id="b_dom">${list(p.domestic||[],'d')}</div><div id="b_imp" class="hidden">${list(p.imported||[],'m')}</div><p class="hint">브랜드를 체크하면 연식을 고를 수 있습니다. 비워 두면 모든 연식입니다.</p><div class="btn2 eq"><button class="btn ghost" onclick="closeSheet()">닫기</button><button class="btn" onclick="saveBrands()">한 번에 저장</button></div>`);
}
function bTab(k,el){$('#b_dom').classList.toggle('hidden',k!=='dom');$('#b_imp').classList.toggle('hidden',k!=='imp');document.querySelectorAll('#bseg button').forEach(b=>b.classList.toggle('on',b===el))}
function saveBrands(){const B=[];document.querySelectorAll('#sheetbg input[data-b]').forEach(c=>{if(!c.checked)return;const i=c.dataset.i;let f=val('yf_'+i),t=val('yt_'+i);if(f&&t&&Number(f)>Number(t)){const z=f;f=t;t=z}B.push({b:c.dataset.b,from:f,to:t})});closeSheet();saveProf({brands:B},'가능 차종·연식을 저장했습니다.')}
async function aiAreas(){
  const box=$('#areaBox');box.innerHTML='<p class="muted center" style="margin-top:12px">🤖 사업장 주변 시·군·구를 찾는 중…<br>(처음에는 30초쯤 걸릴 수 있습니다)</p>';
  try{const r=await call('profileAreas',portalToken);areaList=r;const cur={};(r.current||[]).forEach(a=>cur[a]=1);
    const g={};r.list.forEach(a=>(g[a.sido]=g[a.sido]||[]).push(a));
    box.innerHTML=r.list.length?`<p class="hint">사업장에서 가까운 순서입니다. 출동할 곳을 모두 고르세요.</p><div class="row" style="margin:6px 0"><button class="btn light minibtn" onclick="document.querySelectorAll('#areaBox input').forEach(c=>c.checked=true)">전체 선택</button><button class="btn light minibtn" onclick="document.querySelectorAll('#areaBox input').forEach(c=>c.checked=false)">전체 해제</button></div>`
      +Object.keys(g).map(sd=>`<div class="dhead">${esc(sd)} ›</div>`+g[sd].map(a=>`<label class="opt" style="padding:10px 12px;margin-top:6px"><input type="checkbox" value="${esc(a.label)}" ${cur[a.label]||cur[a.name]?'checked':''}> ${esc(a.name)} <span class="muted" style="margin-left:auto">${a.km}km</span></label>`).join('')).join('')
      +`<button class="btn green full big" style="margin-top:12px" onclick="saveAreas()">✓ 고른 지역 저장</button>`:'<div class="notice warn">40km 안에서 찾은 지역이 없습니다. 사업장 소재지를 확인해 주세요.</div>';
  }catch(e){box.innerHTML=`<div class="notice err">${esc(e.message)}</div>`}
}
function saveAreas(){const L=[...document.querySelectorAll('#areaBox input:checked')].map(c=>c.value),inList={};(areaList.list||[]).forEach(a=>{inList[a.label]=1;inList[a.name]=1});
  const keep=(areaList.current||[]).filter(a=>!inList[a]);saveProf({primaryAreas:keep.concat(L).join(', ')},'출동지역을 저장했습니다 ('+L.length+'곳).')}
async function drawIntro(){
  mode='intro';header();document.body.classList.add('introbody');
  let info={joinUrl:'',centerPhone:'01024824859'};try{info=await call('introInfo')}catch(e){}
  drawIntro.info=info;introRender();
}
function introRender(){
  const info=drawIntro.info||{},tel=fmtPhone(info.centerPhone||'01024824859'),telD=digits(tel);
  const join=info.joinUrl?`<a class="ipbtn" href="${esc(info.joinUrl)}" target="_top">📝 지금 가입하기</a>`:'<div class="ipbtn" style="opacity:.6">가입 링크는 콜센터에 문의해 주세요</div>';
  const vid=info.videoUrl?`<a class="ipvid" href="${esc(info.videoUrl)}" target="_blank" rel="noopener"><span class="pl">▶</span><span><b>1분 영상으로 보기</b><small>소개기사 · 출동기사 화면이 실시간으로 함께 바뀌는 모습</small></span></a>`:'';
  const demo=info.demoUrl?`<a class="ipvid" href="${esc(info.demoUrl)}" target="_top" style="margin-top:8px"><span class="pl">🕹</span><span><b>직접 눌러 보며 체험하기</b><small>소개기사 · 출동기사 화면을 PC에서 나란히</small></span></a>`:'';
  const W='<span class="lvw w-wk">출동기사</span>',R='<span class="lvw w-ref">소개기사</span>',A='<span class="lvw w-ai">AI</span>';
  const steps=[[R,'문자 한 통','못 가는 콜을 콜센터 번호로 보냄'],[A,'최적의 기사 매칭','지역 · 차종 · 성사율을 보고 출동요청 문자'],[W,'1분 30초 안에 수락','수락하는 순간 소개기사에게 진행 링크 문자'],[W,'고객 통화','소개기사 화면: 📞 고객과 통화 중'],[W,'출동','소개기사 화면: 🚗 현장으로 이동 중'],[W,'완료보고','금액만 넣으면 입금액 · 소개비 자동 계산'],[W,'순익의 15% 입금','계좌 복사 → 「입금했어요」 한 번'],[A,'월말 소개비 입금','소개기사 계좌로 순익의 10%를 정확하게']];
  const m=n=>Number(n).toLocaleString('ko-KR');
  const cs=(t,sub,amt,parts,nt)=>{const pr=amt-parts;return `<div class="ipcase"><div class="t">💡 ${t}<small>${sub}</small></div>
    <div class="eq"><span>작업 ${m(amt)}</span>−<span>부품 ${m(parts)}</span>=<span class="p">순익 ${m(pr)}</span></div>
    <div class="sp3"><div class="c-w">출동기사<b>${m(pr*.85)}원</b></div><div class="c-r">소개비 10%<b>${m(pr*.10)}원</b></div><div class="c-o">운영 5%<b>${m(pr*.05)}원</b></div></div><div class="nt">${nt}</div></div>`};
  root.innerHTML=`<div class="ip">
  <div class="iptop">
    <div class="ipbrand"><div class="iplogo">🔑</div><div><b>전국24시 <i>KEY114</i></b><small>자동차키 협력기사 네트워크</small></div></div>
    <div class="ipslogan">모든 콜이 가치가 되는 협력 네트워크</div>
    <h1 style="margin-top:8px">못 가는 콜은 <em>소개비</em>로,<br>갈 수 있는 콜은 <em>출동 수익</em>으로</h1>
    <p class="iplead">멀어서 · 작업이 어려워서 못 가는 콜도<br>이제 그냥 흘려보내지 마세요.</p>
    <div class="ippills"><span>📱 앱 설치 없음</span><span>📍 내 지역·차종만</span><span>💰 순익의 15%만</span></div>
    ${vid}${demo}${join.replace('ipbtn','ipbtn ipbtn-top')}
  </div>
  <div class="ipsec"><div class="ipk">한눈에 보기</div><h2>콜은 <em>딱 두 가지</em>입니다</h2>
    <div class="iptwo">
      <div><div class="q">📍 멀어서 못 가는 콜<br>🔧 작업이 어려운 콜</div><div class="ar">↓ 넘기면</div><div class="a" style="color:#b45309">💰 소개비</div><div class="s">출동하지 않아도<br>순익의 10%</div></div>
      <div class="g"><div class="q">🚗 갈 수 있는 콜<br>🔑 자신 있는 콜</div><div class="ar">↓ 받으면</div><div class="a" style="color:#15803d">🚗 출동 수익</div><div class="s">순익의 85%가<br>기사님 몫</div></div>
    </div>
    <p class="ipsub">한 사람이 두 가지를 모두 할 수 있습니다. 오늘은 넘기고, 내일은 받으세요.</p>
  </div>
  <div class="ipsec"><div class="ipk">시작하는 방법</div><h2>콜센터 번호로 <em>문자 한 통</em>이면 끝</h2>
    <p class="ipsub">못 가는 콜은 <b>지역 · 차종 · 연식 · 요청 · 고객 번호</b>를 한 줄로 적어 보내 주세요. 순서·띄어쓰기는 자유롭게 써도 AI가 알아서 읽습니다.</p>
    <div class="ipcard"><b>✉️ 콜 넘기는 방법</b><p class="ipsub" style="margin-top:6px">콜센터 번호로 문자 한 통이면 됩니다.<br><span class="ipex">서울 마포구 모닝 23년 스마트키분실<br>010-1234-5678</span><br>출동기사가 수락하면 진행 상황 링크가 문자로 와서, 끝날 때까지 실시간으로 볼 수 있습니다.</p></div>
    <div class="ipflow">${[['✉️','문자 보내기','소개기사'],['🤖','AI 접수','자동 분석'],['🚗','기사 배정','지역·차종 맞춤'],['📡','실시간 공유','끝날 때까지']].map(x=>`<div><div class="e">${x[0]}</div><b>${x[1]}</b><span>${x[2]}</span></div>`).join('<i>›</i>')}</div>
    ${telD?`<a class="ipbtn" style="background:linear-gradient(180deg,#1d6fe0,#1450b8);box-shadow:0 8px 20px rgba(29,95,214,.35)" href="sms:${esc(telD)}" target="_top">✉️ 콜센터로 콜 문자 보내기</a>`:''}
  </div>
  <div class="ipsec"><div class="ipk">진행 상황 공유</div><h2>작업이 끝날 때까지 <em>실시간</em>으로</h2>
    <p class="ipsub">출동기사가 수락하면 소개기사에게 <b>진행 링크가 문자로</b> 옵니다. 그다음부터는 출동기사가 버튼을 누를 때마다 소개기사 화면이 <b>바로 바뀝니다.</b></p>
    <div class="ipmir"><div><small>🔑 출동기사가 누르면</small>🚗 즉시 출동</div><i>→</i><div><small>🤝 소개기사 화면에 바로</small>🚗 출동 중</div></div>
    <div class="iplive">${steps.map((s,i)=>`<div class="lv2"><span class="n">${i+1}</span><div><b>${s[0]}${s[1]}</b><span>${s[2]}</span></div></div>`).join('')}</div>
  </div>
  <div class="ipsec"><div class="ipk">정산 방법</div><h2>순익 기준, <em>투명하게</em> 나눕니다</h2>
    <div class="ipmoney"><small>순익(작업금액 − 부품비) 나누기</small>
      <div class="ipbar"><div class="b85">출동기사 85%</div><div class="b10">10</div><div class="b5">5</div></div>
      <div class="iplg"><span>🟩 출동기사</span><span>🟨 소개기사 10%</span><span>🟦 운영 5%</span></div></div>
    ${cs('사례 1 · 모닝 2018년 폴딩 리모컨키','서울 강남구 논현동',170000,20000,'출동기사는 순익의 15%(22,500원)를 콜센터에 입금 → 월말에 소개기사에게 15,000원')}
    ${cs('사례 2 · 벤츠 차문 잠김(개문)','서울 강남구 삼성동 · 부품비 없음',150000,0,'부품비가 없으면 작업금액이 곧 순익입니다.')}
  </div>
  <div class="ipsec"><div class="ipk">이런 점이 편합니다</div><h2>현장 기사님 눈높이로</h2>
    <div class="ipgrid">${[['📍','내 지역·차종만','출동지역(AI 추천)과 가능 차종·연식에 맞는 콜이 먼저 옵니다.'],['🔒','고객 번호 보호','고객 번호는 수락한 기사님께만 보입니다.'],['📌','홈 화면 바로가기','한 번 추가하면 앱처럼, 늘 최신 버전으로.',1],['🔄','새 버전 알림','업데이트가 나오면 버튼 한 번으로.',1],['🚫','출동불가능','쉬는 날 · 개인 일정 때 켜 두세요. 콜이 오지 않습니다.'],['📊','월별 명세','출동·소개 건수, 성사율, 확정·예상 수익.']].map(x=>`<div><div class="e">${x[0]}</div><b>${x[1]}${x[3]?'<em class="ipnew">v10.2</em>':''}</b><span>${x[2]}</span></div>`).join('')}</div>
  </div>
  <div class="ipsec"><div class="ipk">가입 방법</div><h2>가입은 <em>사진 한 장</em>이면 됩니다</h2>
    <div class="ipjoin">${[['🔗','가입 링크 열기','아래 버튼 누르기'],['📷','사업자등록증 촬영','AI가 자동 입력'],['✅','승인 후 시작','전용 링크가 문자로']].map(x=>`<div><div class="e">${x[0]}</div><b>${x[1]}</b><span>${x[2]}</span></div>`).join('')}</div>
    <div class="ipcard ipfaq">${[['앱을 설치해야 하나요?','아니요. 문자로 받은 링크를 누르면 바로 열립니다.'],['콜을 받기 어려우면요?','「패스」를 누르면 다른 기사님께 넘어갑니다.'],['소개비는 언제 받나요?','성사된 콜의 순익 10%를 매월 말 합산해 입금해 드립니다.'],['금액을 잘못 입력했어요.','입금 확인 전까지는 직접 고칠 수 있습니다.']].map(x=>`<div class="q">${x[0]}</div><div class="a">${x[1]}</div>`).join('')}</div>
  </div>
  <div class="ipcta"><div class="ipbrand" style="justify-content:center"><div class="iplogo">🔑</div><div style="text-align:left"><b>전국24시 <i>KEY114</i></b><small>자동차키 협력기사 네트워크</small></div></div>
    <h2>모든 콜이 가치가 되는<br>협력 네트워크</h2><p>못 가는 콜은 소개비로, 갈 수 있는 콜은 출동 수익으로.<br>문자 한 통으로 시작하고, 진행은 실시간으로 함께 확인합니다.</p>${info.videoUrl?`<a class="ipbtn2" href="${esc(info.videoUrl)}" target="_blank" rel="noopener">▶ 1분 영상 다시 보기</a>`:''}${join}
    ${telD?`<a class="ipbtn2" href="tel:${esc(telD)}" target="_top">📞 문의 ${esc(tel)}</a>`:''}
    <div class="ipfoot">전국24시 키114 · 스마트키 제작 · 차문 잠김 OPEN</div></div>
  </div>`;
}

/* ───── 회원 가입 (?join): 사업자등록증 사진 → AI 자동 입력 ───── */
let J={};
/* v16.5.1 「내 기사 화면 찾기」: 기사 앱이 이 휴대폰의 기사 화면을 모를 때 (관리자 로그인 대신)
 * · 휴대폰 번호 → 인증번호 문자 → 앱 안에서 입력 → 맞으면 앱이 기사 화면을 기억하고 바로 엶 (문자 링크가 다른 브라우저로 열려도 상관없음) */
let findTel='',findBusy=false,findNeedPin=false;
function drawFind(step,msg){header();
  if(step==='code'){root.innerHTML=`<div class="card center fnd"><h2>인증번호를 넣어 주세요</h2><p class="muted">등록·승인된 번호라면 인증 문자가 발송됩니다.<br>문자로 받은 <b>숫자 6자리</b> (5분 유효)</p>
    <input id="fcode" class="fin" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000">
    <div id="findNewPin" class="hidden"><p class="hint">최초 인증입니다. 앞으로 사용할 비밀번호를 설정해 주세요.</p><label>새 비밀번호 (8자리)</label><input id="findPin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"><label>새 비밀번호 확인</label><input id="findAgain" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"></div>
    ${msg?`<p class="err">${esc(msg)}</p>`:''}<button class="btn full" style="margin-top:12px" onclick="findCheck()">확인</button>
    <button class="btn ghost full" style="margin-top:8px" onclick="if(!findBusy)drawFind('tel')">번호 다시 넣기 · 다시 받기</button></div>`;findNeedPin=false;setTimeout(()=>{const e=$('#fcode');if(e)e.focus()},200);k114Ready();return}
  findNeedPin=false;root.innerHTML=`<div class="card center fnd"><h2>내 기사 화면 찾기</h2><p class="muted">가입할 때 등록한 휴대폰 번호를 입력해 주세요.</p>
    <label class="fl">휴대폰 번호</label><input id="ftel" class="fin" type="tel" inputmode="numeric" maxlength="13" placeholder="010-0000-0000" value="${esc(findTel)}">
    ${msg?`<p class="err">${esc(msg)}</p>`:''}<button class="btn full" style="margin-top:12px" onclick="findStart()">인증번호 받기</button>
    <p class="hint">같은 번호는 3분에 한 번 요청할 수 있습니다. 문자가 오지 않으면 등록 번호를 콜센터에 확인해 주세요.</p>
    </div>`;k114Ready();}
function fmtTelC(t){t=String(t||'').replace(/\D/g,'');return t.length===11?t.slice(0,3)+'-'+t.slice(3,7)+'-'+t.slice(7):t}
function findNav(q){try{framePost({k114nav:q})}catch(e){}}
async function findStart(){if(findBusy)return;const t=String(val('ftel')).replace(/\D/g,'');if(!/^010\d{8}$/.test(t)){drawFind('tel','휴대폰 번호를 확인해 주세요.');return}findTel=t;
  findBusy=true;try{if(await busy(async()=>{await call('findStart',t)}))drawFind('code')}finally{findBusy=false}}
async function findCheck(){if(findBusy)return;const c=String(val('fcode')).trim();if(!/^\d{6}$/.test(c)){toast('숫자 6자리를 입력해 주세요.',true);return}
  const pin=findNeedPin?val('findPin'):'';
  if(findNeedPin&&(!/^\d{8}$/.test(pin)||pin!==val('findAgain'))){toast('동일한 비밀번호 8자리를 입력해 주세요.',true);return}
  findBusy=true;try{
    let r=null;if(!await busy(async()=>{r=await call('findCheck',findTel,c,pin)})||!r)return;
    if(r.needPin){findNeedPin=true;$('#findNewPin').classList.remove('hidden');$('#findPin').focus();return}
    if(!r.d||!r.url)return;
    root.innerHTML=`<div class="card center fnd"><h2>기사 화면을 찾았습니다</h2><p class="muted">비밀번호로 로그인하면 기존 기사 화면을 이용할 수 있습니다.</p><a class="btn full" href="${esc(r.url)}" target="_top" rel="noopener">내 기사 화면 열기</a></div>`;
    // Do not save an account as the installed app home before its PIN login succeeds.
    try{framePost({k114nav:'?d='+encodeURIComponent(r.d)})}catch(e){}
  }finally{findBusy=false}}
/* ───── v16.7.1 지역기사 모집 홍보 페이지 (?area=1) ─────
   · 서버(areaPage)는 승인된 기사들의 출동지역 이름 목록만 보냄 (이름 · 번호 없음)
   · 화면이 시·군·구 경계(통계청 2018 · 관리자 「출동 가능 지역」 지도와 같은 자료)를 불러와 칸마다 기사가 있는지 계산
   · 빨강 = 출동기사 없음(신청 가능) · 파랑 = 출동기사 있음(협력 가능) · 누른 칸 = 초록 → 그 지역으로 가입 신청
   · 관리자 설정 › 지역기사 홍보의 「문자 문구 복사」도 같은 계산(kpCalc)을 씀 */
const KP_URLS=['https:\/\/cdn.jsdelivr.net/gh/southkorea/southkorea-maps@master/kostat/2018/json/skorea-municipalities-2018-topo-simple.json','https:\/\/raw.githubusercontent.com/southkorea/southkorea-maps/master/kostat/2018/json/skorea-municipalities-2018-topo-simple.json'];
const KP_SDN={'11':['서울','서울시','서울특별시'],'21':['부산','부산시','부산광역시'],'22':['대구','대구시','대구광역시'],'23':['인천','인천시','인천광역시'],'24':['광주','광주광역시'],'25':['대전','대전시','대전광역시'],'26':['울산','울산시','울산광역시'],'29':['세종','세종시','세종특별자치시'],'31':['경기','경기도'],'32':['강원','강원도','강원특별자치도'],'33':['충북','충청북도'],'34':['충남','충청남도'],'35':['전북','전라북도','전북특별자치도'],'36':['전남','전라남도'],'37':['경북','경상북도'],'38':['경남','경상남도'],'39':['제주','제주도','제주특별자치도']};
const kpSd=w=>{w=String(w||'').replace(/\s/g,'');for(const k in KP_SDN)if(KP_SDN[k].includes(w))return k;return ''};
const kpNm=n=>String(n).replace(/^(.+?[시])(.+[구])$/,'$1 $2');
let kpGeo=null,kpGeoP=null,kpD=null,kpR=null,kpSel=-1,kpFE=[];
function kpScript(u){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
/** 시·군·구 경계 불러오기 (브라우저가 기억 · 처음 한 번만 약 550KB) */
function kpLoad(){
  if(kpGeo)return Promise.resolve(kpGeo);if(kpGeoP)return kpGeoP;
  kpGeoP=(async()=>{
    if(!window.topojson){try{await kpScript('https:\/\/cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js')}catch(e){await kpScript('https:\/\/unpkg.com/topojson-client@3.1.0/dist/topojson-client.min.js')}}
    let topo=null;for(const u of KP_URLS){try{const r=await fetch(u);if(r.ok){topo=await r.json();break}}catch(e){}}
    if(!topo)throw new Error('지도 자료를 불러오지 못했습니다');
    const g=topojson.feature(topo,Object.values(topo.objects)[0]);
    g.features.forEach(f=>{const p=f.properties;p.sd=String(p.code).slice(0,2);if(p.name==='군위군')p.sd='22';p.sdn=(KP_SDN[p.sd]||[''])[0];p.full=p.sdn+' '+kpNm(p.name)});
    return kpGeo=g})();
  kpGeoP.catch(()=>{kpGeoP=null});return kpGeoP;
}
/** 지역 이름 한 개 → 시·군·구 칸 번호들 (관리자 지도 areaCodes와 같은 규칙) · 못 찾으면 null */
function kpCodes(F,tok,ctx,AR){
  let t=String(tok).replace(/\s+/g,' ').trim(),sdf='';if(!t)return [];if(t==='전국')return F.map(p=>p.code);
  const ps=t.split(' ');if(ps.length>1&&kpSd(ps[0])){sdf=kpSd(ps[0]);t=ps.slice(1).join('')}else t=t.replace(/\s/g,'');
  if(!sdf&&kpSd(t))return F.filter(p=>p.sd===kpSd(t)).map(p=>p.code);
  if(sdf&&!t)return F.filter(p=>p.sd===sdf).map(p=>p.code);
  const C=F.filter(p=>!sdf||p.sd===sdf),tries=[p=>p.name===t||p.name===t+'시'||p.name===t+'군'||p.name===t+'구',p=>p.name.startsWith(/시$/.test(t)?t:t+'시'),p=>p.name.endsWith(t)||p.name.endsWith(t+'구'),p=>t.length>=2&&p.name.includes(t)];
  for(const fn of tries){let m=C.filter(fn);if(!m.length)continue;const sds=[...new Set(m.map(p=>p.sd))];if(sds.length>1&&ctx.size){const k=m.filter(p=>ctx.has(p.sd));if(k.length)m=k}return m.map(p=>p.code)}
  const w=String(tok).replace(/\s+/g,' ').trim(),q=(kpSd(w.split(' ')[0])?w:((KP_SDN[[...ctx][0]]||[''])[0]+' '+w)).replace(/\s+/g,' ').trim(),r=AR&&AR[q];   /* 동·읍·면 이름: 관리자 지도에서 한 번 찾아 둔 것 */
  if(r&&r.length>=2){const sd=kpSd(r[0])||[...ctx][0]||'',a=String(r[1]||'').replace(/\s/g,''),b=a+String(r[2]||'').replace(/\s/g,'');
    let m=F.filter(p=>(!sd||p.sd===sd)&&p.name===b);if(!m.length)m=F.filter(p=>(!sd||p.sd===sd)&&(p.name===a||p.name.startsWith(a)));return m.map(p=>p.code)}
  return null;
}
/** 칸마다 기사가 있는지 → { cov:Set, red:[props], total, covered } */
function kpCalc(d,geo){
  const F=geo.features.map(f=>f.properties),cov=new Set();
  (d.list||[]).forEach(x=>{const ctx=new Set();if(x.h){const k=kpSd(x.h);if(k)ctx.add(k)}
    (x.a||[]).concat(x.c||[]).forEach(w=>{const s=kpSd(String(w).split(/\s/)[0]);if(s)ctx.add(s)});
    (x.a||[]).concat(x.c||[]).forEach(w=>{const c=kpCodes(F,w,ctx,d.ar||{});if(c)c.forEach(k=>cov.add(k))})});
  const red=F.filter(p=>!cov.has(p.code));
  return {cov,red,total:F.length,covered:F.length-red.length};
}
/** 시·도별 미등록 지역 (많은 시·도부터) */
function kpGroups(red){const G={};red.forEach(p=>(G[p.sdn]=G[p.sdn]||[]).push(p));return Object.keys(G).map(k=>({sd:k,L:G[k]})).sort((a,b)=>b.L.length-a.L.length)}
/* 지도 그리기: 경도 · 위도 → 화면 좌표 (400 × 430) */
const KP_X0=124.6,KP_Y1=38.65,KP_KX=Math.cos(36*Math.PI/180),KP_S=400/((131-124.6)*KP_KX);
function kpPath(g){let d='',best=0,bb=null;
  const ring=r=>{let s='',lx=1e9,ly=1e9,n=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    r.forEach(p=>{const x=(p[0]-KP_X0)*KP_KX*KP_S,y=(KP_Y1-p[1])*KP_S;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(Math.abs(x-lx)+Math.abs(y-ly)<1.1)return;s+=(n?'L':'M')+x.toFixed(1)+','+y.toFixed(1);lx=x;ly=y;n++});
    if(n>2&&r.length>best&&x0<400){best=r.length;bb=[(x0+x1)/2,(y0+y1)/2]}return n>2?s+'Z':''};
  (g.type==='MultiPolygon'?g.coordinates:[g.coordinates]).forEach(pl=>pl.forEach(r=>d+=ring(r)));
  return {d,c:bb||[0,0]}}
async function drawArea(){
  mode='area';header();document.body.classList.add('kpbody');
  root.innerHTML=`<div class="kp"><div class="kphero" style="padding-top:60px;text-align:center;color:#94a3b8">전국 출동 지도를 불러오는 중…</div></div>`;
  const gp=kpLoad().catch(e=>null);
  try{kpD=await call('areaPage')}catch(e){root.innerHTML=`<div class="kp"><div class="kphero"><h1>잠시 후 다시 열어 주세요</h1><p class="kplead">${esc(e.message||'')}</p></div></div>`;return}
  if(!kpD.on){root.innerHTML=`<div class="kp"><div class="kphero"><span class="kpbadge">전국24시 KEY114</span><h1>지금은 모집 안내를<br>준비하고 있어요</h1><p class="kplead">서비스 소개와 가입은 아래에서 하실 수 있어요.</p>${kpD.introUrl?`<a class="kpbtn" href="${esc(kpD.introUrl)}" target="_top">서비스 소개 보기</a>`:''}<a class="kptel" href="tel:${esc(digits(kpD.centerPhone))}" target="_top">문의 ${esc(fmtPhone(kpD.centerPhone))}</a></div></div>`;return}
  const geo=await gp;
  kpR=geo?kpCalc(kpD,geo):null;kpSel=-1;kpRender();
  if(!geo){const m=$('#kpMap');if(m)m.innerHTML='<div class="ld">지도 자료를 불러오지 못했어요.<br><button class="kpbtn2" style="margin:12px auto 0;padding:0 18px;background:none" onclick="drawArea()">다시 불러오기</button></div>'}
}
function kpYt(u){const m=/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/.exec(String(u||''));return m?m[1]:''}
function kpRender(){
  const D=kpD,R=kpR,n=D.n||0,tot=R?R.total:250,cov=R?R.covered:0,red=R?R.red.length:0,pct=tot?Math.round(cov/tot*1000)/10:0;
  const at=dt(D.at),stamp=at?`${at.getMonth()+1}/${at.getDate()} ${pad(at.getHours())}:${pad(at.getMinutes())}`:'';
  const tel=fmtPhone(D.centerPhone||''),yt=kpYt(D.videoUrl);
  const vid=D.videoUrl?`<div class="kpsec"><h2>1분이면 이해되는 KEY114</h2><a class="kpvid" href="${esc(D.videoUrl)}" target="_blank" rel="noopener" ${yt?`style="background-image:url('https://img.youtube.com/vi/${yt}/hqdefault.jpg')"`:''}><span class="pl">▶</span><small>KEY114 서비스 소개 영상</small></a><p class="kpsub">버리던 콜이 돈이 됩니다. 넘기는 기사도, 받는 기사도 남는 장사.</p></div>`:'';
  kpFE=kpGeo?kpGeo.features.map(f=>Object.assign(kpPath(f.geometry),{p:f.properties,red:!R.cov.has(f.properties.code)})):[];
  const G=R?kpGroups(R.red):[];
  root.innerHTML=`<div class="kp">
  <div class="kptop"><div class="kpbr"><div class="lg">🔑</div><div><b>전국 24시 KEY114</b><small>협력기사 모집</small></div></div><span class="kplive"><i></i>실시간 ${esc(stamp)}</span></div>
  <div class="kphero"><span class="kpbadge">출동기사 미등록 지역 ${red}곳 모집 중</span>
    <h1>지도 위 <span class="r">빨간색</span>,<br>기사님에게는<br>수익의 <span class="g">초록불</span>입니다!</h1>
    <p class="kplead">현재 <b>${n}명</b>의 협력기사와 함께 전국 ${tot}개 시·군·구 중 <b>${cov}개 지역</b>의 출동망을 확보했습니다.</p>
    <div class="kpst"><div><b>${n}</b>협력기사</div><div class="bl"><b>${cov}</b>출동 가능 지역</div><div class="rd"><b>${red}</b>남은 지역</div></div>
    <div class="kppr"><div class="t"><span>전국 출동 네트워크 완성까지</span><b>앞으로 ${red}곳!</b></div><div class="bar"><i style="width:${pct}%"></i></div><small>${tot}곳 중 ${cov}곳 확보 · ${pct}% 완성</small></div></div>
  ${vid}
  <div class="kpsec alt" id="kpMapSec"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2>출동 가능 지역 (실시간)</h2><span class="kpsub" style="margin:0">${esc(stamp)} 기준</span></div>
    <div class="kplg"><span><i style="background:#ef4444"></i>신청 가능 · 선점 기회</span><span><i style="background:#3b82f6"></i>협력 가능 · 기사 활동 중</span><span><i style="background:#22c55e"></i>내가 고른 지역</span></div>
    <div class="kpmap" id="kpMap">${kpGeo?`<svg viewBox="0 0 400 430" role="img" aria-label="전국 시군구 출동 가능 지역 지도" onclick="kpTap(event)">${kpFE.map((f,i)=>`<path data-i="${i}" class="${f.red?'r':'b'}" d="${f.d}"></path>`).join('')}<g id="kpMk"></g></svg><span class="hint">지도에서 내 지역을 눌러 보세요</span>`:'<div class="ld">지도를 불러오는 중…</div>'}</div>
    <div class="kpfind"><input id="kpQ" list="kpNames" placeholder="지역 이름으로 찾기 (예: 김천)" onkeydown="if(event.key==='Enter')kpFind()"><button onclick="kpFind()">찾기</button></div>
    <datalist id="kpNames">${kpFE.map(f=>`<option value="${esc(f.p.full)}">`).join('')}</datalist>
    <div id="kpPan">${kpPanel()}</div></div>
  <div class="kpsec">
    <div class="kpcard r"><h3>🔴 빨간색 지역 — 선점의 기회!</h3><p>아직 등록된 출동기사가 없는 지역입니다. 남들보다 먼저 가입하고 지역을 선점하면 출동 콜을 배정받는 데 유리할 수 있습니다.</p></div>
    <div class="kpcard b"><h3>🔵 파란색 지역 — 협력의 기회!</h3><p>이미 활동 중인 기사가 있다고 해서 늦은 것은 아닙니다. 기존 기사의 작업 중, 휴가, 출동 불가 등의 상황에도 출동 기회가 주어집니다.</p></div>
    <div class="kpcard p"><h3>🚘 수입차키 전문 기사님이라면 더욱 주목!</h3><p>전국 협력기사들이 자체적으로 해결하기 어려운 수입차키 제작 요청도 KEY114를 통해 연결됩니다.</p><p>특히 해당 지역에서 수입차키 제작이 가능한 <b>유일한 협력기사</b>라면, 전국 네트워크를 통해 접수되는 해당 지역의 수입차 콜을 단독으로 배정받을 기회가 생깁니다.</p><p style="color:#c4b5fd">기사님의 전문 기술이 전국적인 영업망을 만나 더 많은 출동 수익으로 이어질 수 있습니다.</p></div></div>
  ${G.length?`<div class="kpsec" style="padding-top:4px"><h2>출동기사 미등록 지역 <span class="r">${red}곳</span></h2><p class="kpsub">지역 이름을 누르면 지도에서 바로 확인하고 신청할 수 있어요</p>
    ${G.map(g=>`<div class="kpgrp"><div class="gh">🔴 ${esc(g.sd)}<em>${g.L.length}곳</em></div><div class="kpchips">${g.L.map(p=>`<button data-c="${esc(p.code)}" onclick="kpPick('${esc(p.code)}',1)">${esc(kpNm(p.name))}</button>`).join('')}</div></div>`).join('')}</div>`:''}
  <div class="kpend"><p class="kpq">콜이 들어오고 나서 가입하시겠습니까?<br><span>미리 가입하고 출동 기회를 잡으시겠습니까?</span></p>
    <div class="kp4"><div class="a"><b>빨간색</b>은<br>선점의 기회!</div><div class="b"><b>파란색</b>은<br>협력의 기회!</div><div class="c"><b>수입차 전문 기술</b>은<br>차별화의 기회!</div><div class="d"><b>어느 지역이든</b><br>새로운 수익의 기회!</div></div>
    <div class="kpsl"><b>기술은 기사님이, 전국 영업망은 KEY114가!</b><br>혼자서는 지역 업체지만, 함께하면 전국 네트워크가 됩니다.<br>전국 24시 KEY114와 함께 영업의 범위를 넓혀 보세요!</div>
    ${D.joinUrl?`<a class="kpbtn" href="${esc(D.joinUrl)}" target="_top">협력기사 가입 신청하기</a>`:''}
    ${D.introUrl?`<a class="kpbtn2" href="${esc(D.introUrl)}" target="_top">서비스 소개 자세히 보기</a>`:''}
    ${tel?`<a class="kptel" href="tel:${esc(digits(tel))}" target="_top">📞 문의 ${esc(tel)}</a>`:''}
    <p class="kpsub" style="text-align:center;margin-top:10px">${esc(VERSION)}</p></div></div>`;
}
function kpPanel(){
  if(kpSel<0||!kpFE[kpSel])return `<div class="kppan n">지도나 아래 목록에서 내 지역을 누르면<br>바로 가입 신청할 수 있어요</div>`;
  const f=kpFE[kpSel],p=f.p,r=f.red,nm=kpNm(p.name),url=kpD.joinUrl?kpD.joinUrl+'&area='+encodeURIComponent(p.full):'';
  return `<div class="kppan ${r?'r':'b'}"><div class="h"><b>${esc(p.full)}</b><span class="bd">${r?'신청 가능':'협력 가능'}</span></div>
    <p>${r?'아직 출동기사가 없는 지역입니다. 지금 가입하면 이 지역의 첫 출동기사가 되어 출동 콜을 배정받는 데 유리할 수 있습니다.':'이미 활동 중인 기사가 있는 지역입니다. 기존 기사의 작업 중 · 휴가 · 출동 불가 때에도 출동 기회가 주어지고, 못 가는 콜은 넘겨서 소개비를 받을 수 있습니다.'}</p>
    ${url?`<a class="kpgo" href="${esc(url)}" target="_top">${esc(nm)} ${r?'선점 · 바로 가입 신청':'협력기사로 가입 신청'} →</a><small>희망 출동지역 「${esc(p.full)}」 · 가입 신청서에 미리 들어가요</small>`:`<small>가입 링크는 콜센터에 문의해 주세요</small>`}</div>`;
}
function kpTap(e){const t=e.target&&e.target.closest?e.target.closest('path[data-i]'):null;if(t)kpSelect(Number(t.dataset.i),0)}
function kpPick(code,scroll){const i=kpFE.findIndex(f=>String(f.p.code)===String(code));if(i>=0)kpSelect(i,scroll)}
function kpSelect(i,scroll){
  const svg=$('#kpMap svg');if(!svg||!kpFE[i])return;
  const o=svg.querySelector('path.s');if(o)o.setAttribute('class',kpFE[Number(o.dataset.i)].red?'r':'b');
  kpSel=i;const el=svg.querySelector(`path[data-i="${i}"]`);if(el){el.setAttribute('class','s');el.parentNode.insertBefore(el,$('#kpMk'))}   /* 고른 칸을 맨 위로 (테두리가 가려지지 않게) */
  const c=kpFE[i].c;$('#kpMk').innerHTML=`<circle class="kpring" cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="6"></circle><circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3" fill="#fff"></circle>`;
  document.querySelectorAll('.kpchips button').forEach(b=>b.classList.toggle('s',b.dataset.c===String(kpFE[i].p.code)));
  $('#kpPan').innerHTML=kpPanel();
  if(scroll){const s=$('#kpMapSec');if(s)s.scrollIntoView({behavior:'smooth',block:'start'})}
}
function kpFind(){const q=String(val('kpQ')||'').replace(/\s/g,'');if(!q)return;
  const sc=f=>{const a=f.p.full.replace(/\s/g,''),b=f.p.name;return a===q?0:b===q||b===q+'시'||b===q+'군'||b===q+'구'?1:a.endsWith(q)?2:a.includes(q)?3:9};
  let best=-1,bs=9;kpFE.forEach((f,i)=>{const s=sc(f);if(s<bs){bs=s;best=i}});
  if(best<0)return toast('그 이름의 지역을 찾지 못했어요.',true);kpSelect(best,0);const q2=$('#kpQ');if(q2)q2.blur()}
function drawJoin(step){
  mode='join';header();if(step)J.step=step;if(!J.step)J.step='choose';
  if(J.step==='choose'||J.step==='reading'){J.step='form';J.v=J.v||{};}
  if(J.step==='done'){root.innerHTML=`<div class="card center"><div style="font-size:50px">🎉</div><h2>가입 신청을 보냈습니다</h2><p>콜센터에서 확인한 뒤 승인하면<br><b>내 전용 링크</b>를 문자로 보내 드립니다.</p><p class="muted">승인 문자가 오지 않으면 내 기사 화면 찾기를 이용해 주세요. 승인 후 출동지역·가능 차종·정산 계좌를 설정할 수 있습니다.</p></div>`;return}
  const v=J.v||{},un=v.unsure||[],ai=!!J.ai;
  const F=(k,l,ph,o)=>{const chk=ai&&(!v[k]||un.includes(k)),cls=ai?(chk?'chk':'ok'):'';
    return `<label>${l}${ai?(chk?'<span class="tag chk">확인 필요</span>':'<span class="tag ok">자동 입력</span>'):''}</label><input id="j_${k}" class="${cls}" value="${esc(v[k]||'')}" placeholder="${esc(ph||'')}" ${o||''}>`};
  let h=`<h2>📝 회원 정보 확인</h2>`;
  if(ai)h+=`<div class="notice ok">✓ 사진에서 읽었습니다. <b>초록색</b>은 자동 입력, <b style="color:#8a5a00">노란색</b>은 한 번 더 확인해 주세요.</div>`;
  if(v.nts)h+=`<div class="notice ${v.nts.ok?'ok':'err'}">🏛 국세청 조회: <b>${esc(v.nts.text||'')}</b>${v.nts.ok?' ✓':''}</div>`;
  const ja=v.area!=null?v.area:(document.body.dataset.area||'');   /* v16.7.1 홍보 페이지에서 고른 지역 */
  h+=`<div class="card jf">${J.img?`<img src="${J.img}" alt="사업자등록증" style="width:100%;max-height:180px;object-fit:contain;border-radius:10px;background:#f6f8fb">`:''}
    ${F('bizNo','사업자 등록번호','123-45-67890','inputmode="numeric"')}${F('bizName','상호','전국24시 키114')}${F('ceo','대표자 *','홍길동')}${F('address','사업장 소재지','서울 마포구 양화로 45')}${F('bizType','업태 · 종목','서비스 · 열쇠')}
    <label>희망 출동지역 ${ja?'<span class="tag ok">지도에서 고름</span>':''}</label><input id="j_area" value="${esc(ja)}" placeholder="예) 경북 김천시 (승인 뒤 내 프로필에서 더 고를 수 있어요)">
    <label>휴대폰 번호 *</label><input id="j_phone" type="tel" inputmode="numeric" value="${esc(v.phone||'')}" placeholder="010-0000-0000">
    <label>가입 유형 *</label>
    <label class="opt ${v.kind!=='PARTNER'?'on':''}"><input type="radio" name="jk" value="DRIVER" ${v.kind!=='PARTNER'?'checked':''} onchange="optOn('jk')"> 🔑 출동·소개 기사 <span class="muted" style="margin-left:auto">출동 + 소개</span></label>
    <label class="opt ${v.kind==='PARTNER'?'on':''}"><input type="radio" name="jk" value="PARTNER" ${v.kind==='PARTNER'?'checked':''} onchange="optOn('jk')"> 🤝 협력업체 <span class="muted" style="margin-left:auto">소개만</span></label>
    <p class="hint">사업자등록증 사진과 정산 계좌는 신청 단계에서 받지 않습니다. 승인 후 별도 안내에 따라 등록해 주세요.</p>
    <label class="opt" style="margin-top:16px;align-items:flex-start"><input id="j_agree" type="checkbox"> <span>[필수] 가입 신청을 위한 개인정보 수집·이용에 동의합니다<div class="muted" style="font-weight:600;font-size:12.5px;margin-top:3px">수집 항목: 이름, 연락처, 사업자·사업장·희망 지역 정보 · 목적: 본인 인증, 가입 심사 및 서비스 이용 · 동의하지 않으면 신청할 수 없습니다.</div></span></label>
    <button id="j_otp" class="btn light full" style="margin-top:12px" onclick="joinOtpUI()">휴대폰 인증번호 받기</button>
    <p id="j_otp_status" class="hint" role="status"></p><label>인증번호 (6자리)</label><input id="j_code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000">
    <button class="btn green full big" style="margin-top:14px" onclick="joinSend()">가입 신청하기</button>
    <button class="btn ghost full" style="margin-top:8px" onclick="if(!joinBusy){J={};drawJoin('choose')}">← 처음으로</button></div>`;
  root.innerHTML=h;
}
function shrink(file,max,q){return new Promise((ok,no)=>{const fr=new FileReader();fr.onerror=no;fr.onload=()=>{const im=new Image();im.onerror=no;im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',q))};im.src=fr.result};fr.readAsDataURL(file)})}
async function joinFile(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  let url='';try{url=await shrink(f,1600,.85)}catch(e){toast('사진을 열지 못했습니다. 다른 사진으로 해 주세요.',true);return}
  J={step:'reading',img:url,v:{}};drawJoin();
  try{const r=await call('joinOcr',url);J.v=r||{};J.ai=true;J.step='form';drawJoin()}
  catch(e){toast(e.message,true);J.ai=false;J.step='form';drawJoin()}
}
let joinBusy=false,joinVerifiedPhone='';
async function joinOtpUI(){
  if(joinBusy)return;const phone=digits(val('j_phone'));
  if(!/^010\d{8}$/.test(phone)||!$('#j_agree').checked){toast('휴대폰 번호와 필수 동의를 확인해 주세요.',true);return;}
  joinBusy=true;
  try{if(await busy(()=>call('joinOtpRequest',phone,'KEY114_JOIN_RC7'))){joinVerifiedPhone=phone;$('#j_otp_status').textContent='가입 가능한 번호에 인증 문자가 접수됩니다. 5분 이내 입력해 주세요.';}}
  finally{joinBusy=false;}
}
async function joinSend(){
  if(joinBusy)return;const g=k=>val('j_'+k).trim();
  const x={bizNo:g('bizNo'),bizName:g('bizName'),ceo:g('ceo'),address:g('address'),bizType:g('bizType'),phone:digits(g('phone')),kind:(document.querySelector('input[name=jk]:checked')||{}).value,agree:$('#j_agree').checked,consent:'KEY114_JOIN_RC7',area:g('area'),code:g('code')};
  if(!x.ceo||!/^010\d{8}$/.test(x.phone)||!x.agree){toast('대표자·휴대폰 번호·필수 동의를 확인하세요.',true);return;}
  if(joinVerifiedPhone!==x.phone||!/^\d{6}$/.test(x.code)){toast('현재 휴대폰 번호의 인증번호 6자리를 입력해 주세요.',true);return;}
  joinBusy=true;try{if(await busy(()=>call('joinSubmit',x))){joinVerifiedPhone='';J={step:'done'};drawJoin();}}finally{joinBusy=false;}
}
const ASSIGN_FN=['adminRegister','adminAssign','adminReassign','adminReassignLive','adminRevive'];   // v11.1 콜 배정 = 어느 화면에서든 끝나면 실시간 탭으로
/* v15.7 서버가 바뀐 콜 한 건(call)을 돌려주면 그 콜만 바꿔 끼우고 바로 화면 → 전체 자료는 뒤에서 */
function admPut(c){if(!c||!data)return;const i=data.calls.findIndex(x=>x.id===c.id);if(i>=0)data.calls[i]=c;else data.calls.unshift(c)}
function admBg(){setTimeout(async()=>{try{const nd=await call('adminData',session,admOpt());if(!nd)return;data=nd;if(!$('#sheetbg')&&!userTyping()&&!QUICK)renderAdmin()}catch(e){}},300)}
async function adminDo(fn,args,m){let rr=null;if(await busy(async()=>{rr=await call(fn,session,...args);if(rr&&rr.call)admPut(rr.call);else data=await call('adminData',session,admOpt())})){if(rr&&rr.call)admBg();if(ASSIGN_FN.includes(fn)&&view!=='live')go('live');else renderAdmin();if(m)toast(m)}}
const urgeSec=()=>(data&&data.settings.urgeAfter)||60;
const lateOffer=c=>false;   /* v16.7.2 독촉 칸 · 「처리할 일」 지연 표시 없앰 → 카드 시간을 초 단위로 세고 제한 시간이 지나면 칩 배경만 깜빡임 */
/* v16.7.2 실시간 카드 시간: 단계가 바뀐 때부터 1초마다 (서버에 묻지 않음 · 앱이 뒤에 있으면 멈춤) */
const tkSec=at=>{const x=Date.parse(at||'');return x?Math.max(0,Math.floor((Date.now()-x)/1000)):0};
const tkFmt=s=>s<60?s+'초':s<3600?Math.floor(s/60)+'분 '+(s%60)+'초':Math.floor(s/3600)+'시간 '+Math.floor(s%3600/60)+'분';
function tkRun(){if(document.hidden)return;document.querySelectorAll('[data-tk]').forEach(e=>{e.textContent=tkFmt(tkSec(e.dataset.tk))+'째'});document.querySelectorAll('.tkc[data-tkl]').forEach(e=>{const l=Number(e.dataset.tkl)||0;e.classList.toggle('tkover',l>0&&tkSec(e.dataset.tka)>=l)})}
setInterval(tkRun,1000);document.addEventListener('visibilitychange',tkRun);
/* v16.6.9 출동 지연(수락 후 5분 · 통화 결과 고르기 전) · 완료 지연(출동 후 1시간) */
const lateGo=c=>false&&!c.quietAt&&c.status==='ACCEPTED'&&!c.reservedAt&&!c.waitKind&&!c.holdAt&&!!(c.callAt||c.acceptedAt)&&Date.now()-Date.parse(c.callAt||c.acceptedAt)>=5*60e3;   /* v16.7.0 통화 결과 지연: 「전화 걸기」 누른 뒤 5분 (안 걸었으면 수락 후 5분) */
const lateDone=c=>false&&!c.quietAt&&c.status==='DISPATCHED'&&!!c.dispatchedAt&&Date.now()-Date.parse(c.dispatchedAt)>=60*60e3;
const needAttn=c=>holdOld(c)||c.status==='UNASSIGNED'||lateOffer(c)||lateGo(c)||lateDone(c)||(c.status==='COMPLETED'&&!!c.depositNoticeAt)||(!!c.phoneCheckAt&&ACTIVE.includes(c.status));
const locCar=c=>[c.location,c.vehicle,c.year?String(c.year).slice(-2)+'년':''].filter(Boolean).join(' ');
/* v11.4 오래된 콜(60일 전)은 필요할 때만 한 번 불러옴: 정산 지난달 · 통계 · 콜 목록 「모두 불러오기」 */
let wantAll=false;
const admOpt=()=>QUICK?{quick:true}:{all:wantAll};
/* v14.1 카드 안 전화 아이콘: 이름 옆 작은 초록 선 아이콘 (테두리 없음 · 기종마다 같은 모양) */
const PH_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';
/* v14.0 관리자 실시간 › 월별 콜: 달 넘기기 · 칸(접수 · 성사 · 취소 · 성사율) 누르면 그 콜만 · 카드는 홈 「최근 콜」과 같음 · 10건씩 */
let AM={ym:'',f:'all',p:1};   // v10.9 진행 중 콜 재배정
const canRef=c=>['UNASSIGNED','OFFERED','ACCEPTED','DISPATCHED'].includes(c.status);
/* 콜배정 다시하기: 이전에 패스·출동 안 함 한 기사는 빼고 추천 */
let ra={id:'',res:null,pick:'',more:false};
function since(t){if(!t)return '없음';const m=Math.floor((Date.now()-Date.parse(t))/60000);if(isNaN(m))return '없음';if(m<10)return '방금';if(m<60)return m+'분 전';const h=Math.floor(m/60);if(h<24&&isToday(t))return h+'시간 전';
  const dd=Math.floor(m/1440);if(dd<=1)return '어제';if(dd<7)return dd+'일 전';if(dd<35)return Math.floor(dd/7)+'주 전';const x=dt(t);return (x.getMonth()+1)+'/'+x.getDate()}
/* 지도: 사업장 소재지 (Leaflet + OpenStreetMap) */
let leafLoading=null,dmap=null,mapFull=false;
/* 기사 지도 크게 보기: 브라우저 화면을 꽉 채움 (전체 화면이 허용되면 모니터 전체로) · Esc나 「작게 보기」로 돌아옴 */
function mapFS(on){mapFull=on==null?!mapFull:!!on;const w=$('#dmapW');if(!w)return;w.classList.toggle('full',mapFull);document.body.style.overflow=mapFull?'hidden':'';
  const b=w.querySelector('.mapfs');if(b)b.textContent=mapFull?'✕ 작게 보기':'⛶ 크게 보기';
  try{if(mapFull&&w.requestFullscreen&&!document.fullscreenElement)w.requestFullscreen().catch(()=>{});else if(!mapFull&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch(e){}
  setTimeout(()=>{if(dmap)dmap.invalidateSize()},250)}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mapFull)mapFS(false)});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&mapFull)mapFS(false);else if(dmap)setTimeout(()=>dmap.invalidateSize(),200)});
function ymOf(t){const d=new Date(t);if(!t||isNaN(d))return '';return d.getFullYear()+'-'+pad(d.getMonth()+1)}
function ymLabel(ym){const [y,m]=String(ym).split('-');return y+'년 '+Number(m)+'월'}
function ymShift(ym,k){const [y,m]=ym.split('-').map(Number),d=new Date(y,m-1+k,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)}
/* 월말 소개비 대상: 그 달에 완료보고된 형제x 성사 콜 (15% 입금 확인 전도 포함) · 콜센터(관리자) 본인 소개는 지급 대상 아님 */
const selfRef=d=>{const cp=digits(data.settings&&data.settings.centerPhone||'');return !!cp&&digits(d&&d.phone||'')===cp};
const findCall=id=>data.calls.find(c=>c.id===id);

/* ───── 직접 체험 (?demo=1) v10.2: PC 화면용 · 소개기사 휴대폰 ↔ KEY114 AI 콜센터 ↔ 출동기사 휴대폰 ─────
   가짜 데이터로 처음부터 끝까지 직접 눌러 보는 체험 (시트 · 문자에는 아무것도 남지 않음) · 콜센터 관리 화면은 보여 주지 않음 */
const DSTEPS=[['ref','소개기사','문자 보내기','「🤝 소개기사」 휴대폰의 문자 앱입니다. 내용을 확인하고 파란 <b>➤ 보내기</b>를 누르세요. 내용은 고쳐서 보내도 됩니다.'],
  ['center','AI 콜센터','자동 접수 · 매칭','AI가 문자를 읽고, 조건에 맞는 출동기사를 찾고 있습니다. <b>가운데 화면을 지켜보세요.</b> (누를 것 없음)'],
  ['worker','출동기사','알림 → 수락','「🔑 출동기사」 휴대폰에 출동요청 문자가 왔습니다. <b>알림 → 링크</b>를 차례로 누르고 <b>✓ 수락하기</b>를 누르세요.'],
  ['ref','소개기사','진행 링크 열기','수락 소식이 소개기사에게 문자로 갔습니다. <b>알림 → 링크</b>를 누르면 진행 상황이 실시간으로 보입니다.'],
  ['worker','출동기사','고객 통화 → 출동','<b>📞 고객에게 전화 걸기</b>(체험에서는 전화가 걸리지 않습니다) → <b>🚗 즉시 출동</b>. 누를 때마다 소개기사 화면도 함께 바뀝니다.'],
  ['worker','출동기사','완료보고','작업금액 170,000 · 부품비 20,000이 미리 들어 있습니다. 숫자를 바꿔 봐도 됩니다. <b>➤ 완료보고 전송</b>을 누르세요.'],
  ['worker','출동기사','15% 입금','콜센터 계좌로 순익의 15%를 보냈다고 치고 <b>✓ 이체 완료했어요</b>를 누르세요. AI가 입금을 확인합니다.'],
  ['center','AI 콜센터','월말 소개비','가운데 <b>⏩ 월말 정산 실행</b>을 누르면 소개기사에게 소개비가 입금됩니다.']];
const D_TEXT='서울 강남구 논현동 모닝 18년 폴딩 리모컨키 010-1234-5678';
const D_CENTER='KEY114 콜센터';
let DS=null,dctx={},dcur='',dlastStep=-1,dinfo={},dForce=false;
function dNow(){return new Date().toISOString()}
function dLater(f,ms){const id=setTimeout(f,ms);DS.timers.push(id);return id}
function dInit(){if(DS&&DS.timers)DS.timers.forEach(clearTimeout);
  DS={phase:'compose',text:D_TEXT,p:null,c:null,log:[],view:{ref:'compose',worker:'idle'},notif:{ref:null,worker:null},thread:{ref:[],worker:[]},ai:'idle',refOpen:false,settle:'',toast:{},timers:[]};
  dctx={ref:{mode:'ref',token:'R',loaded:null,sel:null},worker:{mode:'job',token:'W',loaded:null,sel:null},center:{mode:'demo',token:'',loaded:null,sel:null}};dlastStep=-1}
function dLog(who,t){DS.log.unshift({t:dNow(),who,x:t})}
function dStep(){const c=DS.c;if(DS.phase==='compose')return 0;if(!c)return 1;const s=c.status;
  if(s==='OFFERED')return 2;if(s==='ACCEPTED'&&!DS.refOpen)return 3;if(s==='ACCEPTED')return 4;if(s==='DISPATCHED')return 5;
  if(s==='COMPLETED')return 6;if(s==='DEPOSITED')return 7;return 8}
const dWon=n=>Number(n||0).toLocaleString('ko-KR')+'원';
/* 가짜 서버: 실제 서버와 같은 모양의 데이터 */
function dView(tok){const c=DS.c;if(!c)throw Error('아직 콜이 없습니다.');
  const v=Object.assign({},c,{feeRate:.15,version:VERSION,direct:false,reopenable:false,cancelReason:c.cancelReason||''});
  if(tok==='W'){v.role='worker';v.portal='';if(!c.acceptedAt)delete v.customerPhone;
    if(FIN.includes(c.status)){v.centerBank='(체험) 국민은행';v.centerAccount='000-00-0000-000';v.centerHolder='KEY114'}}
  else{v.role='ref';v.fee=c.refFee||0;v.feeRate=.10;v.payBank='(체험) 국민';v.payAccount='****1234';v.urging=false;v.portal=''}
  return v}
const D_FLY={CALLTAP:'📞 고객 통화 중',DISPATCH:'🚗 출동',RESERVE:'📅 출동 예약',HOLD:'⏸️ 결정 보류',NOANS:'📵 연결 안 됨',RESUME:'📞 고객 통화'};
const dSrv={
  view:t=>dView(t),
  saveDraft:(t,a,b)=>{DS.c.draftAmount=a;DS.c.draftCost=b;return true},
  refFixPhone:(t,p)=>{DS.c.customerPhone=p;DS.c.phoneFixedAt=dNow();DS.c.updatedAt=dNow();dLog('ref','고객 번호 수정');return dView('R')},
  act:(t,a,x,y)=>{const c=DS.c,now=dNow();
    if(a==='CALLTAP'){const first=!c.callAt;c.callAt=now;if(first){dLog('worker','출동기사가 고객에게 전화');dFly('worker','ref',D_FLY.CALLTAP,()=>dPaneToast('ref','🔔 진행 상황이 바뀌었습니다 · 고객 통화'));setTimeout(dSync,0)}return {ok:true,callAt:now}}
    if(a==='ACCEPT'){c.status='ACCEPTED';c.acceptedAt=now;c.deadlineAt='';dLog('worker','출동기사 수락');
      dFly('worker','center','✓ 수락',()=>{dLog('ai','소개기사에게 진행 링크 문자 발송');dSync();dFly('center','ref','📩 진행 링크 문자',()=>{
        DS.thread.ref.push({o:0,t:'[KEY114] 출동기사가 수락했습니다.<br>진행 상황 실시간 확인:',link:'key114.link/r/5QW7',tm:'오후 9:03'});
        DS.notif.ref={tx:'[KEY114] 출동기사가 수락했습니다. 진행 상황 실시간 확인 ▶',go:'sms'};dSync()})})}
    else if(a==='RESERVE'){c.reservedAt=now;c.visitDate=/^\d{4}-/.test(String(x||''))?x:'';c.visitSlot=y||'';c.holdAt='';c.waitKind='';c.waitUntil='';dLog('worker','출동 예약 (방문 예약)')}
    else if(a==='HOLD'||a==='NOANS'){c.reservedAt='';c.holdAt=a==='HOLD'?now:'';c.waitKind=a;c.waitAt=now;c.waitUntil=new Date(Date.now()+30*60e3).toISOString();dLog('worker',a==='HOLD'?'결정 보류 (30분 뒤 자동 종료)':'연결 안 됨 (30분 뒤 자동 종료)')}
    else if(a==='EXTEND'){c.waitUntil=new Date(Math.max(Date.now(),Date.parse(c.waitUntil))+30*60e3).toISOString();dLog('worker','시간 연장')}
    else if(a==='RESUME'){c.holdAt='';c.waitKind='';c.waitUntil=''}
    else if(a==='DISPATCH'){c.waitKind='';c.waitUntil='';c.status='DISPATCHED';c.dispatchedAt=now;dLog('worker','고객 통화 후 출동')}
    else if(a==='COMPLETE'){const amt=Number(x),pc=Number(y||0);if(!(amt>0))throw Error('작업금액을 확인하세요.');if(pc<0||pc>=amt)throw Error('부품비는 작업금액보다 작아야 합니다.');
      const pr=amt-pc;Object.assign(c,{status:'COMPLETED',amount:amt,partsCost:pc,profit:pr,fee:Math.round(pr*.15),refFee:Math.round(pr*.10),completedAt:now,draftAmount:'',draftCost:''});
      dLog('worker','완료보고 · 작업금액 '+dWon(amt)+' · 부품비 '+dWon(pc));dLog('ai','AI 정산 계산 · 순익 '+dWon(pr)+' → 15% '+dWon(c.fee)+' · 소개비 '+dWon(c.refFee));
      dFly('worker','ref','✅ 완료 · 소개비 '+dWon(c.refFee),()=>dPaneToast('ref','🔔 완료보고 · 내 소개비 '+dWon(c.refFee)))}
    else if(a==='PAIDNOTICE'){c.depositNoticeAt=now;dLog('worker','「이체 완료했어요」 '+dWon(c.fee));
      dFly('worker','center','🏦 '+dWon(c.fee),()=>{DS.ai='check';dSync();dLater(dAutoDeposit,1600)})}
    else if(a==='FIX'){const amt=Number(x),pc=Number(y||0);if(!(amt>0)||pc>=amt)throw Error('금액을 확인하세요.');const pr=amt-pc;Object.assign(c,{amount:amt,partsCost:pc,profit:pr,fee:Math.round(pr*.15),refFee:Math.round(pr*.10)});dLog('worker','금액 수정 · AI 정산 다시 계산')}
    else if(a==='REJECT'||a==='CANCEL'||a==='PHONECHECK')throw Error('체험에서는 성사되는 과정만 해 볼 수 있습니다. 「'+(a==='REJECT'?'✓ 수락하기':c.status==='ACCEPTED'?'🚗 즉시 출동':'➤ 완료보고 전송')+'」를 눌러 계속해 보세요.');
    if(D_FLY[a]&&a!=='CALLTAP')dFly('worker','ref',D_FLY[a],()=>dPaneToast('ref','🔔 진행 상황이 바뀌었습니다 · '+D_FLY[a].slice(2)));
    c.updatedAt=now;setTimeout(dSync,0);return dView('W')}
};
function dCall(fn,a){if(!dSrv[fn])return Promise.reject(Error('체험에서는 쓸 수 없는 기능입니다.'));
  try{return Promise.resolve(dSrv[fn](...a))}catch(e){return Promise.reject(e)}}
/* 휴대폰마다 자기 상태(모드 · 링크 · 데이터)를 따로 가짐 */
function dSave(){if(!dcur)return;const x=dctx[dcur];x.loaded=loaded;x.sel=sel}
function dUse(k){if(dcur===k)return;dSave();dcur=k;const x=dctx[k];root=$('#db_'+k);mode=x.mode;token=x.token;loaded=x.loaded;sel=x.sel}
const dSB=()=>`<div class="dm-sb"><span>21:0${DS.c&&DS.c.acceptedAt?3:2}</span><span>📶 5G 🔋</span></div>`;
function dSms(k){const v=DS.view[k],T=DS.thread[k];
  const msgs=T.map(m=>m.o?`<div class="dm-bo">${esc(m.t)}</div><div class="dm-tm o">${m.tm}</div>`
    :`<div class="dm-bi">${m.t}${m.link?`<br><u onclick="dLink('${k}')">${m.link}</u>`:''}</div><div class="dm-tm">${m.tm}</div>`).join('');
  const cmp=k==='ref'&&v==='compose'?`<div class="dm-cmp"><span class="dm-pl">+</span><textarea id="dtext" class="dm-fld" rows="3" oninput="DS.text=this.value">${esc(DS.text)}</textarea><button class="dm-snd go" onclick="dSend()" aria-label="보내기">➤</button></div>`
    :`<div class="dm-cmp"><span class="dm-pl">+</span><div class="dm-fld" style="color:#80868b">문자 메시지</div><span class="dm-snd" style="background:#c4c7c5">➤</span></div>`;
  return `<div class="dm-sms">${dSB()}<div class="dm-ab"><span class="bk">←</span><span class="dm-av">K</span><span class="nm"><b>${D_CENTER}</b><small>${esc(fmtPhone(dinfo.centerPhone||'01024824859'))}</small></span><span style="color:#444">📞 ⋮</span></div>
    <div class="dm-msgs"><div class="dm-dc">오늘</div>${msgs||'<div class="dm-dc" style="margin-top:auto">콜센터 대표번호로 못 가는 콜을 보내 보세요</div>'}</div>${cmp}</div>`}
function dIdle(){return `<div class="dm-idle"><div class="tm">21:02</div><div class="dt">11월 30일 월요일</div><div class="w">📭 출동요청을 기다리는 중<br>내 지역 · 차종에 맞는 콜이 오면<br>문자로 알려 드려요</div></div>`}
function dRender(k){dUse(k);const b=$('#db_'+k);if(!b)return;
  if(k==='center'){dCenter();return}
  const v=DS.view[k],scr=$('#ds_'+k);scr.classList.toggle('smsmode',v!=='app');
  if(v==='idle'){b.innerHTML=dIdle();return}
  if(v!=='app'){b.innerHTML=dSms(k);const m=b.querySelector('.dm-msgs');if(m)m.scrollTop=m.scrollHeight;return}
  const j=dView(dctx[k].token);loaded=j;draw(j)}
function dSync(){const keep=dcur;['ref','center','worker'].forEach(k=>{if(k!==keep)dRender(k)});if(keep)dUse(keep);dChrome()}
function dAll(){['ref','center','worker'].forEach(dRender);dChrome()}
/* 알림 · 휴대폰 안 짧은 알림 · 날아가는 표시 */
function dNotifHtml(k){const n=DS.notif[k];return n?`<div class="dm-hu" onclick="dOpenNotif('${k}')"><div class="h1"><i>💬</i>메시지 · 지금</div><b>${D_CENTER}</b><div class="tx">${n.tx}</div><span class="go">👆 눌러서 열기</span></div>`:''}
function dOpenNotif(k){DS.notif[k]=null;DS.view[k]='sms';dAll()}
function dLink(k){DS.view[k]='app';dctx[k].sel=null;if(k==='ref'&&DS.c&&DS.c.acceptedAt){if(!DS.refOpen)dLog('ref','소개기사가 진행 링크 열기');DS.refOpen=true}dAll();if(k==='worker'&&DS.c&&DS.c.status==='OFFERED')dLog('worker','출동요청 링크 열기')}
function dPaneToast(k,t){DS.toast[k]={t,until:Date.now()+2600};dChrome();dLater(dChrome,2700)}
function dFly(a,b,label,cb){const A=$('#dp_'+a),B=$('#dp_'+b);if(!A||!B){cb&&cb();return}const ra=A.getBoundingClientRect(),rb=B.getBoundingClientRect(),y=r=>r.top+Math.min(r.height,600)/2;
  const e=document.createElement('div');e.className='dfly';e.textContent=label;e.style.left=(ra.left+ra.width/2)+'px';e.style.top=y(ra)+'px';document.body.appendChild(e);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{e.style.left=(rb.left+rb.width/2)+'px';e.style.top=y(rb)+'px'}));
  dLater(()=>{e.remove();cb&&cb()},980)}
/* 1단계: 문자 보내기 */
function dSend(){const t=(val('dtext')||'').trim();if(!/01\d[-\s]?\d{3,4}[-\s]?\d{4}/.test(t)){toast('고객 휴대폰 번호(010-…)를 넣어 주세요.',true);return}
  DS.text=t;DS.thread.ref.push({o:1,t,tm:'오후 9:02 · 전송됨'});DS.view.ref='sms';DS.phase='ai';DS.ai='recv';dLog('ref','소개기사 → 콜센터 문자');dAll();
  dFly('ref','center','✉️ 콜 문자',()=>{dCenter(true);dAI()})}
function dLocalParse(t){const ph=(t.match(/01\d[-\s]?\d{3,4}[-\s]?\d{4}/)||[''])[0],r=t.replace(ph,' ').replace(/\s+/g,' ').trim(),w=r.split(' ');
  const yi=w.findIndex(x=>/^\d{2,4}(년|년식)?$/.test(x)),ym=yi>=0?w[yi].match(/\d+/)[0]:'',year=ym?(ym.length===2?(Number(ym)>50?'19':'20')+ym:ym):'';
  const ci=yi>0?yi-1:Math.min(3,w.length-1),loc=w.slice(0,Math.max(1,ci)).join(' '),veh=w[ci]||'',req=w.slice((yi>=0?yi:ci)+1).join(' ');
  const jt=/분실/.test(r)?'스마트키 전체 분실':/추가/.test(r)?'스마트키 추가 제작':/잠김|개문|잠겼/.test(r)?'차문 잠김':/키/.test(r)?'스마트키 제작':'기타';
  return {customerPhone:digits(ph),location:loc,vehicle:veh,year,jobType:jt,notes:/분실|추가|잠김|개문|잠겼/.test(r)?'':req}}
/* 2단계: AI 접수 · 매칭 (자동) */
async function dAI(){let p=null;
  try{p=await Promise.race([driverRaw('demoParse',String(DS.text||'').slice(0,300)),new Promise(ok=>setTimeout(()=>ok(null),3500))])}catch(e){p=null}
  if(!p||!p.customerPhone)p=dLocalParse(DS.text);if(!p.notes&&p.jobType==='기타')p.notes=dLocalParse(DS.text).notes;DS.p=p;
  dLater(()=>{DS.ai='parse';dLog('ai','문자 접수 · 지역 · 차종 · 연식 · 요청 · 고객 번호 분석');dCenter(true)},500);
  dLater(()=>{DS.ai='match';dLog('ai','조건에 맞는 출동기사 검색 · 매칭 점수 계산');dCenter(true)},2900);
  dLater(dAssign,7600)}
function dAssign(){const p=DS.p,now=dNow();
  DS.c={id:'K'+Date.now().toString().slice(-9),createdAt:now,updatedAt:now,location:p.location||'서울',vehicle:p.vehicle||'',year:String(p.year||''),jobType:p.jobType||'기타',notes:p.notes||'',status:'OFFERED',
    customerPhone:digits(p.customerPhone),offerAt:now,deadlineAt:new Date(Date.now()+90000).toISOString(),urgedAt:'',acceptedAt:'',dispatchedAt:'',completedAt:'',cancelledAt:'',cancelStage:'',
    depositedAt:'',paidAt:'',amount:0,partsCost:0,profit:0,fee:0,refFee:0,draftAmount:'170000',draftCost:'20000',phoneCheckAt:'',phoneFixedAt:'',depositNoticeAt:'',reservedAt:'',holdAt:'',waitKind:'',waitUntil:'',feeMode:''};
  DS.phase='run';DS.ai='sent';dLog('ai','박출동 기사에게 출동요청 문자 (1분 30초 수락 대기)');dctx.worker.sel=null;dAll();
  dFly('center','worker','📨 출동요청 문자',()=>{DS.thread.worker.push({o:0,t:'[KEY114 출동요청]<br>'+esc(reqText(DS.c))+'<br>1분 30초 안에 수락해 주세요.',link:'key114.link/j/8F2K',tm:'오후 9:02'});
    DS.notif.worker={tx:'[KEY114 출동요청] '+esc(reqText(DS.c))+' · 1분 30초 안에 수락 ▶'};DS.view.worker='idle';dAll()})}
function dAutoDeposit(){const c=DS.c;c.status='DEPOSITED';c.depositedAt=dNow();c.updatedAt=dNow();DS.ai='sent';dLog('ai','입금 '+dWon(c.fee)+' 확인 ✓ · 소개비 '+dWon(c.refFee)+' 확정');dAll();dPaneToast('ref','🔔 출동기사 입금 확인 · 소개비 확정')}
/* 8단계: 월말 정산 */
function dPay(){if(DS.settle)return;DS.settle='run';dCenter(true);dChrome();
  dLater(()=>{const c=DS.c;c.status='PAID';c.paidAt=dNow();c.updatedAt=dNow();DS.settle='done';dLog('ai','11월 정산 · 김소개 기사에게 소개비 '+dWon(c.refFee)+' 입금');dAll();
    dFly('center','ref','💰 소개비 '+dWon(c.refFee),()=>{DS.thread.ref.push({o:0,t:'[KEY114] 김소개 기사님, 11월 소개비 '+dWon(c.refFee)+'을 입금했습니다. 감사합니다.<br>내역 확인:',link:'key114.link/r/5QW7',tm:'11월 30일'});
      DS.notif.ref={tx:'[KEY114] 김소개 기사님, 11월 소개비 '+dWon(c.refFee)+'을 입금했습니다. 감사합니다.'};dAll()})},2200)}
/* 가운데: KEY114 AI 콜센터 (관리 화면 없이 AI가 하는 일만) */
function dCenter(force){const b=$('#db_center');if(!b)return;const c=DS.c,sig=[DS.ai,DS.settle,c&&c.status,c&&c.amount,c&&c.depositNoticeAt,DS.log.length].join('|');if(!force&&b._sig===sig)return;b._sig=sig;
  const busy=['recv','parse','match','check'].includes(DS.ai)||DS.settle==='run';
  const st={idle:'24시간 자동 접수 대기 중',recv:'📥 문자 수신 · 읽는 중…',parse:'🔍 문자 분석 중…',match:'🎯 최적의 출동기사 찾는 중…',check:'🏦 입금 확인 중…',sent:c&&c.status==='PAID'?'✓ 정산 완료':'📡 진행 상황 실시간 공유 중'}[DS.ai]||'';
  let h=`<div class="dai-hub"><div class="dai-orb ${busy?'busy':''}">🤖</div><div><b>KEY114 AI 콜센터</b><small>${DS.settle==='run'?'📊 월말 정산 중…':st}</small></div></div>`;
  const p=DS.p||{},chips=()=>`<div class="dai-chips">${[['📍',p.location],['🚗',p.vehicle],['📅',p.year?p.year+'년식':''],['🔑',p.jobType&&p.jobType!=='기타'?p.jobType:p.notes],['📞',fmtPhone(p.customerPhone)]].filter(x=>x[1]).map(x=>`<span>${x[0]} ${esc(x[1])}</span>`).join('')}</div>`;
  if(DS.ai==='idle')h+=`<div class="dai-wait">📭 소개기사의 문자를 기다리는 중입니다.<br>왼쪽 휴대폰에서 <b style="color:#ffd84d">➤ 보내기</b>를 눌러 보세요.</div>
    <div class="dai-sec"><h4>KEY114 AI가 하는 일</h4><div class="dai-feat"><div><b>⚡</b>24시간<br>문자 자동 접수</div><div><b>🎯</b>조건 기반<br>최적 기사 매칭</div><div><b>🧮</b>순익 기준<br>정확한 정산</div></div></div>
    <div class="dai-sec"><h4>매칭할 때 보는 것</h4><div class="dai-chips"><span>📍 출동지역 · 거리</span><span>🚗 가능 차종 · 연식</span><span>🔑 현대·기아 핀코드</span><span>📈 성사율 · 응답 속도</span><span>🚫 출동불가능 · 중복 접수 제외</span></div></div>`;
  if(['recv','parse','match'].includes(DS.ai))h+=`<div class="dai-sec"><h4>📥 받은 문자 · 오후 9:02</h4><div class="dai-sms">${esc(DS.text)}</div></div>`;
  if(DS.ai==='recv')h+=`<div class="dai-wait">🔍 AI가 문자를 읽고 있습니다…</div>`;
  if(DS.ai==='parse')h+=`<div class="dai-sec"><h4>🔍 AI 분석 결과</h4><div class="dai-anim">${chips().replace('<div class="dai-chips">','<div class="dai-chips dai-anim">')}</div><div class="dai-sent" style="background:#1d5fd6">✓ 접수 완료 · 다음: 최적 기사 매칭</div></div>`;
  if(DS.ai==='match')h+=`<div class="dai-sec">${chips()}</div><div class="dai-sec"><h4>🎯 최적의 출동기사 찾기</h4><div class="dai-fun dai-anim">
      <div style="animation-delay:.1s">🗂 전국 협력기사<b>128명</b></div><div style="animation-delay:.6s">📍 출동지역 · 거리 맞음<b>23명</b></div><div style="animation-delay:1.1s">🚗 모닝 18년식 작업 가능<b>9명</b></div><div style="animation-delay:1.6s">🚫 출동불가능 · 중복 접수 제외<b>7명</b></div><div class="win" style="animation-delay:2.1s">🏆 매칭 점수 1위<b>박출동</b></div></div>
    <div class="dai-anim" style="margin-top:8px"><div class="dai-score" style="animation-delay:2.6s"><div class="hd"><span class="av">🔑</span><span><b>박출동 기사</b><small>강남구 · 2.8km · 체험용 예시</small></span><span class="pt">매칭 점수<b>96</b></span></div>
      ${[['📍 거리',95],['🚗 차종 · 연식',100],['🔑 핀코드',100],['📈 성사율',92],['⚡ 응답 속도',97]].map((x,i)=>`<div class="dai-bar"><span>${x[0]}</span><i><s style="width:${x[1]}%;animation-delay:${2.9+i*0.2}s"></s></i><em>${x[1]}</em></div>`).join('')}</div></div></div>`;
  if(DS.ai==='sent'||DS.ai==='check'){
    h+=`<div class="dai-sec"><div class="dai-score" style="padding:10px 12px"><div class="hd"><span class="av">🔑</span><span><b>박출동 기사 매칭</b><small>${esc(locCar(c))}</small></span><span class="pt">매칭 점수<b>96</b></span></div></div></div>`;
    if(c&&c.amount){const ok=['DEPOSITED','PAID'].includes(c.status);
      h+=`<div class="dai-sec"><h4>🧮 AI 정산 (순익 기준 자동 계산)</h4><div class="dai-calc"><div class="r"><span>작업금액 − 부품비</span><b>${dWon(c.amount)} − ${dWon(c.partsCost)}</b></div><div class="r"><span>순익</span><b>${dWon(c.profit)}</b></div>
        <div class="r"><span>🏦 콜센터 입금 (15%)</span><b style="color:#c2410c">${dWon(c.fee)}</b></div><div class="r"><span>🤝 소개비 (10%)</span><b style="color:#b45309">${dWon(c.refFee)}</b></div><div class="r"><span>⚙️ 운영비 (5%)</span><b>${dWon(c.fee-c.refFee)}</b></div><div class="r"><span>🔑 출동기사 수익</span><b style="color:#15803d">${dWon(c.profit-c.fee)}</b></div>
        ${c.status==='PAID'?`<div class="ok">✓ 소개비 ${dWon(c.refFee)} 입금 완료 · ${esc(hm(c.paidAt))}</div>`:ok?`<div class="ok">✓ 입금 ${dWon(c.fee)} 확인 · 소개비 ${dWon(c.refFee)} 확정</div>`:DS.ai==='check'?`<div class="wt">🏦 입금 확인 중…</div>`:`<div class="wt">⏳ 출동기사 입금 대기 · ${dWon(c.fee)}</div>`}</div></div>`;
      if(c.status==='DEPOSITED')h+=DS.settle==='run'?`<div class="dai-wait">📊 11월 정산 중…<br>소개기사별로 소개비를 합산해 계좌로 보내고 있습니다.</div>`
        :`<button class="btn green full big" style="margin-top:12px;flex-direction:column;gap:0" onclick="dPay()">⏩ 월말 정산 실행<small>체험: 한 달 뒤로 건너뛰기</small></button>`}
    h+=`<div class="dai-sec"><h4>📡 실시간 공유 기록</h4><div class="dai-feed">${DS.log.slice(0,12).map(e=>`<div><span>${esc(hm(e.t))}</span><span>${{ref:'🤝',ai:'🤖',worker:'🔑'}[e.who]||'•'} ${esc(e.x)}</span></div>`).join('')}</div></div>`}
  b.innerHTML=h}
function dChrome(){const st=dStep(),cur=DSTEPS[st];
  ['ref','center','worker'].forEach(k=>{const p=$('#dp_'+k);if(!p)return;p.classList.toggle('act',!!cur&&cur[0]===k);
    const n=$('#dn_'+k);if(n){const h=k==='center'?'':dNotifHtml(k);if(n._h!==h){n._h=h;n.innerHTML=h;if(h){const sc=$('#ds_'+k);if(sc)sc.scrollTop=0}}}
    const tt=$('#dt_'+k);if(tt){const x=DS.toast[k],h=x&&x.until>Date.now()?`<div class="dpt">${esc(x.t)}</div>`:'';if(tt._h!==h){tt._h=h;tt.innerHTML=h}}});
  const s=$('#dsteps');if(s)s.innerHTML=DSTEPS.map((x,i)=>`<div class="dst ${i<st?'ok':i===st?'now':''}"><span class="n">${i<st?'✓':i+1}</span><span><small>${x[1]}</small>${x[2]}</span></div>`).join('');
  const g=$('#dguide');if(g){const h=cur?`<b>${st+1}단계 · ${cur[1]}</b> ${cur[3]}`:dEnd();if(g._h!==h){g._h=h;g.innerHTML=h}}
  if(st!==dlastStep)dlastStep=st}
function dEnd(){const c=DS.c;return `<div class="dend"><div style="font-size:34px">🎉</div><h3>체험 완료! 이렇게 콜 하나가 처음부터 끝까지 이어집니다</h3>
  <div class="tot3"><div>작업금액<b>${dWon(c.amount)}</b></div><div>부품비<b>${dWon(c.partsCost)}</b></div><div>순익<b>${dWon(c.profit)}</b></div></div>
  <div class="tot3" style="margin-top:8px"><div>🔑 출동기사 수익<b>${dWon(c.profit-c.fee)}</b></div><div>🏦 콜센터 입금 15%<b>${dWon(c.fee)}</b></div><div>🤝 소개비 10%<b>${dWon(c.refFee)}</b></div></div>
  <p style="margin:10px 0 4px">모든 콜이 가치가 되는 협력 네트워크 · 못 가는 콜은 <b>소개비</b>로, 갈 수 있는 콜은 <b>출동 수익</b>으로</p>
  <div class="btn2 eq" style="margin-top:10px"><button class="btn light" onclick="dReset()">↺ 처음부터 다시</button>${dinfo.joinUrl?`<a class="btn green" href="${esc(dinfo.joinUrl)}" target="_top">📝 가입하기</a>`:`<a class="btn green" href="tel:${esc(digits(dinfo.centerPhone||'01024824859'))}" target="_top">📞 가입 문의</a>`}</div></div>`}
function dReset(){if(DS&&DS.phase!=='compose'&&!confirm('처음부터 다시 할까요?'))return;clearInterval(cdTimer);clearInterval(waitTimer);document.querySelectorAll('.dfly').forEach(e=>e.remove());dInit();dcur='';const c=$('#db_center');if(c)c._sig='';dAll()}
/* 휴대폰 · 작은 화면: PC 안내 */
var DEMO_LINK='https://sunncho75-ctrl.github.io/KEY114NET/?demo=1';
function dBlock(){if(dinfo.demoUrl&&/^https?:\/\//.test(dinfo.demoUrl)&&!/googleusercontent|script\.google/.test(dinfo.demoUrl))DEMO_LINK=String(dinfo.demoUrl);const intro=dinfo.demoUrl?String(dinfo.demoUrl).replace(/demo=1/,'intro=1'):'';
  $('.wrap').innerHTML=`<div class="card dblock"><div class="big">🖥</div><h2>직접 체험은 PC 화면용입니다</h2>
    <p>소개기사 · AI 콜센터 · 출동기사 화면 3개를 <b>나란히 놓고 마우스로 눌러 보는</b> 체험이라<br>휴대폰에서는 체험할 수 없어요.</p>
    <div class="notice warn" style="text-align:left">💻 <b>컴퓨터(크롬 · 엣지 등)</b>에서 이 주소를 열어 주세요.<br>카톡 「나와의 채팅」으로 보내 두면 PC에서 바로 열 수 있어요.</div>
    <button class="btn full" style="margin-top:12px" onclick="copyText(DEMO_LINK,'체험 주소를 복사했습니다. PC에서 열어 주세요.')">📋 체험 주소 복사</button>
    ${dinfo.videoUrl?`<a class="btn green full" style="margin-top:8px" href="${esc(dinfo.videoUrl)}" target="_blank" rel="noopener">▶ 대신 1분 영상으로 보기</a>`:''}
    ${intro?`<a class="btn light full" style="margin-top:8px" href="${esc(intro)}" target="_top">📖 서비스 소개 보기</a>`:''}
    <p class="hint"><a href="#" onclick="dForce=true;drawDemo();return false">그래도 이 화면에서 열기 (태블릿 · 큰 화면)</a></p></div>`}
function drawDemo(){
  document.body.className='demobody';document.title='전국24시 KEY114 · 직접 체험 (PC 화면용)';
  $('#top').innerHTML=`<div class="logo">🕹</div><div class="ttl">전국24시 <span class="y">KEY114</span> 직접 체험<span class="dpc">🖥 PC 화면용</span><small>마우스로 직접 눌러 보세요 · 실제 콜 · 문자는 생기지 않습니다 · ${VERSION}</small></div><button class="btn light minibtn" onclick="dReset()">↺ 처음부터</button>`;
  if(!dForce&&window.innerWidth<1000){if(!dinfo.__asked){dinfo.__asked=1;try{driverRaw('introInfo').then(r=>{dinfo=Object.assign(r||{},{__asked:1});if(!dForce)dBlock()}).catch(()=>{})}catch(e){}}dBlock();return}
  const wrap=$('.wrap');wrap.innerHTML=`<div class="dsteps" id="dsteps"></div><div class="dguide" id="dguide"></div>
    <div class="dgrid">${[['ref','🤝 소개기사 휴대폰','콜을 넘기는 기사'],['center','🤖 KEY114 AI 콜센터','자동 접수 · 매칭 · 정산'],['worker','🔑 출동기사 휴대폰','콜을 받는 기사']].map(([k,t,s])=>`<div class="dpane ${k==='center'?'ai':''}" id="dp_${k}"><div class="dph"><b>${t}</b><small>${s}</small><span class="here">👉 지금 여기</span></div><div class="dscr" id="ds_${k}"><div id="dn_${k}"></div><main class="dbody" id="db_${k}"></main><div id="dt_${k}" class="dtw"></div></div></div>`).join('')}</div>`;
  ['ref','center','worker'].forEach(k=>{const p=$('#dp_'+k);['click','input','change','focusin','keydown'].forEach(ev=>p.addEventListener(ev,e=>{dUse(k);
    if(ev==='click'){const a=e.target.closest('a[href^="tel:"],a[href^="sms:"]');if(a){e.preventDefault();toast(a.href.startsWith('tel:')?'📞 (체험) 고객과 통화했다고 생각하고 「통화 어떻게 됐나요?」에서 결과를 눌러 보세요.':'(체험) 문자 앱이 열리는 대신 그대로 진행됩니다.')}}},true))});
  if(!dinfo.__asked){dinfo.__asked=1;try{driverRaw('introInfo').then(r=>{dinfo=Object.assign(r||{},{__asked:1});if($('#dsteps'))dAll()}).catch(()=>{})}catch(e){}}
  dInit();dcur='';dAll();
  window.addEventListener('resize',()=>{if(!dForce&&window.innerWidth<1000&&$('#dsteps'))drawDemo()});
}

/* ───── 시작 ───── */
window.__k114ok=true;
checkVersion(document.body.dataset.sv);
function start(){
if(mode==='admin'){if(typeof adminBoot==='function')adminBoot();else{try{session=sessionStorage.getItem('k114net175')||''}catch(e){}if(session){header();reload()}else autoLogin()}}   /* v16.6.0 저장해 둔 마지막 화면부터 (admin.html) */
else if(mode==='demo'){DEMO=true;drawDemo()}
else if(mode==='join')drawJoin('choose');
else if(mode==='intro')drawIntro();
else if(mode==='area')drawArea();   /* v16.7.1 지역기사 모집 홍보 */
else if(mode==='find')drawFind('tel');   /* v16.5.1 */
else if(!token){header();root.innerHTML='<div class="card">링크 정보가 없습니다. 문자로 받은 링크를 다시 열어 주세요.</div>'}
else if(mode==='portal'){portalToken=token;
  if(document.body.dataset.mode==='portal'){const q=document.body.dataset;openPortal(q.entryprofile?'profile':'').then(()=>{if(q.entrynotice&&mode==='portal')openNotice(q.entrynotice)})}
  else if(window.google&&google.script&&google.script.url)google.script.url.getLocation(async l=>{const q=(l&&l.parameter)||{};await openPortal(q.p?'profile':'');if(q.n&&mode==='portal')openNotice(String(q.n))});else openPortal()}
else{bootLand=true;load()}
k114Ready();   /* 서버를 기다리지 않는 화면(로그인 · 가입 · 소개)은 바로 · 기다리는 화면은 다 그린 뒤 */
}

/* ───── v10.4 공지사항 ─────
   기사 화면: 가장 최신 공지 한 줄 고정 (읽어도 계속 보임 · 안 읽은 공지가 있으면 빨간 점 · 누르면 바로 내용) · 공지가 하나도 없으면 공지란 없음
   관리자: 홈 한 줄(올린 공지가 있을 때) · 설정 › 공지사항 관리 (쓰기 · 수정 · 문자 보내기 · 삭제). 공지 올리기와 문자 보내기는 따로 */
const nxDay=s=>{const x=dt(s);return x?(x.getMonth()+1)+'월 '+x.getDate()+'일':''};
const nxPin=n=>n.pinned?'<span class="nxpin">중요</span>':'';
function nxLines(){const N=portalData&&portalData.notices;if(!N)return '';
  const n=N.latest;if(!n)return '';   // 공지가 하나도 없으면 공지란 자체를 보이지 않음
  // 가장 최신 공지 한 줄 고정 (읽어도 그대로) · 안 읽은 공지가 있으면 빨간 점 · 누르면 그 공지 내용이 바로 열림
  return hMenu3([hItem3('공지',esc(n.title),`openNotice('${esc(n.id)}')`,!!N.unreadN)]);   // v16.7.4 메뉴 목록과 같은 모양
}
let nxList={page:1,pages:1,total:0,list:[]};
function nxShell(inner){return `<h2>📢 공지사항 <small>${nxList.total?nxList.total+'개':''}</small></h2>`+inner+homeBot()}
async function openNotices(page){
  stopPoll();clearInterval(cdTimer);closeSheet();mode='portal';token=portalToken;portalList='notice';header();
  root.innerHTML=nxShell('<div class="card muted center" style="padding:22px">불러오는 중…</div>');
  const r=await busy(async()=>{nxList=await call('noticeList',portalToken,page||1)});if(r===false)return;
  const d=nxList;let h=d.list.length?`<div class="nxbox">${d.list.map(n=>`<button class="nxrow" onclick="openNotice('${esc(n.id)}')"><span class="m"><b class="${n.read?'rd':''}">${nxPin(n)}${esc(n.title)}</b><small>${esc(nxDay(n.at))}${n.img?' · 사진':''}</small></span>${n.read?'':'<i class="d" aria-label="안 읽음"></i>'}<span style="color:#94a3b8;font-size:18px">›</span></button>`).join('')}</div>`
    :'<div class="card muted center" style="padding:16px">아직 공지가 없습니다.</div>';
  h+=pager(d.page,d.pages,'openNotices');root.innerHTML=nxShell(h);window.scrollTo(0,0);
}
async function openNotice(id){
  stopPoll();clearInterval(cdTimer);closeSheet();mode='portal';token=portalToken;portalList='notice';header();
  let n=null;const r=await busy(async()=>{n=await call('noticeGet',portalToken,id)});if(r===false||!n)return;
  if(portalData&&portalData.notices&&n.firstRead){const N=portalData.notices;N.unreadN=Math.max(0,(N.unreadN||0)-1)}   // 다 읽으면 홈 공지 줄의 빨간 점이 꺼짐
  const nav=(x,l)=>x?`<button class="btn light" onclick="openNotice('${esc(x)}')">${l}</button>`:`<button class="btn light" disabled>${l}</button>`;
  root.innerHTML=`<button class="btn ghost" style="min-height:44px;margin-top:6px" onclick="openNotices()">‹ 공지 목록</button>
    <div class="card" style="padding:18px 16px">${n.pinned?'<span class="nxpin" style="margin-bottom:8px">중요</span>':''}
      <div style="font-size:19px;font-weight:900;line-height:1.4;letter-spacing:-.3px">${esc(n.title)}</div>
      <div class="nxmeta">${esc(nxDay(n.at))} · KEY114 콜센터</div>${n.img?'<div id="nxImg" class="nximg">사진 불러오는 중…</div>':''}${n.body?`<div class="nxbody">${esc(n.body)}</div>`:''}</div>
    <div class="btn2 eq">${nav(n.prevId,'← 이전 공지')}${nav(n.nextId,'다음 공지 →')}</div>`+homeBot();
  window.scrollTo(0,0);
  if(n.img)call('noticeImg',portalToken,id).then(u=>{const b=$('#nxImg');if(!b)return;b.innerHTML=u?`<img src="${u}" alt="${esc(n.title)}">`:'사진을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'}).catch(()=>{const b=$('#nxImg');if(b)b.textContent='사진을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'});   /* v16.7.4 공지 사진 */
}
/* v15.9 관리자 전용 코드(성사가 · 정산 · 설정 · 콜 등록 …)는 admin.html로 나눔 → 관리자 화면에서만 불러옴 (기사 화면이 가벼워짐) */

;try{if(window.K114T)window.K114T.code=performance.now()}catch(e){}
