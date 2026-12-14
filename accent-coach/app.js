import { compareSentences } from "./diff.js";
import { SENTENCES, PROMPTS, slug, guessRhythm, loadStress, stressPattern } from "./sentences.js";
import { saveUtterance, updateUtterance, allUtterances, countUtterances, clearUtterances, exportZip } from "./data.js";
import { loadDetector, decodeTo16k, analyse } from "./engine/neural.js";
import { loadTts, synthesize, wavBlob, VOICE } from "./engine/tts.js";
import { splitPhrases } from "./engine/segment.js";
import { loadAsr, transcribe } from "./engine/asr.js";
import { compareProsody } from "./engine/pitch.js";
import { recurringPatterns } from "./engine/align.js";
import { spell, phonetics } from "./engine/hear.js";
import { analyseStress } from "./engine/stress.js";
import { measure, globalScore, PART_NAMES } from "./engine/global.js";

// Shown in the header so that a stale cached copy is easy to spot. Keep in step with index.html (?v=).
const APP_VERSION = "0.9.0";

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
      startMeter(t);
    } catch { t.recorder = null; }
  }
  if (dictationAllowed()) startRecognition(t);
  if (!t.recorder && !t.recognising) { turn = null; return micUi(false, "Autorise le micro pour ce site dans le navigateur"); }
  t.startedAt = Date.now();
  t.timer = setInterval(() => {
    const s = Math.floor((Date.now() - t.startedAt) / 1000);
    $("micHint").textContent = `J'enregistre ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · touche pour arrêter`;
    if (s >= MAX_SECONDS[t.mode]) stopTurn();
  }, 250);
}

// Live level, so that it is obvious the microphone hears something.
function startMeter(t) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    t.audioCtx = new Ctx();
    const analyser = t.audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    t.audioCtx.createMediaStreamSource(t.stream).connect(analyser);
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
  t.audioCtx?.close();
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
  if (t.mode === "chat") {
    if (text) sendChat(text, t.confidence ?? 1);
    else addMessage("", "Enregistré, mais ce navigateur ne transcrit pas la voix ici. Écris ton message ci-dessous.");
    return;
  }
  $("deep").innerHTML = "";
  if (t.mode === "read" && text) gradeTraining(text);
  else $("trainResult").innerHTML = `<p class="score">Enregistré (${Math.round((Date.now() - t.startedAt) / 1000)} s).</p>` + (text ? `<p class="heard">La dictée a entendu : « ${esc(text)} »</p>` : "");
  if (audio) {
    if (lastTake) URL.revokeObjectURL(lastTake);
    lastTake = URL.createObjectURL(audio);
    $("trainResult").insertAdjacentHTML("beforeend", `<div class="row"><button id="replay">▶ Me réécouter</button>${t.mode === "read" ? '<button id="replayModel">▶ Voix modèle</button>' : ""}</div>`);
    $("replay").addEventListener("click", () => { speechSynthesis?.cancel(); player.src = lastTake; player.playbackRate = 1; player.play(); });
    $("replayModel")?.addEventListener("click", () => listen(1));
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
      const { take, i } = ctx.phrase;
      take.phrases[i].text = said; take.phrases[i].typed = true; take.results[i] = null;
      take.box.querySelector(`[data-ph="${i}"] .pht`).textContent = said;
      return showPhrase(take, i);
    }
    if (ctx.id) updateUtterance(ctx.id, { typed: said });
    box.innerHTML = `<p class="hint">Analyse des sons et de l'intonation…</p>`;
    const out = await serial(() => analyseSentence({ id: ctx.id, pcm: ctx.pcm, text: said, understood: null, save: (f) => ctx.id && updateUtterance(ctx.id, f) }));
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
function detectorStatus(text) { $("detectorStatus").textContent = text; }
async function enableDetector() {
  store.set("detector", true);
  $("enableDetector").hidden = true;
  try { await loadDetector(detectorStatus); await loadAsr(detectorStatus).catch(() => {}); detectorStatus("Détecteur prêt."); }
  catch (e) { store.set("detector", false); $("enableDetector").hidden = false; detectorStatus("Échec du chargement : " + (e?.message || e)); }
}
$("enableDetector").addEventListener("click", enableDetector);
if (detectorWanted()) enableDetector();

loadStress("model/stress.json");

// The "solution" for rhythm: each syllable drawn as strong as it should be said.
function rhythmLine(rhythm, marks = []) {
  return `<p class="rhythm">` + rhythm.split(" ").map((word, i) =>
    `<span class="rw${marks[i] ? " off" : ""}">` + word.split("·").map((syl) => { const [t, l] = syl.split(":"); return `<span class="s${l}">${esc(t)}</span>`; }).join("") + `</span>`).join(" ") + `</p>`;
}
const LEGEND = `<p class="legend">Plus c'est gros et gras, plus c'est appuyé (plus fort et plus long). Le gris se dit vite, presque avalé. Ta ligne est mesurée syllabe par syllabe : le volume et la longueur de chaque voyelle, comparés au reste de ta phrase.</p>`;
// What the learner did, drawn the same way: one size per syllable, from the loudness and length of its vowel
// (engine/stress.js). words: all the words of the analysis; stress: output of analyseStress().
function doneRhythm(words, stress) {
  let k = 0;
  return words.map((w) => {
    if (!w.known) return `${w.word}:1`;
    const wi = k++, own = stress.syllables.filter((s) => s.wi === wi), chunks = stress.rhythmWords[wi].split("·").map((c) => c.split(":")[0]);
    if (!own.length) return `${chunks.join("")}:1`;
    if (chunks.length === own.length) return chunks.map((t, i) => `${t}:${own[i].level}`).join("·");
    return `${chunks.join("")}:${Math.max(...own.map((s) => s.level))}`;
  }).join(" ");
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
// The models cannot run two analyses at once: every analysis waits for the previous one.
let queue = Promise.resolve();
const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

// Model voice of a sentence, with its melody measured like the learner's: the stored reference (refs/) for the
// prepared sentences, otherwise generated on the device (engine/tts.js). { url, ref } or an error.
const voices = new Map();
function modelVoice(text, onStatus = () => {}) {
  if (!voices.has(text)) voices.set(text, (async () => {
    if (hasRef(text)) { try { const r = await fetch(`refs/${slug(text)}.json`); if (r.ok) return { url: `refs/${slug(text)}.mp3`, ref: await r.json() }; } catch { /* generate it */ } }
    await loadTts(onStatus);
    onStatus("Génération de la voix modèle…");
    const { samples, sampleRate } = await synthesize(text);
    const blob = wavBlob(samples, sampleRate), res = await analyse(await decodeTo16k(blob), text);
    onStatus("");
    return { url: URL.createObjectURL(blob), ref: res.error ? null : { voice: VOICE.name, prosody: res.prosody } };
  })().catch((e) => { voices.delete(text); throw e; }));
  return voices.get(text);
}

const feedbackHtml = (id) => `<div class="row feedback" data-id="${id ?? ""}"><span class="hint">Ce diagnostic te paraît :</span><button data-fb="juste">Juste</button><button data-fb="faux">Faux</button><button data-fb="mitige">Mitigé</button></div>` +
  `<input id="fbNote" placeholder="Remarque facultative (ex. : j'ai fait exprès de dire « zis »)" autocomplete="off">`;

async function deepAnalyse(id, audio, text, expected, { free = false } = {}) {
  const box = $("deep");
  if (!detectorWanted()) { box.innerHTML = ""; return; }
  box.innerHTML = `<p class="hint">Analyse des sons et de l'intonation…</p>`;
  freeTake = null;
  let pcm;
  try { await loadDetector(detectorStatus); pcm = await decodeTo16k(audio); }
  catch (e) { box.innerHTML = `<p class="hint">Analyse impossible : ${esc(String(e?.message || e))}</p>`; return; }
  lastAnalysed = { id, audio, pcm };
  if (free) return freeSpeech(id, audio, pcm);
  // What a listener would understand (speech recognition on the device). Also gives the text when none was given.
  let understood = null, fromRecogniser = false;
  try { understood = await transcribe(pcm); } catch { understood = null; }
  if (id && understood !== null) updateUtterance(id, { understood });
  if (!text) {
    if (!understood || !/[a-z]/i.test(understood)) return askWhatWasSaid();
    text = understood; fromRecogniser = true;
  }
  const out = await serial(() => analyseSentence({ id, pcm, text, expected, understood, fromRecogniser, save: (f) => id && updateUtterance(id, f), onStatus: (m) => { box.innerHTML = `<p class="hint">${esc(m || "Analyse des sons et de l'intonation…")}</p>`; } }));
  box.innerHTML = out.html + feedbackHtml(id);
}

// Free speech: cut into phrases at the pauses, each one recognised, then analysed exactly like a read sentence,
// with the model voice saying what was understood. The phrase shown first is analysed first, the others follow.
let freeTake = null;
async function freeSpeech(id, audio, pcm) {
  const box = $("deep");
  box.innerHTML = `<p class="hint">Je découpe ton enregistrement en phrases…</p>`;
  const parts = splitPhrases(pcm), phrases = [];
  for (const [i, p] of parts.entries()) {
    box.innerHTML = `<p class="hint">Je transcris la phrase ${i + 1} sur ${parts.length}…</p>`;
    const seg = pcm.slice(Math.round(p.start * 16000), Math.round(p.end * 16000));
    let text = "";
    try { text = (await transcribe(seg)) || ""; } catch { text = ""; }
    if (/[a-z]/i.test(text)) phrases.push({ ...p, pcm: seg, text });
  }
  if (!phrases.length) return askWhatWasSaid();
  if (id) updateUtterance(id, { understood: phrases.map((p) => p.text).join(" "), phrases: phrases.map(({ start, end, text }) => ({ start, end, text })) });
  const take = (freeTake = { id, audio, phrases, results: [], marks: [], current: 0, box });
  box.innerHTML = `<h2>Ce que tu as dit, phrase par phrase</h2>` +
    `<p class="legend">Chaque phrase est analysée comme une phrase lue, sur ce que j'ai compris. Un mot compris de travers était donc mal prononcé. Touche une phrase pour voir son détail.</p>` +
    `<p class="gsum" id="phSum"></p><div class="phrases">${phrases.map((p, i) => `<button class="ph" data-ph="${i}"><b>${i + 1}.</b> <span class="pht">${esc(p.text)}</span><span class="phs"></span></button>`).join("")}</div>` +
    `<div class="row"><button id="phMe">▶ Ma phrase</button><button id="phModel">▶ Voix modèle</button><button id="phSlow">▶ Lentement</button></div>` +
    `<div id="phraseDeep"></div>` + feedbackHtml(id);
  showPhrase(take, 0);
  for (;;) {   // the other phrases, in the background, to show their marks
    const i = [take.current, ...take.phrases.keys()].find((k) => !take.results[k]);
    if (i === undefined || freeTake !== take) break;
    await phraseResult(take, i).catch(() => {});
  }
}
function phraseResult(take, i) {
  const p = take.phrases[i];
  return (take.results[i] ||= serial(() => analyseSentence({
    id: take.id, pcm: p.pcm, text: p.text, understood: p.typed ? null : p.text, fromRecogniser: !p.typed, phrase: true,
    save: (f) => { take.marks[i] = { ...take.marks[i], ...f }; if (take.id) updateUtterance(take.id, { phraseResults: take.marks.map((m, k) => ({ text: take.phrases[k].text, total: m?.global?.total ?? null, measures: m?.measures ?? null })) }); },
    onStatus: (m) => { if (take.current === i && m) $("phraseDeep").innerHTML = `<p class="hint">${esc(m)}</p>`; },
  })).then((out) => {
    const chip = take.box.querySelector(`[data-ph="${i}"] .phs`);
    if (chip) chip.textContent = out.total !== null ? out.total.toFixed(1).replace(".", ",") : "–";
    const done = take.results.filter(Boolean).length === take.phrases.length;
    if (done) Promise.all(take.results).then((rs) => {
      const ts = rs.map((r) => r.total).filter((x) => x !== null);
      if (ts.length && freeTake === take) $("phSum").textContent = `Note moyenne sur ${ts.length} phrase${ts.length > 1 ? "s" : ""} : ${(ts.reduce((a, b) => a + b, 0) / ts.length).toFixed(1).replace(".", ",")} / 10`;
    });
    return out;
  }));
}
async function showPhrase(take, i) {
  take.current = i;
  lastAnalysed = { id: take.id, audio: take.audio, pcm: take.phrases[i].pcm, phrase: { take, i } };
  take.box.querySelectorAll(".ph").forEach((b) => b.classList.toggle("active", Number(b.dataset.ph) === i));
  $("phraseDeep").innerHTML = `<p class="hint">Analyse de la phrase ${i + 1}…</p>`;
  const out = await phraseResult(take, i).catch((e) => ({ html: `<p class="hint">Analyse impossible : ${esc(String(e?.message || e))}</p>` }));
  if (freeTake === take && take.current === i) $("phraseDeep").innerHTML = out.html;
}

// Analysis of one sentence: read, typed, or one phrase of free speech. Returns { html, total }.
// save(fields) stores the results with the recording; onStatus(text) shows progress.
async function analyseSentence({ id, pcm, text, expected = null, understood = null, fromRecogniser = false, phrase = false, save = () => {}, onStatus = () => {} }) {
  let result, ref = null;
  try { result = await analyse(pcm, text); } catch (e) { result = { error: String(e?.message || e) }; }
  if (result.error) {
    save({ analysis: result });
    return { total: null, html: result.overall?.verdict === "silence" ? `<p class="verdict bad">Je n'ai presque rien entendu. Vérifie le micro et parle plus près du téléphone.</p>` : `<p class="hint">Analyse impossible : ${esc(result.error)}</p>` };
  }
  // the model voice saying the same sentence, for the melody (generated on the device when not prepared)
  if (result.overall.verdict !== "silence") { try { ref = (await modelVoice(expected || text, onStatus)).ref; } catch { ref = null; } }
  // Listener test: which expected words were understood as something else?
  let listener = "";
  const misheard = new Map();
  if (understood !== null && result.overall.verdict !== "silence") {
    if (expected) {
      const d = compareSentences(expected, understood);
      d.words.forEach((w, i) => { if (w.status !== "ok") misheard.set(d.words.length === result.words.length ? i : w.word.toLowerCase(), w.heard); });
      listener = `<h2>Ce qu'un auditeur comprendrait</h2><p class="heard">« ${esc(understood || "…")} »</p>` +
        `<ul class="notes">${d.words.filter((w) => w.status !== "ok").map((w) => `<li><span><b>${esc(w.word)}</b> : ${w.status === "missing" ? "pas compris" : `compris « ${esc(w.heard)} »`}.</span><button data-say="${esc(w.word)}">🔊</button></li>`).join("") || "<li>Tous les mots ont été compris.</li>"}</ul>`;
    } else {
      listener = phrase ? `<p class="legend">Si ce n'est pas ce que tu voulais dire, c'est que ces mots-là n'étaient pas compréhensibles. <button id="fixText">Corriger le texte</button></p>`
        : `<h2>Ce que j'ai compris</h2><p class="heard">« ${esc(understood)} »</p><p class="legend">L'analyse porte sur cette phrase. Si ce n'est pas ce que tu as dit, c'est que ces mots-là n'étaient pas compréhensibles : <button id="fixText">corriger le texte</button></p>`;
    }
  }
  const cmp = ref ? compareProsody(result.prosody, ref.prosody) : null;
  save({ analysis: { ...result, comparison: cmp && { rangeRatio: cmp.rangeRatio, similarity: cmp.similarity, notes: cmp.notes, flags: cmp.words.map((w) => w.flag) }, reference: ref && { voice: ref.voice, rangeSt: ref.prosody.rangeSt } } });

  const o = result.overall, pct = Math.round(o.match * 100), note = o.score !== undefined ? Math.round(o.score * 100) / 10 : null;
  const gone = o.verdict === "silence" || o.verdict === "wrong";
  const banner = {
    silence: `<p class="verdict bad">Je n'ai presque rien entendu. Vérifie le micro et parle plus près du téléphone.</p>`,
    wrong: `<p class="verdict bad">Ça ne ressemble pas à la phrase attendue (ressemblance ${pct} %). Je ne note pas le détail.</p>`,
    rough: `<p class="verdict warn">Phrase à peine reconnaissable (ressemblance ${pct} %). Plusieurs mots manquent ou sont déformés.</p>`,
    ok: `<p class="verdict ${note !== null && note < 6.5 ? "warn" : "good"}">Phrase reconnue, ressemblance des sons ${pct} %.</p>`,
  }[o.verdict];
  // Stress of each syllable (engine/stress.js), then the global score: every measure combined with weights
  // learned from examiners' marks (engine/global.js).
  const rhythm = currentRhythm(expected || text);
  const stress = !gone && pcm ? analyseStress(pcm, result, rhythm, stressPattern) : null;
  save({ stress: stress && { corr: stress.corr, spread: stress.spread, flat: stress.flat, flags: stress.flags, levels: stress.syllables.map((s) => s.level), prom: stress.syllables.map((s) => Math.round(s.prom * 100) / 100) } });
  const values = !gone && pcm ? measure(result, pcm, { reference: expected || (fromRecogniser ? null : text), understood, rhythm, stress }) : null;
  const g = values ? globalScore(values) : null;
  if (values) save({ measures: values, global: g && { total: g.total, parts: Object.fromEntries(Object.entries(g.parts).map(([k, x]) => [k, x.score])), model: g.model } });
  const known = result.words.filter((w) => w.known);
  const flags = cmp && !gone ? cmp.words.map((w) => (w.flag?.kind === "raise" ? w.flag : null)) : [];
  // A word is red when the trained scorer is confident it is bad, or when the listener test understood another word.
  // The rule-based clues alone only make it orange.
  const scored = result.overall.score !== undefined;
  const wordLevel = (w, wi) => {
    if (misheard.has(wi) || misheard.has(w.word) || (scored ? w.score < 0.6 : w.grade.level === "red")) return "red";
    if ((scored && w.score < 0.78) || w.grade.level !== "ok" || w.issues.length || w.grade.addedH) return "orange";
    return "ok";
  };
  const line = result.words.map((w, wi) => {
    if (!w.known) return `<span class="w">${esc(w.word)}</span>`;
    const cls = wordLevel(w, wi) === "red" ? "wrong" : wordLevel(w, wi) === "orange" ? "missing" : "ok";
    return `<span class="w ${cls}">${esc(w.word)}</span>`;
  }).join(" ");
  // Phonetics: expected on top, what was heard below, word by word.
  const pho = known.map((w) => phonetics(w.grade.ops, w.phones.map((p) => p.gop)));
  const phoTable = `<div class="pho">` + known.map((w, i) => `<span class="pw"><span class="po">${esc(w.word)}</span><span class="pe">${esc(pho[i].want)}</span><span class="ps">${pho[i].said.map((x) => `<i class="${x.k}">${esc(x.t)}</i>`).join("") || "–"}</span></span>`).join("") + `</div>` +
    `<p class="legend">Ligne 1 : le mot. Ligne 2 : la phonétique attendue. Ligne 3 : ce que j'ai entendu (<i class="pk wrong">rouge</i> = autre son, <i class="pk close">orange</i> = son voisin, <i class="pk missing">barré</i> = manquant, gris = non prononcé mais admis, <i class="pk extra">+</i> = en trop).</p>`;
  const fixNotes = gone ? [] : known.flatMap((w, i) => pho[i].fixes.map((f) =>
    `<li><span><b>${esc(w.word)}</b> : attendu /${esc(f.want)}/, ${f.got ? `entendu /${esc(f.got)}/` : "pas entendu"}.${f.tip ? `<br><small>${esc(f.tip[0].toUpperCase() + f.tip.slice(1))}.</small>` : ""}</span><button data-say="${esc(w.word)}">🔊</button></li>`));
  const say = (w) => `<button data-say="${esc(w.word)}">🔊</button>`;
  const soundNotes = gone ? [] : known.flatMap((w) => {
    const out = [], g = w.grade;
    if (wordLevel(w, result.words.indexOf(w)) !== "ok" && (g.level !== "ok" || (scored && w.score < 0.78))) out.push(`<li><span><b>${esc(w.word)}</b> : ${g.missing || !g.heard.length ? "je ne l'ai pas entendu" : `j'ai entendu « ${esc(spell(g.heard))} »`}.<br><small>Attendu : ${esc(spell(w.phones.map((p) => p.phone)))}</small></span>${say(w)}</li>`);
    if (g.addedH) out.push(`<li><span><b>${esc(w.word)}</b> : un « h » en trop devant la voyelle.<br><small>Attaque directement la voyelle, sans souffle.</small></span>${say(w)}</li>`);
    for (const i of w.issues) out.push(`<li><span><b>${esc(w.word)}</b> : ${esc(i.label)}.<br><small>${esc(i.tip)}</small></span>${say(w)}</li>`);
    return out;
  });
  const wordNotes = (fl) => known.map((w, i) => ({ w, f: fl[i] })).filter((x) => x.f).map((x) => `<li><span><b>${esc(x.w.word)}</b> : ${esc(x.f.text)}.</span></li>`);
  const melodyNotes = wordNotes(flags);
  // Stress notes: one per alert, naming the syllables when the rhythm line has them; then the whole sentence.
  const stressNotes = !stress ? [] : known.map((w, i) => ({ w, i, f: stress.flags[i] })).filter((x) => x.f).map(({ w, i, f }) => {
    const chunks = stress.rhythmWords[i].split("·").map((c) => c.split(":")[0]), n = stress.syllables.filter((s) => s.wi === i).length;
    const text = f.kind === "syllable" && chunks.length === n ? `tu appuies sur « ${chunks[f.said]} », l'appui va sur « ${chunks[f.vi]} »` : f.text;
    return `<li><span><b>${esc(w.word)}</b> : ${esc(text)}.</span><button data-say="${esc(w.word)}">🔊</button></li>`;
  });
  if (stress?.flat) stressNotes.push("<li>Tes syllabes se ressemblent trop en force : exagère les grosses (plus fort et plus long) et avale les grises.</li>");
  if (stress && !stressNotes.length) stressNotes.push(stress.corr !== null && stress.corr > 0.3 ? "<li>Tu appuies sur les bonnes syllabes.</li>" : "<li>Pas d'erreur nette, mais tes appuis suivent peu ceux attendus : compare les deux lignes.</li>");
  let markIndex = 0;
  const stressMarks = stress ? result.words.map((w) => (w.known ? stress.flags[markIndex++] : null)) : [];
  const p = result.prosody;
  const fr = (x) => x.toFixed(1).replace(".", ",");
  const accent = new Map();
  for (const w of known) for (const label of [...w.issues.map((i) => i.label), ...(w.grade.addedH ? ["h en trop"] : [])]) accent.set(label, [...(accent.get(label) || []), w.word]);
  let globalHtml = "";
  if (g) {
    const parts = Object.entries(g.parts);
    // the part whose progress would bring the most points to the global score
    const first = parts.map(([n, x]) => ({ n, x, gain: (g.weights[n] || 0) * (10 - x.score) })).sort((a, b) => b.gain - a.gain)[0];
    globalHtml = `<h2>Note globale</h2><div class="global"><div class="gtotal">${fr(g.total)}<small> / 10</small></div>` +
      `<div class="gparts">${parts.map(([n, x]) => `<span class="gp ${x.score < 6 ? "low" : x.score < 7.5 ? "mid" : "high"}">${PART_NAMES[n]} <b>${fr(x.score)}</b></span>`).join("")}</div>` +
      `<p class="gwhy">À travailler en premier : <b>${PART_NAMES[first.n].toLowerCase()}</b>${first.x.reason ? `, ${esc(first.x.reason)}` : ""}.</p>` +
      (accent.size ? `<p class="legend">Accent français repéré, pas compté dans la note : ${[...accent].map(([label, ws]) => `${esc(label)} (${esc([...new Set(ws)].join(", "))})`).join(" ; ")}.</p>` : "") + `</div>`;
  }
  const html = globalHtml +
    `<h2>Sons</h2>${banner}<p class="target small">${line}</p>` + listener +
    (gone ? "" : `<h2>Phonétique</h2>` + phoTable + `<ul class="notes">${fixNotes.join("") || "<li>Aucun son à corriger repéré.</li>"}</ul>` +
      `<h2>Mots à revoir</h2><ul class="notes">${soundNotes.join("") || "<li>Rien d'anormal repéré sur les mots.</li>"}</ul>` +
      `<p class="legend">Rouge : mot jugé mauvais par le correcteur ou compris de travers. Orange : mot douteux ou erreur typique. La note sur 10 imite celle d'un examinateur (7 et plus : bien compris malgré l'accent).</p>`) +
    `<h2>Rythme</h2><p class="rlabel">Attendu</p>` + rhythmLine(rhythm) +
    (stress ? `<p class="rlabel">Toi (mesuré syllabe par syllabe)</p>` + rhythmLine(doneRhythm(result.words, stress), stressMarks) : "") + LEGEND +
    (stress ? `<ul class="notes">${stressNotes.join("")}</ul>` : "") +
    (gone ? "" : `<h2>Intonation</h2>` + (p ? contourSvg(p, ref?.prosody) +
      `<p class="legend">Ce graphique montre la hauteur de ta voix (grave en bas, aigu en haut), pas sa force. Un écart sur un petit mot ne compte pas : regarde surtout si ta voix monte et descend aux mêmes endroits que le modèle sur les mots importants.</p>` +
      `<p class="heard">Amplitude de ta mélodie : ${p.rangeSt.toFixed(1)} demi-tons${ref ? ` (voix modèle : ${ref.prosody.rangeSt.toFixed(1)})` : ""}.</p>` +
      `<ul class="notes">${[...(cmp?.notes || []).map((n) => `<li><span>${esc(n.text)}</span></li>`), ...melodyNotes].join("")}</ul>` : `<p class="hint">Pas assez de voix pour mesurer la mélodie.</p>`));
  return { html, total: g ? g.total : null };
}
$("deep").addEventListener("click", (e) => {
  const say = e.target.closest("button[data-say]");
  if (say) return speak(say.dataset.say, 0.8);
  if (e.target.id === "fixText" && lastAnalysed) return askWhatWasSaid(lastAnalysed, false);
  const ph = e.target.closest("button[data-ph]");
  if (ph && freeTake) return showPhrase(freeTake, Number(ph.dataset.ph));
  if (freeTake && ["phMe", "phModel", "phSlow"].includes(e.target.id)) {
    const p = freeTake.phrases[freeTake.current];
    if (e.target.id === "phMe") return play(URL.createObjectURL(wavBlob(p.pcm, 16000)));
    return listen(e.target.id === "phSlow" ? 0.7 : 1, p.text);
  }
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

showTarget();
