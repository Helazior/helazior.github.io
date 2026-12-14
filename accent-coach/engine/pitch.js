// Melody (pitch) and loudness tracking, and word-by-word comparison with a model voice.
// Pure functions on 16 kHz mono Float32Array audio.

const SR = 16000, HOP = 160, WIN = 640;          // 10 ms hop, 40 ms window
const MIN_LAG = Math.floor(SR / 400), MAX_LAG = Math.ceil(SR / 60);

// Returns { f0: Float32Array (Hz, 0 = unvoiced), db: Float32Array } with one value every 10 ms.
export function track(pcm) {
  const n = Math.max(0, Math.floor((pcm.length - WIN - MAX_LAG) / HOP));
  const f0 = new Float32Array(n), db = new Float32Array(n);
  let peak = 1e-9;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  for (let k = 0; k < n; k++) {
    const o = k * HOP;
    let e0 = 0;
    for (let i = 0; i < WIN; i++) e0 += pcm[o + i] * pcm[o + i];
    db[k] = 10 * Math.log10(e0 / WIN / (peak * peak) + 1e-10);
    if (db[k] < -40) continue;
    let best = 0, bestLag = 0, e1 = 0;
    for (let i = 0; i < WIN; i++) e1 += pcm[o + MIN_LAG + i] ** 2;
    for (let lag = MIN_LAG; lag <= MAX_LAG; lag++) {
      let c = 0;
      for (let i = 0; i < WIN; i += 2) c += pcm[o + i] * pcm[o + lag + i];
      const r = (2 * c) / Math.sqrt(e0 * e1 + 1e-12);
      // prefer shorter lags slightly, to avoid octave errors
      if (r > best * 1.03) { best = r; bestLag = lag; }
      e1 += pcm[o + lag + WIN] ** 2 - pcm[o + lag] ** 2;
    }
    if (best > 0.55) f0[k] = SR / bestLag;
  }
  // remove isolated jumps (median of 5)
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const w = [];
    for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) if (f0[j] > 0) w.push(f0[j]);
    out[k] = f0[k] > 0 && w.length >= 3 ? w.sort((a, b) => a - b)[w.length >> 1] : 0;
  }
  return { f0: out, db };
}

const quantile = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

// words: [{ word, start, end }] in seconds. Returns overall figures and one entry per word.
export function prosody(pcm, words) {
  const { f0: raw, db } = track(pcm);
  // Only the frames inside words count: breath, room noise and silence are not melody.
  const f0 = new Float32Array(raw.length);
  const lo = words.length ? Math.floor(words[0].start * 100) : 0, hi = words.length ? Math.ceil(words[words.length - 1].end * 100) : raw.length;
  for (let k = Math.max(0, lo); k < Math.min(raw.length, hi); k++) f0[k] = raw[k];
  const first = quantile([...f0].filter((x) => x > 0), 0.5);
  // A voice rarely moves more than an octave around its median: beyond that it is a tracking error.
  for (let k = 0; k < f0.length; k++) if (f0[k] > 0 && Math.abs(12 * Math.log2(f0[k] / first)) > 10) f0[k] = 0;
  const voiced = [...f0].filter((x) => x > 0);
  if (voiced.length < 10) return null;
  const median = quantile(voiced, 0.5);
  const st = (hz) => 12 * Math.log2(hz / median);
  const speech = words.length ? [Math.floor(words[0].start * 100), Math.ceil(words[words.length - 1].end * 100)] : [0, f0.length];
  const loud = [...db.slice(speech[0], speech[1])].filter((x) => x > -40);
  const meanDb = loud.reduce((a, b) => a + b, 0) / Math.max(1, loud.length);
  const total = words.reduce((a, w) => a + (w.end - w.start), 0) || 1;
  const perWord = words.map((w) => {
    const a = Math.max(0, Math.floor(w.start * 100)), b = Math.min(f0.length, Math.ceil(w.end * 100));
    const p = [], e = [];
    for (let k = a; k < b; k++) { if (f0[k] > 0) p.push(st(f0[k])); e.push(db[k]); }
    return {
      word: w.word, start: w.start, end: w.end, duration: w.end - w.start, share: (w.end - w.start) / total,
      pitch: p.length >= 2 ? quantile(p, 0.5) : null, pitchMax: p.length >= 2 ? quantile(p, 0.9) : null,
      loudness: e.length ? Math.max(...e) - meanDb : null,
    };
  });
  const sts = voiced.map(st);
  return {
    medianHz: median, rangeSt: quantile(sts, 0.9) - quantile(sts, 0.1),
    rangeDb: quantile(loud, 0.9) - quantile(loud, 0.1), speechSeconds: total,
    contourStart: Math.max(0, lo) / 100,
    contour: Array.from(f0.slice(Math.max(0, lo), Math.min(f0.length, hi)), (x) => (x > 0 ? Math.round(st(x) * 10) / 10 : null)), words: perWord,
  };
}

// Compare the learner with the model voice on the same sentence. Advice is deliberately sparse.
export function compareProsody(user, ref) {
  if (!user || !ref || user.words.length !== ref.words.length) return null;
  const notes = [];
  const ratio = user.rangeSt / Math.max(0.5, ref.rangeSt);
  if (ratio < 0.6) notes.push({ kind: "flat", text: `Voix trop plate : ta mélodie couvre ${user.rangeSt.toFixed(1)} demi-tons, la voix modèle ${ref.rangeSt.toFixed(1)}.` });
  const words = user.words.map((u, i) => {
    const r = ref.words[i];
    const out = { word: u.word, flag: null, user: u, ref: r };
    if (r.pitchMax !== null && u.pitchMax !== null && r.pitchMax >= 2 && u.pitchMax < r.pitchMax - 3) out.flag = { kind: "raise", text: "monte la voix sur ce mot" };
    else if (r.share < 0.08 && u.share > r.share * 1.9 && u.duration - r.duration > 0.08) out.flag = { kind: "reduce", text: "mot à écraser, dis-le plus vite" };
    return out;
  });
  // do the two melodies move together from word to word?
  const pairs = words.filter((w) => w.user.pitch !== null && w.ref.pitch !== null).map((w) => [w.user.pitch, w.ref.pitch]);
  let similarity = null;
  if (pairs.length >= 4) {
    const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length, my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
    let sxy = 0, sxx = 0, syy = 0;
    for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
    similarity = sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  return { rangeRatio: ratio, similarity, notes, words };
}
