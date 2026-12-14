// Pronunciation scoring from the output of a CTC phoneme model.
// Pure functions (no browser or model dependency), shared by the app and the Node tests.
//
// logp: Float32Array of T*V log-probabilities (T frames of 20 ms, V phoneme classes, class 0 = blank).

export const FRAME = 0.02;

// Typical substitutions of French speakers. `threshold` is how much better (in log-likelihood)
// the wrong version must fit the audio before we report it. Calibrated on synthetic voices and
// checked on speechocean762; to be tuned on real French-accented recordings.
export const RULES = [
  { from: "TH", to: "S", label: "th prononcé « s »", tip: "Langue entre les dents, souffle sans voix.", threshold: 3 },
  { from: "DH", to: "Z", label: "th prononcé « z »", tip: "Langue entre les dents, avec la voix.", threshold: 3 },
  { from: "HH", to: null, label: "h pas soufflé", tip: "Expire comme pour faire de la buée sur une vitre.", threshold: 3 },
  { from: "IH", to: "IY", label: "i court prononcé comme un i long", tip: "Son bref et relâché, entre « i » et « é ».", threshold: 7 },
  { from: "IY", to: "IH", label: "i long trop court", tip: "Allonge et étire les lèvres.", threshold: 5 },
];
const FOLD = { AO: "AA", AX: "AH" };
export const phoneId = (vocab, p) => vocab[FOLD[p] || p];

// Viterbi forced alignment of a token sequence on the frames. Returns null when impossible.
export function forcedAlign(logp, T, V, tokens) {
  const L = tokens.length, S = 2 * L + 1;
  if (!L || T < L) return null;
  const NEG = -1e30;
  let prev = new Float64Array(S).fill(NEG), cur = new Float64Array(S);
  const back = new Uint8Array(T * S);
  const emit = (t, s) => logp[t * V + (s % 2 ? tokens[(s - 1) >> 1] : 0)];
  prev[0] = emit(0, 0); prev[1] = emit(0, 1);
  for (let t = 1; t < T; t++) {
    for (let s = 0; s < S; s++) {
      let best = prev[s], from = 0;
      if (s > 0 && prev[s - 1] > best) { best = prev[s - 1]; from = 1; }
      if (s > 1 && s % 2 && tokens[(s - 1) >> 1] !== tokens[(s - 3) >> 1] && prev[s - 2] > best) { best = prev[s - 2]; from = 2; }
      cur[s] = best <= NEG ? NEG : best + emit(t, s);
      back[t * S + s] = from;
    }
    [prev, cur] = [cur, prev];
  }
  let s = S - 1;
  if (S > 1 && prev[S - 2] > prev[S - 1]) s = S - 2;
  const score = prev[s];
  if (score <= NEG / 2) return null;
  const spans = tokens.map(() => [-1, -1]);
  for (let t = T - 1; t >= 0; t--) {
    if (s % 2) { const k = (s - 1) >> 1; if (spans[k][1] < 0) spans[k][1] = t; spans[k][0] = t; }
    s -= back[t * S + s];
  }
  if (spans.some((x) => x[0] < 0)) return null;
  return { score, spans };
}

// wordPhones: [{ word, phones: ["TH", "IH", ...] }] for the words we know how to pronounce.
export function scoreUtterance(logp, T, V, vocab, wordPhones) {
  const flat = wordPhones.flatMap((w) => w.phones);
  const ids = flat.map((p) => phoneId(vocab, p));
  if (ids.some((x) => x === undefined)) return null;
  const base = forcedAlign(logp, T, V, ids);
  if (!base) return null;
  let k = 0;
  return wordPhones.map(({ word, phones }) => {
    const first = k;
    const ph = phones.map((p, i) => {
      const [a, b] = base.spans[first + i], id = ids[first + i];
      let sum = 0, gop = 0;
      for (let t = a; t <= b; t++) {
        let best = -Infinity;
        for (let v = 1; v < V; v++) if (logp[t * V + v] > best) best = logp[t * V + v];
        sum += logp[t * V + id]; gop += logp[t * V + id] - best;
      }
      const n = b - a + 1;
      return { phone: p, start: a * FRAME, end: (b + 1) * FRAME, logp: sum / n, gop: gop / n };
    });
    const variants = [];
    phones.forEach((p, i) => {
      for (const rule of RULES) {
        if (rule.from !== p || (rule.to === null && phones.length < 2)) continue;
        const alt = ids.slice();
        if (rule.to === null) alt.splice(first + i, 1); else alt[first + i] = phoneId(vocab, rule.to);
        const a = forcedAlign(logp, T, V, alt);
        if (a) variants.push({ index: i, from: rule.from, to: rule.to, delta: a.score - base.score, flagged: a.score - base.score > rule.threshold, label: rule.label, tip: rule.tip });
      }
    });
    k += phones.length;
    return { word, start: ph[0].start, end: ph[ph.length - 1].end, phones: ph, variants, issues: variants.filter((v) => v.flagged) };
  });
}

// A single alert is often wrong; the same alert on several words is reliable.
export function recurringPatterns(history) {
  // history: list of scoreUtterance results. Returns [{ label, tip, hits, chances, words }]
  const byRule = new Map();
  for (const words of history) for (const w of words || []) for (const v of w.variants) {
    const key = v.from + ">" + (v.to || "");
    const e = byRule.get(key) || { label: v.label, tip: v.tip, hits: 0, chances: 0, words: [] };
    e.chances++;
    if (v.flagged) { e.hits++; if (!e.words.includes(w.word)) e.words.push(w.word); }
    byRule.set(key, e);
  }
  return [...byRule.values()].filter((e) => e.hits >= 2 && e.hits / e.chances >= 0.3).sort((a, b) => b.hits / b.chances - a.hits / a.chances);
}
