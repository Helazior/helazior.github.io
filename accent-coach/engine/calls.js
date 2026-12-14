// The heavy functions of the engine, by name: run inside a background worker (engine/worker.js), or on the page
// itself when workers are not available (engine/client.js). Each module is loaded on first use.
// Every function receives status(text) first, for human-readable progress while models download.
const neural = () => import("./neural.js"), asr = () => import("./asr.js"), tts = () => import("./tts.js");

export const CALLS = {
  loadDetector: async (status) => { await (await neural()).loadDetector(status); },
  analyse: async (status, pcm, text) => (await neural()).analyse(pcm, text),
  loadAsr: async (status) => { await (await asr()).loadAsr(status); },
  transcribe: async (status, pcm) => (await asr()).transcribe(pcm),
  loadTts: async (status) => { await (await tts()).loadTts(status); },
  synthesize: async (status, text, opts) => (await tts()).synthesize(text, opts),
};
