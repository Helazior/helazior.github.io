// AudioWorklet: hands the microphone samples to the page in blocks of 0.1 s while recording, so that free
// speech can be cut into phrases and analysed before the recording ends. Runs on the audio thread, so no
// sample is lost while the page is busy. The message "flush" sends what is left.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate / 10);
    this.buf = new Float32Array(this.size);
    this.n = 0;
    this.port.onmessage = (e) => { if (e.data === "flush") { this.port.postMessage(this.buf.slice(0, this.n)); this.n = 0; } };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.size) { this.port.postMessage(this.buf); this.buf = new Float32Array(this.size); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
