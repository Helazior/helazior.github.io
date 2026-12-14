// Speech recognition on the device (Whisper tiny, English only): "what would a listener understand?"
// Used to analyse any sentence without typing it, and as an intelligibility check on read sentences.
const TF_URL = new URL("../vendor/tf/transformers.min.js", import.meta.url).href;
let ready = null;

export function loadAsr(onStatus = () => {}) {
  return (ready ||= (async () => {
    onStatus("Chargement de la reconnaissance vocale…");
    const tf = await import(TF_URL);
    tf.env.allowRemoteModels = false;
    tf.env.allowLocalModels = true;
    tf.env.localModelPath = new URL("../model/", import.meta.url).pathname;   // a path, not a full URL: the library ignores local models given as http(s) URLs
    tf.env.backends.onnx.wasm.wasmPaths = new URL("../vendor/tf/", import.meta.url).href;
    tf.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    const seen = {};
    const id = "whisper-tiny.en";
    const progress_callback = (p) => { if (p.status === "progress" && p.total) { seen[p.file] = p.loaded; onStatus(`Téléchargement de la reconnaissance vocale… ${Math.round(Object.values(seen).reduce((a, b) => a + b, 0) / 1e6)} Mo`); } };
    // Loaded piece by piece: the one-call pipeline skips the tokenizer and processor for a self-hosted model.
    const [processor, tokenizer, model] = await Promise.all([
      tf.AutoProcessor.from_pretrained(id),
      tf.AutoTokenizer.from_pretrained(id),
      tf.WhisperForConditionalGeneration.from_pretrained(id, { dtype: "q8", device: "wasm", progress_callback }),
    ]);
    const pipe = { processor, tokenizer, model };
    onStatus("");
    return pipe;
  })().catch((e) => { ready = null; throw e; }));
}

// pcm: mono 16 kHz Float32Array. Returns the understood text ("" when nothing usable).
export async function transcribe(pcm) {
  const { processor, tokenizer, model } = await loadAsr();
  const inputs = await processor(pcm);
  const ids = await model.generate({ ...inputs, max_new_tokens: 100, no_repeat_ngram_size: 3 });
  const out = { text: tokenizer.batch_decode(ids, { skip_special_tokens: true })[0] };
  return (out.text || "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}
