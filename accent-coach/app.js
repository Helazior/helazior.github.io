import { compareSentences } from "./diff.js";
import { SENTENCES, PROMPTS, slug, guessRhythm, loadStress, stressPattern } from "./sentences.js";
import { saveUtterance, updateUtterance, allUtterances, countUtterances, clearUtterances, exportZip } from "./data.js";
import { decodeTo16k } from "./engine/neural.js";
import { wavBlob, VOICE } from "./engine/tts.js";
import { splitPhrases } from "./engine/segment.js";
import { engine } from "./engine/client.js";
import { compareProsody } from "./engine/pitch.js";
import { spell, phonetics } from "./engine/hear.js";
import { analyseStress } from "./engine/stress.js";
import { measure, globalScore, PART_NAMES } from "./engine/global.js";
import { forceSummary, forceTotals, forceRecord, FORCE_NATIVE } from "./engine/force.js";
import { sentencesOf, computeStats, stressAlertsOf, NATIVE } from "./stats.js";
import { newSessionId, sessionFromLocation, sessionSummary } from "./sessions.js";

// Shown in the header so that a stale cached copy is easy to spot. Keep in step with index.html (?v=).
const APP_VERSION = "0.11.0";

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

document.getElementById("version").textContent = "v" + APP_VERSION;

// ---------- Tabs ----------
let currentTab = "train";
document.querySelectorAll("nav button").forEach((b) =>
  b.addEventListener("click", () => {
    currentTab = b.dataset.tab;
    document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === currentTab));
    $("micBar").hidden = currentTab === "words" || currentTab === "settings";
    if (currentTab === "words") renderWords();
  })
);

// ---------- Sessions ----------
// Each take belongs to a session, which has its own address <app>/<id> (sessions.js). The list of sessions
// stays in this browser; the takes are in IndexedDB with their session's id.
const APP_ROOT = new URL(".", import.meta.url).pathname;   // "/accent-coach/" on the site
let sessions = store.get("sessions", []);                    // [{ id, name, created, used }]
let session = null;
const byUsed = (a, b) => String(b.used).localeCompare(String(a.used));
const saveSessions = () => store.set("sessions", sessions);
const sessionLink = (s) => location.origin + APP_ROOT + s.id;
const defaultSessionName = () => "Session du " + new Date().toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
function makeSession(name, id = newSessionId()) {
  const now = new Date().toISOString(), s = { id, name, created: now, used: now };
  sessions.push(s); saveSessions();
  return s;
}
function openSession(s) {
  session = s; s.used = new Date().toISOString(); saveSessions(); store.set("currentSession", s.id);
  window.history.replaceState(null, "", APP_ROOT + s.id + location.hash);
  renderSessionBar();
}
async function sessionTakes(id = session?.id) {
  try { return (await allUtterances()).filter((u) => u.session === id); } catch { return []; }
}
async function initSessions() {
  // the takes recorded before sessions existed go together into one session
  if (!store.get("sessionsMigrated", false)) {
    try {
      const old = (await allUtterances()).filter((u) => !u.session);
      if (old.length) {
        const s = makeSession("Mes prises d'avant");
        s.created = old.map((u) => u.time).filter(Boolean).sort()[0] || s.created; saveSessions();
        for (const u of old) await updateUtterance(u.id, { session: s.id });
      }
      store.set("sessionsMigrated", true);
    } catch { /* no storage: sessions still work for this visit */ }
  }
  const wanted = sessionFromLocation(location.pathname, location.search, APP_ROOT);
  let s = wanted && sessions.find((x) => x.id === wanted);
  if (wanted && !s) s = makeSession("Session partagée", wanted);   // a link opened on another device: its own history starts here
  s ||= sessions.find((x) => x.id === store.get("currentSession")) || [...sessions].sort(byUsed)[0] || makeSession(defaultSessionName());
  openSession(s);
}
// after a save: at most one refresh every 0.4 s (a free take saves each phrase several times)
function refreshSessionBar() { clearTimeout(refreshSessionBar.t); refreshSessionBar.t = setTimeout(renderSessionBar, 400); }
async function renderSessionBar() {
  if (!session) return;
  const takes = await sessionTakes(), sum = sessionSummary(takes, sentencesOf(takes));
  $("sessionName").innerHTML = `<b>${esc(session.name)}</b><small>${sum.takes ? `${sum.takes} prise${sum.takes > 1 ? "s" : ""}${sum.total !== null ? ` · note ${fr1(sum.total)}` : ""}` : "aucune prise pour l'instant"} ▾</small>`;
  if (!$("sessionPanel").hidden) renderSessionPanel();
}
async function renderSessionPanel() {
  let all = [];
  try { all = await allUtterances(); } catch { /* no storage */ }
  const list = [...sessions].sort(byUsed).map((s) => {
    const mine = all.filter((u) => u.session === s.id), sum = sessionSummary(mine, sentencesOf(mine));
    return `<li><button data-session="${esc(s.id)}" class="${s.id === session.id ? "active" : ""}"><b>${esc(s.name)}</b><small>${new Date(s.created).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} · ${sum.takes} prise${sum.takes > 1 ? "s" : ""}${sum.total !== null ? ` · note ${fr1(sum.total)}` : ""}</small></button></li>`;
  }).join("");
  $("sessionPanel").innerHTML = `<label>Nom de cette session<input id="sessionRename" value="${esc(session.name)}" autocomplete="off"></label>` +
    `<p class="hint">Son lien : <span class="slink">${esc(sessionLink(session).replace(/^https?:\/\//, ""))}</span></p>` +
    `<p class="rlabel">Toutes tes sessions</p><ul class="slist">${list}</ul>`;
}
function switchSession(s) {
  openSession(s);
  stashedTake = null;
  showTarget();
  if (currentTab === "words") renderWords();
}
$("sessionName").addEventListener("click", () => {
  $("sessionPanel").hidden = !$("sessionPanel").hidden;
  if (!$("sessionPanel").hidden) renderSessionPanel();
});
$("sessionPanel").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-session]");
  if (!b) return;
  const s = sessions.find((x) => x.id === b.dataset.session);
  if (s && s.id !== session.id) switchSession(s);
  $("sessionPanel").hidden = true;
});
$("sessionPanel").addEventListener("change", (e) => {
  if (e.target.id !== "sessionRename") return;
  const name = e.target.value.trim();
  if (name) { session.name = name; saveSessions(); renderSessionBar(); }
});
$("newSession").addEventListener("click", () => { switchSession(makeSession(defaultSessionName())); $("sessionPanel").hidden = true; flash("Nouvelle session créée. Ses prises et ses stats repartent de zéro."); });
$("shareSession").addEventListener("click", async () => {
  const url = sessionLink(session);
  try {
    if (navigator.share) { await navigator.share({ title: `Accent Coach : ${session.name}`, url }); return; }
    await navigator.clipboard.writeText(url);
    flash("Lien copié : " + url.replace(/^https?:\/\//, ""));
  } catch (e) { if (e?.name !== "AbortError") flash("Le lien de la session : " + url.replace(/^https?:\/\//, "")); }
});
// A short message under the session bar.
function flash(text) {
  const p = $("sessionFlash");
  p.textContent = text; p.hidden = false;
  clearTimeout(flash.t); flash.t = setTimeout(() => { p.hidden = true; }, 5000);
}

// ---------- Settings ----------
for (const [id, key, def] of [["apiKey", "apiKey", ""], ["model", "model", "claude-haiku-5-5"], ["profile", "profile", ""]]) {
  $(id).value = store.get(key, def);
  $(id).addEventListener("change", () => store.set(key, $(id).value.trim()));
}
$("speakReplies").checked = store.get("speakReplies", true);
$("speakReplies").addEventListener("change", () => store.set("speakReplies", $("speakReplies").checked));

// ---------- Voice output (British voice from the device) ----------
function speak(text, rate = 1) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-GB";
  u.rate = rate;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-") === "en-GB");
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

// ---------- Difficult words ----------
function noteWord(word, heard) {
  const words = store.get("words", {});
  const key = word.toLowerCase();
  const entry = words[key] || { count: 0, heard: [] };
  entry.count++;
  if (heard && !entry.heard.includes(heard)) entry.heard = [heard, ...entry.heard].slice(0, 3);
  words[key] = entry;
  store.set("words", words);
}
// ---------- Statistics: what to work on first ----------
const dayFr = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const period = (a, b) => (!a ? "" : dayFr(a) === dayFr(b) ? `, le ${dayFr(a)}` : `, du ${dayFr(a)} au ${dayFr(b)}`);
const pc = (x) => `${Math.round(x * 100)}\u00a0%`;
let statsScope = "session";   // the statistics of the session in use, or of every session
async function renderStats() {
  const box = $("stats");
  let utterances = [];
  try { utterances = await allUtterances(); } catch { /* no storage */ }
  const mine = statsScope === "all" ? utterances : utterances.filter((u) => u.session === session?.id);
  const S = sentencesOf(mine);
  const head = `<h2 class="big">Ce qu'il faut travailler</h2>` +
    `<div class="seg" id="statsScope"><button data-scope="session" class="${statsScope === "session" ? "active" : ""}">Cette session</button><button data-scope="all" class="${statsScope === "all" ? "active" : ""}">Toutes les sessions</button></div>` +
    (statsScope === "session" && session ? `<p class="hint">Session « ${esc(session.name)} ».</p>` : "");
  if (!S.length) {
    box.innerHTML = head + `<p class="hint">Pas encore de phrase analysée ${statsScope === "session" ? "dans cette session" : ""}. Active l'analyse dans l'onglet Entraînement, puis parle ou lis quelques phrases : leurs résultats s'additionnent ici.</p>` + historyHtml(mine);
    return;
  }
  const st = computeStats(S), f = st.force;
  const prio = st.priorities.slice(0, 4);
  // rows "you / a native", coloured by how close they are
  const row = (label, mine, native, level, fmt = pc) => mine === null || mine === undefined || Number.isNaN(mine) ? "" :
    `<tr class="${level}"><td>${label}</td><td><b>${fmt(mine)}</b></td><td>${fmt(native)}</td></tr>`;
  const lv = (x, good, mid, higherIsBetter = true) => (higherIsBetter ? (x >= good ? "high" : x >= mid ? "mid" : "low") : (x <= good ? "high" : x <= mid ? "mid" : "low"));
  const num = (x) => fr1(x);
  const table = `<table class="cmp"><thead><tr><th></th><th>Toi</th><th>Un natif</th></tr></thead><tbody>` +
    row("Phrases plates (force trop égale)", f.flat, NATIVE.flat, lv(f.flat ?? 0, 0.2, 0.4, false)) +
    row("Contraste entre syllabes fortes et faibles", f.ratio === null ? null : Math.max(0, f.ratio), 1, lv(f.ratio ?? 0, 0.8, 0.6)) +
    row("Syllabes fortes bien marquées", f.marked, NATIVE.marked, lv(f.marked ?? 0, 0.55, 0.45)) +
    row("Bonne syllabe dans les mots longs", f.placement, NATIVE.placement, lv(f.placement ?? 0, 0.7, 0.6)) +
    row("Mots lus compris de travers", st.heard, NATIVE.heard, lv(st.heard ?? 0, 0.08, 0.14, false)) +
    row("Débit (sons par seconde)", st.rate, NATIVE.rate, lv(st.rate ?? 0, 12, 10.5), num) +
    row("Phrases hachées mot à mot", st.chop, 0, lv(st.chop ?? 0, 0.02, 0.1, false)) +
    row("Amplitude de la mélodie (demi-tons)", st.range, NATIVE.range, lv(st.range ?? 0, 6, 5), num) +
    `</tbody></table><p class="legend">« Un natif » : moyenne de 166 enregistrements d'Anglais natifs, mesurés par la même appli. <span class="lk high">Vert</span> : proche d'un natif, <span class="lk mid">orange</span> : à surveiller, <span class="lk low">rouge</span> : loin.</p>`;
  const chipWords = (list, fmt) => list.map((w) => `<button class="wchip" data-say="${esc(w.key)}">${esc(w.key)} <small>${fmt(w)}</small></button>`).join("");
  const partChips = Object.entries(st.parts).filter(([, x]) => x !== null).map(([n, x]) => `<span class="gp ${x < 6 ? "low" : x < 7.5 ? "mid" : "high"}">${PART_NAMES[n]} <b>${fr1(x)}</b> <small>(natif ${fr1(NATIVE.parts[n])})</small></span>`).join("");
  box.innerHTML = head +
    `<p class="hint">Sur ${st.n} phrase${st.n > 1 ? "s" : ""} analysée${st.n > 1 ? "s" : ""} (${st.read} lue${st.read > 1 ? "s" : ""}, ${st.free} en parole libre)${period(st.first, st.last)}. La force et le rythme passent avant les sons, comme tu l'as choisi.</p>` +
    (prio.length ? `<ol class="prio">${prio.map((x) => `<li><b>${esc(x.title)}</b><p>${esc(x.text)}</p><p class="tip">${esc(x.tip)}</p></li>`).join("")}</ol>`
      : `<p class="verdict good">Rien d'alarmant : tu es proche d'un natif sur tout ce que je mesure.</p>`) +
    `<h2>Note globale</h2><div class="global"><div class="gtotal">${st.total === null ? "–" : fr1(st.total)}<small> / 10 · un natif : ${fr1(NATIVE.total)}</small></div>` +
    (st.recent ? `<p class="gwhy">Tes ${st.recent.n} phrases les plus récentes : <b>${fr1(st.recent.now)}</b> de moyenne, contre ${fr1(st.recent.before)} pour les précédentes.</p>` : "") +
    (partChips ? `<div class="gparts">${partChips}</div>` : "") + `</div>` +
    `<h2>Toi et un natif</h2>` + table +
    (f.words.length ? `<h2>Mots longs accentués sur la mauvaise syllabe</h2><div class="wchips">${chipWords(f.words, (w) => `${w.n} fois`)}</div>` : "") +
    (f.weak.length ? `<h2>Mots importants pas assez appuyés</h2><div class="wchips">${chipWords(f.weak, (w) => `${w.n} fois`)}</div>` : "") +
    (st.misheard.length ? `<h2>Mots lus compris de travers</h2><div class="wchips">${chipWords(st.misheard, (w) => `${w.n} fois${w.extra[0] ? `, compris « ${esc(w.extra[0])} »` : ""}`)}</div>` : "") +
    `<h2>Sons qui reviennent</h2><ul class="notes">${st.sounds.length ? st.sounds.map((p) => `<li><span><b>${esc(p.label)}</b> : ${p.hits} fois sur ${p.chances}<br><small>${esc(p.tip)} Mots : ${esc(p.words.slice(0, 8).join(", "))}</small></span></li>`).join("") : "<li>Aucune erreur de son qui se répète pour l'instant.</li>"}</ul>` +
    `<p class="legend">Touche un mot pour l'écouter. Une alerte isolée peut être une fausse alerte ; une erreur qui revient sur plusieurs phrases est fiable.</p>` +
    historyHtml(mine);
}
// The takes, newest first: when, which mode, what was said, the note, and the force verdict. ▶ plays the recording.
const MODE_NAMES = { read: "Lecture", free: "Parole libre", chat: "Conversation" };
const FORCE_SHORT = { syllable: "appui sur la mauvaise syllabe", flat: "trop plat", soft: "un peu plat", misplaced: "force mal placée", ok: "bon relief" };
let historyAudio = new Map();   // id -> recording, for ▶
function historyHtml(takes) {
  historyAudio = new Map(takes.filter((u) => u.audio).map((u) => [u.id, u.audio]));
  const rows = [...takes].sort((a, b) => String(b.time || "").localeCompare(String(a.time || ""))).slice(0, 60).map((u) => {
    const when = u.time ? new Date(u.time) : null;
    const day = when && when.toDateString() !== new Date().toDateString() ? when.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " : "";
    const ps = u.phraseResults || [];
    const text = u.mode === "read" ? u.expected : ps.length ? ps.map((p) => p.text).join(" ") : u.understood || u.heard || "";
    const notes = ps.length ? ps.map((p) => p.total).filter((x) => typeof x === "number") : typeof u.global?.total === "number" ? [u.global.total] : [];
    const note = notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null;
    const kinds = ps.length ? ps.map((p) => p.force?.main).filter(Boolean) : u.force?.main ? [u.force.main] : [];
    const kind = kinds.length ? [...kinds].sort((a, b) => kinds.filter((k) => k === b).length - kinds.filter((k) => k === a).length)[0] : null;
    return `<li class="hist">${u.audio ? `<button class="hplay" data-play="${u.id}" aria-label="Écouter cette prise">▶</button>` : `<span class="hplay"></span>`}` +
      `<span class="htext"><b>${when ? day + when.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : ""}</b> · ${MODE_NAMES[u.mode] || u.mode}${ps.length > 1 ? ` · ${ps.length} phrases` : ""}${note !== null ? ` · <b>${fr1(note)}</b>` : ""}` +
      `<br><small>${esc((text || "…").slice(0, 140))}${(text || "").length > 140 ? "…" : ""}</small>${kind ? `<br><small class="hk ${kind === "ok" ? "good" : "warn"}">Force : ${FORCE_SHORT[kind] || kind}</small>` : ""}</span></li>`;
  });
  return `<h2>Historique${statsScope === "session" ? " de la session" : ""}</h2>` + (rows.length ? `<ul class="history">${rows.join("")}</ul>` : `<p class="hint">Aucune prise pour l'instant.</p>`);
}
$("stats").addEventListener("click", (e) => {
  const sc = e.target.closest("button[data-scope]");
  if (sc) { statsScope = sc.dataset.scope; return renderStats(); }
  const pl = e.target.closest("button[data-play]");
  if (pl) { const a = historyAudio.get(Number(pl.dataset.play)); if (a) play(URL.createObjectURL(a)); return; }
});
$("stats").addEventListener("click", (e) => { const b = e.target.closest("button[data-say]"); if (b) speak(b.dataset.say, 0.8); });
function renderWords() {
  renderStats();
  const words = Object.entries(store.get("words", {})).sort((a, b) => b[1].count - a[1].count);
  $("dictBox").hidden = !words.length;
  $("wordList").innerHTML = words.length
    ? words.map(([w, e]) => `<li data-w="${esc(w)}"><span><b>${esc(w)}</b> ${e.heard.length ? `<small>entendu : ${esc(e.heard.join(", "))}</small>` : ""}</span><small>${e.count}×</small></li>`).join("")
    : `<li>Rien pour l'instant. Les mots mal reconnus à l'entraînement apparaîtront ici.</li>`;
}
$("wordList").addEventListener("click", (e) => { const li = e.target.closest("li[data-w]"); if (li) speak(li.dataset.w, 0.8); });
$("clearWords").addEventListener("click", () => { store.set("words", {}); renderWords(); });

// ---------- Training ----------
let sentenceIndex = store.get("sentenceIndex", 0) % SENTENCES.length;
let target = SENTENCES[sentenceIndex];
let freeMode = store.get("mode", "free") !== "read";   // free speech first
let promptIndex = store.get("promptIndex", 0) % PROMPTS.length;
// The sentence to read is drawn with its stress: big and bold = say it strong, grey = swallow it.
function paintTarget() {
  $("targetHint").hidden = freeMode;
  $("target").classList.toggle("rhythm", !freeMode);
  if (freeMode) { $("target").textContent = PROMPTS[promptIndex]; return; }
  $("target").innerHTML = rhythmSpans(currentRhythm(target.text));
}
function showTarget() {
  $("modeRead").classList.toggle("active", !freeMode);
  $("modeFree").classList.toggle("active", freeMode);
  $("listen").hidden = $("slow").hidden = $("customBox").hidden = freeMode;
  $("next").textContent = freeMode ? "Sujet suivant" : "Phrase suivante";
  $("focus").textContent = freeMode ? "Parle librement en anglais, comme dans une vraie conversation. J'analyse chaque phrase dès que tu fais une pause." : target.focus ? "On travaille : " + target.focus : "";
  paintTarget();
  $("trainResult").innerHTML = "";
  $("deep").innerHTML = "";
  freeTake = null;
}
$("modeRead").addEventListener("click", () => { if (!freeMode) return; freeMode = false; store.set("mode", "read"); if (freeTake) stashedTake = freeTake; showTarget(); });
$("modeFree").addEventListener("click", () => {
  if (freeMode) return;
  freeMode = true; store.set("mode", "free"); showTarget();
  if (stashedTake) restoreTake(stashedTake);   // back to the take after training on one of its phrases
});
// A phrase said in free speech becomes the sentence to read: listen to the model, say it again, compare.
function trainOn(text) {
  stashedTake = freeTake;
  freeMode = false; store.set("mode", "read");
  target = { text, focus: "ta phrase de parole libre. Touche « Parole libre » pour revenir à ta prise." };
  showTarget();
  $("train").scrollIntoView({ block: "start" });
}
// Model voice: the British reference of the sentence (stored in refs/, or generated on the device for any other
// sentence once the detector is on), else the device voice.
const player = new Audio();
function play(url, rate = 1) {
  speechSynthesis?.cancel();
  player.src = url; player.playbackRate = rate; player.preservesPitch = true;
  return player.play();
}
const hasRef = (text) => SENTENCES.some((x) => x.text === text);   // the prepared sentences have a stored reference in refs/
async function listen(rate, text = target.text) {
  try {
    if (hasRef(text)) return await play(`refs/${slug(text)}.mp3`, rate);
    if (!detectorWanted()) throw 0;
    await play((await modelVoice(text, detectorStatus)).url, rate);
  } catch { speak(text, rate === 1 ? 1 : 0.65); }
}
$("listen").addEventListener("click", () => listen(1));
$("slow").addEventListener("click", () => listen(0.7));
$("next").addEventListener("click", () => {
  if (freeMode) {
    stashedTake = null;
    promptIndex = (promptIndex + 1) % PROMPTS.length;
    store.set("promptIndex", promptIndex);
  } else {
    sentenceIndex = (sentenceIndex + 1) % SENTENCES.length;
    store.set("sentenceIndex", sentenceIndex);
    target = SENTENCES[sentenceIndex];
  }
  showTarget();
});
$("useCustom").addEventListener("click", () => {
  const text = $("custom").value.trim();
  if (text) { target = { text, focus: "" }; showTarget(); }
});
function gradeTraining(heard) {
  const { words, score } = compareSentences(target.text, heard);
  $("target").classList.remove("rhythm");
  $("target").innerHTML = words.map((w) => `<span class="w ${w.status}">${esc(w.word)}</span>`).join(" ");
  const problems = words.filter((w) => w.status !== "ok");
  problems.forEach((w) => noteWord(w.word, w.heard));
  const verdict = score === 1 ? "Tout a été compris." : `${Math.round(score * 100)} % des mots compris.`;
  $("trainResult").innerHTML =
    `<p class="score">${verdict}</p><p class="heard">La machine a entendu : « ${esc(heard)} »</p>` +
    `<ul class="notes">${problems.map((w) =>
      `<li><span><b>${esc(w.word)}</b> : ${w.status === "missing" ? "pas entendu" : `entendu « ${esc(w.heard)} »`}</span><button data-say="${esc(w.word)}">🔊</button></li>`).join("")}</ul>`;
}
$("trainResult").addEventListener("click", (e) => { const b = e.target.closest("button[data-say]"); if (b) speak(b.dataset.say, 0.8); });

// ---------- Conversation ----------
const history = []; // { role, content } sent to the model
function addMessage(cls, html) {
  const div = document.createElement("div");
  div.className = "msg " + cls;
  div.innerHTML = html;
  $("messages").append(div);
  div.scrollIntoView({ block: "end" });
  return div;
}
function highlightSuspects(text, suspects) {
  let html = esc(text);
  const notes = [];
  for (const s of suspects) {
    if (!s.heard || !s.meant) continue;
    const re = new RegExp(esc(s.heard).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    if (!re.test(html)) continue;
    html = html.replace(re, (m) => `<span class="w suspect">${m}</span>`);
    notes.push(`« ${esc(s.heard)} » : tu voulais sûrement dire « ${esc(s.meant)} »`);
    s.meant.split(/\s+/).forEach((w) => noteWord(w.replace(/[^A-Za-z']/g, ""), s.heard));
  }
  return html + (notes.length ? `<span class="ann">${notes.join("<br>")}</span>` : "");
}

const SYSTEM = `You are a friendly British conversation partner for a French speaker practising spoken English. Their messages are produced by speech recognition, so a wrong or odd word usually means it was mispronounced, not mistyped.

Answer whatever they ask or say, naturally, in British English, in a few sentences at most: your reply is read aloud.

Also look for words in their latest message that the recogniser probably misheard: words that make no sense in context where a similar-sounding word would. Only report cases you are fairly confident about.

Respond with a single JSON object and nothing else:
{"reply": "<your spoken answer>", "suspects": [{"heard": "<exact words from their message>", "meant": "<what they most likely said>"}]}
Use an empty array when nothing looks misheard.`;

let anthropic = null, anthropicKey = "";
async function getClient() {
  const key = store.get("apiKey", "");
  if (!key) return null;
  if (!anthropic || anthropicKey !== key) {
    const { default: Anthropic } = await import("https://esm.sh/@anthropic-ai/sdk");
    // The key is the user's own and stays in their browser, so a direct browser call is intended here.
    anthropic = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    anthropicKey = key;
  }
  return anthropic;
}

async function sendChat(text, confidence = 1) {
  const bubble = addMessage("me" + (confidence < 0.75 ? " unsure" : ""), esc(text));
  let client;
  try { client = await getClient(); } catch { client = null; addMessage("err", "Impossible de charger le module d'IA. Vérifie ta connexion."); return; }
  if (!client) {
    if (!sendChat.warned) addMessage("", "Pas de clé d'API : je transcris seulement. Ajoute une clé dans ⚙ pour discuter, ou utilise l'onglet Entraînement."), (sendChat.warned = true);
    return;
  }
  history.push({ role: "user", content: text });
  const waiting = addMessage("", "…");
  try {
    const profile = store.get("profile", "");
    const response = await client.messages.create({
      model: store.get("model", "claude-haiku-5-5"),
      max_tokens: 2000,
      output_config: { effort: "low" },
      system: SYSTEM + (profile ? `\n\nAbout the learner: ${profile}` : ""),
      messages: history.slice(-20),
    });
    if (response.stop_reason === "refusal") throw new Error("La demande a été refusée par le modèle.");
    const raw = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    let data;
    try { data = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); } catch { data = { reply: raw, suspects: [] }; }
    const reply = String(data.reply || raw);
    history.push({ role: "assistant", content: raw });
    waiting.textContent = reply;
    bubble.innerHTML = highlightSuspects(text, Array.isArray(data.suspects) ? data.suspects : []);
    if (store.get("speakReplies", true)) speak(reply);
  } catch (err) {
    history.pop();
    waiting.className = "msg err";
    waiting.textContent = err?.status === 401 ? "Clé d'API refusée. Vérifie-la dans ⚙." : "Erreur : " + (err?.message || err);
  }
}
$("typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("typed").value.trim();
  if (text) { $("typed").value = ""; sendChat(text); }
});

// ---------- Microphone: audio recording, plus browser dictation where the two can coexist ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
// On phones only one of the two can hold the microphone, and some browsers (Brave, Firefox) expose
// dictation without providing it. The recording is what the detector needs, so it always wins there.
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const dictationAllowed = () => !!SR && (!canRecord || (!isMobile && store.get("dictation", true)));
const recognition = SR ? new SR() : null;
const MAX_SECONDS = { read: 30, free: 90, chat: 60 };
let turn = null; // the utterance in progress
let lastTake = null; // object URL of the last recording, for replay

function micUi(on, hint) {
  $("mic").classList.toggle("on", on);
  if (hint !== undefined) $("micHint").textContent = hint;
  if (!on) { $("meter").hidden = true; }
}

async function startTurn() {
  const mode = currentTab === "chat" ? "chat" : freeMode ? "free" : "read";
  const t = (turn = {
    mode, expected: mode === "read" ? target.text : null, prompt: mode === "free" ? PROMPTS[promptIndex] : null,
    startedAt: Date.now(), text: "", confidence: null, recognitionError: null,
    recorder: null, stream: null, chunks: [], recognising: false, ended: false, timer: null, audioCtx: null,
  });
  speechSynthesis?.cancel(); player.pause();
  micUi(true, "Ouverture du micro…");
  if (canRecord) {
    try {
      // Raw microphone signal: the phone's noise/echo processing would distort what we want to measure.
      t.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (turn !== t) { t.stream.getTracks().forEach((x) => x.stop()); return; }   // cancelled while the permission prompt was open
      t.recorder = new MediaRecorder(t.stream);
      t.recorder.ondataavailable = (e) => e.data.size && t.chunks.push(e.data);
      t.recorder.start();
      startAudio(t, mode === "free" && detectorWanted());
    } catch { t.recorder = null; }
  }
  if (dictationAllowed()) startRecognition(t);
  if (!t.recorder && !t.recognising) { turn = null; return micUi(false, "Autorise le micro pour ce site dans le navigateur"); }
  t.startedAt = Date.now();
  let ticks = 0;
  t.timer = setInterval(() => {
    const s = Math.floor((Date.now() - t.startedAt) / 1000);
    $("micHint").textContent = `J'enregistre ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · touche pour arrêter`;
    if (t.live && ++ticks % 2 === 0) liveCut(t, false);   // twice a second: hand over the phrases already finished
    if (s >= MAX_SECONDS[t.mode]) stopTurn();
  }, 250);
}

// The microphone's sound on the page: a live level, so that it is obvious the microphone hears something, and for
// free speech the samples themselves (engine/capture.js), cut into phrases and analysed while the learner speaks.
async function startAudio(t, live) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let src = null;
  if (live) {   // directly at the models' rate when the browser can resample the microphone itself
    try { t.audioCtx = new Ctx({ sampleRate: 16000 }); src = t.audioCtx.createMediaStreamSource(t.stream); }
    catch { try { t.audioCtx?.close(); } catch { /* not open */ } t.audioCtx = null; }
  }
  try { if (!t.audioCtx) { t.audioCtx = new Ctx(); src = t.audioCtx.createMediaStreamSource(t.stream); } } catch { return; }
  startMeter(t, src);
  if (!live || !t.audioCtx.audioWorklet) return;
  try {
    await t.audioCtx.audioWorklet.addModule(new URL("./engine/capture.js", import.meta.url));
    if (turn !== t) return;
    const node = new AudioWorkletNode(t.audioCtx, "capture"), mute = t.audioCtx.createGain();
    mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(t.audioCtx.destination);
    const L = (t.live = { rate: t.audioCtx.sampleRate, node, chunks: [], base: 0, length: 0, cut: 0, queue: Promise.resolve(), take: null });
    node.port.onmessage = (e) => { L.chunks.push(e.data); L.length += e.data.length; };
    if (t.audioCtx.state === "suspended") t.audioCtx.resume();
    $("trainResult").innerHTML = "";
    L.take = newTake();
    L.take.recording = true;
    renderTake(L.take);
  } catch { t.live = null; }
}
function startMeter(t, src) {
  try {
    const analyser = t.audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    $("meter").hidden = false;
    const draw = () => {
      if (turn !== t) return;
      analyser.getFloatTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v));
      $("meterBar").style.width = Math.min(100, Math.round(Math.sqrt(peak) * 110)) + "%";
      requestAnimationFrame(draw);
    };
    draw();
  } catch { /* the meter is a comfort, not a requirement */ }
}
// Hands over the phrases finished so far (followed by a pause), cut like splitPhrases() cuts a whole recording.
// final: the recording is over, everything left goes.
function liveCut(t, final) {
  const L = t.live;
  if (!L) return Promise.resolve();
  return (L.queue = L.queue.then(async () => {
    const avail = L.length - L.cut;
    if (!final && avail < L.rate * 1.5) return;
    const rest = new Float32Array(avail);
    let pos = L.base, o = 0;
    for (const c of L.chunks) {
      const from = Math.max(0, L.cut - pos);
      if (from < c.length) { rest.set(from ? c.subarray(from) : c, o); o += c.length - from; }
      pos += c.length;
    }
    const parts = splitPhrases(rest, { sampleRate: L.rate }), dur = avail / L.rate, last = parts[parts.length - 1];
    // the last phrase may still be going on, unless the recording is over or it is followed by a real pause
    let n = final ? parts.length : parts.length - 1;
    if (!final && last && dur - last.end >= 0.4 && last.end - last.start >= 1.5) n = parts.length;
    for (let k = 0; k < n; k++) {
      const seg = rest.slice(Math.round(parts[k].start * L.rate), Math.round(parts[k].end * L.rate));
      addPhrase(L.take, L.cut / L.rate + parts[k].start, await to16k(seg, L.rate));
    }
    if (n > 0) {
      L.cut += Math.round(parts[n - 1].end * L.rate);
      while (L.chunks.length && L.base + L.chunks[0].length <= L.cut) { L.base += L.chunks[0].length; L.chunks.shift(); }
    }
  }).catch(() => {}));
}

function startRecognition(t) {
  recognition.lang = "en-GB";
  recognition.interimResults = true;
  recognition.continuous = t.mode === "free";
  t.lastStart = Date.now();
  try { recognition.start(); t.recognising = true; } catch { t.recognising = false; }
}

if (recognition) {
  recognition.onresult = (e) => {
    if (!turn) return;
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { turn.text += r[0].transcript + " "; turn.confidence = r[0].confidence || null; } else interim += r[0].transcript;
    }
    $("interim").textContent = (turn.text + interim).trim();
  };
  recognition.onerror = (e) => { if (turn && e.error !== "no-speech" && e.error !== "aborted") turn.recognitionError = e.error; };
  recognition.onend = () => {
    const t = turn;
    if (!t) return;
    t.recognising = false;
    // Free speech: keep listening through pauses until the user taps.
    // (Not if it stopped at once: that means it cannot run here, and restarting would loop.)
    if (t.mode === "free" && !t.recognitionError && Date.now() - t.lastStart > 1000) return startRecognition(t);
    // Dictation alone (no recorder): its end is the end of the turn. With a recorder, the user decides.
    if (!t.recorder || (t.text.trim() && t.mode !== "free")) endTurn();
  };
}

// The user (or the time limit) ends the turn. Never wait on dictation: on some browsers it never answers.
function stopTurn() {
  const t = turn;
  if (!t) return;
  if (t.recognising) { try { recognition.stop(); } catch { /* not running */ } }
  // Give dictation a moment to deliver its last words, then finish whatever it does.
  setTimeout(() => { if (turn === t) endTurn(); }, t.recognising ? 700 : 0);
}

async function endTurn() {
  const t = turn;
  if (!t || t.ended) return;
  t.ended = true;
  turn = null;
  clearInterval(t.timer);
  if (t.recognising) { try { recognition.abort(); } catch { /* not running */ } }
  micUi(false, "Touche pour parler");
  $("interim").textContent = "";
  let audio = null;
  if (t.recorder) {
    if (t.recorder.state !== "inactive") await new Promise((resolve) => { t.recorder.onstop = resolve; t.recorder.stop(); });
    t.stream.getTracks().forEach((track) => track.stop());
    if (t.chunks.length) audio = new Blob(t.chunks, { type: t.recorder.mimeType });
  }
  if (t.live) {   // the last tenth of a second still in the capture node
    await new Promise((resolve) => {
      t.live.node.port.onmessage = (e) => { t.live.chunks.push(e.data); t.live.length += e.data.length; resolve(); };
      t.live.node.port.postMessage("flush");
      setTimeout(resolve, 300);
    });
  }
  t.audioCtx?.close();
  const text = t.text.trim();
  if (!text && !audio) return micUi(false, "Je n'ai rien entendu, réessaie");
  let id = null;
  try {
    id = await saveUtterance({
      time: new Date(t.startedAt).toISOString(), durationMs: Date.now() - t.startedAt, mode: t.mode, app: APP_VERSION,
      expected: t.expected, prompt: t.prompt, heard: text, confidence: t.confidence,
      recognitionError: t.recognitionError, audio, session: session?.id,
    });
    refreshDataCount();
    renderSessionBar();
  } catch { /* storage full or unavailable: the live feedback still works */ }
  if (t.mode === "chat") {
    if (text) sendChat(text, t.confidence ?? 1);
    else addMessage("", "Enregistré, mais ce navigateur ne transcrit pas la voix ici. Écris ton message ci-dessous.");
    return;
  }
  if (!t.live) $("deep").innerHTML = "";
  if (t.mode === "read" && text) gradeTraining(text);
  else $("trainResult").innerHTML = `<p class="score">Enregistré (${Math.round((Date.now() - t.startedAt) / 1000)} s).</p>` + (text ? `<p class="heard">La dictée a entendu : « ${esc(text)} »</p>` : "");
  if (audio) {
    if (lastTake) URL.revokeObjectURL(lastTake);
    lastTake = URL.createObjectURL(audio);
    $("trainResult").insertAdjacentHTML("beforeend", `<div class="row"><button id="replay">▶ Me réécouter</button>${t.mode === "read" ? '<button id="replayModel">▶ Voix modèle</button>' : ""}</div>`);
    $("replay").addEventListener("click", () => { speechSynthesis?.cancel(); player.src = lastTake; player.playbackRate = 1; player.play(); });
    $("replayModel")?.addEventListener("click", () => listen(1));
  }
  // Free speech analysed live: the last phrases, then the model voice of the phrase on screen.
  if (t.live) {
    const take = t.live.take;
    take.recording = false; take.id = id; take.audio = audio;
    await liveCut(t, true);
    persistTake(take);
    if (freeTake === take) {
      $("phFeedback").innerHTML = feedbackHtml(id);
      renderTake(take);
      const first = take.phrases.find((p) => p.state === "done") || visible(take)[0];
      if (take.current >= 0 || first) showPhrase(take, take.current >= 0 ? take.current : first.i);
    }
    return;
  }
  // Sound-by-sound analysis: on the expected sentence when reading, on what was understood otherwise.
  const said = t.mode === "read" ? t.expected : text;
  if (audio) deepAnalyse(id, audio, said || null, t.mode === "read" ? t.expected : null, { free: t.mode === "free" });
}

// When the recogniser understood nothing, or understood something else: the learner types what they said, and
// the recording (or the phrase of free speech) is analysed on that text.
function askWhatWasSaid(ctx = lastAnalysed, failed = true) {
  const box = ctx.phrase ? $("phraseDeep") : $("deep");
  box.innerHTML = `<p class="hint">${failed ? "Je n'ai pas réussi à comprendre de mots. " : ""}Pour analyser les sons, écris ce que tu viens de dire :</p>
    <div class="row"><input id="saidText" placeholder="What I just said…" autocomplete="off"><button id="saidOk">Analyser</button></div>`;
  $("saidOk").addEventListener("click", async () => {
    const said = $("saidText").value.trim();
    if (!said) return;
    if (ctx.phrase) {
      const { take, i } = ctx.phrase, p = take.phrases[i];
      Object.assign(p, { text: said, typed: true, core: null, ref: undefined, refJob: null, job: null, state: "heard" });
      runPhrase(take, p);
      return showPhrase(take, i);
    }
    if (ctx.id) updateUtterance(ctx.id, { typed: said });
    box.innerHTML = working("J'analyse les sons et l'intonation…");
    const out = await analyseSentence({ pcm: ctx.pcm, text: said, understood: null, save: (f) => ctx.id && updateUtterance(ctx.id, f) });
    box.innerHTML = out.html + feedbackHtml(ctx.id);
  });
}

if (!recognition && !canRecord) {
  $("unsupported").hidden = false;
  $("mic").disabled = true;
  $("micHint").textContent = "Micro indisponible dans ce navigateur";
}
$("mic").addEventListener("click", () => (turn ? stopTurn() : startTurn()));

// ---------- Collected data ----------
async function refreshDataCount() {
  try { $("dataCount").textContent = `${await countUtterances()} prise(s) de parole enregistrée(s) sur cet appareil.`; } catch { $("dataCount").textContent = "Stockage indisponible dans ce navigateur."; }
}
$("record").checked = store.get("record", true);
$("record").addEventListener("change", () => store.set("record", $("record").checked));
$("export").addEventListener("click", async () => {
  const blob = await exportZip();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `accent-coach-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
});
$("clearData").addEventListener("click", async () => {
  if ($("clearData").dataset.armed) { await clearUtterances(); delete $("clearData").dataset.armed; $("clearData").textContent = "Effacer les enregistrements"; refreshDataCount(); }
  else { $("clearData").dataset.armed = "1"; $("clearData").textContent = "Touche encore pour confirmer"; }
});
refreshDataCount();

// ---------- Detector (sounds and intonation) ----------
const detectorWanted = () => store.get("detector", false);
const loading = {};   // latest message of each model being loaded
function detectorStatus(text, who = "") {
  loading[who] = text;
  $("detectorStatus").textContent = Object.values(loading).filter(Boolean).join(" · ");
}
async function enableDetector() {
  store.set("detector", true);
  $("enableDetector").hidden = true;
  try {
    // the phoneme model and the speech recogniser load side by side, each in its own background worker
    await Promise.all([engine.loadDetector((m) => detectorStatus(m, "lab")), engine.loadAsr((m) => detectorStatus(m, "asr")).catch(() => {})]);
    detectorStatus("", "lab"); detectorStatus("", "asr"); detectorStatus("Détecteur prêt.");
  } catch (e) { store.set("detector", false); $("enableDetector").hidden = false; detectorStatus("Échec du chargement : " + (e?.message || e)); }
}
$("enableDetector").addEventListener("click", enableDetector);
if (detectorWanted()) enableDetector();

loadStress("model/stress.json").then(() => { if (!freeMode && !turn) paintTarget(); });   // the dictionary gives the stress of typed sentences

// The "solution" for stress, shown on the sentence to read: each syllable drawn as strong as it should be said.
function rhythmSpans(rhythm) {
  return rhythm.split(" ").map((word) =>
    `<span class="rw">` + word.split("·").map((syl) => { const [t, l] = syl.split(":"); return `<span class="s${l}">${esc(t)}</span>`; }).join("") + `</span>`).join(" ");
}

// Both melodies with the words underneath. The model's curve is stretched word by word onto
// the learner's timing, so that the same word sits at the same place on both.
function contourSvg(user, ref) {
  const W = 300, TOP = 8, H = 64;
  const words = user.words;
  if (!words.length) return "";
  const t0 = words[0].start, t1 = words[words.length - 1].end, span = Math.max(0.2, t1 - t0);
  const x = (t) => ((t - t0) / span) * W;
  const y = (v) => TOP + H / 2 - Math.max(-10, Math.min(10, v)) * (H / 20);
  const path = (points, colour, width) => {
    let d = "", pen = false;
    for (const p of points) { if (!p) { pen = false; continue; } d += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; }
    return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  const userPts = user.contour.map((v, k) => (v === null ? null : [x(user.contourStart + k / 100), y(v)]));
  let refPts = [];
  if (ref && ref.words.length === words.length) {
    refPts = ref.contour.map((v, k) => {
      if (v === null) return null;
      const t = ref.contourStart + k / 100;
      let i = ref.words.findIndex((w) => t <= w.end);
      if (i < 0) i = words.length - 1;
      const rw = ref.words[i], uw = words[i];
      if (t < rw.start) {                       // in the gap before this word
        const prevR = i ? ref.words[i - 1].end : rw.start, prevU = i ? words[i - 1].end : uw.start;
        const f = rw.start > prevR ? (t - prevR) / (rw.start - prevR) : 0;
        return [x(prevU + f * (uw.start - prevU)), y(v)];
      }
      return [x(uw.start + ((t - rw.start) / Math.max(0.01, rw.end - rw.start)) * (uw.end - uw.start)), y(v)];
    });
  }
  let row = 0, lastEnd = [-99, -99];
  const labels = words.map((w) => {
    const cx = (x(w.start) + x(w.end)) / 2, half = w.word.length * 2.4;
    row = cx - half < lastEnd[0] + 2 ? (cx - half < lastEnd[1] + 2 ? row : 1) : 0;
    lastEnd[row] = cx + half;
    return `<line x1="${x(w.start).toFixed(1)}" x2="${x(w.start).toFixed(1)}" y1="${TOP}" y2="${TOP + H}" class="tick"/>` +
      `<text x="${cx.toFixed(1)}" y="${TOP + H + 11 + row * 10}" text-anchor="middle">${esc(w.word)}</text>`;
  }).join("");
  return `<svg viewBox="0 -2 ${W} ${TOP + H + 26}" class="contour" role="img" aria-label="Mélodie de ta voix et de la voix modèle, mot par mot">` +
    labels + (refPts.length ? path(refPts, "var(--muted)", 1.6) : "") + path(userPts, "var(--accent)", 2.2) + `</svg>` +
    `<p class="legend"><span style="color:var(--accent)">━ toi</span>${refPts.length ? ' <span style="color:var(--muted)">━ voix modèle, recalée sur tes mots</span>' : ""} · haut = voix aiguë</p>`;
}

const currentRhythm = (text) => SENTENCES.find((x) => x.text === text)?.rhythm || guessRhythm(text);

let lastAnalysed = null;   // { id, audio, pcm, phrase? }: what "corriger le texte" re-analyses

// "Working" block: animated dots, what is being done, and a progress bar (frac 0..1, or null when unknown).
function working(text, frac = null) {
  const width = frac === null ? "" : ` style="width:${Math.round(Math.max(0.04, Math.min(1, frac)) * 100)}%"`;
  return `<div class="work"><p><span class="dots"><i></i><i></i><i></i></span><span>${esc(text)}</span></p><div class="bar${frac === null ? " indet" : ""}"><span${width}></span></div></div>`;
}
const DOTS = `<span class="dots"><i></i><i></i><i></i></span>`;
const fr1 = (x) => x.toFixed(1).replace(".", ",");

// Any samples -> 16 kHz (the models' rate).
async function to16k(pcm, rate) {
  if (rate === 16000) return pcm;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil((pcm.length * 16000) / rate)), 16000);
  const buf = off.createBuffer(1, pcm.length, rate);
  buf.copyToChannel(pcm, 0);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

// Model voice of a sentence, with its melody measured like the learner's: the stored reference (refs/) for the
// prepared sentences, otherwise generated on the device (engine/tts.js, in the background worker). { url, ref }.
const voices = new Map();
function modelVoice(text, onStatus = () => {}) {
  if (!voices.has(text)) voices.set(text, (async () => {
    if (hasRef(text)) { try { const r = await fetch(`refs/${slug(text)}.json`); if (r.ok) return { url: `refs/${slug(text)}.mp3`, ref: await r.json() }; } catch { /* generate it */ } }
    await engine.loadTts(onStatus);
    onStatus("Génération de la voix modèle…");
    const { samples, sampleRate } = await engine.synthesize(text);
    const res = await engine.analyse(await to16k(samples, sampleRate), text);
    onStatus("");
    return { url: URL.createObjectURL(wavBlob(samples, sampleRate)), ref: res.error ? null : { voice: VOICE.name, prosody: res.prosody } };
  })().catch((e) => { voices.delete(text); throw e; }));
  return voices.get(text);
}

const feedbackHtml = (id) => `<div class="row feedback" data-id="${id ?? ""}"><span class="hint">Ce diagnostic te paraît :</span><button data-fb="juste">Juste</button><button data-fb="faux">Faux</button><button data-fb="mitige">Mitigé</button></div>` +
  `<input id="fbNote" placeholder="Remarque facultative (ex. : j'ai fait exprès de dire « zis »)" autocomplete="off">`;

// Read mode (and free speech recorded without live capture): the whole recording.
async function deepAnalyse(id, audio, text, expected, { free = false } = {}) {
  const box = $("deep");
  if (!detectorWanted()) { box.innerHTML = ""; return; }
  box.innerHTML = working("Je prépare l'analyse…", 0.05);
  freeTake = null;
  let pcm;
  try { pcm = await decodeTo16k(audio); }
  catch (e) { box.innerHTML = `<p class="hint">Analyse impossible : ${esc(String(e?.message || e))}</p>`; return; }
  lastAnalysed = { id, audio, pcm };
  if (free) return freeSpeech(id, audio, pcm);
  // What a listener would understand (speech recognition worker), while the sounds are analysed (phoneme worker).
  box.innerHTML = working("J'écoute ce qu'un auditeur comprendrait et j'analyse les sons…", 0.3);
  const heard = engine.transcribe(pcm).catch(() => null);
  const early = text ? engine.analyse(pcm, text).catch((e) => ({ error: String(e?.message || e) })) : null;
  const understood = await heard;
  if (id && understood !== null) updateUtterance(id, { understood });
  let fromRecogniser = false;
  if (!text) {
    if (!understood || !/[a-z]/i.test(understood)) return askWhatWasSaid();
    text = understood; fromRecogniser = true;
  }
  const core = await analyseCore({ pcm, text, expected, understood, fromRecogniser, save: (f) => id && updateUtterance(id, f), result: early ? await early : undefined });
  let ref = null;
  if (!core.error && !core.gone) {
    box.innerHTML = working("Je compare à la voix modèle…", 0.8);
    try { ref = (await modelVoice(expected || text, (m) => { if (m) box.innerHTML = working(m, 0.85); })).ref; } catch { ref = null; }
  }
  box.innerHTML = renderAnalysis(core, ref) + feedbackHtml(id);
}

// ---------- Free speech, phrase by phrase ----------
// A take is cut into phrases at the pauses: while recording (live), or afterwards. Each phrase is transcribed (speech
// recognition worker), then analysed exactly like a read sentence (phoneme worker), in the background: the two
// workers run side by side. The phrase on screen also gets its model voice, once the recording is over.
let freeTake = null;
let stashedTake = null;   // the take left for "Entraîne-toi sur cette phrase", shown again back in free speech
function newTake(id = null, audio = null) {
  stashedTake = null;
  const take = (freeTake = { id, audio, phrases: [], marks: [], current: -1, recording: false, box: $("deep"), eta: null });
  mountTake(take);
  return take;
}
// The skeleton of a take on the page: the phrases before the one on screen, its detail, then the phrases after it.
function mountTake(take) {
  take.box.innerHTML = `<h2>Ce que tu as dit, phrase par phrase</h2><div id="phProg"></div><div class="gsum" id="phSum"></div>` +
    `<p class="legend" id="phLegend" hidden>Chaque phrase est analysée comme une phrase lue, sur ce que j'ai compris : un mot compris de travers était donc mal prononcé. Touche une phrase pour voir son détail.</p>` +
    `<div class="phrases" id="phChips"></div><div id="phDetail" hidden><div class="row" id="phBtns"><button id="phMe">▶ Ma phrase</button><button id="phModel">▶ Voix modèle</button><button id="phSlow">▶ Lentement</button>` +
    `<button id="phTrain">🎯 M'entraîner dessus</button><button id="phFix">✎ Corriger le texte</button></div>` +
    `<div id="phraseDeep"></div></div><div class="phrases" id="phChips2"></div><div id="phFeedback"></div>`;
  const tick = setInterval(() => (freeTake === take ? renderProgress(take) : clearInterval(tick)), 1000);
}
// Back from training on one phrase: the take as it was.
function restoreTake(take) {
  freeTake = take;
  mountTake(take);
  $("phFeedback").innerHTML = feedbackHtml(take.id);
  renderTake(take);
  if (take.current >= 0) showPhrase(take, take.current);
}
const visible = (take) => take.phrases.filter((p) => p.state !== "empty");
function addPhrase(take, start, pcm) {
  const p = { i: take.phrases.length, start, end: start + pcm.length / 16000, pcm, text: null, state: "wait", core: null };
  take.phrases.push(p);
  renderTake(take);
  runPhrase(take, p);
}
function runPhrase(take, p) {
  return (p.job ||= (async () => {
    if (p.text === null) {
      let text = "";
      try { text = (await engine.transcribe(p.pcm)) || ""; } catch { text = ""; }
      if (!/[a-z]/i.test(text)) { p.state = "empty"; return renderTake(take); }
      p.text = text;
    }
    p.state = "heard"; renderTake(take);
    p.core = await analyseCore({ pcm: p.pcm, text: p.text, understood: p.typed ? null : p.text, fromRecogniser: !p.typed, phrase: true,
      save: (f) => { take.marks[p.i] = { ...take.marks[p.i], ...f }; persistTake(take); } });
    p.state = "done"; renderTake(take);
    if (freeTake === take && !take.recording && (take.current < 0 || take.current === p.i)) showPhrase(take, p.i);
  })());
}
function persistTake(take) {
  if (!take.id) return;
  const ps = take.phrases.filter((p) => p.text);
  return updateUtterance(take.id, {
    understood: ps.map((p) => p.text).join(" "), phrases: ps.map(({ start, end, text }) => ({ start, end, text })),
    // per phrase, what the statistics screen adds up (stats.js)
    phraseResults: ps.map((p) => {
      const m = take.marks[p.i] || {}, known = (m.analysis?.words || []).filter((w) => w.known);
      return {
        text: p.text, total: m.global?.total ?? null, parts: m.global?.parts ?? null, measures: m.measures ?? null, force: m.force ?? null,
        words: known.map((w) => ({ word: w.word, score: w.score, variants: (w.variants || []).map(({ from, to, label, tip, flagged }) => ({ from, to, label, tip, flagged })) })),
        stressAlerts: stressAlertsOf(known, m.stress),
      };
    }),
  }).then(refreshSessionBar, () => {});
}
function renderTake(take) {
  if (freeTake !== take || !$("phChips")) return;
  const vis = visible(take);
  const chip = (p, k) => `<button class="ph${take.current === p.i ? " active" : ""}${p.state === "done" ? "" : " busy"}" data-ph="${p.i}"><b>${k + 1}.</b> <span class="pht">${p.text ? esc(p.text) : "…"}</span>` +
    `<span class="phs">${p.state === "done" ? (p.core.total !== null ? fr1(p.core.total) : "–") : DOTS}</span></button>`;
  const cut = take.current < 0 ? vis.length : vis.findIndex((p) => p.i >= take.current) + 1 || vis.length;
  $("phChips").innerHTML = vis.slice(0, cut).map((p, k) => chip(p, k)).join("");
  $("phChips2").innerHTML = vis.slice(cut).map((p, k) => chip(p, cut + k)).join("");
  $("phDetail").hidden = take.current < 0;
  $("phLegend").hidden = !vis.length;
  take.eta = estimate(take);
  renderProgress(take);
}
// Seconds of work left, from the speed measured on this device (null before the first measurements).
function estimate(take) {
  const a = engine.speed("transcribe"), b = engine.speed("analyse");
  if (a === null || b === null) return null;
  const sec = (ps) => ps.reduce((x, p) => x + p.pcm.length / 16000, 0);
  const waiting = take.phrases.filter((p) => p.state === "wait"), heard = take.phrases.filter((p) => p.state === "heard");
  const last = waiting.length ? waiting[waiting.length - 1].pcm.length / 16000 : 0;
  return { s: Math.max(waiting.length * a + last * b, (sec(waiting) + sec(heard)) * b) / 1000, at: performance.now() };
}
// Force over the whole take: the figures added up, and the problem met most often.
const FORCE_KIND = { syllable: "l'appui sur la mauvaise syllabe d'un mot", flat: "une voix trop plate", soft: "un relief pas assez marqué", misplaced: "la force mise ailleurs que sur les syllabes fortes" };
function takeForceHtml(sums) {
  if (!sums.length) return "";
  const t = forceTotals(sums);
  const bits = [
    t.ratio !== null && `contraste fort/faible <b>${pct(t.ratio)}</b> d'un natif`,
    t.strong && `<b>${t.hit}</b> syllabes fortes bien marquées sur ${t.strong}`,
    t.longTotal && `bonne syllabe dans <b>${t.longRight}</b> mots longs sur ${t.longTotal}`,
  ].filter(Boolean);
  return `<p class="fsum">Force des mots : ${bits.join(" · ")}.</p>` +
    (t.top ? `<p class="fsum">À travailler : <b>${FORCE_KIND[t.top.kind]}</b> (${t.top.n} phrase${t.top.n > 1 ? "s" : ""} sur ${t.n}).</p>` : "");
}
function renderProgress(take) {
  const prog = $("phProg");
  if (freeTake !== take || !prog) return;
  const ps = take.phrases, ready = ps.filter((p) => p.state === "done").length, finished = ps.filter((p) => p.state === "done" || p.state === "empty").length;
  if (take.recording) {
    prog.innerHTML = working(ready ? `J'analyse pendant que tu parles : ${ready} phrase${ready > 1 ? "s" : ""} prête${ready > 1 ? "s" : ""}.` : ps.length ? "J'analyse ta première phrase pendant que tu continues…" : "J'analyserai chaque phrase dès que tu feras une pause.", null);
    return;
  }
  if (finished < ps.length) {
    const units = ps.reduce((a, p) => a + (p.state === "wait" ? 0 : p.state === "heard" ? 1 : 2), 0);
    const left = take.eta && Math.max(1, Math.round(take.eta.s - (performance.now() - take.eta.at) / 1000));
    prog.innerHTML = working(`Analyse : ${ready} phrase${ready > 1 ? "s" : ""} prête${ready > 1 ? "s" : ""} sur ${visible(take).length}${left ? ` · encore ${left < 60 ? `${left} s` : `${Math.round(left / 60)} min`} environ` : ""}`, units / (2 * ps.length));
    return;
  }
  prog.innerHTML = "";
  const ts = ps.map((p) => p.core?.total).filter((x) => typeof x === "number");
  $("phSum").innerHTML = (ts.length ? `<p>Note moyenne sur ${ts.length} phrase${ts.length > 1 ? "s" : ""} : ${fr1(ts.reduce((a, b) => a + b, 0) / ts.length)} / 10</p>` : "") + takeForceHtml(ps.map((p) => p.core?.force).filter(Boolean));
  if (!visible(take).length) $("phraseDeep").innerHTML = `<p class="verdict bad">Je n'ai reconnu aucun mot. Parle un peu plus fort ou plus près du téléphone.</p>`;
}
function showPhrase(take, i) {
  if (freeTake !== take) return;
  take.current = i;
  const p = take.phrases[i];
  lastAnalysed = { id: take.id, audio: take.audio, pcm: p.pcm, phrase: { take, i } };
  renderTake(take);
  const k = visible(take).indexOf(p) + 1, deep = $("phraseDeep");
  if (!p.core) { deep.innerHTML = working(p.state === "wait" ? `Phrase ${k} : j'écoute ce que tu as dit…` : `Phrase ${k} : j'analyse les sons, la force et la mélodie…`, p.state === "wait" ? 0.25 : 0.6); return; }
  const voice = !take.recording && !p.core.error && !p.core.gone;
  deep.innerHTML = renderAnalysis(p.core, p.ref ?? null, { voicePending: voice && p.ref === undefined });
  if (voice && p.ref === undefined && !p.refJob) {
    p.refJob = modelVoice(p.text).then((v) => v.ref, () => null).then((ref) => {
      p.ref = ref;
      if (freeTake === take && take.current === i && p.core) $("phraseDeep").innerHTML = renderAnalysis(p.core, ref);
    });
  }
}
// Free speech recorded without live capture: cut, then everything in the background.
function freeSpeech(id, audio, pcm) {
  const take = newTake(id, audio);
  const parts = splitPhrases(pcm);
  for (const q of parts) addPhrase(take, q.start, pcm.slice(Math.round(q.start * 16000), Math.round(q.end * 16000)));
  $("phFeedback").innerHTML = feedbackHtml(id);
  renderTake(take);
}

// ---------- Analysis of one sentence ----------
// The heavy part (sounds in the phoneme worker, stress syllable by syllable, global score), without the model voice.
// save(fields) stores the results with the recording. renderAnalysis() turns it into the page.
async function analyseCore({ pcm, text, expected = null, understood = null, fromRecogniser = false, phrase = false, save = () => {}, result }) {
  if (result === undefined) { try { result = await engine.analyse(pcm, text); } catch (e) { result = { error: String(e?.message || e) }; } }
  const core = { pcm, text, expected, understood, fromRecogniser, phrase, save, result, total: null, error: !!result.error };
  save({ analysis: result });
  if (core.error) return core;
  const o = result.overall;
  core.gone = o.verdict === "silence" || o.verdict === "wrong";
  // Stress of each syllable (engine/stress.js), then the global score: every measure combined with weights
  // learned from examiners' marks (engine/global.js).
  core.rhythm = currentRhythm(expected || text);
  const stress = (core.stress = !core.gone && pcm ? analyseStress(pcm, result, core.rhythm, stressPattern) : null);
  core.force = stress ? forceSummary(stress) : null;
  save({ stress: stress && { corr: stress.corr, spread: stress.spread, flat: stress.flat, flags: stress.flags, levels: stress.syllables.map((s) => s.level), prom: stress.syllables.map((s) => Math.round(s.prom * 100) / 100), expected: stress.syllables.map((s) => s.expected) },
    force: core.force && forceRecord(core.force) });
  const values = !core.gone && pcm ? measure(result, pcm, { reference: expected || (fromRecogniser ? null : text), understood, rhythm: core.rhythm, stress }) : null;
  const g = values ? globalScore(values) : null;
  if (values) Promise.resolve(save({ measures: values, global: g && { total: g.total, parts: Object.fromEntries(Object.entries(g.parts).map(([k, x]) => [k, x.score])), model: g.model } })).then(() => !phrase && refreshSessionBar(), () => {});
  core.g = g; core.total = g ? g.total : null;
  return core;
}
// Read with a typed text (askWhatWasSaid): analysis, model voice, page.
async function analyseSentence(opts) {
  const core = await analyseCore(opts);
  let ref = null;
  if (!core.error && !core.gone) { try { ref = (await modelVoice(opts.expected || opts.text, opts.onStatus || (() => {}))).ref; } catch { ref = null; } }
  return { html: renderAnalysis(core, ref), total: core.total };
}

// ---------- Force of the words ----------
// One bar per syllable: the learner's force (loudness and length of the vowel against the rest of the sentence,
// engine/stress.js), with a mark at the force a native gives such a syllable (engine/force.js).
const FORCE_RANGE = [-1.5, 1.5];
const barPct = (prom) => Math.round(Math.max(4, Math.min(100, ((prom - FORCE_RANGE[0]) / (FORCE_RANGE[1] - FORCE_RANGE[0])) * 100)));
function forceBars(result, stress, states) {
  let k = 0;
  const col = (s, j, label) => `<span class="fs e${s.expected}${states[j] ? " " + states[j] : ""}"><span class="fb"><i style="height:${barPct(s.prom)}%"></i><b style="bottom:${barPct(FORCE_NATIVE.target[s.expected])}%"></b></span>${label === null ? "" : `<span class="fl s${s.expected}">${esc(label)}</span>`}</span>`;
  return `<div class="force">` + result.words.map((w) => {
    if (!w.known) return `<span class="fw unk"><span class="frow"><span class="fs"><span class="fb"></span><span class="fl">${esc(w.word)}</span></span></span></span>`;
    const wi = k++, own = stress.syllables.map((s, j) => ({ s, j })).filter(({ s }) => s.wi === wi);
    const chunks = stress.rhythmWords[wi].split("·").map((c) => c.split(":")[0]);
    if (!own.length) return `<span class="fw"><span class="fl">${esc(chunks.join(""))}</span></span>`;
    const split = chunks.length === own.length;
    const top = Math.max(...own.map(({ s }) => s.expected));
    return `<button class="fw" data-say="${esc(w.word)}"><span class="frow">${own.map(({ s, j }, n) => col(s, j, split ? chunks[n] : null)).join("")}</span>` +
      (split ? "" : `<span class="fl s${top}">${esc(chunks.join(""))}</span>`) + `</button>`;
  }).join("") + `</div>`;
}
const pct = (x) => `${Math.max(0, Math.round(x * 100))}\u00a0%`;
const level3 = (x, hi, mid) => (x >= hi ? "high" : x >= mid ? "mid" : "low");
// The one line that says what to fix first, and how.
function forceVerdict(f, stress, known) {
  const m = f.main, word = (wi) => known[wi]?.word || "";
  const chunks = (wi) => stress.rhythmWords[wi].split("·").map((c) => c.split(":")[0]);
  if (m.kind === "syllable") {
    const c = chunks(m.wi), n = stress.syllables.filter((s) => s.wi === m.wi).length;
    return c.length === n
      ? { cls: "warn", title: `« ${word(m.wi)} » : appuie sur « ${c[m.vi]} », pas sur « ${c[m.said]} ».`, tip: `Dis « ${c[m.vi]} » plus fort et plus long, et avale le reste du mot.` }
      : { cls: "warn", title: `« ${word(m.wi)} » : l'appui n'est pas sur la bonne syllabe.`, tip: "Écoute le mot et mets la force au même endroit." };
  }
  if (m.kind === "flat") return { cls: "warn", title: "Trop plat : tes syllabes fortes ressortent à peine.", tip: "Exagère : plus fort et plus long sur les syllabes en gras, et avale les petites." };
  if (m.kind === "soft") return { cls: "warn", title: "Un peu plat : la force est au bon endroit, mais pas assez marquée.", tip: "Exagère encore les syllabes en gras, et avale davantage les petites." };
  if (m.kind === "misplaced") return { cls: "warn", title: "Tu mets de la force, mais pas aux bons endroits.", tip: "Vise les traits : tes barres doivent monter sur les syllabes en gras et rester basses ailleurs." };
  const d = m.detail;
  if (d?.kind === "weak") return { cls: "good", title: `Bon relief. Seul détail : « ${word(d.wi)} » mérite plus de force.`, tip: "" };
  if (d?.kind === "strong") return { cls: "good", title: `Bon relief. Seul détail : « ${word(d.wi)} » est trop appuyé, avale-le.`, tip: "" };
  return { cls: "good", title: "Bon relief : tes syllabes fortes ressortent bien.", tip: "" };
}
function forceHtml(core) {
  const { result, stress, force: f } = core;
  const known = result.words.filter((w) => w.known);
  const v = forceVerdict(f, stress, known);
  const figures = [
    f.ratio !== null && `<span class="gp ${level3(f.ratio, 0.67, 0.46)}">Contraste fort/faible <b>${pct(f.ratio)}</b> d'un natif</span>`,
    f.strong && `<span class="gp ${level3(f.hit / f.strong, 0.55, 0.4)}">Syllabes fortes marquées <b>${f.hit}/${f.strong}</b></span>`,
    f.longTotal && `<span class="gp ${level3(f.longRight / f.longTotal, 1, 0.5)}">Mots longs bien accentués <b>${f.longRight}/${f.longTotal}</b></span>`,
  ].filter(Boolean).join("");
  // the other alerts, one per word, besides the one in the verdict
  const shown = f.main.kind === "syllable" ? f.main.wi : f.main.detail?.wi;
  const notes = known.map((w, i) => ({ w, i, fl: stress.flags[i] })).filter((x) => x.fl && x.i !== shown).map(({ w, i, fl }) => {
    const c = stress.rhythmWords[i].split("·").map((x) => x.split(":")[0]), n = stress.syllables.filter((s) => s.wi === i).length;
    const text = fl.kind === "syllable" && c.length === n ? `appuie sur « ${c[fl.vi]} », pas sur « ${c[fl.said]} »` : fl.text;
    return `<li><span><b>${esc(w.word)}</b> : ${esc(text)}.</span><button data-say="${esc(w.word)}">🔊</button></li>`;
  });
  return `<p class="verdict ${v.cls}">${esc(v.title)}${v.tip ? `<br><small>${esc(v.tip)}</small>` : ""}</p>` +
    forceBars(result, stress, f.states) +
    (figures ? `<div class="gparts">${figures}</div>` : "") +
    (notes.length ? `<ul class="notes">${notes.join("")}</ul>` : "") +
    `<p class="legend">Barre : ta force sur chaque syllabe (volume et longueur de la voyelle, comparés au reste de ta phrase). Trait : la force qu'y met un natif. Gras : syllabe à appuyer, gris : à avaler. <span class="lk hit">Vert</span> : syllabe forte qui arrive près du trait, <span class="lk off">rouge</span> : appui en trop ou qui manque, <span class="lk miss">orange</span> : syllabe qui devait porter l'appui. Touche un mot pour l'écouter.</p>`;
}
// A part of the page that can be folded; the choice is remembered.
function section(key, title, body, open = true) {
  return `<details class="sec" data-sec="${key}"${store.get("sec_" + key, open) ? " open" : ""}><summary>${title}</summary>${body}</details>`;
}

// The page of one analysed sentence. ref: the model voice's measures (null: none; voicePending: still coming).
function renderAnalysis(core, ref, { voicePending = false } = {}) {
  const { result, expected, understood, phrase, stress, g } = core;
  if (core.error) return result.overall?.verdict === "silence" ? `<p class="verdict bad">Je n'ai presque rien entendu. Vérifie le micro et parle plus près du téléphone.</p>` : `<p class="hint">Analyse impossible : ${esc(result.error)}</p>`;
  // Listener test: which expected words were understood as something else?
  let listener = "";
  const misheard = new Map();
  if (understood !== null && result.overall.verdict !== "silence") {
    if (expected) {
      const d = compareSentences(expected, understood);
      d.words.forEach((w, i) => { if (w.status !== "ok") misheard.set(d.words.length === result.words.length ? i : w.word.toLowerCase(), w.heard); });
      listener = `<p class="rlabel">Ce qu'un auditeur comprendrait</p><p class="heard">« ${esc(understood || "…")} »</p>` +
        `<ul class="notes">${d.words.filter((w) => w.status !== "ok").map((w) => `<li><span><b>${esc(w.word)}</b> : ${w.status === "missing" ? "pas compris" : `compris « ${esc(w.heard)} »`}.</span><button data-say="${esc(w.word)}">🔊</button></li>`).join("") || "<li>Tous les mots ont été compris.</li>"}</ul>`;
    } else if (!phrase) {
      listener = `<p class="rlabel">Ce que j'ai compris</p><p class="heard">« ${esc(understood)} »</p><p class="legend">L'analyse porte sur cette phrase. Si ce n'est pas ce que tu as dit, c'est que ces mots-là n'étaient pas compréhensibles : <button id="fixText">corriger le texte</button></p>`;
    }
  }
  const cmp = ref ? compareProsody(result.prosody, ref.prosody) : null;
  if (cmp && !core.savedRef) {
    core.savedRef = true;
    core.save({ analysis: { ...result, comparison: { rangeRatio: cmp.rangeRatio, similarity: cmp.similarity, notes: cmp.notes, flags: cmp.words.map((w) => w.flag) }, reference: { voice: ref.voice, rangeSt: ref.prosody.rangeSt } } });
  }

  const o = result.overall, sim = Math.round(o.match * 100), note = o.score !== undefined ? Math.round(o.score * 100) / 10 : null;
  const gone = o.verdict === "silence" || o.verdict === "wrong";
  const banner = {
    silence: `<p class="verdict bad">Je n'ai presque rien entendu. Vérifie le micro et parle plus près du téléphone.</p>`,
    wrong: `<p class="verdict bad">Ça ne ressemble pas à la phrase attendue (ressemblance ${sim} %). Je ne note pas le détail.</p>`,
    rough: `<p class="verdict warn">Phrase à peine reconnaissable (ressemblance ${sim} %). Plusieurs mots manquent ou sont déformés.</p>`,
    ok: `<p class="verdict ${note !== null && note < 6.5 ? "warn" : "good"}">Phrase reconnue, ressemblance des sons ${sim} %.</p>`,
  }[o.verdict];
  if (gone) return banner + listener;
  const known = result.words.filter((w) => w.known);
  const flags = cmp ? cmp.words.map((w) => (w.flag?.kind === "raise" ? w.flag : null)) : [];
  // A word is red when the trained scorer is confident it is bad, or when the listener test understood another word.
  // The rule-based clues alone only make it orange.
  const scored = result.overall.score !== undefined;
  const wordLevel = (w, wi) => {
    if (misheard.has(wi) || misheard.has(w.word) || (scored ? w.score < 0.6 : w.grade.level === "red")) return "red";
    if ((scored && w.score < 0.78) || w.grade.level !== "ok" || w.issues.length || w.grade.addedH) return "orange";
    return "ok";
  };
  const levels = result.words.map((w, wi) => (w.known ? wordLevel(w, wi) : null));
  const line = result.words.map((w, wi) => (w.known ? `<span class="w ${levels[wi] === "red" ? "wrong" : levels[wi] === "orange" ? "missing" : "ok"}">${esc(w.word)}</span>` : `<span class="w">${esc(w.word)}</span>`)).join(" ");
  // Phonetics: expected on top, what was heard below, word by word.
  const pho = known.map((w) => phonetics(w.grade.ops, w.phones.map((p) => p.gop)));
  const phoTable = `<div class="pho">` + known.map((w, i) => `<span class="pw"><span class="po">${esc(w.word)}</span><span class="pe">${esc(pho[i].want)}</span><span class="ps">${pho[i].said.map((x) => `<i class="${x.k}">${esc(x.t)}</i>`).join("") || "–"}</span></span>`).join("") + `</div>` +
    `<p class="legend">Ligne 1 : le mot. Ligne 2 : la phonétique attendue. Ligne 3 : ce que j'ai entendu (<i class="pk wrong">rouge</i> = autre son, <i class="pk close">orange</i> = son voisin, <i class="pk missing">barré</i> = manquant, gris = non prononcé mais admis, <i class="pk extra">+</i> = en trop).</p>`;
  const fixNotes = known.flatMap((w, i) => pho[i].fixes.map((f) =>
    `<li><span><b>${esc(w.word)}</b> : attendu /${esc(f.want)}/, ${f.got ? `entendu /${esc(f.got)}/` : "pas entendu"}.${f.tip ? `<br><small>${esc(f.tip[0].toUpperCase() + f.tip.slice(1))}.</small>` : ""}</span><button data-say="${esc(w.word)}">🔊</button></li>`));
  const say = (w) => `<button data-say="${esc(w.word)}">🔊</button>`;
  const soundNotes = known.flatMap((w) => {
    const out = [], gr = w.grade;
    if (wordLevel(w, result.words.indexOf(w)) !== "ok" && (gr.level !== "ok" || (scored && w.score < 0.78))) out.push(`<li><span><b>${esc(w.word)}</b> : ${gr.missing || !gr.heard.length ? "je ne l'ai pas entendu" : `j'ai entendu « ${esc(spell(gr.heard))} »`}.<br><small>Attendu : ${esc(spell(w.phones.map((p) => p.phone)))}</small></span>${say(w)}</li>`);
    if (gr.addedH) out.push(`<li><span><b>${esc(w.word)}</b> : un « h » en trop devant la voyelle.<br><small>Attaque directement la voyelle, sans souffle.</small></span>${say(w)}</li>`);
    for (const i of w.issues) out.push(`<li><span><b>${esc(w.word)}</b> : ${esc(i.label)}.<br><small>${esc(i.tip)}</small></span>${say(w)}</li>`);
    return out;
  });
  const melodyNotes = known.map((w, i) => ({ w, f: flags[i] })).filter((x) => x.f).map((x) => `<li><span><b>${esc(x.w.word)}</b> : ${esc(x.f.text)}.</span></li>`);
  const p = result.prosody;
  const accent = new Map();
  for (const w of known) for (const label of [...w.issues.map((i) => i.label), ...(w.grade.addedH ? ["h en trop"] : [])]) accent.set(label, [...(accent.get(label) || []), w.word]);
  // 1. Force of the words, first: it is what the learner works on.
  const force = stress && core.force ? section("force", "Force des mots", forceHtml(core)) : section("force", "Force des mots", `<p class="hint">Phrase trop courte pour mesurer la force des syllabes.</p>`);
  // 2. Global score, folded to one line when wanted.
  let globalHtml = "";
  if (g) {
    const parts = Object.entries(g.parts);
    // the part whose progress would bring the most points to the global score
    const first = parts.map(([n, x]) => ({ n, x, gain: (g.weights[n] || 0) * (10 - x.score) })).sort((a, b) => b.gain - a.gain)[0];
    globalHtml = section("global", `Note globale <b class="gnum">${fr1(g.total)}</b> / 10`,
      `<div class="gparts">${parts.map(([n, x]) => `<span class="gp ${x.score < 6 ? "low" : x.score < 7.5 ? "mid" : "high"}">${PART_NAMES[n]} <b>${fr1(x.score)}</b></span>`).join("")}</div>` +
      `<p class="gwhy">À travailler en premier : <b>${PART_NAMES[first.n].toLowerCase()}</b>${first.x.reason ? `, ${esc(first.x.reason)}` : ""}.</p>` +
      (accent.size ? `<p class="legend">Accent français repéré, pas compté dans la note : ${[...accent].map(([label, ws]) => `${esc(label)} (${esc([...new Set(ws)].join(", "))})`).join(" ; ")}.</p>` : "") +
      `<p class="legend">La note imite celle d'un examinateur (7 et plus : bien compris malgré l'accent). Un mot compris de travers et une parole hachée coûtent des points.</p>`);
  }
  // 3. Melody, compared with the model voice.
  const melody = section("melody", "Intonation (mélodie)", (voicePending ? working("Je prépare la voix modèle pour comparer ta mélodie…") : "") + (p ? contourSvg(p, ref?.prosody) +
    `<p class="legend">Hauteur de ta voix (grave en bas, aigu en haut), pas sa force. Un écart sur un petit mot ne compte pas : regarde si ta voix monte et descend aux mêmes endroits que le modèle sur les mots importants.</p>` +
    `<p class="heard">Amplitude de ta mélodie : ${fr1(p.rangeSt)} demi-tons${ref ? ` (voix modèle : ${fr1(ref.prosody.rangeSt)})` : ""}.</p>` +
    `<ul class="notes">${[...(cmp?.notes || []).map((n) => `<li><span>${esc(n.text)}</span></li>`), ...melodyNotes].join("")}</ul>` : `<p class="hint">Pas assez de voix pour mesurer la mélodie.</p>`));
  // 4. Sounds: the coloured sentence and what a listener understood, the phonetics folded.
  const toFix = levels.filter((l) => l === "red" || l === "orange").length;
  const sounds = section("sounds", `Sons${toFix ? ` : ${toFix} mot${toFix > 1 ? "s" : ""} à revoir` : " : rien à signaler"}`,
    banner + `<p class="target small">${line}</p>` + listener +
    `<ul class="notes">${soundNotes.join("") || "<li>Rien d'anormal repéré sur les mots.</li>"}</ul>` +
    `<p class="legend">Rouge : mot jugé mauvais par le correcteur ou compris de travers. Orange : mot douteux ou erreur typique.</p>` +
    section("phonetics", "Phonétique détaillée", phoTable + `<ul class="notes">${fixNotes.join("") || "<li>Aucun son à corriger repéré.</li>"}</ul>`, false));
  return force + globalHtml + melody + sounds;
}
$("deep").addEventListener("click", (e) => {
  const say = e.target.closest("button[data-say]");
  if (say) return speak(say.dataset.say, 0.8);
  if (e.target.id === "fixText" && lastAnalysed) return askWhatWasSaid(lastAnalysed, false);
  const ph = e.target.closest("button[data-ph]");
  if (ph && freeTake) return showPhrase(freeTake, Number(ph.dataset.ph));
  if (freeTake && ["phMe", "phModel", "phSlow", "phTrain", "phFix"].includes(e.target.id)) {
    const p = freeTake.phrases[freeTake.current];
    if (!p) return;
    if (e.target.id === "phMe") return play(URL.createObjectURL(wavBlob(p.pcm, 16000)));
    if (e.target.id === "phFix") return askWhatWasSaid({ id: freeTake.id, audio: freeTake.audio, pcm: p.pcm, phrase: { take: freeTake, i: p.i } }, false);
    if (!p.text) return;
    if (e.target.id === "phTrain") return trainOn(p.text);
    return listen(e.target.id === "phSlow" ? 0.7 : 1, p.text);
  }
  const b = e.target.closest("button[data-fb]");
  if (!b) return;
  const id = Number(b.parentElement.dataset.id);
  if (id) updateUtterance(id, { feedback: b.dataset.fb, feedbackNote: $("fbNote")?.value.trim() || "" });
  b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("chosen", x === b));
});
// folded or unfolded parts of the result stay so from one sentence to the next
$("deep").addEventListener("toggle", (e) => { const d = e.target; if (d.dataset?.sec) store.set("sec_" + d.dataset.sec, d.open); }, true);
$("deep").addEventListener("change", (e) => {
  if (e.target.id !== "fbNote") return;
  const id = Number($("deep").querySelector(".feedback")?.dataset.id);
  if (id) updateUtterance(id, { feedbackNote: e.target.value.trim() });
});

showTarget();
initSessions();
