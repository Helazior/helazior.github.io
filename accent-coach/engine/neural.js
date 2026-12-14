// Browser side of the detector: loads the phoneme model once, then analyses recordings on the device.
import { scoreUtterance } from "./align.js";
import { prosody } from "./pitch.js";
import { decode, matchWords, gradeWord, verdict } from "./hear.js";
import { featurize, unpack, L, D } from "./scorer.js";

// onnxruntime-web 1.20.1, served with the app so that it does not depend on a CDN.
const ORT_URL = new URL("../vendor/ort/", import.meta.url).href;
export const MODEL = { base: new URL("../model/", import.meta.url).href, parts: ["phon.int8.onnx.part0", "phon.int8.onnx.part1"], version: "base-timit-int8-1" };
export const ENGINE = "scorer-1";

let scorer = null;
let ready = null, ort = null, session = null, vocab = null, dict = null;

// Downloads a model file once and keeps it in the browser's cache storage (name: one per model version).
export async function cached(url, onProgress, cacheName = "accent-coach-model-" + MODEL.version) {
  const cache = "caches" in self ? await caches.open(cacheName) : null;
  let res = cache && (await cache.match(url));
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error("Téléchargement impossible : " + url);
    if (cache) { try { await cache.put(url, res.clone()); } catch { /* storage full: keep going without cache */ } }
  }
  const buf = await res.arrayBuffer();
  onProgress?.(buf.byteLength);
  return buf;
}

// onStatus(text) is called with human-readable progress.
export function loadDetector(onStatus = () => {}) {
  return (ready ||= (async () => {
    onStatus("Chargement du moteur…");
    ort = await import(ORT_URL + "ort.wasm.min.mjs");
    ort.env.wasm.wasmPaths = ORT_URL;
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    let done = 0;
    const bufs = [];
    for (const part of MODEL.parts) bufs.push(await cached(MODEL.base + part, (n) => { done += n; onStatus(`Téléchargement du modèle… ${Math.round(done / 1e6)} Mo`); }));
    const bytes = new Uint8Array(bufs.reduce((a, b) => a + b.byteLength, 0));
    let o = 0;
    for (const b of bufs) { bytes.set(new Uint8Array(b), o); o += b.byteLength; }
    onStatus("Préparation du modèle…");
    session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    vocab = await (await fetch(MODEL.base + "vocab.json")).json();
    dict = await (await fetch(MODEL.base + "dict.json")).json();
    try { scorer = await ort.InferenceSession.create(new Uint8Array(await (await fetch(MODEL.base + "scorer.onnx")).arrayBuffer()), { executionProviders: ["wasm"] }); } catch { scorer = null; }
    onStatus("");
  })().catch((e) => { ready = null; throw e; }));
}

// The onnxruntime-web module, once loadDetector() has run (shared with the model voice, engine/tts.js).
export const runtime = () => ort;

// Any recording the browser can decode -> mono 16 kHz samples.
export async function decodeTo16k(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16000)), 16000);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

export const tokenize = (text) => (text.toLowerCase().match(/[a-z']+/g) || []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);

function level(pcm) {
  let mean = 0, sd = 0;
  for (let i = 0; i < pcm.length; i++) mean += pcm[i];
  mean /= pcm.length;
  for (let i = 0; i < pcm.length; i++) sd += (pcm[i] - mean) ** 2;
  return { mean, sd: Math.sqrt(sd / pcm.length + 1e-7) };
}

// Everything after the phoneme model, shared by the app and the benchmarks (Node).
// logp: model output (T frames x V classes); runScorer(features) -> { phone, word, utt } or null.
export async function analyseLogp({ logp, T, V, pcm, text, dict, vocab, runScorer }) {
  const all = tokenize(text);
  const known = all.map((w) => (dict[w] ? { word: w, phones: dict[w].split(" ") } : null));
  if (!known.some(Boolean)) return { error: "Aucun mot connu du dictionnaire." };
  const wp = known.filter(Boolean);
  const names = Object.entries(vocab).reduce((a, [k, v]) => { a[v] = k; return a; }, []);
  // 1) what was actually heard, compared with the expected phones
  const heardPhones = decode(logp, T, V, names);
  const m = matchWords(heardPhones, wp);
  const overall = { verdict: level(pcm).sd < 0.003 ? "silence" : verdict(m.match, m.heardCount, m.wantCount), match: m.match, heard: heardPhones.map((h) => h.phone).join(" ") };
  // 2) how well the expected phones fit the audio
  const scored = scoreUtterance(logp, T, V, vocab, wp);
  if (!scored) return { error: "Je n'ai pas réussi à caler la phrase sur le son (trop court, trop de bruit, ou autre phrase ?).", overall };
  scored.forEach((w, i) => { w.grade = gradeWord(m.words[i], w); });
  // 3) trained scorer: marks like the experts', per sound, per word and for the sentence (0..1)
  if (runScorer) {
    try {
      const f = featurize(logp, T, V, vocab, scored, m);
      const u = unpack(await runScorer(f), f.owner, scored);
      overall.score = Math.max(0, Math.min(1, u.utt));
      scored.forEach((w, i) => { w.score = u.words[i].score; w.phones.forEach((p, k) => { p.score = u.words[i].phones[k]; }); });
    } catch { /* keep the rule-based result */ }
  }
  let k = 0;
  const words = all.map((w, i) => (known[i] ? { ...scored[k++], known: true } : { word: w, known: false, phones: [], variants: [], issues: [] }));
  return { words, overall, prosody: prosody(pcm, scored) };
}

// Returns { words: [...one per word of the text...], overall, prosody, ms } or { error }.
export async function analyse(pcm, text) {
  await loadDetector();
  const t0 = performance.now();
  const { mean, sd } = level(pcm);
  const input = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) input[i] = (pcm[i] - mean) / sd;
  const out = (await session.run({ audio: new ort.Tensor("float32", input, [1, input.length]) })).logp;
  const runScorer = scorer && (async (f) => {
    const r = await scorer.run({ x: new ort.Tensor("float32", f.x, [1, L, D]), ids: new ort.Tensor("int64", f.ids, [1, L]), mk: new ort.Tensor("float32", f.mk, [1, L]) });
    return { phone: r.phone.data, word: r.word.data, utt: r.utt.data };
  });
  const result = await analyseLogp({ logp: out.data, T: out.dims[1], V: out.dims[2], pcm, text, dict, vocab, runScorer });
  return result.error ? result : { ...result, ms: Math.round(performance.now() - t0), model: MODEL.version, engine: ENGINE };
}
