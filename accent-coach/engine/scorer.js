// Trained pronunciation scorer: a small transformer over the phones of the sentence, trained on
// speechocean762 (2 500 sentences scored by experts) to predict the experts' marks from what the
// phoneme model outputs. See tools/bench/train_scorer.py. Outputs are on a 0..1 scale.
import { FRAME, phoneId } from "./align.js";

export const L = 64, D = 84;

// words: result of scoreUtterance; matched: result of matchWords on the same words.
export function featurize(logp, T, V, vocab, words, matched) {
  const x = new Float32Array(L * D), ids = new BigInt64Array(L), mk = new Float32Array(L), owner = [];
  let k = 0;
  words.forEach((w, wi) => {
    const costs = matched.words[wi].ops.filter((o) => o.want).map((o) => o.cost);
    w.phones.forEach((p, pi) => {
      if (k >= L) return;
      const id = phoneId(vocab, p.phone), a = Math.round(p.start / FRAME), b = Math.round(p.end / FRAME) - 1, n = b - a + 1;
      const mean = new Float32Array(V);
      for (let t = a; t <= b; t++) for (let v = 0; v < V; v++) mean[v] += logp[t * V + v] / n;
      const o = k * D;
      for (let v = 0; v < V; v++) {
        x[o + v] = Math.max(-25, Math.min(0, mean[v])) / 10;
        x[o + V + v] = Math.max(-25, Math.min(25, mean[id] - mean[v])) / 10;
      }
      x[o + 80] = Math.log(n) / 2; x[o + 81] = p.gop / 5; x[o + 82] = costs[pi] ?? 1; x[o + 83] = matched.match;
      ids[k] = BigInt(id); mk[k] = 1; owner.push([wi, pi]); k++;
    });
  });
  return { x, ids, mk, owner };
}

// raw: { phone, word, utt } arrays from the model. Returns per-word and per-phone scores.
export function unpack(raw, owner, words) {
  const out = words.map((w) => ({ word: 0, phones: w.phones.map(() => null), n: 0 }));
  owner.forEach(([wi, pi], k) => { out[wi].phones[pi] = raw.phone[k]; out[wi].word += raw.word[k]; out[wi].n++; });
  return { utt: raw.utt[0], words: out.map((o) => ({ score: o.n ? o.word / o.n : null, phones: o.phones })) };
}
