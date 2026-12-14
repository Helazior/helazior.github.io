// Global score. Every measurement of a take becomes a feature; a few linear models, fitted on the marks of
// human examiners (speechocean762, tools/bench/global_fit.py), turn them into sub-scores on 0..10 and a
// global score. Being linear, each model also tells which feature costs the most points.
import { compareSentences } from "../diff.js";
import { stressPattern, isFunctionWord } from "../sentences.js";
import { analyseStress } from "./stress.js";
import { GLOBAL_MODEL } from "./global-model.js";

// Expected strength of each word (0..3) from a rhythm string such as "I:0 think:2 o:2·ther:1".
export const rhythmLevels = (rhythm) => rhythm.split(" ").map((word) => Math.max(...word.split("·").map((syl) => Number(syl.split(":")[1]) || 0)));

// Loudness in dB per 10 ms frame.
function energy(pcm) {
  const n = Math.floor(pcm.length / 160), db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 160; k++) { const v = pcm[i * 160 + k]; s += v * v; } db[i] = 10 * Math.log10(s / 160 + 1e-10); }
  return db;
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs) => { const m = mean(xs); return xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) : null; };
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };

// result: output of analyse(); pcm: 16 kHz samples; reference: the text the learner meant to say (null when
// the text itself came from the recogniser); understood: what the recogniser understood; rhythm: expected rhythm;
// stress: output of analyseStress() when already computed.
export function measure(result, pcm, { reference = null, understood = null, rhythm = null, stress } = {}) {
  const words = result.words.filter((w) => w.known);
  const v = {};
  // Sounds
  const ws = words.map((w) => w.score).filter((x) => typeof x === "number");
  v.s_scorer = result.overall.score ?? null;
  v.s_wmin = ws.length ? Math.min(...ws) : null;
  v.s_wbad = ws.length ? ws.filter((x) => x < 0.6).length / ws.length : null;
  v.s_match = result.overall.match;
  const gops = words.flatMap((w) => w.phones.map((p) => p.gop));
  v.s_gop = mean(gops);
  const opps = words.reduce((a, w) => a + w.variants.length, 0), hits = words.reduce((a, w) => a + w.issues.length + (w.grade?.addedH ? 1 : 0), 0);
  v.s_rules = hits / Math.max(1, opps + words.filter((w) => w.grade?.addedH).length);
  // Understanding
  v.c_asr = reference && understood !== null ? compareSentences(reference, understood).score : null;
  // Share of the sentence understood as something else, a small word counting half (rule below the model).
  v.c_heard = null;
  if (reference && understood !== null) {
    const d = compareSentences(reference, understood).words, bad = d.filter((w) => w.status !== "ok");
    v.c_heard = bad.reduce((a, w) => a + (isFunctionWord(w.word) ? 0.5 : 1), 0) / Math.max(1, d.length);
  }
  v.c_missing = words.length ? words.filter((w) => w.grade?.missing).length / words.length : null;
  // Fluency: pauses are silent stretches (25 dB under the speech) of at least 0.2 s between two words.
  const db = energy(pcm), first = words[0], last = words[words.length - 1];
  const loud = quantile(Array.from(db.slice(Math.floor(first.start * 100), Math.ceil(last.end * 100))), 0.9) ?? -30;
  let pauseTime = 0, pauses = 0;
  for (let i = 1; i < words.length; i++) {
    let run = 0, best = 0;
    for (let f = Math.floor(words[i - 1].end * 100); f < Math.ceil(words[i].start * 100) && f < db.length; f++) { run = db[f] < loud - 25 ? run + 1 : 0; best = Math.max(best, run); }
    if (best >= 20) { pauses++; pauseTime += best / 100; }
  }
  // Speech cut word by word: the same count with a finer ear (15 dB under the speech, 0.15 s). Natives stay
  // at or under 0.27 pauses per word (166 British recordings), a reading done word by word on purpose reaches 0.75.
  let chops = 0;
  for (let i = 1; i < words.length; i++) {
    let run = 0, best = 0;
    for (let f = Math.floor(words[i - 1].end * 100); f < Math.ceil(words[i].start * 100) && f < db.length; f++) { run = db[f] < loud - 15 ? run + 1 : 0; best = Math.max(best, run); }
    if (best >= 15) chops++;
  }
  v.f_chop = words.length >= 3 ? chops / words.length : null;
  const span = Math.max(0.1, last.end - first.start), phones = words.reduce((a, w) => a + w.phones.length, 0);
  v.f_rate = phones / Math.max(0.1, span - pauseTime);
  v.f_pause = pauseTime / span;
  v.f_npause = pauses / words.length;
  const inserted = words.reduce((a, w) => a + (w.grade?.ops || []).filter((o) => o.want === null).length, 0);
  v.f_insert = inserted / Math.max(1, phones);
  // Melody and rhythm
  const p = result.prosody;
  v.p_range = p?.rangeSt ?? null;
  v.p_db = p?.rangeDb ?? null;
  const wp = (p?.words || []).map((w) => w.pitch).filter((x) => x !== null);
  v.p_wpitch = wp.length >= 3 ? sd(wp) : null;
  // Stress, syllable by syllable (engine/stress.js)
  const st = stress === undefined ? analyseStress(pcm, result, rhythm, stressPattern) : stress;
  v.p_stress = st?.corr ?? null;
  v.p_spread = st?.spread ?? null;
  v.p_sep = v.p_word = null;
  if (st) {
    const strong = st.syllables.filter((s) => s.expected >= 2).map((s) => s.prom), weak = st.syllables.filter((s) => s.expected === 0).map((s) => s.prom);
    v.p_sep = strong.length && weak.length ? mean(strong) - mean(weak) : null;
    let ok = 0, n = 0;
    words.forEach((w, wi) => {
      const own = st.syllables.filter((s) => s.wi === wi);
      if (own.length < 2) return;
      const top = Math.max(...own.map((s) => s.expected)), main = own.filter((s) => s.expected === top);
      if (top < 2 || main.length !== 1) return;
      n++; if (own.reduce((a, s) => (s.prom > a.prom ? s : a)) === main[0]) ok++;
    });
    v.p_word = n ? ok / n : null;
  }
  // Rhythm: are the small words shorter than the important ones (duration per sound)?
  v.p_contrast = null;
  const levels = rhythm ? rhythmLevels(rhythm) : null;
  if (levels && levels.length === result.words.length) {
    const lv = result.words.map((w, i) => (w.known ? levels[i] : null)).filter((x) => x !== null);
    const dpp = words.map((w) => Math.log(Math.max(0.02, w.end - w.start) / w.phones.length));
    const strong = lv.map((l, i) => (l >= 2 ? i : -1)).filter((i) => i >= 0), weak = lv.map((l, i) => (l === 0 ? i : -1)).filter((i) => i >= 0);
    if (strong.length && weak.length) v.p_contrast = mean(strong.map((i) => dpp[i])) - mean(weak.map((i) => dpp[i]));
  }
  return v;
}

// What each feature means when it costs points (z < 0 is "lower than usual").
const LABELS = {
  s_scorer: () => "plusieurs sons mal prononcés", s_wmin: () => "au moins un mot très mal prononcé", s_wbad: () => "plusieurs mots mal prononcés",
  s_match: () => "des sons différents de ceux attendus", s_gop: () => "des sons peu nets", s_rules: () => "des sons typiquement français (th, h, i)",
  c_asr: () => "des mots compris de travers", c_missing: () => "des mots que je n'ai pas entendus",
  f_rate: (z) => (z < 0 ? "un débit trop lent" : "un débit trop rapide"), f_pause: () => "trop de temps en pauses", f_npause: () => "des coupures entre les mots",
  f_insert: () => "des hésitations ou des sons en trop",
  p_range: (z) => (z < 0 ? "une voix trop plate" : "une mélodie trop appuyée"), p_db: () => "un volume trop égal", p_wpitch: () => "peu de variation de hauteur d'un mot à l'autre",
  p_stress: () => "l'appui n'est pas sur les bonnes syllabes", p_spread: () => "une force trop égale d'une syllabe à l'autre",
  p_sep: () => "des syllabes fortes pas assez fortes et des faibles pas assez avalées", p_word: () => "l'accent tonique des mots longs mal placé",
  p_contrast: () => "les petits mots pas assez avalés",
};
export const PART_NAMES = { sons: "Sons", comprehension: "Compréhension", fluidite: "Fluidité", prosodie: "Mélodie et rythme" };

const clip = (x) => Math.max(0, Math.min(10, x));
// values: output of measure(). Returns { total, parts: { name: { score, reason } }, model } or null when no model.
export function globalScore(values, model = GLOBAL_MODEL) {
  if (!model) return null;
  const parts = {};
  for (const [name, m] of Object.entries(model.parts)) {
    const variant = m.variants.find((x) => x.features.every((f) => values[f] !== null && values[f] !== undefined || model.impute.includes(f))) || m.variants[m.variants.length - 1];
    let score = variant.b;
    const contrib = [];
    for (const f of variant.features) {
      const raw = values[f] ?? model.mean[f];
      const z = (Math.max(model.lo[f], Math.min(model.hi[f], raw)) - model.mean[f]) / model.std[f];
      const c = variant.w[f] * z;
      score += c;
      contrib.push({ feature: f, points: c, z });
    }
    contrib.sort((a, b) => a.points - b.points);
    const worst = contrib[0];
    parts[name] = { score: clip(score), reason: worst && worst.points < -0.3 ? LABELS[worst.feature](worst.z) : null, contrib };
  }
  applyRules(values, parts, model.total.w);
  let total = model.total.b;
  for (const [name, w] of Object.entries(model.total.w)) total += w * parts[name].score;
  return { total: clip(total), parts, weights: model.total.w, model: model.version + "+" + RULES.version };
}

// Two rules on top of the examiners' model, which was too lenient in two cases (export 4 of the learner):
// - speech cut word by word: the examiners of speechocean762 hardly ever heard it, so the model barely
//   punishes it (6.3 and 6.7 for readings done word by word on purpose). Above the natives' maximum, the
//   fluency is capped: 3.6 at 0.75 pauses per word.
// - words understood as other words (read sentences only, where the intended text is known): the model
//   learned from examiners who did not care what a weak recogniser understood (adding this rule lowers its
//   agreement with them from 0.76 to 0.67 on Mandarin speakers), but being understood is the learner's
//   goal. Each 10 % of the sentence understood as something else costs 0.6 point of the global score
//   beyond a 5 % allowance (at most 3 points): 0.2 point on average for native British speakers, 1 point
//   for the learner. The points are taken from the comprehension part (down to 1 at most), so that the parts
//   still add up.
export const RULES = { version: "r1", chop: { free: 0.3, top: 9, slope: 12 }, heard: { free: 0.05, slope: 6, max: 3 } };
function applyRules(values, parts, weights) {
  const { chop, heard } = RULES;
  if (typeof values.f_chop === "number" && values.f_chop > chop.free && parts.fluidite) {
    const cap = clip(chop.top - chop.slope * (values.f_chop - chop.free));
    if (cap < parts.fluidite.score) parts.fluidite = { ...parts.fluidite, score: cap, reason: "des coupures entre presque tous les mots" };
  }
  if (typeof values.c_heard === "number" && values.c_heard > heard.free && parts.comprehension && weights.comprehension) {
    const points = Math.min(heard.max, heard.slope * (values.c_heard - heard.free));
    const score = Math.max(Math.min(1, parts.comprehension.score), parts.comprehension.score - points / weights.comprehension);
    parts.comprehension = { ...parts.comprehension, score, reason: "des mots compris comme d'autres mots" };
  }
}
