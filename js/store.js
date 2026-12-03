// Almacén local: todo vive en IndexedDB, dentro de este navegador. Nada sale del dispositivo.
// Cada carta se cifra con su propia clave AES-GCM. Al soltarla se sobrescriben sus datos
// y se destruye la clave, así lo que pudiera quedar en disco no se puede leer.

const DB_NAME = 'suelta';
const DB_VERSION = 1;
let db;

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['letters', 'audio', 'keys', 'seabed']) {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function tx(stores, mode = 'readonly') {
  const t = db.transaction(stores, mode);
  const done = new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return { t, done, s: (n) => t.objectStore(n) };
}

// ---- Cifrado ----
const enc = new TextEncoder();
const dec = new TextDecoder();

async function newKey(id) {
  let key;
  try {
    key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const { s, done } = tx(['keys'], 'readwrite');
    s('keys').put({ id, key });
    await done;
  } catch {
    // Algunos navegadores no guardan CryptoKey en IndexedDB: se guarda la clave en bruto.
    key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const raw = await crypto.subtle.exportKey('raw', key);
    const { s, done } = tx(['keys'], 'readwrite');
    s('keys').put({ id, raw });
    await done;
  }
  return key;
}

const keyCache = new Map();
async function getKey(id, create = false) {
  if (keyCache.has(id)) return keyCache.get(id);
  const { s } = tx(['keys']);
  const rec = await req(s('keys').get(id));
  let key = null;
  if (rec?.key) key = rec.key;
  else if (rec?.raw) key = await crypto.subtle.importKey('raw', rec.raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  else if (create) key = await newKey(id);
  if (key) keyCache.set(id, key);
  return key;
}

async function seal(id, bytes) {
  const key = await getKey(id, true);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv, data };
}

async function open_(id, rec) {
  const key = await getKey(id);
  if (!key || !rec) return null;
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, rec.data);
}

// ---- Estado en memoria ----
export const state = { drafts: [], seabed: [] };

export async function init() {
  db = await open();
  try { await navigator.storage?.persist?.(); } catch {}
  const { s } = tx(['letters', 'seabed']);
  const [letters, seabed] = await Promise.all([req(s('letters').getAll()), req(s('seabed').getAll())]);
  const drafts = [];
  for (const rec of letters) {
    try {
      const plain = await open_(rec.id, rec);
      if (plain) drafts.push(JSON.parse(dec.decode(plain)));
    } catch {}
  }
  state.drafts = drafts.sort((a, b) => b.updated - a.updated);
  state.seabed = seabed.sort((a, b) => a.date - b.date);
}

export function isEmpty(l) {
  return !(l.text || '').trim() && !l.hasAudio;
}

export async function saveDraft(letter) {
  const exists = state.drafts.some((d) => d.id === letter.id);
  if (isEmpty(letter)) {
    if (exists) await discard(letter.id, false);
    return;
  }
  const l = { ...letter, updated: Date.now() };
  const sealed = await seal(l.id, enc.encode(JSON.stringify(l)));
  const { s, done } = tx(['letters'], 'readwrite');
  s('letters').put({ id: l.id, ...sealed });
  await done;
  state.drafts = [l, ...state.drafts.filter((d) => d.id !== l.id)].sort((a, b) => b.updated - a.updated);
}

export async function saveAudio(id, blob) {
  const buf = await blob.arrayBuffer();
  const sealed = await seal(id, buf);
  const { s, done } = tx(['audio'], 'readwrite');
  s('audio').put({ id, mime: blob.type, ...sealed });
  await done;
}

export async function getAudio(id) {
  const { s } = tx(['audio']);
  const rec = await req(s('audio').get(id));
  if (!rec) return null;
  const plain = await open_(id, rec);
  return plain ? new Blob([plain], { type: rec.mime || 'audio/webm' }) : null;
}

/** Sobrescribe un registro con bytes aleatorios y luego lo borra. */
async function shredRecord(store, id) {
  const { s } = tx([store]);
  const rec = await req(s(store).get(id));
  if (!rec) return;
  const size = rec.data?.byteLength || rec.raw?.byteLength || 32;
  const junk = { id, iv: crypto.getRandomValues(new Uint8Array(12)), data: randomBytes(size) };
  const w = tx([store], 'readwrite');
  w.s(store).put(junk);
  await w.done;
  const d = tx([store], 'readwrite');
  d.s(store).delete(id);
  await d.done;
}

function randomBytes(n) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out.buffer;
}

export async function deleteAudio(id) {
  await shredRecord('audio', id);
}

export async function discard(id, withAudio = true) {
  if (withAudio) await shredRecord('audio', id);
  await shredRecord('letters', id);
  await shredRecord('keys', id);
  keyCache.delete(id);
  state.drafts = state.drafts.filter((d) => d.id !== id);
}

/** Borra la carta. Si va al mar, deja solo su forma en el fondo: ni una palabra. */
export async function release(letter, destination) {
  await discard(letter.id, true);
  if (destination !== 'sea') return null;
  const hue = (letter.feelings || []).map(feelingHue).find((h) => h != null) ?? null;
  const sunk = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2),
    date: Date.now(),
    x: 0.08 + Math.random() * 0.84,
    rotation: -28 + Math.random() * 56,
    scale: 0.5 + Math.random() * 0.2,
    hue,
  };
  const { s, done } = tx(['seabed'], 'readwrite');
  s('seabed').put(sunk);
  await done;
  state.seabed.push(sunk);
  return sunk;
}

let feelingHue = () => null;
export function setHueLookup(fn) { feelingHue = fn; }
