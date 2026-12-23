// Biblioteca: merge și fără internet; versiunea nouă se ia singură când există conexiune
const CACHE = "imp-bib-app-v1", LIB = "imp-bib-lib";   // LIB = cititorul de PDF, se păstrează între versiuni
const FILES = ["./", "./index.html", "./style.css", "./app.js", "./pack.js", "./gemini.js", "./dex.js", "./rofix.js", "./fix-worker.js", "./bookfind.js", "./readhist.js", "./tts.js", "./piper-worker.js", "./music.js", "./music.json", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./intro.mp4", "./intro-0.jpg", "./intro-1.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  // curățăm doar versiunile noastre vechi
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("imp-bib-app-") && x !== CACHE).map(x => caches.delete(x)))));
  self.clients.claim();
});
// iPhone cere filmul pe bucăți (Range): le tăiem din fișierul păstrat, ca introul să meargă și fără internet
async function video(req) {
  const u = new URL(req.url), c = await caches.open(CACHE);
  let r = await c.match(u.origin + u.pathname);
  if (!r) { r = await fetch(u.origin + u.pathname); if (r.ok) c.put(u.origin + u.pathname, r.clone()); }
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || ""); if (!m || !r.ok) return r;
  const b = await r.arrayBuffer(), n = b.byteLength, a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (a >= n) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${n}` } });
  return new Response(b.slice(a, z + 1), { status: 206, headers: { "Content-Type": "video/mp4", "Content-Range": `bytes ${a}-${z}/${n}`, "Content-Length": String(z - a + 1), "Accept-Ranges": "bytes" } });
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname === "cdn.jsdelivr.net" && /\/pdfjs-dist@|\/tesseract\.js|\/@tesseract\.js-data\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(LIB).then(x => x.put(e.request, c)); } return r; })));
    return;
  }
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith("/intro.mp4")) { e.respondWith(video(e.request)); return; }
  if (e.request.headers.has("range") || /\.(m4a|mp3|wav)$/i.test(u.pathname)) return;
  const key = new Request(u.origin + u.pathname);
  if (u.pathname.endsWith("/ro-words.txt")) {
    e.respondWith(caches.match(key).then(m => m || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(key, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(key, c)); } return r; }).catch(() => caches.match(key)));
});
