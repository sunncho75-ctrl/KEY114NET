'use strict';
// KEY114NET v17.4.10: cache only public, non-user assets. Never cache Google Apps Script or user routes.
const CACHE='key114net-public-v17410';
const root=new URL('./',self.location.href);
const PUBLIC=['manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','offline.html'].map(p=>new URL(p,root).href);
const OFFLINE=new URL('offline.html',root).href;
self.addEventListener('install',event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(PUBLIC);await self.skipWaiting()})())});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('key114net-public-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 if(PUBLIC.includes(u.href)){event.respondWith((async()=>{const c=await caches.open(CACHE);return (await c.match(u.href))||fetch(r)})());return;}
 if(r.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===root.pathname+'index.html'||u.pathname===root.pathname+'legacy/'||u.pathname===root.pathname+'legacy/index.html')){
   event.respondWith(fetch(r,{cache:'no-store'}).catch(async()=>{const c=await caches.open(CACHE);return await c.match(OFFLINE)||new Response('KEY114: 인터넷에 연결해 주세요.',{headers:{'Content-Type':'text/plain;charset=utf-8'}})}));
 }
});
