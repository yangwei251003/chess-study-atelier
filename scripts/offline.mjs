import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const dir = path.resolve("dist");
export function offlineAssets() {
  const targets = [
    "index.html",
    "icons.svg",
    "knight.svg",
    ...["assets", "content"].flatMap((folder) =>
      fs.readdirSync(path.join(dir, folder)).map((file) => folder + "/" + file),
    ),
  ];
  const digest = crypto.createHash("sha256");
  for (const f of targets) digest.update(fs.readFileSync(path.join(dir, f)));
  const version = digest.digest("hex").slice(0, 12);
  fs.writeFileSync(
    path.join(dir, "sw.js"),
    "const prefix='chess-atelier-pages-'+new URL(self.registration.scope).pathname+'-', name=prefix+'" +
      version +
      "'; const files=" +
      JSON.stringify(targets) +
      ";\n" +
      "self.addEventListener('install',event=>{event.waitUntil(caches.open(name).then(c=>c.addAll(files.map(f=>new URL(f,self.registration.scope).href))).then(()=>self.skipWaiting()))})\nself.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))\nself.addEventListener('fetch',event=>{const req=event.request,u=new URL(req.url);if(req.method!=='GET'||!req.url.startsWith(self.registration.scope)||u.pathname.endsWith('/sw.js'))return\n const file=u.pathname.slice(new URL(self.registration.scope).pathname.length)\n if(req.mode==='navigate'){event.respondWith(caches.open(name).then(c=>c.match(new URL('index.html',self.registration.scope).href)).then(r=>r||fetch(req)));return}\n if(!files.includes(file))return\n event.respondWith(caches.open(name).then(async c=>{const old=await c.match(req);if(old)return old;const res=await fetch(req);if(res.ok)await c.put(req,res.clone());return res}))})",
  );
}
