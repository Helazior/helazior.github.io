// Stress ("force") of each syllable, measured on its vowel: loudness at its peak and length of the vowel
// (frames within 10 dB of that peak), after removing the slow fall of loudness along the sentence, and
// compared with the sentence's median syllable on a fixed scale (the natives' usual spread). The fixed scale
// matters: a flat voice is drawn flat, and one shouted syllable stands out instead of squeezing the others.
// Unlike a measure over whole words, it does not grow with the length of the word and it can tell HOtel
// from hoTEL. Calibrated on 194 sentences of 31 native British speakers (tools/bench/stress_calib.mjs,
// stress_eval.mjs): pitch was tried too and added nothing once loudness and length are known.
import { track } from "./pitch.js";

export const VOWELS = new Set(["AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);
// w: weights of the two cues (loudness first: it is what "force" means to the learner, and it finds the
// stressed syllable of long words best); scale: the natives' usual spread of each cue within a sentence
// (dB, log of the length); last: bonus for the sentence's last word (natives make its stressed syllable
// softer, the falling pitch carrying the stress there); cuts: limits of levels 0|1|2|3, the first and last
// being the alert limits weak and strong, so that the drawing and the alerts agree; shift: how much stronger
// another syllable must be than the main one for the "wrong syllable" alert; flat: below this spread of the
// sentence's syllables, strong and weak ones are not told apart enough.
export let STRESS_CAL = { w: { loud: 0.7, dur: 0.3 }, scale: { loud: 3.43, dur: 0.367 }, last: 0.38, cuts: [-0.75, 0.1, 0.87], weak: -0.75, strong: 0.87, shift: 1.29, flat: 0.59 };
export const setStressCal = (cal) => { STRESS_CAL = cal; };

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sdev = (xs) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length)) || 1; };
const frameOf = (t) => Math.round((t - 0.02) * 100);   // pitch.js frame k is centred on k*10 ms + 20 ms

// words: the known words of an analysis (phones with start/end in seconds).
// Returns one entry per syllable: { wi (word index), vi (vowel index in the word), t, loud (dB), dur (s) }.
export function syllableFeatures(pcm, words, tracked = track(pcm)) {
  const { db } = tracked, n = db.length;
  const syl = [];
  words.forEach((w, wi) => { let vi = 0; for (const p of w.phones) if (VOWELS.has(p.phone)) syl.push({ wi, vi: vi++, t: (p.start + p.end) / 2 }); });
  if (!syl.length || !n) return syl;
  const sm = new Float32Array(n);
  for (let k = 0; k < n; k++) { let s = 0, c = 0; for (let j = k - 1; j <= k + 1; j++) if (j >= 0 && j < n) { s += db[j]; c++; } sm[k] = s / c; }
  const clampF = (k) => Math.max(0, Math.min(n - 1, k));
  syl.forEach((s, i) => {
    const left = i ? (syl[i - 1].t + s.t) / 2 : s.t - 0.12, right = i + 1 < syl.length ? (s.t + syl[i + 1].t) / 2 : s.t + 0.15;
    const a = clampF(frameOf(Math.max(left, s.t - 0.06))), b = clampF(frameOf(Math.min(right, s.t + 0.08)));
    let peak = -Infinity, pk = a;
    for (let k = a; k <= b; k++) if (sm[k] > peak) { peak = sm[k]; pk = k; }
    const L = clampF(frameOf(left)), R = clampF(frameOf(right));
    let x = pk, y = pk;
    while (x - 1 >= L && db[x - 1] >= db[pk] - 10) x--;
    while (y + 1 <= R && db[y + 1] >= db[pk] - 10) y++;
    s.loud = peak; s.dur = (y - x + 1) / 100;
  });
  return syl;
}

const median = (xs) => { const v = [...xs].sort((a, b) => a - b), h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
// One cue after removing a straight-line trend over time (loudness falls along a sentence), centred on the
// sentence's median syllable.
export function detrended(syl, get) {
  const xs = syl.map(get), ts = syl.map((s) => s.t);
  let r = xs;
  if (syl.length >= 4) {
    const mt = mean(ts), mx = mean(xs);
    const b = ts.reduce((a, t, i) => a + (t - mt) * (xs[i] - mx), 0) / (ts.reduce((a, t) => a + (t - mt) ** 2, 0) || 1);
    r = xs.map((x, i) => x - b * (ts[i] - mt));
  }
  const m = median(r);
  return r.map((x) => x - m);
}

// Adds s.prom (how much stronger than the sentence's median syllable, in natives' spreads) and s.level (0..3)
// to each syllable. Returns the syllables; syl.spread is the spread of the sentence's prominences.
export function prominence(syl, cal = STRESS_CAL) {
  if (syl.length < 3) { syl.forEach((s) => { s.prom = 0; s.level = 1; }); syl.spread = null; return syl; }
  const dl = detrended(syl, (s) => s.loud), dd = detrended(syl, (s) => Math.log(Math.max(0.01, s.dur)));
  const lastWord = syl[syl.length - 1].wi;
  syl.forEach((s, i) => {
    s.prom = (cal.w.loud * dl[i]) / cal.scale.loud + (cal.w.dur * dd[i]) / cal.scale.dur + (s.wi === lastWord ? cal.last || 0 : 0);
    s.level = s.prom < cal.cuts[0] ? 0 : s.prom < cal.cuts[1] ? 1 : s.prom < cal.cuts[2] ? 2 : 3;
  });
  syl.spread = sdev(syl.map((s) => s.prom));
  return syl;
}

// Expected strength (0..3) of each vowel of a word: from the written rhythm when it has one chunk per vowel,
// otherwise from the dictionary stress pattern ("10", "010"...) with the word's level on the main stress.
export function expectedLevels(rhythmWord, vowelCount, pattern) {
  const chunks = rhythmWord.split("·").map((c) => Number(c.split(":")[1]) || 0);
  if (chunks.length === vowelCount) return chunks;
  const top = Math.max(...chunks);
  if (vowelCount <= 1) return [top];
  if (pattern && pattern.length === vowelCount) return [...pattern].map((d) => (d === "1" ? top : d === "2" ? Math.min(top, 1) : 0));
  return Array.from({ length: vowelCount }, (_, i) => (i === 0 ? top : 0));
}

// Compares measured and expected stress. words: known words; rhythmWords: rhythm string words for them;
// patternOf(word): dictionary stress pattern. Returns { corr, syllables, flags (one per word or null) }.
export function compareStress(syl, words, rhythmWords, patternOf, cal = STRESS_CAL) {
  const nv = words.map((w) => w.phones.filter((p) => VOWELS.has(p.phone)).length);
  const exp = words.map((w, i) => expectedLevels(rhythmWords[i] || `${w.word}:1`, nv[i], patternOf(w.word)));
  syl.forEach((s) => { s.expected = exp[s.wi][s.vi]; });
  const xs = syl.map((s) => s.expected), ys = syl.map((s) => s.prom);
  const mx = mean(xs), my = mean(ys);
  const cov = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), corr = syl.length >= 4 && sdev(xs) > 0 ? cov / xs.length / (sdev(xs) * sdev(ys)) : null;
  const flags = words.map((w, wi) => {
    const own = syl.filter((s) => s.wi === wi);
    if (!own.length || syl.length < 3) return null;
    const top = Math.max(...own.map((s) => s.expected)), best = own.reduce((a, s) => (s.prom > a.prom ? s : a));
    const main = own.filter((s) => s.expected === top);
    if (own.length >= 2 && top >= 2 && main.length === 1 && best !== main[0] && best.prom - main[0].prom > cal.shift)
      return { kind: "syllable", vi: main[0].vi, said: best.vi, text: "appui sur la mauvaise syllabe" };
    if (top >= 2 && best.prom < cal.weak) return { kind: "weak", text: "mot important pas assez appuyé" };
    if (top === 0 && best.prom > cal.strong) return { kind: "strong", text: "petit mot trop appuyé, avale-le" };
    return null;
  });
  return { corr, syllables: syl, flags };
}

// Everything for one take. result: output of analyse(); rhythm: expected rhythm string of the sentence;
// patternOf(word): dictionary stress pattern. Returns null when there are too few syllables, otherwise
// { syllables, corr, flags (one per known word), spread, flat, rhythmWords (one per known word) }.
export function analyseStress(pcm, result, rhythm, patternOf, cal = STRESS_CAL) {
  const known = result.words.filter((w) => w.known);
  if (!known.length) return null;
  const rw = rhythm ? rhythm.split(" ") : [];
  const rhythmWords = rw.length === result.words.length ? result.words.map((w, i) => (w.known ? rw[i] : null)).filter((x) => x !== null) : known.map((w) => `${w.word}:1`);
  const syl = prominence(syllableFeatures(pcm, known), cal);
  if (syl.length < 3) return null;
  return { ...compareStress(syl, known, rhythmWords, patternOf, cal), spread: syl.spread, flat: syl.spread < cal.flat, rhythmWords };
}
