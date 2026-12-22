/* KEY114NET 기사 화면 틀 저장 (v17.8.5 F안)
 · 저장하는 것: 이 폴더의 화면 틀(index.html)과 화면 코드(app.js)뿐 · 둘 다 개인정보 없음
 · 저장 안 하는 것: 주소의 토큰(문서는 주소 뒤를 떼고 저장) · 구글 서버 요청 · 응답(다른 주소라 손대지 않음)
 · 방식: 저장본으로 바로 열고, 뒤에서 새 것을 받아 다음 번에 씀 */
const C='k114app-17.8.13b',BASE='/KEY114NET/app/';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('k114app-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  let u;try{u=new URL(r.url)}catch(_){return}
  if(u.origin!==location.origin||!u.pathname.startsWith(BASE))return;
  const doc=r.mode==='navigate'||u.pathname===BASE||u.pathname===BASE+'index.html';
  const js=/^\/KEY114NET\/app\/app\.js$/.test(u.pathname);
  if(!doc&&!js)return;
  const key=doc?BASE:u.pathname+u.search;
  e.respondWith(caches.open(C).then(c=>c.match(key).then(hit=>{
    const net=fetch(doc?BASE:r,{cache:'no-cache',credentials:'omit'}).then(res=>{if(res&&res.ok&&res.type==='basic'&&!res.redirected)c.put(key,res.clone());return res});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net;
  })));
});
