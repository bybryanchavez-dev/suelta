// Notas de voz (MediaRecorder) y efectos de sonido (Web Audio).

let ctx = null;
const buffers = {};
const SOUND_FILES = { whoosh: 'sounds/whoosh.wav', splash: 'sounds/splash.wav', crumple: 'sounds/crumple.wav', trash: 'sounds/trash.wav' };

/** Hay que llamarlo dentro de un gesto del usuario (Safari no deja sonar audio sin él). */
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    // Un silencio corto termina de desbloquear el audio en iOS.
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
    loadSounds();
  } catch {}
}

let loading = null;
function loadSounds() {
  if (loading || !ctx) return loading;
  loading = Promise.all(Object.entries(SOUND_FILES).map(async ([name, url]) => {
    try {
      const data = await (await fetch(url)).arrayBuffer();
      buffers[name] = await new Promise((res, rej) => ctx.decodeAudioData(data, res, rej));
    } catch {}
  }));
  return loading;
}

export let soundsOn = (() => { try { return localStorage.getItem('suelta.sounds') !== '0'; } catch { return true; } })();
export function setSounds(on) { soundsOn = on; try { localStorage.setItem('suelta.sounds', on ? '1' : '0'); } catch {} }

export async function play(name, after = 0, volume = 1) {
  if (!soundsOn || !ctx) return;
  await loadSounds();
  const buf = buffers[name];
  if (!buf) return;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.buffer = buf;
  src.connect(gain).connect(ctx.destination);
  src.start(ctx.currentTime + after);
}

export function haptic(pattern = 18) {
  try { navigator.vibrate?.(pattern); } catch {}
}

// ---- Grabadora ----

function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return '';
}

export class Recorder {
  constructor(onChange) {
    this.onChange = onChange;
    this.recording = false;
    this.elapsed = 0;
    this.level = 0;
  }

  get supported() { return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder); }

  async start() {
    if (!this.supported) throw new Error('unsupported');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = pickMime();
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => { if (e.data?.size) this.chunks.push(e.data); };
    this.rec.start(250);
    this.recording = true;
    this.t0 = performance.now();
    // Nivel del micrófono para animar el botón
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(this.stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      src.connect(this.analyser);
    } catch {}
    const tick = () => {
      if (!this.recording) return;
      this.elapsed = (performance.now() - this.t0) / 1000;
      if (this.analyser) {
        const a = new Uint8Array(this.analyser.fftSize);
        this.analyser.getByteTimeDomainData(a);
        let sum = 0;
        for (const v of a) { const x = (v - 128) / 128; sum += x * x; }
        this.level = Math.min(1, Math.sqrt(sum / a.length) * 4);
      }
      this.onChange?.();
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /** Termina y devuelve { blob, duration }. */
  stop() {
    return new Promise((res) => {
      if (!this.rec) return res(null);
      this.recording = false;
      cancelAnimationFrame(this.raf);
      const duration = (performance.now() - this.t0) / 1000;
      this.rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' });
        this.stream.getTracks().forEach((t) => t.stop());
        this.rec = null; this.chunks = [];
        this.level = 0;
        this.onChange?.();
        res({ blob, duration });
      };
      this.rec.stop();
    });
  }

  cancel() {
    if (!this.rec) return;
    this.recording = false;
    cancelAnimationFrame(this.raf);
    this.rec.onstop = null;
    try { this.rec.stop(); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    this.rec = null; this.chunks = [];
  }
}

// ---- Reproductor ----

export class Player {
  constructor(onChange) { this.onChange = onChange; this.playing = false; this.elapsed = 0; }

  async toggle(getBlob) {
    if (this.playing) return this.stop();
    const blob = await getBlob();
    if (!blob) return;
    this.url = URL.createObjectURL(blob);
    const el = new Audio(this.url);
    this.el = el;
    el.onended = () => { if (this.el === el) this.stop(); };
    el.ontimeupdate = () => { if (this.el !== el) return; this.elapsed = el.currentTime; this.onChange?.(); };
    await el.play();
    this.playing = true;
    this.onChange?.();
  }

  stop() {
    const el = this.el;
    this.el = null;
    if (el) { el.ontimeupdate = null; el.onended = null; el.pause(); el.removeAttribute('src'); }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.playing = false; this.elapsed = 0;
    this.onChange?.();
  }
}
