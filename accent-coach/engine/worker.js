// Background worker: runs the models off the page, so that the page stays responsive (and keeps recording)
// while they work. The app starts two of them, one for speech recognition and one for the phoneme model and
// the model voice, so that both run at the same time on two processor cores.
// Requests are answered one at a time, in the order they arrive: one model run at a time per worker.
import { CALLS } from "./calls.js";

let queue = Promise.resolve();
self.onmessage = (e) => {
  const { id, fn, args = [] } = e.data;
  const status = (text) => self.postMessage({ id, status: text });
  queue = queue.then(async () => {
    try {
      const t0 = performance.now();
      const value = await CALLS[fn](status, ...args);
      self.postMessage({ id, value, ms: performance.now() - t0 }, value?.samples?.buffer ? [value.samples.buffer] : []);
    } catch (err) {
      self.postMessage({ id, error: String(err?.message || err) });
    }
  });
};
self.postMessage({ ready: true });
