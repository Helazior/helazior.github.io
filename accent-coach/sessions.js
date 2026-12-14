// Sessions: each one groups takes and has its own address, <app>/<id>, to keep it and share it without an
// account. GitHub Pages has no routes: the site's 404 page sends <app>/<id> to <app>/?s=<id>, and app.js puts
// the short address back in the bar.
export const SESSION_ID = /^[A-Za-z0-9_-]{6,40}$/;

// 12 characters out of 62: about 71 bits, so that a session can't be found without its link.
export function newSessionId() {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const out = [];
  while (out.length < 12) for (const x of crypto.getRandomValues(new Uint8Array(16))) if (x < 248 && out.length < 12) out.push(abc[x % 62]);
  return out.join("");
}

// The session asked for by an address: <root><id>, <root><id>/ or <root>?s=<id>. root: the app's folder ("/accent-coach/").
export function sessionFromLocation(pathname, search, root) {
  const q = new URLSearchParams(search).get("s");
  if (q && SESSION_ID.test(q)) return q;
  if (!pathname.startsWith(root)) return null;
  const rest = decodeURIComponent(pathname.slice(root.length)).replace(/\/$/, "");
  return SESSION_ID.test(rest) ? rest : null;
}

// A short summary of a session, for the list of sessions: { takes, sentences, total (mean note) }.
// sentences: from sentencesOf (stats.js), so that the note is the one of the Stats screen.
export function sessionSummary(utterances, sentences) {
  const notes = sentences.map((x) => x.total).filter((x) => typeof x === "number");
  return { takes: utterances.length, sentences: notes.length, total: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null };
}
