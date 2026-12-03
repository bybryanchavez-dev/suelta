// Las tres ceremonias de soltar (avión, mar, papelera) y el fondo del mar, dibujados en <canvas>.
// Es una traducción directa del código de la app de Mac.

import { hsb } from './data.js';

// ---- Matemática ----
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 4);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const mix = (a, b, t) => a + (b - a) * t;
const mixP = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}
function cubicAngle(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  return Math.atan2(dy, dx);
}

/** Pseudoaleatorio determinista: la misma escena en cada fotograma. */
function rand(seed) {
  let s = (seed * 2654435761) >>> 0;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a, b) => a + (b - a) * next() };
}

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const rgba = (c, a = 1) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;
const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

let filterOK = null;
function canFilter(ctx) {
  if (filterOK === null) {
    try { ctx.filter = 'blur(2px)'; filterOK = ctx.filter === 'blur(2px)'; ctx.filter = 'none'; } catch { filterOK = false; }
  }
  return filterOK;
}

// ---- Avión de papel ----
const WING_TOP = [255, 255, 255], WING_LOW = hex(0xDDE4EC), KEEL = hex(0xB4C0CD), WATER = hex(0x6FA6B5);

function hueRGB(h) {
  const m = hsb(h, 0.35, 0.95).match(/[\d.]+/g).map(Number);
  return [m[0], m[1], m[2]];
}

export function drawPlane(ctx, p, angle, L, { alpha = 1, underwater = 0, hue = null, shadow = true } = {}) {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  const P = (x, y) => [x * L, y * L];
  const N = P(0.5, 0), A = P(-0.5, -0.30), B = P(-0.40, 0.20), C = P(-0.26, 0.03), K = P(-0.16, 0.14);
  const tri = (a, b, c) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.closePath(); };

  if (shadow && underwater < 1) {
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${0.16 * (1 - underwater)})`;
    ctx.shadowBlur = 14; ctx.shadowOffsetY = 7;
    ctx.beginPath(); ctx.moveTo(...N); ctx.lineTo(...A); ctx.lineTo(...C); ctx.lineTo(...B); ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fill();
    ctx.restore();
  }

  const tint = hue == null ? WATER : hueRGB(hue);
  const u = underwater * 0.55;
  const top = mixC(WING_TOP, tint, u * (hue == null ? 1 : 0.7));
  const low = mixC(WING_LOW, tint, u);
  const kc = mixC(KEEL, tint, u);

  tri(N, K, C); ctx.fillStyle = rgba(kc); ctx.fill();
  tri(N, C, B); ctx.fillStyle = rgba(low); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.lineWidth = 0.7; ctx.stroke();
  tri(N, A, C);
  const g = ctx.createLinearGradient(N[0], N[1], A[0], A[1]);
  g.addColorStop(0, rgba(top)); g.addColorStop(1, rgba(mixC(top, low, 0.35)));
  ctx.fillStyle = g; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(...N); ctx.lineTo(...C);
  ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.restore();
}

// ---- El mar ----
export class Sea {
  constructor(W, H, t, dark) {
    Object.assign(this, { W, H, t, dark });
    this.surfaceY = H * 0.66;
    this.sandBase = H * 1.84;
    this.bottom = H * 2.4;
    this.seabedCamera = H * 1.06;
    this.k = Math.min(1, Math.max(0.55, W / 900)); // escala para pantallas pequeñas
  }
  sandY(x) { return this.sandBase + 10 * Math.sin(x * 0.006 + 1.3) + 6 * Math.sin(x * 0.017 + 0.4); }
  waveY(x, phase = 0, amp = 1) {
    const a = Math.sin(x * 0.013 + this.t * 1.3 + phase) * 5;
    const b = Math.sin(x * 0.031 - this.t * 0.8 + phase * 1.7) * 3;
    return this.surfaceY + (a + b) * amp;
  }

  sky(ctx) {
    const { W, H, dark } = this;
    const top = dark ? hex(0x0B1526) : hex(0xC9DDEE);
    const mid = dark ? hex(0x1B2740) : hex(0xE6E6E4);
    const hor = dark ? hex(0x33405C) : hex(0xF6E2CE);
    const g = ctx.createLinearGradient(0, -H, 0, this.surfaceY);
    g.addColorStop(0, rgba(top)); g.addColorStop(0.35, rgba(top)); g.addColorStop(0.75, rgba(mid)); g.addColorStop(1, rgba(hor));
    ctx.fillStyle = g;
    ctx.fillRect(0, -H, W, this.surfaceY + H + 20);
    // Resplandor del sol (o la luna) en el horizonte
    const cx = W * 0.68, cy = this.surfaceY - 30, r = 170;
    const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const sc = dark ? 'rgba(255,255,255,' : 'rgba(255,219,178,';
    sg.addColorStop(0, sc + (dark ? 0.10 : 0.75) + ')');
    sg.addColorStop(0.45, sc + (dark ? 0.05 : 0.35) + ')');
    sg.addColorStop(1, sc + '0)');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  water(ctx) {
    const { W, dark } = this;
    const shallow = dark ? hex(0x1C5568) : hex(0x3F93AA);
    const middle = dark ? hex(0x0B2E3E) : hex(0x16566F);
    const deep = dark ? hex(0x041520) : hex(0x072B3B);
    // Ola de fondo
    ctx.beginPath(); ctx.moveTo(0, this.bottom);
    for (let x = 0; x <= W + 6; x += 6) ctx.lineTo(x, this.waveY(x, 2.1, 0.8) - 5);
    ctx.lineTo(W, this.bottom); ctx.closePath();
    ctx.fillStyle = rgba(mixC(shallow, [255, 255, 255], 0.18)); ctx.fill();
    // Agua
    ctx.beginPath(); ctx.moveTo(0, this.bottom);
    const crest = [];
    for (let x = 0; x <= W + 6; x += 6) { const y = this.waveY(x); ctx.lineTo(x, y); crest.push([x, y]); }
    ctx.lineTo(W, this.bottom); ctx.closePath();
    const g = ctx.createLinearGradient(0, this.surfaceY, 0, this.sandBase + this.H * 0.2);
    g.addColorStop(0, rgba(shallow)); g.addColorStop(0.35, rgba(middle)); g.addColorStop(1, rgba(deep));
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); crest.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = `rgba(255,255,255,${dark ? 0.18 : 0.45})`; ctx.lineWidth = 1.5; ctx.stroke();
  }

  rays(ctx) {
    const { W, H, t, dark } = this;
    for (let i = 0; i < 5; i++) {
      const x0 = W * (0.12 + i * 0.2) + Math.sin(t * 0.35 + i * 1.9) * 30;
      const w0 = 26 + (i % 2) * 22;
      ctx.beginPath();
      ctx.moveTo(x0, this.surfaceY + 4);
      ctx.lineTo(x0 + w0, this.surfaceY + 4);
      ctx.lineTo(x0 + w0 * 3.2 + 120, this.surfaceY + H * 0.95);
      ctx.lineTo(x0 + 120, this.surfaceY + H * 0.95);
      ctx.closePath();
      const a = (dark ? 0.035 : 0.06) * (0.7 + 0.3 * Math.sin(t * 0.8 + i));
      const g = ctx.createLinearGradient(x0, this.surfaceY, x0, this.surfaceY + H * 0.95);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fill();
    }
  }

  kelp(ctx) {
    const { W, H, t, dark } = this;
    const spots = [[0.04, 1.0, 0], [0.09, 0.7, 1.2], [0.86, 0.85, 2.3], [0.93, 1.15, 0.6], [0.97, 0.6, 1.9]];
    ctx.lineCap = 'round';
    ctx.lineWidth = 7 * this.k + 1;
    ctx.strokeStyle = dark ? 'rgba(26,64,56,0.75)' : 'rgba(46,102,84,0.75)';
    for (const [fx, hs, ph] of spots) {
      const x = W * fx, by = this.sandY(x) + 8, height = H * 0.42 * hs, sway = Math.sin(t * 0.7 + ph) * 18;
      ctx.beginPath(); ctx.moveTo(x, by);
      ctx.bezierCurveTo(x - 20, by - height * 0.35, x + 22 + sway * 0.5, by - height * 0.7, x + sway, by - height);
      ctx.stroke();
    }
  }

  sand(ctx) {
    const { W, H, dark } = this;
    ctx.beginPath(); ctx.moveTo(0, this.bottom);
    for (let x = 0; x <= W + 6; x += 6) ctx.lineTo(x, this.sandY(x));
    ctx.lineTo(W, this.bottom); ctx.closePath();
    const g = ctx.createLinearGradient(0, this.sandBase - 16, 0, this.sandBase + H * 0.35);
    g.addColorStop(0, rgba(dark ? hex(0x3A4640) : hex(0x9C9F86)));
    g.addColorStop(1, rgba(dark ? hex(0x1B2320) : hex(0x5D6150)));
    ctx.fillStyle = g; ctx.fill();
    const r = rand(7);
    ctx.fillStyle = `rgba(0,0,0,${dark ? 0.18 : 0.10})`;
    for (let i = 0; i < 26; i++) {
      const x = r.next() * W, y = this.sandY(x) + r.range(8, 60), s = r.range(3, 9);
      ctx.beginPath(); ctx.ellipse(x + s * 0.8, y + s / 2, s * 0.8, s / 2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  restPoint(s) { const x = s.x * this.W; return { x, y: this.sandY(x) - 4 }; }
  planeLen() { return 130 * this.k; }

  tokens(ctx, list, sway) {
    list.forEach((s, i) => {
      const wob = sway ? Math.sin(this.t * 0.6 + i * 1.3) * 1.6 : 0;
      drawPlane(ctx, this.restPoint(s), ((s.rotation + wob) * Math.PI) / 180, this.planeLen() * s.scale,
        { alpha: 0.92, underwater: 1, hue: s.hue, shadow: false });
    });
  }

  fog(ctx) {
    const f = this.dark ? hex(0x03111A) : hex(0x0A3446);
    const g = ctx.createLinearGradient(0, this.surfaceY, 0, this.bottom);
    g.addColorStop(0, rgba(f, 0)); g.addColorStop(0.5, rgba(f, 0.28)); g.addColorStop(1, rgba(f, 0.18));
    ctx.fillStyle = g;
    ctx.fillRect(0, this.surfaceY, this.W, this.bottom - this.surfaceY);
  }

  snow(ctx, top, height) {
    const r = rand(42);
    for (let i = 0; i < 46; i++) {
      const speed = r.range(6, 16), x0 = r.next() * this.W, y0 = r.next() * height, size = r.range(1, 2.6);
      const y = (y0 + this.t * speed) % height, x = x0 + Math.sin(this.t * 0.4 + y0) * 10;
      ctx.fillStyle = `rgba(255,255,255,${r.range(0.12, 0.32)})`;
      ctx.beginPath(); ctx.arc(x, top + y, size / 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ---- La hoja de papel (siempre clara, como una hoja de verdad) ----
export function renderPaper(letter, recipient, { T, feelingById, formatDuration }) {
  const W = 520, pad = 32, S = 2;
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const serif = 'ui-serif, "New York", Georgia, "Times New Roman", serif';
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  // Medir líneas
  x.font = `15px ${serif}`;
  const text = (letter.text || '').trim().slice(0, 900);
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? line + ' ' + word : word;
      if (x.measureText(test).width > W - pad * 2 && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
    if (lines.length > 14) break;
  }
  const shown = lines.slice(0, 14);
  if (lines.length > 14) shown[13] = shown[13].replace(/\s*\S*$/, '') + '…';
  const lh = 22;
  let H = pad + 18 + 14 + 1 + 14;
  if (text) H += shown.length * lh;
  if (letter.hasAudio) H += 24;
  H += pad - 6;
  c.width = W * S; c.height = H * S;
  x.scale(S, S);
  // Hoja
  x.fillStyle = 'rgb(255,254,250)';
  x.beginPath(); x.roundRect ? x.roundRect(0, 0, W, H, 18) : x.rect(0, 0, W, H); x.fill();
  // Encabezado
  let y = pad + 13;
  x.fillStyle = 'rgb(97,97,97)';
  x.font = `500 13px ${sans}`;
  x.textBaseline = 'alphabetic';
  x.fillText(T('Para: %@', recipient), pad, y);
  const dots = (letter.feelings || []).slice(0, 5).map(feelingById).filter(Boolean);
  dots.reverse().forEach((f, i) => {
    x.fillStyle = f.color(); x.beginPath(); x.arc(W - pad - 3.5 - i * 11, y - 4.5, 3.5, 0, Math.PI * 2); x.fill();
  });
  y += 14;
  x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(pad, y, W - pad * 2, 1);
  y += 15;
  if (text) {
    x.fillStyle = 'rgb(41,41,41)';
    x.font = `15px ${serif}`;
    for (const l of shown) { y += lh - 6; x.fillText(l, pad, y); y += 6; }
  }
  if (letter.hasAudio) {
    y += 20;
    x.fillStyle = 'rgb(115,115,115)';
    x.font = `500 13px ${sans}`;
    x.fillText('〰︎ ' + T('Nota de voz') + ' · ' + formatDuration(letter.audioDuration), pad, y);
  }
  return { canvas: c, w: W, h: H };
}

// ---- Ceremonia ----
export const DURATION = { plane: 3.3, sea: 5.9, trash: 2.9, reduced: 1.3 };

export function runCeremony(canvas, opts) {
  const { destination, paper, seabed, newSunken, reduced, tint } = opts;
  const ctx = canvas.getContext('2d');
  const start = performance.now();
  let raf = 0, stopped = false;
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;

  function frame() {
    if (stopped) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t = (performance.now() - start) / 1000;
    const scene = { ctx, W, H, t, dark, paper, seabed, newSunken, tint };
    if (reduced) drawReduced(scene);
    else if (destination === 'plane') drawPlaneScene(scene);
    else if (destination === 'sea') drawSeaScene(scene);
    else drawTrashScene(scene);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); } };
}

function paperScale(W, H, paper) {
  const frac = W < 700 ? 0.84 : 0.46;
  return Math.min(Math.min(W * frac, 520) / paper.w, (H * 0.55) / paper.h);
}

function drawPaper(ctx, paper, center, scale, { squashX = 1, squashY = 1, rotation = 0, alpha = 1, blur = 0 }) {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (blur > 0.3 && canFilter(ctx)) ctx.filter = `blur(${blur.toFixed(1)}px)`;
  ctx.translate(center.x, center.y);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scale * squashX, scale * squashY);
  ctx.shadowColor = 'rgba(0,0,0,0.14)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 14;
  ctx.drawImage(paper.canvas, -paper.w / 2, -paper.h / 2, paper.w, paper.h);
  ctx.restore();
}

function foldIntoPlane(s, center) {
  const { ctx, W, H, t, paper } = s;
  const s0 = paperScale(W, H, paper);
  const shrink = easeInOut(seg(t, 0.05, 0.75));
  const fold = easeInOut(seg(t, 0.5, 0.95));
  drawPaper(ctx, paper, center, mix(s0, s0 * 0.3, shrink), {
    squashY: mix(1, 0.2, fold), squashX: mix(1, 0.75, fold), rotation: -6 * shrink, alpha: 1 - fold, blur: fold * 9,
  });
  const appear = easeOut(seg(t, 0.6, 1.0));
  return { appear, planeScale: 0.72 + 0.28 * appear };
}

// ---- Escena: avión ----
function drawPlaneScene(s) {
  const { ctx, W, H, t, dark } = s;
  const k = Math.min(1, Math.max(0.6, W / 900));
  const bgIn = easeOut(seg(t, 0, 0.45));
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, rgba(dark ? hex(0x0E1A2C) : hex(0xD6E6F5), 0.96 * bgIn));
  g.addColorStop(1, rgba(dark ? hex(0x1A2233) : hex(0xF5EFE7), 0.96 * bgIn));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Nubes
  for (const [fx, fy, w, speed] of [[0.18, 0.22, 260, 9], [0.72, 0.16, 320, 14], [0.55, 0.72, 280, 11], [0.9, 0.55, 220, 7]]) {
    const cw = w * k, x = W * fx - t * speed, y = H * fy;
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, 0.36);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, cw / 2);
    const a = (dark ? 0.06 : 0.6) * bgIn;
    cg.addColorStop(0, `rgba(255,255,255,${a})`); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, cw / 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const center = { x: W / 2, y: H * 0.48 };
  const { appear, planeScale } = foldIntoPlane(s, center);
  if (appear <= 0) return;

  const u = seg(t, 1.0, 3.1);
  const e = Math.pow(u, 1.65);
  const p0 = center;
  const p1 = { x: center.x + 120 * k, y: center.y + 70 * k };
  const p2 = { x: W * 0.74, y: H * 0.40 };
  const p3 = { x: W + 180, y: -160 };
  const pos = u > 0 ? cubic(p0, p1, p2, p3, e) : { x: center.x, y: center.y + Math.sin(t * 6) * 2 };
  const pathAngle = cubicAngle(p0, p1, p2, p3, Math.max(e, 0.001));
  const angle = pathAngle * easeOut(seg(u, 0, 0.18)) + Math.sin(t * 9) * 0.04 * (1 - u);

  if (e > 0.01) {
    const st = Math.max(0, e - 0.32), fade = 1 - seg(u, 0.75, 1);
    const tail = cubic(p0, p1, p2, p3, st);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const q = cubic(p0, p1, p2, p3, st + ((e - st) * i) / 40);
      i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
    }
    const tg = ctx.createLinearGradient(tail.x, tail.y, pos.x, pos.y);
    tg.addColorStop(0, 'rgba(64,143,242,0)'); tg.addColorStop(1, `rgba(64,143,242,${0.45 * fade})`);
    ctx.strokeStyle = tg; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.setLineDash([7, 8]); ctx.stroke(); ctx.setLineDash([]);
  }
  drawPlane(ctx, pos, angle, 130 * k * planeScale * mix(1, 0.5, e), { alpha: appear });
}

// ---- Escena: mar ----
function drawSeaScene(s) {
  const { ctx, W, H, t, dark, seabed, newSunken } = s;
  const sea = new Sea(W, H, t, dark);
  const k = sea.k, ox = Math.min(1, W / 1000);
  const bgIn = easeOut(seg(t, 0, 0.5));
  const center = { x: W / 2, y: H * 0.40 };
  const glideStart = 1.0, impact = 2.05, rest = 5.35;
  const g0 = center;
  const g1 = { x: center.x + 130 * ox, y: center.y - 50 * k };
  const g2 = { x: center.x + 230 * ox, y: sea.surfaceY - 70 * k };
  const g3 = { x: center.x + 170 * ox, y: sea.surfaceY + 8 };
  const restP = newSunken ? sea.restPoint(newSunken) : { x: W / 2, y: sea.sandY(W / 2) - 4 };
  const restAngle = ((newSunken?.rotation ?? 0) * Math.PI) / 180;
  const L0 = 130 * k;
  const restLen = L0 * (newSunken?.scale ?? 0.5);
  const entryAngle = cubicAngle(g0, g1, g2, g3, 1);

  function planeState(time) {
    if (time < glideStart) return [center, 0, L0];
    if (time < impact) {
      const u = seg(time, glideStart, impact), e = Math.pow(u, 1.5);
      const a = cubicAngle(g0, g1, g2, g3, Math.max(e, 0.001)) * easeOut(seg(u, 0, 0.25));
      return [cubic(g0, g1, g2, g3, e), a, L0 * mix(1, 0.85, u)];
    }
    const v = seg(time, impact, rest);
    const ev = 0.5 * easeOut(v) + 0.5 * easeInOut(v);
    const p = mixP(g3, restP, ev);
    p.x += Math.sin(v * Math.PI * 3) * 30 * k * (1 - v);
    const a = entryAngle + (restAngle - entryAngle) * easeOut(v) + Math.sin(v * Math.PI * 4) * 0.28 * (1 - v);
    return [p, a, mix(L0 * 0.85, restLen, easeOut(v))];
  }

  const [pos, ang, len] = planeState(t);
  const follow = Math.min(sea.seabedCamera, Math.max(0, pos.y - H * 0.5));
  const cam = follow * easeInOut(seg(t, impact - 0.2, impact + 0.9));

  ctx.save();
  ctx.globalAlpha = bgIn;
  ctx.translate(0, -cam);
  sea.sky(ctx);
  ctx.globalAlpha = 1;
  const { appear, planeScale } = foldIntoPlane({ ...s, ctx }, center);
  if (t < impact && appear > 0) drawPlane(ctx, pos, ang, len * planeScale, { alpha: appear });
  ctx.globalAlpha = bgIn;
  sea.water(ctx); sea.rays(ctx); sea.kelp(ctx); sea.sand(ctx);
  sea.tokens(ctx, seabed, true);

  // Burbujas
  if (t > impact) {
    const r = rand(11);
    for (let i = 0; i < 28; i++) {
      const birth = impact + i * 0.1 + r.range(0, 0.08);
      const speed = r.range(70, 120), rad = r.range(1.6, 4.6), ph = r.range(0, 6);
      if (!(t > birth && birth < rest - 0.4)) continue;
      const age = t - birth;
      const [bp] = planeState(birth);
      const y = bp.y - age * speed;
      if (!(y > sea.surfaceY + 6 && age < 3.2)) continue;
      const x = bp.x + Math.sin(age * 3 + ph) * 7, a = 0.7 * (1 - age / 3.2);
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${a * 0.18})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }

  if (t >= impact) {
    const depth = (pos.y - sea.surfaceY) / (sea.sandBase - sea.surfaceY);
    drawPlane(ctx, pos, ang, len, { underwater: clamp01(0.3 + depth), hue: newSunken?.hue ?? null, shadow: false });
  }

  // Nube de arena al posarse
  if (t > rest) {
    const kk = seg(t, rest, rest + 1.0), r = rand(5);
    for (let i = 0; i < 14; i++) {
      const dir = r.range(-1, 1), lift = r.range(0.2, 1);
      const x = restP.x + dir * 60 * easeOut(kk), y = restP.y + 4 - lift * 22 * easeOut(kk);
      const sz = r.range(3, 7) * (1 + kk);
      ctx.fillStyle = `rgba(191,191,158,${0.35 * (1 - kk)})`;
      ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill();
    }
  }

  sea.fog(ctx);
  sea.snow(ctx, sea.surfaceY + 10, sea.bottom - sea.surfaceY);

  // Salpicadura
  if (t > impact && t < impact + 1.8) {
    const kk = t - impact;
    for (let i = 0; i < 3; i++) {
      const p = seg(kk, i * 0.18, i * 0.18 + 1.5);
      if (!(p > 0 && p < 1)) continue;
      const rx = mix(10, 170 * k, easeOut(p));
      ctx.beginPath(); ctx.ellipse(g3.x, sea.surfaceY, rx, rx * 0.12, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - p)})`; ctx.lineWidth = 1.4; ctx.stroke();
    }
    const r = rand(3);
    for (let i = 0; i < 24; i++) {
      const vx = r.range(-170, 170) * k, vy = r.range(-420, -170) * k, sz = r.range(2, 4.5);
      const x = g3.x + vx * kk, y = sea.surfaceY + vy * kk + 0.5 * 1100 * k * kk * kk;
      if (y >= sea.surfaceY + 2) continue;
      ctx.fillStyle = `rgba(255,255,255,${0.9 * (1 - kk / 1.8)})`;
      ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// ---- Escena: papelera ----
function drawTrashScene(s) {
  const { ctx, W, H, t, dark, paper } = s;
  const k = Math.min(1, Math.max(0.8, W / 900));
  const bgIn = easeOut(seg(t, 0, 0.4));
  ctx.fillStyle = rgba(dark ? hex(0x141416) : hex(0xEFEEEB), 0.94 * bgIn);
  ctx.fillRect(0, 0, W, H);

  const center = { x: W / 2, y: H * 0.40 };
  const s0 = paperScale(W, H, paper);
  const shrink = easeInOut(seg(t, 0.05, 0.6));
  const crumple = easeInOut(seg(t, 0.5, 1.1));
  const jitter = Math.sin(t * 46) * 7 * crumple * (1 - crumple) * 4;
  drawPaper(ctx, paper, center, mix(mix(s0, s0 * 0.5, shrink), s0 * 0.16, crumple), {
    squashY: mix(1, 0.7, crumple), squashX: mix(1, 0.85, crumple), rotation: -4 * shrink + jitter,
    alpha: 1 - seg(t, 0.75, 1.1), blur: crumple * 5,
  });

  const canIn = easeOut(seg(t, 0.25, 0.95));
  const canOut = easeInOut(seg(t, 2.45, 2.95));
  const rim = { x: W / 2, y: mix(H + 60, H * 0.66, canIn) + 24 * canOut };
  const canAlpha = canIn * (1 - canOut);
  const impact = 1.95;
  let squash = 1;
  if (t > impact) { const kk = t - impact; squash = 1 - 0.075 * Math.exp(-kk * 7) * Math.cos(kk * 24); }

  const ballIn = easeOut(seg(t, 0.75, 1.1));
  const u = seg(t, 1.2, impact);
  const eu = 0.15 * u + 0.85 * u * u;
  const ball = { x: center.x + Math.sin(u * Math.PI) * 70 * k, y: mix(center.y, rim.y + 6, eu) - 4 * 140 * k * u * (1 - u) };
  if (t > impact) ball.y += Math.min(1, (t - impact) / 0.18) * 70;
  const ballR = 40 * k * (0.75 + 0.25 * ballIn) * mix(1, 0.72, u);
  const spin = u * 9.5 + crumple * 0.6;
  const behind = t > impact - 0.06;
  const can = { top: 136 * k, bottom: 106 * k, height: 154 * k, rimRY: 14 * k };

  if (canAlpha > 0) drawCanBack(ctx, rim, canAlpha, squash, dark, can);
  if (ballIn > 0 && t < impact + 0.2 && behind) drawBall(ctx, ball, ballR, spin, ballIn);
  if (canAlpha > 0) drawCanFront(ctx, rim, canAlpha, squash, dark, can);
  if (ballIn > 0 && !behind) drawBall(ctx, ball, ballR, spin, ballIn);
}

function drawCanBack(ctx, rim, alpha, squash, dark, c) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const base = rim.y + c.height * squash;
  const sg = ctx.createRadialGradient(rim.x, base + 1, 0, rim.x, base + 1, c.bottom * 0.7);
  sg.addColorStop(0, `rgba(0,0,0,${dark ? 0.45 : 0.16})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.translate(0, base + 1); ctx.scale(1, 0.2); ctx.translate(0, -(base + 1));
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(rim.x, base + 1, c.bottom * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const w = c.top * (2 - squash);
  const g = ctx.createLinearGradient(0, rim.y - c.rimRY, 0, rim.y + c.rimRY);
  g.addColorStop(0, dark ? 'rgb(20,20,20)' : 'rgb(77,77,77)'); g.addColorStop(1, dark ? 'rgb(46,46,46)' : 'rgb(140,140,140)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(rim.x, rim.y, w / 2, c.rimRY, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCanFront(ctx, rim, alpha, squash, dark, c) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const wT = c.top * (2 - squash), wB = c.bottom * (2 - squash), h = c.height * squash;
  const left = rim.x - wT / 2, right = rim.x + wT / 2, bl = rim.x - wB / 2, br = rim.x + wB / 2, base = rim.y + h;
  const body = new Path2D();
  body.moveTo(left, rim.y); body.lineTo(bl, base);
  body.quadraticCurveTo(rim.x, base + 16 * (c.height / 154), br, base);
  body.lineTo(right, rim.y);
  body.quadraticCurveTo(rim.x, rim.y + c.rimRY * 2, left, rim.y);
  body.closePath();
  const g = ctx.createLinearGradient(left, 0, right, 0);
  const m = dark ? [77, 133, 97, 61] : [184, 245, 214, 163];
  m.forEach((v, i) => g.addColorStop(i / 3, `rgb(${v},${v},${v})`));
  ctx.fillStyle = g; ctx.fill(body);
  ctx.save(); ctx.clip(body); ctx.lineCap = 'round';
  for (let i = 1; i < 10; i++) {
    const f = i / 10, xt = left + wT * f, xb = bl + wB * f;
    const cy = rim.y + c.rimRY * 2 * (1 - Math.pow(2 * f - 1, 2)) * 0.5;
    ctx.beginPath(); ctx.moveTo(xt, cy + 10); ctx.lineTo(xb, base - 8);
    ctx.strokeStyle = `rgba(0,0,0,${dark ? 0.25 : 0.10})`; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(xt + 2.5, cy + 10); ctx.lineTo(xb + 2, base - 8);
    ctx.strokeStyle = `rgba(255,255,255,${dark ? 0.08 : 0.5})`; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(rim.x, rim.y, wT / 2, c.rimRY, 0, 0, Math.PI * 2);
  ctx.strokeStyle = dark ? 'rgb(153,153,153)' : 'rgb(247,247,247)'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(rim.x, rim.y, wT / 2 + 1.8, c.rimRY + 1.8, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
}

function drawBall(ctx, p, r, rotation, alpha) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(p.x, p.y); ctx.rotate(rotation);
  const rnd = rand(99), n = 15, pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd.range(-0.12, 0.12), rr = r * rnd.range(0.82, 1.08);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  const shape = new Path2D();
  pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 0, -r * 0.3, -r * 0.35, r * 1.5);
  g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgb(237,235,227)'); g.addColorStop(1, 'rgb(204,201,191)');
  ctx.fillStyle = g; ctx.fill(shape);
  ctx.restore();
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = pts[Math.floor(rnd.next() * n) % n];
    ctx.moveTo(a[0] * 0.92, a[1] * 0.92);
    ctx.lineTo(rnd.range(-0.4, 0.4) * r, rnd.range(-0.4, 0.4) * r);
    ctx.lineTo(rnd.range(-0.6, 0.6) * r, rnd.range(-0.6, 0.6) * r);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.lineWidth = 0.8; ctx.stroke(shape);
  ctx.restore();
}

// ---- Movimiento reducido ----
function drawReduced(s) {
  const { ctx, W, H, t, dark, paper } = s;
  ctx.fillStyle = rgba(dark ? hex(0x141416) : hex(0xEFEEEB), 0.94 * easeOut(seg(t, 0, 0.3)));
  ctx.fillRect(0, 0, W, H);
  const kk = seg(t, 0.2, 1.2);
  drawPaper(ctx, paper, { x: W / 2, y: H * 0.45 }, paperScale(W, H, paper) * 0.7, { alpha: 1 - kk, blur: kk * 14 });
}

// ---- El fondo del mar (vista) ----
export function runSeabed(canvas, getTokens, reduced) {
  const ctx = canvas.getContext('2d');
  let raf = 0, stopped = false;
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  function frame(now) {
    if (stopped) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) { raf = requestAnimationFrame(frame); return; }
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = reduced ? 0 : (now / 1000) % 10000;
    const sea = new Sea(W, H, t, dark());
    ctx.save();
    ctx.translate(0, -sea.seabedCamera);
    sea.water(ctx); sea.rays(ctx); sea.kelp(ctx); sea.sand(ctx);
    sea.tokens(ctx, getTokens(), !reduced);
    sea.fog(ctx);
    sea.snow(ctx, sea.seabedCamera, H);
    ctx.restore();
    if (!reduced) raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); },
    redraw() { if (reduced) { stopped = false; raf = requestAnimationFrame(frame); } },
  };
}
