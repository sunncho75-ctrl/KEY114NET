'use strict';
// Scoped online-only shell. Never cache pages, tokens, configuration or customer data.
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url),scope=new URL(self.registration.scope);if(r.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;if(r.mode==='navigate')e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response('인터넷 연결을 확인한 뒤 다시 열어 주세요.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));});
