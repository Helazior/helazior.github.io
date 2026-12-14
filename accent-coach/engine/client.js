// The engine's heavy functions as the page sees them. They run in two background workers (engine/worker.js):
// "asr" for speech recognition, "lab" for the phoneme model and the model voice, so that the page stays
// responsive and the two kinds of work run side by side. Where a worker cannot start (or cannot load its
// models), its work runs on the page instead, one call at a time.
import { CALLS } from "./calls.js";

// Measured speed on this device, for the time left: milliseconds per call, or per second of audio for "analyse".
const times = {};
function timed(fn, args, ms) {
  const x = fn === "analyse" ? ms / Math.max(0.5, args[0].length / 16000) : ms;
  (times[fn] ||= []).push(x);
  if (times[fn].length > 8) times[fn].shift();
}

let chain = Promise.resolve();
function onPage(fn, args, onStatus) {
  const run = chain.then(async () => {
    const t0 = performance.now(), value = await CALLS[fn](onStatus || (() => {}), ...args);
    timed(fn, args, performance.now() - t0);
    return value;
  });
  chain = run.catch(() => {});
  return run;
}

class Broken extends Error {}
function spawn() {
  let w;
  try { w = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }); } catch { return null; }
  let next = 0, alive = false;
  const pending = new Map();
  w.onmessage = (e) => {
    const { id, ready, status, value, error, ms } = e.data;
    alive = true;
    if (ready) return;
    const p = pending.get(id);
    if (!p) return;
    if (status !== undefined) return p.onStatus?.(status);
    pending.delete(id);
    if (error !== undefined) return p.reject(new Error(error));
    timed(p.fn, p.args, ms);
    p.resolve(value);
  };
  w.onerror = (e) => {   // the worker script itself could not run here
    if (alive) return;
    e.preventDefault?.();
    for (const p of pending.values()) p.reject(new Broken(e.message || "worker"));
    pending.clear(); w.terminate();
  };
  return (fn, args, onStatus) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject, onStatus, fn, args }); w.postMessage({ id, fn, args }); });
}

const roles = { asr: { worker: undefined, page: false }, lab: { worker: undefined, page: false } };
function call(name, fn, args = [], onStatus) {
  const role = roles[name];
  if (role.worker === undefined) role.worker = typeof Worker === "function" ? spawn() : null;
  if (role.page || !role.worker) return onPage(fn, args, onStatus);
  return role.worker(fn, args, onStatus).catch((err) => {
    // a worker that cannot start or cannot load its model: do that work on the page from now on
    if (err instanceof Broken || fn.startsWith("load")) { role.page = true; return onPage(fn, args, onStatus); }
    throw err;
  });
}

export const engine = {
  loadDetector: (onStatus) => call("lab", "loadDetector", [], onStatus),
  analyse: (pcm, text) => call("lab", "analyse", [pcm, text]),
  loadTts: (onStatus) => call("lab", "loadTts", [], onStatus),
  synthesize: (text, opts = {}) => call("lab", "synthesize", [text, opts]),
  loadAsr: (onStatus) => call("asr", "loadAsr", [], onStatus),
  transcribe: (pcm) => call("asr", "transcribe", [pcm]),
  // average measured time: ms per call ("transcribe"), ms per second of audio ("analyse"); null before any
  speed: (fn) => (times[fn]?.length ? times[fn].reduce((a, b) => a + b, 0) / times[fn].length : null),
};
