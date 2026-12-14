// Statistics over every analysed sentence (read sentences and the phrases of free speech), compared with what
// native British speakers do, and the few things to work on first. Pure functions: app.js draws the screen.
import { compareSentences } from "./diff.js";
import { isFunctionWord } from "./sentences.js";
import { FORCE_NATIVE } from "./engine/force.js";
import { globalScore } from "./engine/global.js";

// Natives' figures (166 British recordings of the v0.8.0 bench, scored by the same engine, rules r1 included).
export const NATIVE = { total: 8.4, parts: { sons: 8.1, comprehension: 7.3, fluidite: 9.2, prosodie: 8.1 }, rate: 13.6, range: 7.1, flat: 0.1, placement: 0.77, heard: 0.06, marked: 0.62 };
const FLAT = 0.59;   // spread of the syllables' force under which a sentence is flat (STRESS_CAL.flat)
const CHOP = 0.3;    // pauses per word over which speech is cut word by word (RULES.chop.free)

const mean = (xs) => { const v = xs.filter((x) => typeof x === "number" && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const share = (xs, test) => { const v = xs.filter((x) => typeof x === "number" && Number.isFinite(x)); return v.length ? v.filter(test).length / v.length : null; };

// One entry per analysed sentence: { time, mode, text, total, parts, m (measures), force, words, stressAlerts, misheard }.
export function sentencesOf(utterances) {
  const out = [];
  for (const u of [...utterances].sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")))) {
    if (u.phraseResults?.length) {
      for (const p of u.phraseResults) {
        if (!p.measures && typeof p.total !== "number") continue;
        out.push({ time: u.time, mode: "free", text: p.text, total: p.total ?? null, parts: p.parts || null, m: p.measures || {}, force: p.force || null, words: p.words || null, stressAlerts: p.stressAlerts || [], misheard: [] });
      }
      continue;
    }
    if (!u.global || u.mode === "chat") continue;
    const known = (u.analysis?.words || []).filter((w) => w.known);
    const misheard = misheardOf(u);
    // recordings scored before the rules of v0.10.0: scored again, with what can be measured without the audio
    const m = { ...(u.measures || {}) };
    if (m.c_heard === undefined && u.mode === "read" && u.expected && typeof u.understood === "string") m.c_heard = heardShare(u.expected, u.understood);
    let total = u.global.total, parts = u.global.parts || null;
    if (u.measures && !String(u.global.model || "").includes("+")) {
      const g = globalScore(m);
      if (g) { total = g.total; parts = Object.fromEntries(Object.entries(g.parts).map(([k, x]) => [k, x.score])); }
    }
    out.push({ time: u.time, mode: u.mode, text: u.expected || u.understood || "", total, parts, m, force: u.force || null, words: known, stressAlerts: stressAlertsOf(known, u.stress), misheard });
  }
  return out;
}
// Words given a stress alert: { word, kind } (kind: syllable, weak, strong).
export function stressAlertsOf(known, stress) {
  return (stress?.flags || []).map((f, i) => (f && known[i] ? { word: known[i].word.toLowerCase(), kind: f.kind } : null)).filter(Boolean);
}
// Share of a read sentence understood as something else, a small word counting half (as c_heard, engine/global.js).
function heardShare(expected, understood) {
  const d = compareSentences(expected, understood).words;
  return d.filter((w) => w.status !== "ok").reduce((a, w) => a + (isFunctionWord(w.word) ? 0.5 : 1), 0) / Math.max(1, d.length);
}
// Sounds flagged by the rules (engine/align.js): how often each, out of the words where it could happen.
// The rules are strict (few false alarms), so a rate of 15 % already says something.
function soundTally(wordLists) {
  const byRule = new Map();
  for (const words of wordLists) for (const w of words || []) for (const v of w.variants || []) {
    const key = v.from + ">" + (v.to || "");
    const e = byRule.get(key) || { label: v.label, tip: v.tip, hits: 0, chances: 0, words: [] };
    e.chances++;
    if (v.flagged) { e.hits++; const wd = w.word.toLowerCase(); if (!e.words.includes(wd)) e.words.push(wd); }
    byRule.set(key, e);
  }
  return [...byRule.values()].filter((e) => e.hits >= 3 && e.hits / e.chances >= 0.1).sort((a, b) => b.hits - a.hits);
}
// Words of a read sentence that the recogniser understood as something else.
function misheardOf(u) {
  if (u.mode !== "read" || !u.expected || typeof u.understood !== "string") return [];
  return compareSentences(u.expected, u.understood).words.filter((w) => w.status !== "ok").map((w) => ({ word: w.word.toLowerCase(), heard: (w.heard || "").toLowerCase() }));
}

// Counts of words by key, most frequent first: [{ key, n, extra }].
function tally(items, key, extra = () => null) {
  const m = new Map();
  for (const it of items) { const k = key(it); const e = m.get(k) || { key: k, n: 0, extra: new Map() }; e.n++; const x = extra(it); if (x) e.extra.set(x, (e.extra.get(x) || 0) + 1); m.set(k, e); }
  return [...m.values()].sort((a, b) => b.n - a.n).map((e) => ({ key: e.key, n: e.n, extra: [...e.extra.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x) }));
}

// Everything the statistics screen shows. sentences: output of sentencesOf().
export function computeStats(sentences) {
  const S = sentences, M = (k) => S.map((s) => s.m?.[k]);
  const withForce = S.filter((s) => s.force);
  const longs = withForce.reduce((a, s) => [a[0] + (s.force.longRight || 0), a[1] + (s.force.longTotal || 0)], [0, 0]);
  const marked = withForce.reduce((a, s) => [a[0] + (s.force.hit || 0), a[1] + (s.force.strong || 0)], [0, 0]);
  const partNames = ["sons", "comprehension", "fluidite", "prosodie"];
  const read = S.filter((s) => s.mode === "read");
  const half = Math.floor(S.length / 2);
  const st = {
    n: S.length, read: read.length, free: S.length - read.length,
    first: S.length ? S.map((s) => s.time).filter(Boolean).sort()[0] : null, last: S.length ? S.map((s) => s.time).filter(Boolean).sort().pop() : null,
    total: mean(S.map((s) => s.total)),
    recent: S.length >= 10 ? { n: S.length - half, now: mean(S.slice(half).map((s) => s.total)), before: mean(S.slice(0, half).map((s) => s.total)) } : null,
    parts: Object.fromEntries(partNames.map((p) => [p, mean(S.map((s) => s.parts?.[p]))])),
    force: {
      flat: share(M("p_spread"), (x) => x < FLAT),
      ratio: (() => { const c = mean(M("p_sep")); return c === null ? null : c / FORCE_NATIVE.contrast; })(),
      placement: longs[1] >= 3 ? longs[0] / longs[1] : mean(M("p_word")), longs,
      marked: marked[1] ? marked[0] / marked[1] : null, markedCounts: marked,
      words: tally(S.flatMap((s) => s.stressAlerts.filter((a) => a.kind === "syllable")), (a) => a.word).filter((x) => x.n >= 2).slice(0, 6),
      weak: tally(S.flatMap((s) => s.stressAlerts.filter((a) => a.kind === "weak")), (a) => a.word).filter((x) => x.n >= 2).slice(0, 6),
    },
    heard: mean(read.map((s) => s.m?.c_heard)),
    // small words are often misheard by the recogniser itself: they come after the others
    misheard: tally(read.flatMap((s) => s.misheard), (w) => w.word, (w) => w.heard).filter((x) => x.n >= 2)
      .sort((a, b) => b.n * (isFunctionWord(b.key) ? 0.4 : 1) - a.n * (isFunctionWord(a.key) ? 0.4 : 1)).slice(0, 8),
    rate: mean(M("f_rate")), chop: share(M("f_chop"), (x) => x > CHOP), range: mean(M("p_range")),
    sounds: soundTally(S.map((s) => s.words).filter(Boolean)),
  };
  st.priorities = priorities(st);
  return st;
}

// The things to work on first, worst first: each { key, sev (0..1, how far from a native), title, text, tip }.
// Stress and rhythm come before the sounds, as decided with the learner (work on them first, keep the accent).
export function priorities(st) {
  const out = [];
  const f = st.force, p = (x) => `${Math.round(x * 100)}\u00a0%`;
  if (f.flat !== null && f.flat > 0.3) out.push({ key: "flat", group: 0, sev: (f.flat - NATIVE.flat) / (1 - NATIVE.flat),
    title: "Force des mots : voix trop plate",
    text: `${p(f.flat)} de tes phrases sont plates (un natif : ${p(NATIVE.flat)}).${f.ratio !== null ? ` Tes syllabes fortes ressortent à ${p(Math.max(0, f.ratio))} de ce que fait un natif.` : ""}`,
    tip: "En Lecture, exagère les syllabes en gras (plus fort et plus long) et avale les autres, jusqu'à voir les barres passer au vert." });
  if (f.placement !== null && f.placement < 0.65 && f.longs[1] >= 5) out.push({ key: "placement", group: 0, sev: (NATIVE.placement - f.placement) / NATIVE.placement,
    title: "Accent tonique des mots longs",
    text: `Bonne syllabe dans ${p(f.placement)} des mots longs (un natif : ${p(NATIVE.placement)}).${f.words.length ? ` Souvent raté : ${f.words.slice(0, 4).map((w) => w.key).join(", ")}.` : ""}`,
    tip: "Le français appuie sur la fin du mot, l'anglais souvent sur le début : COMfortable, PHOtograph, phoTOgrapher. Touche le mot dans le résultat pour l'écouter." });
  if (st.heard !== null && st.heard > 0.12 && st.read >= 5) out.push({ key: "heard", group: 1, sev: Math.min(1, (st.heard - NATIVE.heard) / 0.3),
    title: "Mots compris de travers",
    text: `${p(st.heard)} de tes mots lus sont compris comme d'autres mots (un natif : ${p(NATIVE.heard)}).${st.misheard.length ? ` Le plus souvent : ${st.misheard.slice(0, 4).map((w) => `${w.key} (${w.extra[0] ? `compris « ${w.extra[0]} »` : "pas compris"})`).join(", ")}.` : ""}`,
    tip: "Ce sont ces mots-là qu'un Anglais ne comprendrait pas : écoute-les, puis répète-les en exagérant la voyelle." });
  if (st.chop !== null && st.chop > 0.1) out.push({ key: "chop", group: 0, sev: Math.min(1, st.chop * 2),
    title: "Parole hachée",
    text: `${p(st.chop)} de tes phrases sont coupées entre presque tous les mots (un natif : jamais).`,
    tip: "Lie les mots entre eux : dis la phrase d'un seul souffle, les petits mots collés aux grands." });
  if (st.range !== null && st.range < NATIVE.range * 0.7) out.push({ key: "range", group: 0, sev: (NATIVE.range - st.range) / NATIVE.range,
    title: "Mélodie trop plate",
    text: `Ta voix monte et descend de ${st.range.toFixed(1).replace(".", ",")} demi-tons en moyenne (un natif : ${String(NATIVE.range).replace(".", ",")}).`,
    tip: "Fais monter ta voix sur le mot important de la phrase, puis laisse-la tomber à la fin." });
  for (const s of st.sounds.filter((x) => x.hits >= 5 && x.hits / x.chances >= 0.15).slice(0, 2)) out.push({ key: "sound:" + s.label, group: 2, sev: (s.hits / s.chances) * Math.min(1, s.hits / 10),
    title: `Son : ${s.label}`, text: `${s.hits} fois sur ${s.chances}. Mots : ${s.words.slice(0, 6).join(", ")}.`, tip: s.tip });
  return out.sort((a, b) => a.group - b.group || b.sev - a.sev);
}
