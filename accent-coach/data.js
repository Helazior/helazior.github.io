// Local storage of every utterance (audio + what was expected + what was heard), and zip export.

const DB_NAME = "accent-coach", STORE = "utterances";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}
export const saveUtterance = (u) => tx("readwrite", (s) => s.add(u));
export async function updateUtterance(id, patch) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite"), store = t.objectStore(STORE);
    const get = store.get(id);
    get.onsuccess = () => { if (get.result) store.put({ ...get.result, ...patch }); };
    t.oncomplete = resolve; t.onerror = () => reject(t.error);
  });
}
export const allUtterances = () => tx("readonly", (s) => s.getAll());
export const countUtterances = () => tx("readonly", (s) => s.count());
export const clearUtterances = () => tx("readwrite", (s) => s.clear());

// ---- Minimal zip writer (stored, no compression: audio is already compressed) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function makeZip(files) {
  // files: [{ name, bytes: Uint8Array }]
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true); local.setUint32(18, size, true); local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, f.bytes);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, size, true); cen.setUint32(24, size, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + size;
  }
  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

const EXT = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav" };
export async function exportZip() {
  const items = await allUtterances();
  const files = [], index = [];
  for (const u of items) {
    let file = null;
    if (u.audio) {
      const type = (u.audio.type || "audio/webm").split(";")[0];
      file = `audio/${String(u.id).padStart(4, "0")}.${EXT[type] || "bin"}`;
      files.push({ name: file, bytes: new Uint8Array(await u.audio.arrayBuffer()) });
    }
    const { audio, ...meta } = u;
    index.push({ ...meta, file });
  }
  const manifest = { app: "accent-coach", exported: new Date().toISOString(), userAgent: navigator.userAgent, utterances: index };
  files.unshift({ name: "session.json", bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
  return makeZip(files);
}
