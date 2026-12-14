// Model voice generated on the device for any sentence: the British Piper (VITS) voice en_GB-jenny_dioco-medium,
// the same voice as the read-mode references in refs/, run with onnxruntime-web; the text is turned into eSpeak NG
// phonemes by phonemizer.js (vendored). About 63 MB, downloaded on first use and kept in the browser's cache.
import { loadDetector, runtime, cached } from "./neural.js";

export const VOICE = {
  base: new URL("../model/piper/", import.meta.url).href, name: "en_GB-jenny_dioco-medium",
  parts: ["en_GB-jenny_dioco-medium.onnx.part0", "en_GB-jenny_dioco-medium.onnx.part1"], version: "jenny-medium-1",
};
let ready = null, session = null, config = null, phonemize = null;

export function loadTts(onStatus = () => {}) {
  return (ready ||= (async () => {
    await loadDetector(onStatus);
    const ort = runtime();
    ({ phonemize } = await import(new URL("../vendor/phonemizer/phonemizer.js", import.meta.url).href));
    config = await (await fetch(VOICE.base + VOICE.name + ".onnx.json")).json();
    let done = 0;
    const bufs = [];
    for (const part of VOICE.parts) bufs.push(await cached(VOICE.base + part, (n) => { done += n; onStatus(`Téléchargement de la voix modèle… ${Math.round(done / 1e6)} Mo`); }, "accent-coach-voice-" + VOICE.version));
    const bytes = new Uint8Array(bufs.reduce((a, b) => a + b.byteLength, 0));
    let o = 0;
    for (const b of bufs) { bytes.set(new Uint8Array(b), o); o += b.byteLength; }
    onStatus("Préparation de la voix modèle…");
    session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    onStatus("");
  })().catch((e) => { ready = null; throw e; }));
}

// Piper's input: ^ _ p1 _ p2 _ ... pn _ $ (each phoneme followed by the pad symbol), one sentence at a time.
function phonemeIds(phonemes) {
  const map = config.phoneme_id_map, ids = [...map["^"], ...map["_"]];
  for (const ch of phonemes.normalize("NFD")) if (map[ch]) ids.push(...map[ch], ...map["_"]);
  ids.push(...map["$"]);
  return ids;
}

// text -> { samples: Float32Array, sampleRate }. rate < 1 speaks more slowly.
export async function synthesize(text, { rate = 1 } = {}) {
  await loadTts();
  const ort = runtime();
  const inf = config.inference, out = [];
  const sentences = (text.match(/[^.!?]+[.!?]*/g) || []).map((s) => s.trim()).filter((s) => /[a-z0-9]/i.test(s));
  for (const s of sentences) {
    const end = (s.match(/[.!?]$/) || ["."])[0];
    // phonemizer.js drops punctuation; put the sentence's end back (Piper rises on "?")
    const phonemes = (await phonemize(s.replace(/[.!?]+$/, ""), config.espeak.voice)).join(", ") + end;
    const ids = phonemeIds(phonemes);
    const r = await session.run({
      input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", Float32Array.from([inf.noise_scale, inf.length_scale / rate, inf.noise_w]), [3]),
    });
    out.push(r[session.outputNames[0]].data, new Float32Array(Math.round(config.audio.sample_rate * 0.25)));
  }
  const samples = new Float32Array(out.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const b of out) { samples.set(b, o); o += b.length; }
  return { samples, sampleRate: config.audio.sample_rate };
}

// Float samples -> 16-bit WAV file, for playing and for decodeTo16k().
export function wavBlob(samples, sampleRate) {
  let peak = 1e-9;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0.99 ? 0.99 / peak : 1, n = samples.length, view = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); str(36, "data"); view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i] * gain)) * 32767), true);
  return new Blob([view.buffer], { type: "audio/wav" });
}
