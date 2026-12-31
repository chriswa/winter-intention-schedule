// Keeps the last good copy of the schedule on the phone so it opens without service.
// Online, the network copy always wins; the saved copy is used only when the network fails or takes too long.
const PAGE='wi-page-1',FILES='wi-files-1',HOME=new URL('./',self.location).href,WAIT=3000;
const FONTS='https://fonts.googleapis.com/css2?family=Figtree:wght@400;600&family=Zilla+Slab:wght@600;700&display=swap';
const good=t=>t.includes('id="days"')&&t.includes('</html>');
async function latest(){
  const r=await fetch(HOME,{cache:'no-cache'});
  if(!r.ok)throw Error('status '+r.status);
  const t=await r.clone().text();
  if(!good(t))throw Error('not the schedule');
  await (await caches.open(PAGE)).put(HOME,r.clone()).catch(()=>{});
  return r;
}
async function extras(){
  const c=await caches.open(FILES);
  await Promise.allSettled(['favicon.png','apple-touch-icon.png'].map(f=>c.add(new URL(f,HOME).href)));
  const r=await fetch(FONTS);if(!r.ok)return;
  await c.put(FONTS,r.clone());
  const urls=[...new Set((await r.text()).match(/https:\/\/fonts\.gstatic\.com[^)'"]+/g)||[])];
  await Promise.allSettled(urls.map(u=>c.add(u)));
}
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(latest().then(()=>extras().catch(()=>{})))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // chriswa.github.io hosts other pages too, so only ever touch caches named wi-
  for(const k of await caches.keys())if(k.startsWith('wi-')&&k!==PAGE&&k!==FILES)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);
  if(q.method!=='GET')return;
  if(q.mode==='navigate'&&(u.origin+u.pathname===HOME||u.origin+u.pathname===HOME+'index.html')){
    const net=latest();net.catch(()=>{});e.waitUntil(net.catch(()=>{}));
    e.respondWith((async()=>{
      const saved=await caches.match(HOME,{cacheName:PAGE}).catch(()=>null);
      if(!saved)return net.catch(()=>fetch(q));
      return Promise.race([net,new Promise(r=>setTimeout(r,WAIT,saved))]).catch(()=>saved);
    })());
  }else if(u.host==='fonts.googleapis.com'||u.host==='fonts.gstatic.com'||/\/(favicon|apple-touch-icon)\.png$/.test(u.pathname)){
    e.respondWith((async()=>(await caches.match(q.url,{cacheName:FILES}).catch(()=>null))||fetch(q))());
  }
});
