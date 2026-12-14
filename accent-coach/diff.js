// Pure helpers: compare the sentence the user meant with what the recogniser heard.

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9']+/g) || []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);
}

// Word-level alignment (edit distance). Returns one entry per expected word:
// { word, status: "ok" | "wrong" | "missing", heard }
// plus `extra`: words heard that match nothing.
export function compareSentences(expectedText, heardText) {
  const display = expectedText.match(/[A-Za-z0-9']+/g) || [];
  const exp = tokenize(expectedText);
  const got = tokenize(heardText);
  const n = exp.length, m = got.length;
  const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) D[i][0] = i;
  for (let j = 1; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (exp[i - 1] === got[j - 1] ? 0 : 1));

  const words = [];
  const extra = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (exp[i - 1] === got[j - 1] ? 0 : 1)) {
      const ok = exp[i - 1] === got[j - 1];
      words.unshift({ word: display[i - 1], status: ok ? "ok" : "wrong", heard: ok ? "" : got[j - 1] });
      i--; j--;
    } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) {
      words.unshift({ word: display[i - 1], status: "missing", heard: "" });
      i--;
    } else {
      // an extra heard word: attach it to the neighbouring wrong word if there is one
      const next = words[0];
      if (next && next.status !== "ok") next.heard = (got[j - 1] + " " + next.heard).trim(), (next.status = "wrong");
      else extra.unshift(got[j - 1]);
      j--;
    }
  }
  const score = n ? words.filter((w) => w.status === "ok").length / n : 0;
  return { words, extra, score };
}
