// KEY114NET live wrapper: cache only static public assets; network-only pages and configuration.
// No FCM initialization, no token or user data storage, no automatic page reload.
'use strict';
const SCOPES={
 '/KEY114/':{
   name:'key114-prod-public-v1750-review1',old:['k114-shell-v6'],
   routes:['','index.html','q/','q/index.html'],
   code:['config.js','push.js','push-sw.js','wrapper.js','route-contract.js'],
   assets:['manifest.json','apple-touch-icon.png','favicon-64.png','icon-192.png','icon-512.png','icon-maskable-512.png',
    ...['','q/'].flatMap(p=>['apple-touch-icon.png','favicon-64.png','icon-192.png','icon-512.png','icon-maskable-512.png'].map(f=>p+'icons/'+f)),
    'q/manifest.json']
 },
 '/KEY114NET/':{
   name:'key114net-live1751-public-v1',old:['key114net-live175-public-v1','key114net-public-v17410','key114net-live16-public-v1'],
   routes:['','index.html','legacy/','legacy/index.html'],
   code:['config.js','push.js','push-sw.js','wrapper.js','route-contract.js'],
   assets:['manifest.json','apple-touch-icon.png','icon-192.png','icon-512.png']
 }
};
function installCachePolicy(env){
  const root=new URL(env.scope),s=SCOPES[root.pathname];
  if(root.origin!=='https://sunncho75-ctrl.github.io'||!s)throw Error('Unreviewed service worker scope');
  const path=u=>new URL(u,root).href;
  const assets=new Set(s.assets.map(path)),routes=new Set(s.routes.map(p=>root.pathname+p)),code=new Set(s.code.map(p=>root.pathname+p));
  const isManifest=u=>u.pathname.endsWith('/manifest.json');
  function offline(){
   return new env.Response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KEY114</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;box-sizing:border-box;text-align:center;background:#101722;color:#fff;font:17px system-ui}button{padding:12px 24px;background:#f7c948;color:#0f2a5c;border:0;border-radius:12px;font-weight:bold}</style><main><h1>KEY114</h1><p>인터넷 연결이 원활하지 않습니다.<br>연결을 확인한 뒤 다시 열어 주세요.</p><button onclick="location.reload()">다시 열기</button></main></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }
  const safeAsset=(res,url)=>res && res.ok && !res.redirected && res.url===url &&
    (url.endsWith('.png')?/^image\/png\b/i.test(res.headers.get('content-type')||''):/^(application\/(manifest\+json|json)|text\/plain)\b/i.test(res.headers.get('content-type')||''));
  async function readAsset(url,cacheFirst){
    const c=await env.caches.open(s.name);
    if(cacheFirst){const hit=await c.match(url);if(hit)return hit;}
    try{
      const r=await env.fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'});
      if(safeAsset(r,url)){try{await c.put(url,r.clone())}catch(_){}return r;}
    }catch(_){}
    return await c.match(url)||new env.Response('',{status:503,headers:{'Cache-Control':'no-store'}});
  }
  env.listen('install',e=>{
    // Best effort only: a missing icon must not block connectivity. Do not pre-cache pages/config/push.
    // Do not call skipWaiting automatically; maintenance operator will approve activation.
    e.waitUntil(Promise.allSettled([...assets].map(u=>readAsset(u,false))));
  });
  env.listen('activate',e=>{
    e.waitUntil((async()=>{
      for(const name of s.old){
        if(!(await env.caches.keys()).includes(name))continue;
        const c=await env.caches.open(name);
        // Old k114-shell-v6 may be shared by other applications on the same origin.
        // Purge this repository's URLs only. Do not clear all caches or browser data.
        for(const req of await c.keys()){
          try{
            const u=new URL(req.url||req);
            if(u.origin===root.origin&&u.pathname.startsWith(root.pathname))await c.delete(req);
          }catch(_){}
        }
      }
      // No forced page navigation/reload. Existing work must first finish.
      await env.claim();
    })());
  });
  env.listen('fetch',e=>{
    const r=e.request,u=new URL(r.url);
    if(r.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
    if(r.mode==='navigate'&&routes.has(u.pathname)){
      // Always fresh wrapper; never cache any navigation including token-bearing URLs.
      e.respondWith(env.fetch(r,{cache:'no-store'}).then(x=>x&&x.ok?x:offline(),()=>offline()));
      return;
    }
    if(code.has(u.pathname)||routes.has(u.pathname)){
      // Wrapper/callback JS network only, including cache-busting URLs.
      e.respondWith(env.fetch(r,{cache:'no-store'}).catch(()=>new env.Response('',{status:503,headers:{'Cache-Control':'no-store'}})));
      return;
    }
    if(!u.search&&!u.hash&&assets.has(u.href)){
      e.respondWith(readAsset(u.href,!isManifest(u)));
    }
  });
  return {scope:root.href,cache:s.name,assets:[...assets]};
}

installCachePolicy({scope:self.registration.scope,caches:self.caches,fetch:self.fetch.bind(self),Response:self.Response,listen:self.addEventListener.bind(self),claim:()=>self.clients.claim()});
