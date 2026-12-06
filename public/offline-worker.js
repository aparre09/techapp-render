/* TechApp offline shell: public static assets only; never cache Google or Supabase APIs. */
const CACHE='techapp-shell-v570-css-complete';
const origin=self.location.origin;
const LIBS=['https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js','https://cdn.jsdelivr.net/npm/docx-preview@0.3.6/dist/docx-preview.min.js','https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js','https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/build/pdf.min.mjs','https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/build/pdf.worker.min.mjs'];
const CSS_ASSETS=["/css/main-v570.css","/css/ordered-01-v570.css","/css/ordered-02-v570.css","/css/ordered-03-v570.css","/css/ordered-04-v570.css","/css/ordered-05-v570.css","/css/ordered-06-v570.css","/css/ordered-07-v570.css","/css/ordered-08-v570.css","/css/ordered-09-v570.css","/css/ordered-10-v570.css","/css/ordered-11-v570.css","/css/ordered-12-v570.css","/css/ordered-13-v570.css","/css/ordered-14-v570.css","/css/ordered-15-v570.css"];
const asset=u=>u.origin===origin&&(['/config.js','/cloud.js'].includes(u.pathname)||CSS_ASSETS.includes(u.pathname));
const shellURL=new URL('/index.html',origin).href;
function boundedFetch(input,options={},ms=10000){const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),ms);return fetch(input,{...options,signal:ac.signal}).finally(()=>clearTimeout(timer));}
function safe(r,u){return r.ok&&r.type!=='opaque'&&(!r.url||new URL(r.url).origin===u.origin);}
function shellAssets(html){if(!html.includes('id="taMobileNav"')||!html.includes('class="techapp-version"'))throw Error('Not a TechApp shell');const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m=>new URL(m[1],origin)).filter(asset);const styles=[...html.matchAll(/<link\b[^>]*>/gi)].filter(m=>/\brel=["']stylesheet["']/i.test(m[0])).map(m=>m[0].match(/\bhref=["']([^"']+)["']/i)?.[1]).filter(Boolean).map(href=>new URL(href,origin)).filter(asset);const urls=[...scripts,...styles];if(/class="techapp-version">v5\.70</.test(html)&&!CSS_ASSETS.every(path=>styles.some(u=>u.pathname===path)))throw Error('Incomplete stylesheet set');if(!urls.some(u=>u.pathname==='/cloud.js')||!urls.some(u=>u.pathname==='/config.js'))throw Error('Incomplete app shell');return urls;}
async function normalized(r){const headers=new Headers(r.headers);headers.delete('content-encoding');headers.delete('content-length');return new Response(await r.arrayBuffer(),{status:200,headers});}
async function storeShell(c,r){const html=await r.clone().text(),assets=shellAssets(html);await Promise.all(assets.map(async u=>{const v=await boundedFetch(u.href,{cache:'no-store',credentials:'omit'});if(!safe(v,u)||!(await v.clone().text()).trim()||(u.pathname.endsWith('.css')&&!/^text\/css\b/i.test(v.headers.get('content-type')||'')))throw Error('Shell asset unavailable: '+u.pathname);await c.put(u.href,await normalized(v));}));await c.put(shellURL,await normalized(r));}
async function shellReady(c){try{const r=await c.match(shellURL);if(!r)return false;const urls=shellAssets(await r.text());return (await Promise.all(urls.map(u=>c.match(u.href)))).every(Boolean);}catch{return false;}}
let preparing=null;
async function prepare(){if(preparing)return preparing;preparing=(async()=>{const c=await caches.open(CACHE);const r=await boundedFetch(shellURL,{cache:'no-store',credentials:'omit'},15000);if(!safe(r,new URL(shellURL)))throw Error('App shell unavailable');await storeShell(c,r);if(!await shellReady(c))throw Error('Offline cache verification failed');return c;})().finally(()=>{preparing=null;});return preparing;}
async function optionalLibs(c){await Promise.allSettled(LIBS.map(async url=>{if(await c.match(url))return;const u=new URL(url),r=await boundedFetch(url,{mode:'cors',credentials:'omit',cache:'reload'},7000);if(safe(r,u))await c.put(url,r);}));}
self.addEventListener('install',e=>e.waitUntil((async()=>{await prepare();await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);if(!await shellReady(c))throw Error('Offline shell not verified');await self.clients.claim();for(const k of await caches.keys())if(k.startsWith('techapp-shell-')&&k!==CACHE)await caches.delete(k);await optionalLibs(c);})()));
self.addEventListener('message',e=>{if(e.data?.type!=='TA_SHELL_STATUS'&&e.data?.type!=='TA_PREPARE_OFFLINE')return;const port=e.ports[0];e.waitUntil((async()=>{try{const c=e.data.type==='TA_PREPARE_OFFLINE'?await prepare():await caches.open(CACHE);const ready=await shellReady(c);port?.postMessage({ready});if(e.data.type==='TA_PREPARE_OFFLINE'&&ready)await optionalLibs(c);}catch(err){port?.postMessage({ready:false,error:err.message});}})());});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||r.headers.has('authorization'))return;const nav=u.origin===origin&&(r.mode==='navigate'||r.destination==='document')&&['/','/index.html'].includes(u.pathname);const lib=LIBS.includes(u.href);if(!nav&&!asset(u)&&!lib)return;
 e.respondWith((async()=>{const c=await caches.open(CACHE),key=nav?shellURL:u.href,old=await c.match(key);
  if(lib&&old)return old;
  try{const v=await boundedFetch(r,{cache:'no-store'},15000);if(!safe(v,u)){if(old)return old;return v;}
   if(nav){try{shellAssets(await v.clone().text());}catch(err){if(old)return old;throw err;}const copy=v.clone();e.waitUntil(storeShell(c,copy).catch(err=>console.warn('Offline shell update deferred',err)));return v;}
   await c.put(key,v.clone());return v;
  }catch(err){if(old)return old;throw err;}
 })());
});
