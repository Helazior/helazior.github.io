import { compareSentences } from "./diff.js";
import { SENTENCES, PROMPTS, slug } from "./sentences.js";
import { saveUtterance, updateUtterance, allUtterances, countUtterances, clearUtterances, exportZip } from "./data.js";
import { loadDetector, decodeTo16k, analyse } from "./engine/neural.js";
import { compareProsody } from "./engine/pitch.js";
import { recurringPatterns } from "./engine/align.js";

const APP_VERSION = "0.3.0";

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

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
async function renderPatterns() {
  let items = [];
  try { items = (await allUtterances()).map((u) => u.analysis?.words).filter(Boolean); } catch { /* no storage */ }
  const patterns = recurringPatterns(items);
  $("patterns").innerHTML = patterns.length
    ? patterns.map((p) => `<li><span><b>${esc(p.label)}</b> : ${p.hits} fois sur ${p.chances}<br><small>${esc(p.tip)} Mots : ${esc(p.words.slice(0, 8).join(", "))}</small></span></li>`).join("")
    : `<li>${items.length ? "Aucune erreur qui se répète pour l'instant." : "Active le détecteur dans l'onglet Entraînement et enregistre quelques phrases."}</li>`;
}
function renderWords() {
  renderPatterns();
  const words = Object.entries(store.get("words", {})).sort((a, b) => b[1].count - a[1].count);
  $("wordList").innerHTML = words.length
    ? words.map(([w, e]) => `<li data-w="${esc(w)}"><span><b>${esc(w)}</b> ${e.heard.length ? `<small>entendu : ${esc(e.heard.join(", "))}</small>` : ""}</span><small>${e.count}×</small></li>`).join("")
    : `<li>Rien pour l'instant. Les mots mal reconnus à l'entraînement apparaîtront ici.</li>`;
}
$("wordList").addEventListener("click", (e) => { const li = e.target.closest("li[data-w]"); if (li) speak(li.dataset.w, 0.8); });
$("clearWords").addEventListener("click", () => { store.set("words", {}); renderWords(); });

// ---------- Training ----------
let sentenceIndex = store.get("sentenceIndex", 0) % SENTENCES.length;
let target = SENTENCES[sentenceIndex];
let freeMode = false;
let promptIndex = store.get("promptIndex", 0) % PROMPTS.length;
function showTarget() {
  $("modeRead").classList.toggle("active", !freeMode);
  $("modeFree").classList.toggle("active", freeMode);
  $("listen").hidden = $("slow").hidden = $("customBox").hidden = freeMode;
  $("next").textContent = freeMode ? "Sujet suivant" : "Phrase suivante";
  $("focus").textContent = freeMode ? "Parle librement en anglais, 20 à 30 secondes, comme dans une vraie conversation." : target.focus ? "On travaille : " + target.focus : "";
  $("target").textContent = freeMode ? PROMPTS[promptIndex] : target.text;
  $("trainResult").innerHTML = "";
  $("deep").innerHTML = "";
}
$("modeRead").addEventListener("click", () => { freeMode = false; showTarget(); });
$("modeFree").addEventListener("click", () => { freeMode = true; showTarget(); });
// Model voice: the generated British reference when the sentence has one, else the device voice.
const player = new Audio();
async function listen(rate) {
  const url = `refs/${slug(target.text)}.mp3`;
  try {
    if (!(await fetch(url, { method: "HEAD" })).ok) throw 0;
    speechSynthesis?.cancel();
    player.src = url; player.playbackRate = rate; player.preservesPitch = true;
    await player.play();
  } catch { speak(target.text, rate === 1 ? 1 : 0.65); }
}
$("listen").addEventListener("click", () => listen(1));
$("slow").addEventListener("click", () => listen(0.7));
$("next").addEventListener("click", () => {
  if (freeMode) {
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

// ---------- Microphone: speech recognition + audio recording ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const recognition = SR ? new SR() : null;
let turn = null; // the utterance in progress

function micUi(on, hint) {
  $("mic").classList.toggle("on", on);
  if (hint) $("micHint").textContent = hint;
}

async function startTurn() {
  const mode = currentTab === "chat" ? "chat" : freeMode ? "free" : "read";
  turn = {
    mode, expected: mode === "read" ? target.text : null, prompt: mode === "free" ? PROMPTS[promptIndex] : null,
    startedAt: Date.now(), text: "", confidence: null, recognitionError: null,
    recorder: null, stream: null, chunks: [], recognising: false, stopping: false,
  };
  const t = turn;
  speechSynthesis?.cancel();
  if (canRecord && store.get("record", true)) {
    try {
      // Raw microphone signal: the phone's noise/echo processing would distort what we want to measure.
      t.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      t.recorder = new MediaRecorder(t.stream);
      t.recorder.ondataavailable = (e) => e.data.size && t.chunks.push(e.data);
      t.recorder.start();
    } catch { t.recorder = null; }
  }
  if (recognition) startRecognition(t);
  if (!t.recorder && !t.recognising) { turn = null; return micUi(false, "Autorise le micro pour ce site dans le navigateur"); }
  micUi(true, "Je t'écoute… touche pour arrêter");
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
    if (t.stopping) return endTurn();
    // Free speech: keep listening through pauses until the user taps.
    // (Not if it stopped at once: that means it cannot run here, and restarting would loop.)
    if (t.mode === "free" && !t.recognitionError && Date.now() - t.lastStart > 1000) return startRecognition(t);
    // Reading or chatting: the recogniser stops by itself after a silence.
    if (t.text.trim() || !t.recorder) return endTurn();
    micUi(true, "J'enregistre (pas de transcription)… touche pour arrêter");
  };
}

async function endTurn() {
  const t = turn;
  if (!t) return;
  turn = null;
  micUi(false, "Touche pour parler");
  $("interim").textContent = "";
  let audio = null;
  if (t.recorder) {
    await new Promise((resolve) => { t.recorder.onstop = resolve; t.recorder.stop(); });
    t.stream.getTracks().forEach((track) => track.stop());
    if (t.chunks.length) audio = new Blob(t.chunks, { type: t.recorder.mimeType });
  }
  const text = t.text.trim();
  if (!text && !audio) return micUi(false, "Je n'ai rien entendu, réessaie");
  let id = null;
  try {
    id = await saveUtterance({
      time: new Date(t.startedAt).toISOString(), durationMs: Date.now() - t.startedAt, mode: t.mode, app: APP_VERSION,
      expected: t.expected, prompt: t.prompt, heard: text, confidence: t.confidence,
      recognitionError: t.recognitionError, audio,
    });
    refreshDataCount();
  } catch { /* storage full or unavailable: the live feedback still works */ }
  if (t.mode === "chat") { if (text) sendChat(text, t.confidence ?? 1); }
  else if (t.mode === "read" && text) gradeTraining(text);
  else $("trainResult").innerHTML = text
    ? `<p class="score">Enregistré.</p><p class="heard">La machine a entendu : « ${esc(text)} »</p>`
    : `<p class="score">Enregistré, sans transcription.</p><p class="heard">Le son est gardé pour l'analyse.</p>`;
  // Sound-by-sound analysis: on the expected sentence when reading, on what was understood otherwise.
  const said = t.mode === "read" ? t.expected : text;
  if (t.mode !== "chat" && audio && said) deepAnalyse(id, audio, said, t.mode === "read" ? t.expected : null);
}

// ---------- Detector (sounds and intonation) ----------
const detectorWanted = () => store.get("detector", false);
function detectorStatus(text) { $("detectorStatus").textContent = text; }
async function enableDetector() {
  store.set("detector", true);
  $("enableDetector").hidden = true;
  try { await loadDetector(detectorStatus); detectorStatus("Détecteur prêt."); }
  catch (e) { store.set("detector", false); $("enableDetector").hidden = false; detectorStatus("Échec du chargement : " + (e?.message || e)); }
}
$("enableDetector").addEventListener("click", enableDetector);
if (detectorWanted()) enableDetector();

function contourSvg(user, ref) {
  // both melodies on a common, normalised time axis
  const path = (c, colour) => {
    const pts = c.map((v, i) => (v === null ? null : [(i / Math.max(1, c.length - 1)) * 300, 45 - Math.max(-12, Math.min(12, v)) * 3.2]));
    let d = "", pen = false;
    for (const p of pts) { if (!p) { pen = false; continue; } d += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; }
    return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round"/>`;
  };
  return `<svg viewBox="0 0 300 90" class="contour" role="img" aria-label="Mélodie de ta voix et de la voix modèle">${ref ? path(ref, "var(--muted)") : ""}${path(user, "var(--accent)")}</svg>` +
    `<p class="legend"><span style="color:var(--accent)">━ toi</span>${ref ? ' <span style="color:var(--muted)">━ voix modèle</span>' : ""}</p>`;
}

async function deepAnalyse(id, audio, text, expected) {
  const box = $("deep");
  if (!detectorWanted()) { box.innerHTML = ""; return; }
  box.innerHTML = `<p class="hint">Analyse des sons et de l'intonation…</p>`;
  let result, ref = null;
  try {
    await loadDetector(detectorStatus);
    result = await analyse(await decodeTo16k(audio), text);
    if (expected) { try { const r = await fetch(`refs/${slug(expected)}.json`); if (r.ok) ref = await r.json(); } catch { /* no reference for this sentence */ } }
  } catch (e) { result = { error: String(e?.message || e) }; }
  if (result.error) { box.innerHTML = `<p class="hint">Analyse impossible : ${esc(result.error)}</p>`; if (id) updateUtterance(id, { analysis: result }); return; }
  const cmp = ref ? compareProsody(result.prosody, ref.prosody) : null;
  if (id) updateUtterance(id, { analysis: { ...result, comparison: cmp && { rangeRatio: cmp.rangeRatio, similarity: cmp.similarity, notes: cmp.notes, flags: cmp.words.map((w) => w.flag) }, reference: ref && { voice: ref.voice, rangeSt: ref.prosody.rangeSt } } });

  const flags = cmp ? cmp.words.map((w) => w.flag) : [];
  let k = 0;
  const line = result.words.map((w) => {
    const pf = w.known ? flags[k++] : null;
    const cls = w.issues.length ? "wrong" : pf ? "missing" : w.known ? "ok" : "";
    return `<span class="w ${cls}">${esc(w.word)}</span>`;
  }).join(" ");
  const soundNotes = result.words.flatMap((w) => w.issues.map((i) => `<li><span><b>${esc(w.word)}</b> : ${esc(i.label)}.<br><small>${esc(i.tip)}</small></span><button data-say="${esc(w.word)}">🔊</button></li>`));
  let kk = 0;
  const melodyNotes = cmp ? result.words.filter((w) => w.known).map((w) => ({ w, f: flags[kk++] })).filter((x) => x.f).map((x) => `<li><span><b>${esc(x.w.word)}</b> : ${esc(x.f.text)}.</span></li>`) : [];
  const p = result.prosody;
  box.innerHTML =
    `<h2>Sons</h2><p class="target small">${line}</p>` +
    `<ul class="notes">${soundNotes.join("") || "<li>Aucune erreur typique détectée sur les sons testés (th, h, i court et long).</li>"}</ul>` +
    `<h2>Intonation</h2>` + (p ? contourSvg(p.contour, ref?.prosody.contour) +
      `<p class="heard">Amplitude de ta mélodie : ${p.rangeSt.toFixed(1)} demi-tons${ref ? ` (voix modèle : ${ref.prosody.rangeSt.toFixed(1)})` : ""}.</p>` +
      `<ul class="notes">${[...(cmp?.notes || []).map((n) => `<li><span>${esc(n.text)}</span></li>`), ...melodyNotes].join("")}</ul>` : `<p class="hint">Pas assez de voix pour mesurer la mélodie.</p>`) +
    `<div class="row feedback" data-id="${id ?? ""}"><span class="hint">Ce diagnostic te paraît :</span><button data-fb="juste">Juste</button><button data-fb="faux">Faux</button><button data-fb="mitige">Mitigé</button></div>` +
    `<input id="fbNote" placeholder="Remarque facultative (ex. : j'ai fait exprès de dire « zis »)" autocomplete="off">`;
}
$("deep").addEventListener("click", (e) => {
  const say = e.target.closest("button[data-say]");
  if (say) return speak(say.dataset.say, 0.8);
  const b = e.target.closest("button[data-fb]");
  if (!b) return;
  const id = Number(b.parentElement.dataset.id);
  if (id) updateUtterance(id, { feedback: b.dataset.fb, feedbackNote: $("fbNote")?.value.trim() || "" });
  b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("chosen", x === b));
});
$("deep").addEventListener("change", (e) => {
  if (e.target.id !== "fbNote") return;
  const id = Number($("deep").querySelector(".feedback")?.dataset.id);
  if (id) updateUtterance(id, { feedbackNote: e.target.value.trim() });
});

if (!recognition && !canRecord) {
  $("unsupported").hidden = false;
  $("mic").disabled = true;
  $("micHint").textContent = "Micro indisponible dans ce navigateur";
} else if (!recognition) {
  $("unsupported").hidden = false;
  $("unsupported").textContent = "Ce navigateur n'a pas de reconnaissance vocale : j'enregistre le son, mais sans coloration. Pour tout avoir, utilise Chrome.";
}
$("mic").addEventListener("click", () => {
  if (!turn) return startTurn();
  turn.stopping = true;
  if (turn.recognising) recognition.stop(); else endTurn();
});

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

showTarget();
