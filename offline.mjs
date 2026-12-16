import { readdirSync, writeFileSync } from "node:fs";
const paths = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name != "sw.js")
  .map((e) => (e.parentPath + "/" + e.name).slice(4));
writeFileSync(
  "dist/sw.js",
  `
const key='shinan-${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(paths)})).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shinan-')&&k!==key).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{const u=new URL(e.request.url);if(u.origin===location.origin&&e.request.method==='GET')e.respondWith(caches.match(u.pathname==='/'?'/index.html':u.pathname).then(r=>r||fetch(e.request)))}
`,
);
