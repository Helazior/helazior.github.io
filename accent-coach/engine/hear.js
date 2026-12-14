// "What did the model actually hear?" Free decoding of the phoneme model, then comparison with
// the expected phones. Unlike forced alignment (which always finds the expected words, even in
// silence), this can say that a word was mangled, replaced or not said at all.

const VOWELS = new Set(["AA", "AE", "AH", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);
const NEAR = [["S", "Z"], ["T", "D"], ["P", "B"], ["K", "G"], ["F", "V"], ["TH", "DH"], ["SH", "ZH"], ["CH", "JH"], ["N", "NG"], ["M", "N"],
  ["IH", "IY"], ["UH", "UW"], ["AH", "ER"], ["AH", "IH"], ["AH", "UH"], ["AH", "AA"], ["AH", "EH"], ["EH", "AE"], ["EH", "EY"], ["EH", "IH"], ["AA", "OW"], ["AA", "AW"], ["AH", "OW"], ["ER", "R"], ["CH", "SH"], ["JH", "ZH"], ["W", "UW"], ["Y", "IY"]];
const near = new Set(NEAR.flatMap(([a, b]) => [a + ">" + b, b + ">" + a]));
const FOLD = { AO: "AA", AX: "AH" };
const fold = (p) => FOLD[p] || p;

// Cost of hearing `got` where `want` was expected: 0 same, 0.5 close, 1 different.
// A weak "uh" heard as a short "i" is normal English (the, comfortable, wanted): not an error.
export const subCost = (want, got) => (want === got ? 0 : (want === "AH" && got === "IH") || (want === "IH" && got === "AH") ? 0.1 : near.has(want + ">" + got) ? 0.5 : VOWELS.has(want) && VOWELS.has(got) ? 0.8 : 1);

// Greedy CTC decoding: [{ phone, start, end, conf }] (frames).
export function decode(logp, T, V, names) {
  const out = [];
  let prev = 0;
  for (let t = 0; t < T; t++) {
    let b = 0, bv = -Infinity;
    for (let v = 0; v < V; v++) if (logp[t * V + v] > bv) { bv = logp[t * V + v]; b = v; }
    if (b > 1) {
      if (b !== prev) out.push({ phone: names[b], start: t, end: t, conf: Math.exp(bv) });
      else { const o = out[out.length - 1]; o.end = t; o.conf = Math.max(o.conf, Math.exp(bv)); }
    }
    prev = b;
  }
  return out;
}

// Edit-distance alignment of the heard phones on the expected ones.
// Returns one entry per word: { score 0..1, heard: [phones], missing: bool, ops: [{want, got}] } plus global stats.
export function matchWords(heard, wordPhones) {
  // Leaving out a sound costs less when natives do it too: r after a vowel (British), unreleased final t or d.
  const want = wordPhones.flatMap((w, wi) => w.phones.map((raw, k) => {
    const p = fold(raw), prev = k ? fold(w.phones[k - 1]) : null, next = k + 1 < w.phones.length ? fold(w.phones[k + 1]) : null;
    const del = p === "R" && prev && VOWELS.has(prev) && !(next && VOWELS.has(next)) ? 0.1 : (p === "T" || p === "D") && !next && k > 0 ? 0.3 : 1;
    return { p, wi, del };
  }));
  const n = want.length, m = heard.length, INS = 0.6;
  const D = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) { D[i][0] = D[i - 1][0] + want[i - 1].del; B[i][0] = 1; }
  for (let j = 1; j <= m; j++) { D[0][j] = j * INS; B[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = D[i - 1][j - 1] + subCost(want[i - 1].p, heard[j - 1].phone), d = D[i - 1][j] + want[i - 1].del, ins = D[i][j - 1] + INS;
    if (s <= d && s <= ins) { D[i][j] = s; B[i][j] = 0; } else if (d <= ins) { D[i][j] = d; B[i][j] = 1; } else { D[i][j] = ins; B[i][j] = 2; }
  }
  const words = wordPhones.map((w) => ({ word: w.word, cost: 0, extra: 0, ops: [], heard: [] }));
  let i = n, j = m, lastWi = wordPhones.length - 1;
  while (i > 0 || j > 0) {
    const b = B[i][j];
    if (b === 0) { const w = words[want[i - 1].wi]; const c = subCost(want[i - 1].p, heard[j - 1].phone); w.cost += c; w.ops.unshift({ want: want[i - 1].p, got: heard[j - 1].phone, cost: c }); w.heard.unshift(heard[j - 1].phone); lastWi = want[i - 1].wi; i--; j--; }
    else if (b === 1) { const w = words[want[i - 1].wi]; w.cost += want[i - 1].del; w.ops.unshift({ want: want[i - 1].p, got: null, cost: want[i - 1].del }); lastWi = want[i - 1].wi; i--; }
    else { const w = words[lastWi]; w.extra++; w.ops.unshift({ want: null, got: heard[j - 1].phone, cost: INS }); w.heard.unshift(heard[j - 1].phone); j--; }
  }
  let total = 0;
  for (const [k, w] of words.entries()) {
    const len = wordPhones[k].phones.length;
    total += w.cost;
    w.score = Math.max(0, 1 - (w.cost + 0.3 * w.extra) / len);
    w.missing = w.ops.filter((o) => o.want).every((o) => o.got === null);
  }
  return { words, match: n ? Math.max(0, 1 - total / n) : 0, heardCount: m, wantCount: n };
}

const meanGop = (w) => (w.phones.length ? w.phones.reduce((a, p) => a + p.gop, 0) / w.phones.length : 0);
const ipaish = { AA: "a", AE: "a", AH: "eu", AW: "aou", AY: "aï", EH: "è", ER: "eur", EY: "eï", IH: "i", IY: "ii", OW: "o", OY: "oï", UH: "ou", UW: "ouu", CH: "tch", DH: "dh", HH: "h", JH: "dj", NG: "ng", SH: "ch", TH: "th", ZH: "j", Y: "y" };
// Rough French-reader spelling of what was heard ("zeu" for DH AH said Z AH).
export const spell = (phones) => phones.map((p) => ipaish[p] || p.toLowerCase()).join("·");

// Colour of each word from two independent clues: what the free decoding heard (h, from matchWords)
// and how well the expected phones fit the audio (a, from scoreUtterance). Both must agree before
// a word turns orange or red; thresholds measured on speechocean762 (see README).
export function gradeWord(h, a) {
  const gop = meanGop(a), n = a.phones.length;
  let level = "ok";
  if (n <= 1) { if (h.missing && gop < -5) level = "orange"; }
  else if (h.missing || (h.score < 0.3 && gop < -4)) level = "red";
  else if (h.score < 0.5 && gop < -3) level = "orange";
  const vowelStart = VOWELS.has(fold(a.phones[0].phone)), hasH = a.phones.some((p) => p.phone === "HH");
  const addedH = vowelStart && !hasH && h.ops.some((o) => o.want === null && o.got === "HH");
  return { level, hear: h.score, gop, missing: h.missing, heard: h.heard, ops: h.ops, addedH };
}

// Overall verdict: was the expected sentence said at all?
export function verdict(match, heardCount, wantCount) {
  if (heardCount < Math.max(2, 0.25 * wantCount)) return "silence";
  if (match < 0.35) return "wrong";
  if (match < 0.5) return "rough";
  return "ok";
}

// Stress check: are the words that should be strong actually longer and louder than the weak ones?
// words: prosody words ({ duration, loudness }), levels: expected strength 0..3 per word, phoneCounts per word.
export function stressCheck(words, levels, phoneCounts) {
  const ok = words.map((w, i) => (w.loudness !== null && levels[i] !== undefined ? i : -1)).filter((i) => i >= 0);
  if (ok.length < 4) return null;
  const z = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length, s = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1; return xs.map((x) => (x - m) / s); };
  const zl = z(ok.map((i) => words[i].loudness)), zd = z(ok.map((i) => words[i].duration / Math.max(1, phoneCounts[i])));
  const prom = zl.map((v, k) => 0.6 * v + 0.4 * zd[k]);
  const lv = ok.map((i) => levels[i]), zlv = z(lv);
  const corr = prom.reduce((a, p, k) => a + p * zlv[k], 0) / prom.length / (Math.sqrt(prom.reduce((a, p) => a + p * p, 0) / prom.length) || 1);
  const flags = words.map(() => null);
  ok.forEach((i, k) => {
    if (lv[k] >= 2 && prom[k] < -0.7) flags[i] = { kind: "weak", text: "mot important pas assez appuyé" };
    else if (lv[k] === 0 && prom[k] > 0.7) flags[i] = { kind: "strong", text: "petit mot trop appuyé, avale-le" };
  });
  return { corr, flags, prominence: words.map((_, i) => { const k = ok.indexOf(i); return k < 0 ? null : Math.round(prom[k] * 100) / 100; }) };
}

// International phonetic alphabet for the model's phone set (the dictionary is American English).
const IPA = { AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", B: "b", CH: "tʃ", D: "d", DH: "ð", EH: "ɛ", ER: "ɜr", EY: "eɪ", F: "f", G: "g", HH: "h", IH: "ɪ", IY: "iː", JH: "dʒ", K: "k", L: "l", M: "m", N: "n", NG: "ŋ", OW: "oʊ", OY: "ɔɪ", P: "p", R: "r", S: "s", SH: "ʃ", T: "t", TH: "θ", UH: "ʊ", UW: "uː", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ" };
export const ipa = (p) => IPA[p] || p.toLowerCase();

// How to fix a sound, keyed by the expected phone (and optionally what was heard instead).
const FIX = {
  "TH>S": "langue entre les dents, souffle sans voix", "TH>F": "langue entre les dents, pas la lèvre", "TH>T": "laisse passer l'air, langue entre les dents", "TH>Z": "langue entre les dents, sans voix",
  "DH>Z": "langue entre les dents, avec la voix", "DH>D": "langue entre les dents, laisse vibrer", "DH>V": "langue entre les dents, pas la lèvre",
  "HH>": "souffle le h, comme de la buée sur une vitre", "IH>IY": "i bref et relâché, entre « i » et « é »", "IY>IH": "i long, lèvres étirées",
  "AE>AH": "ouvre grand, entre « a » et « è »", "AE>EH": "plus ouvert, mâchoire basse", "AH>AA": "voyelle brève et centrale, bouche à peine ouverte", "AH>OW": "pas de « o », voyelle brève et neutre",
  "ER>": "garde le son « eur » long", "NG>N": "fond de la langue contre le palais, pas de « n » ni de « g »", "R>W": "langue reculée sans toucher, lèvres peu arrondies", "R>": "fais entendre le r anglais, langue reculée",
  "UH>UW": "ou bref et relâché", "UW>UH": "ou long, lèvres bien arrondies", "W>V": "lèvres arrondies, sans les dents", "V>W": "dents du haut sur la lèvre du bas", "S>Z": "sans la voix", "Z>S": "avec la voix, fais vibrer",
};
const fixFor = (want, got) => FIX[want + ">" + (got || "")] || (got ? FIX[want + ">"] : null) || null;

// Per word: expected IPA, heard IPA with each sound marked (ok / close / wrong / missing / extra), and corrections.
// gops: alignment score of each expected phone (second clue). A sound is only shown as wrong or missing
// when both clues agree; when the free decoding alone disagrees it is shown as merely "close".
export function phonetics(ops, gops = []) {
  let k = -1;
  const marked = ops.map((o) => {
    if (o.want === null) return { ...o, kind: "extra" };
    k++;
    const sure = gops[k] === undefined || gops[k] < -4;
    if (o.got === null) return { ...o, kind: o.cost <= 0.3 ? "soft" : sure ? "missing" : "soft" };
    return { ...o, kind: o.cost <= 0.1 ? "ok" : o.cost <= 0.5 || !sure ? "close" : "wrong" };
  });
  const want = marked.filter((o) => o.want).map((o) => ipa(o.want)).join("");
  const said = marked.map((o) => ({ t: ipa(o.got || o.want), k: o.kind }));
  const fixes = marked.filter((o) => o.kind === "wrong" || o.kind === "missing" || (o.kind === "close" && fixFor(o.want, o.got) && o.cost >= 0.5 && (gops.length === 0 || gops[marked.filter((x) => x.want).indexOf(o)] < -2)))
    .map((o) => ({ want: ipa(o.want), got: o.got ? ipa(o.got) : null, tip: fixFor(o.want, o.got), cost: o.cost }));
  return { want, said, fixes };
}
