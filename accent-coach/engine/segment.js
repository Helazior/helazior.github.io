// Free speech: the recording is cut into phrases at the pauses, longest pauses first, so that each phrase can be
// recognised and analysed like a read sentence (the phoneme model and the recogniser work on short stretches).
// pcm: 16 kHz samples. Returns [{ start, end }] in seconds.
export function splitPhrases(pcm, { sampleRate = 16000, maxLen = 12, minLen = 1.5, pause = 0.4 } = {}) {
  const hop = Math.round(sampleRate / 100), n = Math.floor(pcm.length / hop);
  if (n < 10) return [];
  const db = new Float32Array(n);
  for (let k = 0; k < n; k++) { let e = 0; for (let i = k * hop; i < (k + 1) * hop; i++) e += pcm[i] * pcm[i]; db[k] = 10 * Math.log10(e / hop + 1e-10); }
  const sorted = Float32Array.from(db).sort(), loud = sorted[Math.floor(0.95 * (n - 1))], floor = sorted[Math.floor(0.1 * (n - 1))];
  const thr = Math.max(loud - 35, floor + 8, loud - (loud - floor) * 0.6);
  // speech frames, with short gaps (stop consonants) closed and tiny blips (clicks) dropped
  let runs = [];
  for (let k = 0; k < n; k++) if (db[k] > thr) { if (runs.length && k - runs[runs.length - 1][1] <= 15) runs[runs.length - 1][1] = k + 1; else runs.push([k, k + 1]); }
  runs = runs.filter(([a, b]) => b - a >= 8);
  if (!runs.length) return [];
  const maxF = maxLen * 100, minF = minLen * 100, pauseF = pause * 100;
  const cut = (rs) => {
    let best = -1, gap = 0;
    for (let i = 1; i < rs.length; i++) { const g = rs[i][0] - rs[i - 1][1]; if (g > gap) { gap = g; best = i; } }
    if (best < 0 || (rs[rs.length - 1][1] - rs[0][0] <= maxF && gap < pauseF)) return [[rs[0][0], rs[rs.length - 1][1]]];
    return [...cut(rs.slice(0, best)), ...cut(rs.slice(best))];
  };
  let parts = cut(runs);
  // a stretch with no pause at all: cut at the quietest frame of its middle part
  parts = parts.flatMap(function split([a, b]) {
    if (b - a <= maxF) return [[a, b]];
    let q = a + Math.floor((b - a) / 3);
    for (let k = q; k < a + Math.floor((2 * (b - a)) / 3); k++) if (db[k] < db[q]) q = k;
    return [...split([a, q]), ...split([q, b])];
  });
  // very short phrases ("Well,") join their nearest neighbour when the result stays short enough
  for (let i = 0; i < parts.length; i++) {
    if (parts.length < 2 || parts[i][1] - parts[i][0] >= minF) continue;
    const left = i > 0 ? parts[i][0] - parts[i - 1][1] : Infinity, right = i + 1 < parts.length ? parts[i + 1][0] - parts[i][1] : Infinity;
    const j = left <= right ? i - 1 : i + 1, a = Math.min(parts[i][0], parts[j][0]), b = Math.max(parts[i][1], parts[j][1]);
    if (b - a > maxF) continue;
    parts.splice(Math.min(i, j), 2, [a, b]);
    i = Math.max(-1, Math.min(i, j) - 1);
  }
  // a little margin around each phrase, without overlapping the next one
  return parts.map(([a, b], i) => {
    const lo = i ? (parts[i - 1][1] + a) / 2 : 0, hi = i + 1 < parts.length ? (b + parts[i + 1][0]) / 2 : n;
    return { start: Math.max(lo, a - 15) / 100, end: Math.min(hi, b + 20) / 100 };
  });
}
