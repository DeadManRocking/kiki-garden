/* Kiki's Secret Pocket Garden: offline keeper (v1.24.0).
   Pages: network first, so new versions arrive when there is signal; the saved copy when there is none.
   Everything else (music, pictures, Lanternwings, fonts): the saved copy first. */
const CACHE="kg-offline-1";
const CORE=["./","index.html","manifest3.webmanifest","offline.json","favicon.ico","pk-32.png","pk-192.png","pk-512.png","pk-apple-180.png",
  "lanternwings/","lanternwings/index.html","lanternwings/wingengine.js","lanternwings/game.js"];
const FONT_HOSTS=["fonts.googleapis.com","fonts.gstatic.com"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>fetch(u,{cache:"no-store"}).then(r=>r.ok?c.put(u,r):null).catch(()=>null)))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("kg-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
function pageKey(url){ const u=new URL(url); let p=u.pathname; if(p.endsWith("/")) p+="index.html"; return u.origin+p; }
async function ranged(resp,range){
  const buf=await resp.arrayBuffer(), n=buf.byteLength, m=/bytes=(\d*)-(\d*)/.exec(range||"");
  if(!m) return new Response(buf,{status:200,headers:{"Content-Type":resp.headers.get("Content-Type")||"application/octet-stream"}});
  let a=m[1]===""?NaN:+m[1], b=m[2]===""?NaN:+m[2];
  if(isNaN(a)){ a=Math.max(0,n-(b||0)); b=n-1; } else if(isNaN(b)||b>=n) b=n-1;
  if(a>=n) return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+n}});
  return new Response(buf.slice(a,b+1),{status:206,headers:{"Content-Type":resp.headers.get("Content-Type")||"audio/mpeg",
    "Content-Range":`bytes ${a}-${b}/${n}`,"Content-Length":String(b-a+1),"Accept-Ranges":"bytes"}});
}
async function page(req){
  const c=await caches.open(CACHE), key=pageKey(req.url);
  const net=fetch(req).then(r=>{ if(r.ok&&r.status===200) c.put(key,r.clone()); return r; });
  try{ return await Promise.race([net,new Promise((_,no)=>setTimeout(()=>no(new Error("slow")),5000))]); }
  catch(e){ const hit=await c.match(key)||await c.match(req,{ignoreSearch:true}); if(hit) return hit; return net; }
}
async function asset(req,font){
  const c=await caches.open(CACHE), range=req.headers.get("range");
  const hit=await c.match(req,{ignoreSearch:!font,ignoreVary:true});
  if(hit) return range?ranged(hit,range):hit;
  const r=await fetch(req);
  if(!range&&r.ok&&r.status===200&&(font||r.type==="basic")) c.put(req,r.clone()).catch(()=>{});
  return r;
}
self.addEventListener("fetch",e=>{
  const req=e.request; if(req.method!=="GET") return;
  const u=new URL(req.url);
  if(FONT_HOSTS.includes(u.hostname)){ e.respondWith(asset(req,true)); return; }
  if(u.origin!==self.location.origin) return;                       /* OpenAI, ntfy, Google: always live */
  const base=new URL("./",self.registration.scope).pathname;
  const rel=u.pathname.slice(base.length);
  if(u.searchParams.has("cb")||/^(bell-orchard\/|go\/|ui-painter|book-painter|vibe\.html)/.test(rel)) return;   /* update checks and other pages */
  if(req.mode==="navigate"||rel===""||rel.endsWith("/")||rel.endsWith(".html")){ e.respondWith(page(req)); return; }
  e.respondWith(asset(req,false));
});
