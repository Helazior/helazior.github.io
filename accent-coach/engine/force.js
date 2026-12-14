// Force of the words, as shown to the learner: one bar per syllable against what a native does, a few figures,
// and the one thing to fix first. Built on the output of analyseStress() (engine/stress.js).
// The natives' figures come from 166 recordings of British speakers (bench of v0.8.0, see README v0.10.0):
// target = median force of a syllable by expected level (0 reduced, 1 light, 2 stressed, 3 main stress);
// contrast = mean force of the stressed syllables minus that of the reduced ones in a sentence (median 0.94,
// 10 % of the natives' sentences below 0.43, a quarter below 0.63); hit = force from which a stressed syllable
// counts as well marked (natives 62 % of their stressed syllables, the learner 44 %).
export const FORCE_NATIVE = { target: [-0.35, 0.1, 0.5, 0.5], contrast: 0.94, low: 0.43, mid: 0.63, hit: 0.3 };

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

// Long words: several syllables and a single main stress. Returns [{ wi, main, best }] (syllable objects).
function longWords(stress) {
  const out = [];
  const byWord = new Map();
  stress.syllables.forEach((s) => byWord.set(s.wi, [...(byWord.get(s.wi) || []), s]));
  for (const [wi, own] of byWord) {
    if (own.length < 2) continue;
    const top = Math.max(...own.map((s) => s.expected)), main = own.filter((s) => s.expected === top);
    if (top < 2 || main.length !== 1) continue;
    out.push({ wi, main: main[0], best: own.reduce((a, s) => (s.prom > a.prom ? s : a)) });
  }
  return out;
}

// One sentence. Returns { contrast, ratio (contrast against a native's, 1 = typical native), hit, strong
// (stressed syllables said with at least FORCE_NATIVE.hit, out of all of them), longRight, longTotal (long words whose
// strongest syllable is the right one), main (the problem to fix first), states (one per syllable, for the bars) }.
// main.kind: "syllable" (wrong syllable of a word: wi, vi = the right one, said = the one stressed), "flat"
// (little contrast and little force anywhere), "misplaced" (little contrast, the force put elsewhere than on
// the stressed syllables), "soft" (the force in the right places, but too little of it), or "ok", with an
// optional minor detail (a weak important word or a stressed small word). Natives' sentences: ok 79 %,
// syllable 8 %, soft 6 %, flat 4 %, misplaced 4 %; the learner's (exports 2 and 3): ok 21 %, flat 32 %, soft 31 %.
export function forceSummary(stress) {
  const syl = stress.syllables;
  const strong = syl.filter((s) => s.expected >= 2), weak = syl.filter((s) => s.expected === 0);
  const contrast = strong.length && weak.length ? mean(strong.map((s) => s.prom)) - mean(weak.map((s) => s.prom)) : null;
  const longs = longWords(stress);
  const flagged = stress.flags.map((f, wi) => (f ? { ...f, wi } : null)).filter(Boolean);
  const first = (kind) => flagged.find((f) => f.kind === kind) || null;
  let main;
  if (first("syllable")) main = first("syllable");
  else if (contrast !== null && contrast < FORCE_NATIVE.low) main = { kind: stress.flat ? "flat" : "misplaced" };
  else if (stress.flat) main = { kind: "soft" };
  else main = { kind: "ok", detail: first("weak") || first("strong") };
  // Bars: green = a stressed syllable said strong; red = the syllable of an alert that took the force
  // (or the important word left too weak); orange = the syllable that should have had it.
  const marked = (s) => s.expected >= 2 && s.prom >= FORCE_NATIVE.hit;
  const states = syl.map((s) => (marked(s) ? "hit" : ""));
  for (const f of flagged) {
    const own = syl.map((s, j) => ({ s, j })).filter(({ s }) => s.wi === f.wi);
    if (!own.length) continue;
    if (f.kind === "syllable") {
      for (const { s, j } of own) { if (s.vi === f.said) states[j] = "off"; else if (s.vi === f.vi) states[j] = "miss"; }
    } else if (f.kind === "weak") {
      const top = Math.max(...own.map(({ s }) => s.expected));
      for (const { s, j } of own) if (s.expected === top) states[j] = "off";
    } else if (f.kind === "strong") {
      const best = own.reduce((a, x) => (x.s.prom > a.s.prom ? x : a));
      states[best.j] = "off";
    }
  }
  return {
    contrast, ratio: contrast === null ? null : contrast / FORCE_NATIVE.contrast,
    hit: strong.filter(marked).length, strong: strong.length,
    longRight: longs.filter((x) => x.best === x.main).length, longTotal: longs.length,
    main, states,
  };
}

// Several sentences (a free-speech take, or every recording for the statistics). sums: forceSummary() outputs,
// or the stored short form { ratio, hit, strong, longRight, longTotal, main: kind }.
// Returns the totals and the most frequent problem { kind, n } (null when most sentences are fine).
export function forceTotals(sums) {
  const ratios = sums.map((f) => f.ratio).filter((x) => typeof x === "number");
  const add = (k) => sums.reduce((a, f) => a + (f[k] || 0), 0);
  const kinds = {};
  for (const f of sums) { const k = typeof f.main === "string" ? f.main : f.main?.kind; if (k && k !== "ok") kinds[k] = (kinds[k] || 0) + 1; }
  const top = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
  return {
    n: sums.length, ratio: ratios.length ? mean(ratios) : null,
    hit: add("hit"), strong: add("strong"), longRight: add("longRight"), longTotal: add("longTotal"),
    kinds, top: top && top[1] >= Math.max(2, sums.length * 0.25) ? { kind: top[0], n: top[1] } : null,
  };
}

// What is stored with each recording (data.js), so that the statistics screen can add the sentences up.
export const forceRecord = (f) => ({ ratio: f.ratio === null ? null : Math.round(f.ratio * 100) / 100, hit: f.hit, strong: f.strong, longRight: f.longRight, longTotal: f.longTotal, main: f.main.kind });
