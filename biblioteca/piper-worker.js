// Vocea de pe telefon (Piper, rețea neuronală care rulează local): fără limită, merge și fără internet după prima descărcare.
// Vocea: ro_RO „mihai” (rhasspy/piper-voices, CC0). Motor: onnxruntime-web + piper-phonemize (espeak-ng), încărcate de pe CDN.
const ORT = "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/";
const PH = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";
const VOICE = "ro/ro_RO/mihai/medium/ro_RO-mihai-medium.onnx";
const HF = ["https://huggingface.co/rhasspy/piper-voices/resolve/main/", "https://huggingface.co/diffusionstudio/piper-voices/resolve/main/"];
const CN = "imp-bib-piper-v1", KEY = n => new URL("./piper-cache/" + n, self.location.href).href;
const FILES = [
  { n: "voice.onnx", u: HF.map(h => h + VOICE), mb: 63 },
  { n: "voice.json", u: HF.map(h => h + VOICE + ".json"), mb: 0 },
  { n: "ph.data", u: [PH + ".data"], mb: 18 },
  { n: "ph.wasm", u: [PH + ".wasm"], mb: 1 },
  { n: "ort-simd.wasm", u: [ORT + "ort-wasm-simd.wasm"], mb: 10 },
];
const post = (m, t) => self.postMessage(m, t || []);

async function cached(n) { try { const c = await caches.open(CN), r = await c.match(KEY(n)); return r ? await r.arrayBuffer() : null; } catch (_) { return null; } }
async function get(f, onp) {
  const have = await cached(f.n); if (have) return have;
  let last;
  for (const u of f.u) {
    try {
      const r = await fetch(u, { mode: "cors" }); if (!r.ok) { last = new Error(`HTTP ${r.status}`); continue; }
      const tot = +(r.headers.get("content-length") || 0), rd = r.body && r.body.getReader(), parts = []; let got = 0;
      if (rd) { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onp && onp(got, tot); } }
      const buf = rd ? await new Blob(parts).arrayBuffer() : await r.arrayBuffer();
      try { const c = await caches.open(CN); await c.put(KEY(f.n), new Response(buf.slice(0))); } catch (_) { }
      return buf;
    } catch (e) { last = e; }
  }
  throw last || new Error("descărcare eșuată");
}

let ready = null, sess = null, cfg = null, phWasm = null, phData = null;
async function status() { const r = {}; for (const f of FILES) r[f.n] = !!(await cached(f.n)); return Object.values(r).every(Boolean); }
async function load() {
  if (ready) return ready;
  ready = (async () => {
    const total = FILES.reduce((a, f) => a + f.mb, 0); let done = 0;
    const bufs = {};
    for (const f of FILES) {
      bufs[f.n] = await get(f, (g, t) => post({ t: "prog", p: Math.min(.99, (done + (t ? g / t : 0) * f.mb) / total), mb: Math.round(done + g / 1048576) }));
      done += f.mb; post({ t: "prog", p: Math.min(.99, done / total), mb: done });
    }
    cfg = JSON.parse(new TextDecoder().decode(bufs["voice.json"]));
    phWasm = bufs["ph.wasm"]; phData = bufs["ph.data"];
    importScripts(ORT + "ort.wasm.min.js", PH + ".js");
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = { "ort-wasm-simd.wasm": URL.createObjectURL(new Blob([bufs["ort-simd.wasm"]], { type: "application/wasm" })), "ort-wasm.wasm": ORT + "ort-wasm.wasm" };
    sess = await ort.InferenceSession.create(bufs["voice.onnx"], { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    post({ t: "prog", p: 1 });
    return true;
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

// text → coduri de foneme (espeak-ng, română)
function phonemes(text) {
  return new Promise((res, rej) => {
    const out = [];
    createPiperPhonemize({
      print: l => { try { out.push(...JSON.parse(l).phoneme_ids); } catch (_) { } },
      printErr: () => { },
      wasmBinary: phWasm.slice(0),
      getPreloadedPackage: () => phData.slice(0),
      locateFile: f => f.endsWith(".wasm") ? PH + ".wasm" : f.endsWith(".data") ? PH + ".data" : f,
      noInitialRun: true,
    }).then(m => {
      try { m.callMain(["-l", cfg.espeak.voice, "--input", JSON.stringify([{ text }]), "--espeak_data", "/espeak-ng-data"]); res(out); }
      catch (e) { if (out.length) res(out); else rej(e); }
    }, rej);
  });
}
// împărțim în propoziții scurte: modelul sună mai bine și nu obosește la texte lungi
function sentences(t) {
  const s = t.replace(/\s+/g, " ").trim().match(/[^.!?…;:]+[.!?…;:]+["”»)]*\s*|[^.!?…;:]+$/g) || [t];
  const out = [];
  for (let x of s) { x = x.trim(); if (!x) continue;
    while (x.length > 260) { let k = x.lastIndexOf(",", 240); if (k < 80) k = x.lastIndexOf(" ", 240); if (k < 40) k = 240; out.push(x.slice(0, k + 1).trim()); x = x.slice(k + 1).trim(); }
    if (x) out.push(x); }
  return out;
}
async function synth({ text, len = 1, noise = .55, gap = .3 }) {
  await load();
  const sr = cfg.audio.sample_rate, pieces = [], silence = new Float32Array(Math.round(sr * gap));
  for (const s of sentences(text)) {
    if (!/[a-zăâîșțA-ZĂÂÎȘȚ0-9]/.test(s)) continue;
    const ids = await phonemes(s); if (!ids.length) continue;
    const feeds = {
      input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", Float32Array.from([noise, len, cfg.inference.noise_w]), [3]),
    };
    const r = await sess.run(feeds); pieces.push(r.output.data, silence);
  }
  let n = 0; for (const p of pieces) n += p.length;
  const all = new Float32Array(n); let o = 0; for (const p of pieces) { all.set(p, o); o += p.length; }
  return { pcm: all, sr };
}

let Q = Promise.resolve();
self.onmessage = ev => { const m = ev.data; Q = Q.then(() => handle(m)); };
async function handle(m) {
  try {
    if (m.t === "status") post({ t: "status", id: m.id, ok: await status() });
    else if (m.t === "load") { await load(); post({ t: "loaded", id: m.id }); }
    else if (m.t === "synth") { const t0 = Date.now(), r = await synth(m); post({ t: "audio", id: m.id, pcm: r.pcm, sr: r.sr, ms: Date.now() - t0 }, [r.pcm.buffer]); }
    else if (m.t === "remove") { await caches.delete(CN); ready = null; sess = null; post({ t: "removed", id: m.id }); }
  } catch (e) { post({ t: "err", id: m.id, msg: String(e && e.message || e) }); }
}
