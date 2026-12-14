import { compareSentences } from "./diff.js";
import { SENTENCES } from "./sentences.js";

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
function renderWords() {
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
function showTarget() {
  $("focus").textContent = target.focus ? "On travaille : " + target.focus : "";
  $("target").textContent = target.text;
  $("trainResult").innerHTML = "";
}
$("listen").addEventListener("click", () => speak(target.text));
$("slow").addEventListener("click", () => speak(target.text, 0.65));
$("next").addEventListener("click", () => {
  sentenceIndex = (sentenceIndex + 1) % SENTENCES.length;
  store.set("sentenceIndex", sentenceIndex);
  target = SENTENCES[sentenceIndex];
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

// ---------- Microphone (browser speech recognition) ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, listening = false;
if (!SR) {
  $("unsupported").hidden = false;
  $("mic").disabled = true;
  $("micHint").textContent = "Micro indisponible dans ce navigateur";
} else {
  recognition = new SR();
  recognition.lang = "en-GB";
  recognition.interimResults = true;
  recognition.continuous = false;
  let finalText = "", confidence = 1;
  recognition.onstart = () => { listening = true; finalText = ""; $("mic").classList.add("on"); $("micHint").textContent = "Je t'écoute… touche pour arrêter"; };
  recognition.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { finalText += r[0].transcript + " "; confidence = r[0].confidence || 1; } else interim += r[0].transcript;
    }
    $("interim").textContent = (finalText + interim).trim();
  };
  recognition.onerror = (e) => {
    $("micHint").textContent =
      e.error === "not-allowed" ? "Autorise le micro pour ce site dans le navigateur" :
      e.error === "no-speech" ? "Je n'ai rien entendu, réessaie" : "Erreur micro : " + e.error;
  };
  recognition.onend = () => {
    listening = false;
    $("mic").classList.remove("on");
    const text = finalText.trim();
    $("interim").textContent = "";
    if (!text) return;
    $("micHint").textContent = "Touche pour parler";
    if (currentTab === "chat") sendChat(text, confidence); else gradeTraining(text);
  };
  $("mic").addEventListener("click", () => {
    if (listening) return recognition.stop();
    speechSynthesis?.cancel();
    try { recognition.start(); } catch { /* already starting */ }
  });
}

showTarget();
