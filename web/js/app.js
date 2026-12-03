import { T, lang, setLang, wordsLabel, longDate, relativeDate, formatDuration } from './i18n.js';
import { FEELINGS, feelingById, RECIPIENTS_ES, DESTINATIONS, pickQuote } from './data.js';
import * as store from './store.js';
import { unlockAudio, play, haptic, Recorder, Player, soundsOn, setSounds } from './audio.js';
import { renderPaper, runCeremony, runSeabed, DURATION } from './ceremony.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

store.setHueLookup((id) => feelingById(id)?.hue ?? null);

const app = {
  section: 'write',
  current: null,
  showQuotes: (() => { try { return localStorage.getItem('suelta.quotes') !== '0'; } catch { return true; } })(),
  installEvent: null,
  saveTimer: 0,
  seabedRun: null,
};

function blankLetter() {
  const now = Date.now();
  return { id: uuid(), created: now, updated: now, text: '', feelings: [], hasAudio: false, audioDuration: 0 };
}

// ---------- Guardado ----------
function scheduleSave() {
  clearTimeout(app.saveTimer);
  app.saveTimer = setTimeout(flush, 600);
}
async function flush() {
  clearTimeout(app.saveTimer);
  if (!app.current) return;
  await store.saveDraft(app.current);
  renderCounts();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
window.addEventListener('pagehide', () => flush());

// ---------- Navegación ----------
const SECTIONS = [
  { id: 'write', label: () => T('Escribir'), icon: icon.write },
  { id: 'drafts', label: () => T('Sin enviar'), icon: icon.tray },
  { id: 'sea', label: () => T('El fondo del mar'), icon: icon.waves },
];

function go(section) {
  if (app.section !== section) flush();
  app.section = section;
  for (const s of SECTIONS) $('view-' + s.id).hidden = s.id !== section;
  document.body.classList.toggle('on-sea', section === 'sea');
  renderNav();
  renderTopbar();
  if (section === 'drafts') renderDrafts();
  if (section === 'sea') startSeabed(); else stopSeabed();
  if (section === 'write') renderCompose();
}

function renderNav() {
  const counts = { drafts: store.state.drafts.length, sea: store.state.seabed.length };
  $('side-nav').innerHTML = SECTIONS.map((s) => `
    <button class="side-item" data-go="${s.id}" ${app.section === s.id ? 'aria-current="page"' : ''}>
      ${s.icon(18)}<span>${esc(s.label())}</span>${counts[s.id] ? `<span class="count">${counts[s.id]}</span>` : ''}
    </button>`).join('');
  $('tabbar').innerHTML = SECTIONS.map((s) => `
    <button class="tab" data-go="${s.id}" ${app.section === s.id ? 'aria-current="page"' : ''} aria-label="${esc(s.label())}">
      ${s.icon(22)}<span>${esc(s.id === 'sea' ? (lang === 'es' ? 'El mar' : 'The sea') : s.label())}</span>
      ${counts[s.id] ? `<span class="badge">${counts[s.id]}</span>` : ''}
    </button>`).join('');
}
const renderCounts = renderNav;

function renderTopbar() {
  const titles = { write: 'Suelta', drafts: T('Sin enviar'), sea: '' };
  $('topbar-title').textContent = titles[app.section];
  $('top-new').innerHTML = icon.plus(22);
  $('top-new').setAttribute('aria-label', T('Nueva carta'));
  $('top-new').hidden = app.section === 'sea';
  $('top-settings').innerHTML = icon.gear(21);
  $('top-settings').setAttribute('aria-label', T('Ajustes'));
  renderInstallPills();
}

function renderInstallPills() {
  const show = !isStandalone() && (app.installEvent || isIOS() || matchMedia('(pointer: coarse)').matches);
  for (const id of ['top-install', 'side-install']) {
    const b = $(id);
    b.hidden = !show || (id === 'top-install' && app.section === 'sea');
    b.innerHTML = `${icon.download(14)}<span>${esc(T('Instalar'))}</span>`;
  }
}

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) go(g.dataset.go);
});

// ---------- Escribir ----------
const editor = $('editor');
const recorder = new Recorder(() => renderBar());
const player = new Player(() => renderVoiceChip());

function renderCompose() {
  const l = app.current;
  $('compose-date').textContent = longDate(new Date(l.created));
  $('compose-title').textContent = T('¿Qué llevas dentro?');
  editor.placeholder = T('Escribe sin filtro. Nadie más va a leer esto.');
  editor.setAttribute('aria-label', T('¿Qué llevas dentro?'));
  if (editor.value !== l.text) editor.value = l.text;
  renderFeelings();
  renderVoiceChip();
  renderBar();
}

function renderFeelings() {
  const sel = app.current.feelings;
  const box = $('feelings');
  box.setAttribute('aria-label', T('¿Cómo te sientes?'));
  box.innerHTML = FEELINGS.map((f) => {
    const on = sel.includes(f.id);
    const style = on ? `background:${f.color(0.2)};box-shadow:inset 0 0 0 1px ${f.color(0.55)}` : '';
    return `<button class="chip" data-feeling="${f.id}" aria-pressed="${on}" style="${style}">
      <span class="dot" style="background:${f.color()}"></span>${esc(f.name)}</button>`;
  }).join('');
}
$('feelings').addEventListener('click', (e) => {
  const b = e.target.closest('[data-feeling]');
  if (!b) return;
  const id = b.dataset.feeling;
  const f = app.current.feelings;
  app.current.feelings = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
  haptic(8);
  renderFeelings();
  scheduleSave();
});

editor.addEventListener('input', () => {
  app.current.text = editor.value;
  renderBar();
  scheduleSave();
});

const BARS = Array.from({ length: 34 }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)));

function renderVoiceChip() {
  const slot = $('voice-chip-slot');
  const l = app.current;
  if (!l?.hasAudio) { slot.innerHTML = ''; return; }
  const playing = player.playing;
  slot.innerHTML = `<div class="voice-chip">
    <button class="voice-play" id="voice-play" aria-label="${esc(playing ? T('Pausa') : T('Reproducir'))}">${playing ? icon.pause() : icon.play()}</button>
    <div class="bars">${BARS.map((b, i) => `<i style="height:${(4 + 16 * b * (playing ? 0.6 + 0.4 * Math.abs(Math.sin(player.elapsed * 6 + i)) : 1)).toFixed(1)}px"></i>`).join('')}</div>
    <span class="voice-time">${formatDuration(playing ? player.elapsed : l.audioDuration)}</span>
    <button class="voice-del" id="voice-del" aria-label="${esc(T('Borrar la nota de voz'))}">${icon.x(10)}</button>
  </div>`;
}
$('voice-chip-slot').addEventListener('click', async (e) => {
  if (e.target.closest('#voice-play')) {
    const id = app.current.id;
    await player.toggle(() => store.getAudio(id));
  } else if (e.target.closest('#voice-del')) {
    player.stop();
    await store.deleteAudio(app.current.id);
    app.current.hasAudio = false;
    app.current.audioDuration = 0;
    renderVoiceChip(); renderBar();
    await flush();
  }
});

function wordCount(t) { const s = (t || '').trim(); return s ? s.split(/\s+/).length : 0; }

function renderBar() {
  const l = app.current;
  if (!l) return;
  const rec = recorder.recording;
  $('btn-dictate').innerHTML = `${icon.mic(18)}<span class="lbl">${esc(T('Dictar'))}</span>`;
  $('btn-dictate').setAttribute('aria-label', T('Dictar'));
  $('btn-record').classList.toggle('active', rec);
  $('btn-record').innerHTML = rec
    ? `<span class="rec-dot" style="transform:scale(${(0.8 + recorder.level * 0.7).toFixed(2)})"></span><span class="lbl">${formatDuration(recorder.elapsed)}</span>${icon.stop(14)}`
    : `${icon.wave(18)}<span class="lbl">${esc(T('Nota de voz'))}</span>`;
  $('btn-record').setAttribute('aria-label', rec ? T('Parar') : T('Nota de voz'));
  $('words').textContent = wordsLabel(wordCount(l.text));
  $('btn-send').innerHTML = `${icon.plane(16)}<span>${esc(T('Enviar'))}</span>`;
  $('btn-send').disabled = store.isEmpty(l) || rec;
}

$('btn-dictate').addEventListener('click', () => {
  editor.focus();
  toast(T('Para dictar, toca el micrófono de tu teclado. El dictado del sistema no pasa por Suelta.'), 4200);
});

$('btn-record').addEventListener('click', async () => {
  if (recorder.recording) {
    const res = await recorder.stop();
    if (res?.blob?.size) {
      await store.saveAudio(app.current.id, res.blob);
      app.current.hasAudio = true;
      app.current.audioDuration = res.duration;
      await flush();
      renderVoiceChip();
    }
    renderBar();
    return;
  }
  if (!recorder.supported) return toast(T('Este navegador no puede grabar audio.'));
  try {
    player.stop();
    if (app.current.hasAudio) { await store.deleteAudio(app.current.id); app.current.hasAudio = false; renderVoiceChip(); }
    await recorder.start();
    haptic(12);
  } catch {
    toast(T('Permite el micrófono para grabar notas de voz.'));
  }
  renderBar();
});

$('btn-send').addEventListener('click', () => beginSend());

async function newLetter() {
  if (recorder.recording) { recorder.cancel(); }
  player.stop();
  await flush();
  app.current = blankLetter();
  go('write');
  if (!matchMedia('(pointer: coarse)').matches) editor.focus();
}
$('top-new').addEventListener('click', newLetter);

function openLetter(id) {
  const l = store.state.drafts.find((d) => d.id === id);
  if (!l) return;
  flush();
  player.stop();
  app.current = { ...l };
  go('write');
}

// Atajos de teclado en ordenador
document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'Enter' && app.section === 'write' && !$('btn-send').disabled && !document.querySelector('.modal-root.open')) {
    e.preventDefault(); beginSend();
  }
});

// ---------- Sin enviar ----------
function renderDrafts() {
  const box = $('view-drafts');
  const drafts = store.state.drafts;
  if (!drafts.length) {
    box.innerHTML = `<div class="empty">${icon.tray(40)}
      <h2>${esc(T('Nada pendiente'))}</h2>
      <p>${esc(T('Las cartas que empieces y no sueltes esperan aquí, para que puedas volver a leerlas.'))}</p>
      <button class="btn" id="empty-write">${esc(T('Escribir una carta'))}</button></div>`;
    $('empty-write').onclick = newLetter;
    return;
  }
  box.innerHTML = `<div class="drafts">
    <div class="head"><h1 class="title desktop-only">${esc(T('Sin enviar'))}</h1></div>
    <p class="sub">${esc(T('Vuelve a leerlas. Cuando estés listo, suéltalas.'))}</p>
    <div class="grid">${drafts.map((d) => {
      const dots = d.feelings.slice(0, 5).map(feelingById).filter(Boolean).map((f) => `<span class="dot" style="background:${f.color()}"></span>`).join('');
      const text = (d.text || '').trim() || T('Nota de voz');
      return `<div class="card" role="button" tabindex="0" data-open="${d.id}">
        <div class="card-top">${dots}<span class="when">${esc(relativeDate(d.updated))}</span></div>
        <div class="card-text">${esc(text)}</div>
        <div class="card-meta"><span>${esc(wordsLabel(wordCount(d.text)))}</span>${d.hasAudio ? `<span style="display:inline-flex;gap:4px;align-items:center">${icon.wave(13)}${formatDuration(d.audioDuration)}</span>` : ''}</div>
        <button class="card-more" data-more="${d.id}" aria-label="${esc(T('Más opciones'))}">${icon.more()}</button>
      </div>`;
    }).join('')}</div></div>`;
}
$('view-drafts').addEventListener('click', (e) => {
  const more = e.target.closest('[data-more]');
  if (more) { e.stopPropagation(); return draftActions(more.dataset.more); }
  const card = e.target.closest('[data-open]');
  if (card) openLetter(card.dataset.open);
});
$('view-drafts').addEventListener('keydown', (e) => {
  const card = e.target.closest('[data-open]');
  if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLetter(card.dataset.open); }
});

function draftActions(id) {
  const sheet = openSheet(`<div class="actions-list">
      <button class="btn" data-a="open">${esc(T('Abrir'))}</button>
      <button class="btn" data-a="send">${esc(T('Enviar…'))}</button>
      <button class="btn danger" data-a="delete">${esc(T('Borrar sin enviar'))}</button>
      <button class="btn" data-a="cancel" style="background:transparent">${esc(T('Cancelar'))}</button>
    </div>`);
  sheet.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'open') { closeSheet(); openLetter(id); }
    else if (a === 'send') { closeSheet(); openLetter(id); setTimeout(beginSend, 320); }
    else if (a === 'cancel') closeSheet();
    else if (a === 'delete') {
      sheet.innerHTML = `<h2 style="font-size:21px">${esc(T('¿Borrar esta carta sin enviarla?'))}</h2>
        <p class="lead">${esc(T('Se borra de este dispositivo. No queda ninguna copia.'))}</p>
        <div class="sheet-actions"><button class="btn" data-a="cancel">${esc(T('Cancelar'))}</button>
        <button class="btn danger" data-a="confirm">${esc(T('Borrar'))}</button></div>`;
    } else if (a === 'confirm') {
      await store.discard(id);
      if (app.current?.id === id) app.current = blankLetter();
      closeSheet(); renderDrafts(); renderCounts();
    }
  });
}

// ---------- Hojas ----------
let sheetCloseCb = null;
function openSheet(html, onClose) {
  const root = $('modal-root');
  root.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grabber"></div><div class="sheet-body">${html}</div></div>`;
  sheetCloseCb = onClose || null;
  root.querySelector('.scrim').onclick = closeSheet;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
  return root.querySelector('.sheet-body');
}
function closeSheet() {
  const root = $('modal-root');
  if (!root.classList.contains('open')) return;
  root.classList.remove('open');
  const cb = sheetCloseCb; sheetCloseCb = null;
  setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 400);
  cb?.();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// ---------- Enviar ----------
function beginSend() {
  if (store.isEmpty(app.current) || recorder.recording) return;
  editor.blur();
  flush();
  const s = { recipient: '', destination: 'plane' };
  const body = openSheet('');

  const clean = () => s.recipient.trim();

  function stepRecipient(back = false) {
    body.innerHTML = `<div class="step ${back ? 'back' : ''}">
      <h2>${esc(T('¿Para quién es?'))}</h2>
      <p class="lead">${esc(T('Escríbelo como te salga. Nadie lo va a recibir.'))}</p>
      <input class="to-input" id="to" type="text" enterkeyhint="next" autocomplete="off" maxlength="80"
        placeholder="${esc(T('Para…'))}" value="${esc(s.recipient)}">
      <div class="suggest" id="suggest">${RECIPIENTS_ES.map((r) => {
        const name = T(r);
        return `<button data-r="${esc(name)}" aria-pressed="${s.recipient === name}">${esc(name)}</button>`;
      }).join('')}</div>
      <div class="sheet-actions">
        <button class="btn" id="cancel">${esc(T('Cancelar'))}</button>
        <button class="btn primary" id="next" ${clean() ? '' : 'disabled'}>${esc(T('Siguiente'))}</button>
      </div></div>`;
    const to = body.querySelector('#to');
    const next = body.querySelector('#next');
    const sync = () => {
      next.disabled = !clean();
      body.querySelectorAll('[data-r]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === s.recipient)));
    };
    to.addEventListener('input', () => { s.recipient = to.value; sync(); });
    to.addEventListener('keydown', (e) => { if (e.key === 'Enter' && clean()) { e.preventDefault(); stepDestination(); } });
    body.querySelector('#suggest').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      s.recipient = b.dataset.r; to.value = s.recipient; haptic(8); sync();
    });
    body.querySelector('#cancel').onclick = closeSheet;
    next.onclick = () => clean() && stepDestination();
    if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => to.focus(), 80);
  }

  function stepDestination() {
    const note = () => s.destination === 'sea'
      ? T('Se borra de este dispositivo. Solo queda su silueta en el fondo, sin palabras.')
      : T('Se borra de este dispositivo. No queda ninguna copia.');
    const icons = { plane: icon.plane(20), sea: icon.sea(21), trash: icon.trash(20) };
    const paint = () => {
      body.querySelectorAll('[data-d]').forEach((b) => {
        const d = DESTINATIONS[b.dataset.d], on = d.id === s.destination;
        b.setAttribute('aria-pressed', String(on));
        b.style.background = on ? `rgba(${d.rgb},0.10)` : '';
        b.style.boxShadow = on ? `inset 0 0 0 2px ${d.tint}` : '';
        const ico = b.querySelector('.ico');
        ico.style.background = on ? d.tint : `rgba(${d.rgb},0.14)`;
        ico.style.color = on ? '#fff' : d.tint;
      });
      body.querySelector('#note-text').textContent = note();
      const d = DESTINATIONS[s.destination];
      const hold = body.querySelector('#hold');
      hold.querySelector('.base').style.cssText = `background:rgba(${d.rgb},0.14);color:${d.tint}`;
      hold.querySelector('.fill').style.background = d.tint;
    };
    body.innerHTML = `<div class="step">
      <button class="back-link" id="back">${icon.chevronLeft()}<span>${esc(T('Para: %@', clean()))}</span></button>
      <h2 style="margin-top:8px">${esc(T('¿Cómo quieres soltarla?'))}</h2>
      <div class="tiles" role="radiogroup">${Object.values(DESTINATIONS).map((d) => `
        <button class="tile" data-d="${d.id}" role="radio">
          <span class="ico">${icons[d.id]}</span><b>${esc(d.title)}</b><small>${esc(d.subtitle)}</small>
        </button>`).join('')}</div>
      <p class="dest-note">${icon.lock()}<span id="note-text"></span></p>
      <div class="sheet-actions">
        <button class="btn" id="back2">${esc(T('Atrás'))}</button>
        <button class="hold" id="hold" aria-label="${esc(T('Mantén pulsado para soltar'))}">
          <span class="lay base">${icon.hand()}<span>${esc(T('Mantén pulsado para soltar'))}</span></span>
          <span class="lay fill">${icon.hand()}<span>${esc(T('Mantén pulsado para soltar'))}</span></span>
        </button>
      </div></div>`;
    body.querySelector('.tiles').addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      s.destination = b.dataset.d; haptic(8); paint();
    });
    body.querySelector('#back').onclick = () => stepRecipient(true);
    body.querySelector('#back2').onclick = () => stepRecipient(true);
    setupHold(body.querySelector('#hold'), () => {
      haptic([20, 40, 30]);
      closeSheet();
      setTimeout(() => release(s.destination, clean()), 320);
    });
    paint();
  }

  stepRecipient();
}

/** Botón que hay que mantener pulsado: soltar debe ser un gesto deliberado. */
function setupHold(btn, action) {
  let timer = 0;
  const start = (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    unlockAudio();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    btn.classList.add('pressing');
    haptic(10);
    timer = setTimeout(() => { btn.classList.remove('pressing'); timer = 0; action(); }, 1200);
  };
  const cancel = () => { if (timer) { clearTimeout(timer); timer = 0; } btn.classList.remove('pressing'); };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // Teclado y lectores de pantalla: activar directamente.
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unlockAudio(); action(); } });
  btn.addEventListener('click', (e) => { if (e.detail === 0) { unlockAudio(); action(); } });
}

// ---------- Ceremonia ----------
async function release(destination, recipient) {
  const letter = { ...app.current, text: app.current.text };
  const paper = renderPaper(letter, recipient, { T, feelingById, formatDuration });
  const quote = app.showQuotes ? pickQuote(letter.feelings) : null;
  const seabedBefore = [...store.state.seabed];
  player.stop();
  clearTimeout(app.saveTimer);
  const sunk = await store.release(letter, destination);
  app.current = blankLetter();
  editor.value = '';

  const reduced = reducedMotion();
  const box = $('ceremony');
  const fw = $('farewell');
  box.hidden = false;
  fw.className = 'farewell' + (destination === 'sea' && !reduced ? ' sea' : '');
  const [title, sub] = DESTINATIONS[destination].farewell;
  fw.innerHTML = `<h2>${esc(title)}</h2><p>${esc(sub)}</p>
    ${quote ? `<figure class="quote" id="quote"><blockquote>${esc(quote.text)}</blockquote><cite>— ${esc(quote.author)} · ${esc(quote.role)}</cite></figure>` : ''}
    <button class="btn" id="done">${esc(T('Listo'))}</button>`;
  const run = runCeremony($('ceremony-canvas'), {
    destination, paper, seabed: seabedBefore, newSunken: sunk, reduced,
  });

  if (reduced) play(destination === 'trash' ? 'trash' : 'whoosh', 0.2, 0.6);
  else if (destination === 'plane') play('whoosh', 0.95);
  else if (destination === 'sea') { play('whoosh', 0.95, 0.55); play('splash', 1.98); }
  else { play('crumple', 0.5); play('trash', 1.92); }

  const dur = reduced ? DURATION.reduced : DURATION[destination];
  const timers = [];
  timers.push(setTimeout(() => { fw.classList.add('show'); $('done').focus({ preventScroll: true }); }, dur * 1000));
  timers.push(setTimeout(() => $('quote')?.classList.add('show'), (dur + 0.7) * 1000));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    timers.forEach(clearTimeout);
    box.style.transition = 'opacity 400ms ease';
    box.style.opacity = '0';
    setTimeout(() => {
      run.stop();
      box.hidden = true; box.style.opacity = ''; box.style.transition = '';
      fw.className = 'farewell'; fw.innerHTML = '';
    }, 420);
    go(destination === 'sea' ? 'sea' : 'write');
  };
  timers.push(setTimeout(close, (dur + (quote ? 30 : 6)) * 1000));
  $('done').onclick = close;
  renderCounts();
}

// ---------- Fondo del mar ----------
function startSeabed() {
  const n = store.state.seabed.length;
  $('sea-title').textContent = T('El fondo del mar');
  $('sea-sub').textContent = n === 0 ? T('Aún no hay nada aquí. Lo que envíes al mar vendrá a descansar a este lugar.')
    : n === 1 ? T('Una carta descansa aquí. No se puede rescatar.')
    : T('%@ cartas descansan aquí. No se pueden rescatar.', n);
  stopSeabed();
  app.seabedRun = runSeabed($('sea-canvas'), () => store.state.seabed, reducedMotion());
}
function stopSeabed() { app.seabedRun?.stop(); app.seabedRun = null; }

// ---------- Ajustes ----------
function openSettings() {
  const body = openSheet('');
  const render = () => {
    const standalone = isStandalone();
    let install;
    if (standalone) install = `<p>${esc(T('Ya está instalada en este dispositivo.'))}</p>`;
    else {
      install = `<p>${esc(T('Añádela a tu pantalla de inicio y se abrirá como una app, también sin internet.'))}</p>`;
      if (app.installEvent) install += `<div style="margin-top:12px"><button class="btn primary" id="do-install">${icon.download(15)}${esc(T('Instalar'))}</button></div>`;
      else if (isIOS()) install += `<p style="display:flex;gap:8px;align-items:center">${icon.share(16)}<span>${esc(T('En iPhone o iPad: toca Compartir y luego "Añadir a pantalla de inicio".'))}</span></p>`;
      else install += `<p>${esc(T('En Android: abre el menú ⋮ de Chrome y toca "Instalar app" o "Añadir a pantalla de inicio".'))}</p>
        <p>${esc(T('En el ordenador: usa el icono de instalar en la barra de direcciones.'))}</p>`;
    }
    body.innerHTML = `<div class="settings">
      <h2>${esc(T('Ajustes'))}</h2>
      <section><h3>${esc(T('Idioma'))}</h3>
        <div class="seg" role="group"><button data-lang="es" aria-pressed="${lang === 'es'}">Español</button><button data-lang="en" aria-pressed="${lang === 'en'}">English</button></div>
      </section>
      <section>
        <div class="row"><span>${esc(T('Mostrar una frase al soltar'))}</span><button class="switch" role="switch" id="sw-quotes" aria-checked="${app.showQuotes}" aria-label="${esc(T('Mostrar una frase al soltar'))}"></button></div>
        <p class="note">${esc(T('Al soltar una carta verás una frase breve de psicología según lo que sentías.'))}</p>
        <div class="row" style="margin-top:12px"><span>${esc(T('Sonidos'))}</span><button class="switch" role="switch" id="sw-sounds" aria-checked="${soundsOn}" aria-label="${esc(T('Sonidos'))}"></button></div>
      </section>
      <section><h3>${esc(T('Instalar Suelta'))}</h3>${install}</section>
      <section><h3>${esc(T('Privacidad'))}</h3>
        <p>${esc(T('Suelta no tiene servidores, cuentas ni estadísticas. Tus cartas se guardan cifradas solo en este navegador y nada sale de tu dispositivo. Si borras los datos del navegador, también se borran tus cartas.'))}</p>
        <p class="note">${esc(T('Si estás pasando por algo muy difícil, habla también con alguien de confianza o con un profesional. Suelta es un ritual, no un sustituto de la ayuda.'))}</p>
        <p><a href="https://github.com/bybryanchavez-dev/suelta" target="_blank" rel="noopener">${esc(T('Código abierto en GitHub'))} ↗</a></p>
      </section>
      <div class="sheet-actions" style="justify-content:flex-end"><button class="btn" id="close-settings">${esc(T('Cerrar'))}</button></div>
    </div>`;
  };
  render();
  body.addEventListener('click', async (e) => {
    const l = e.target.closest('[data-lang]');
    if (l && l.dataset.lang !== lang) { setLang(l.dataset.lang); render(); rerenderAll(); return; }
    if (e.target.closest('#sw-quotes')) {
      app.showQuotes = !app.showQuotes;
      try { localStorage.setItem('suelta.quotes', app.showQuotes ? '1' : '0'); } catch {}
      e.target.closest('#sw-quotes').setAttribute('aria-checked', String(app.showQuotes));
    }
    if (e.target.closest('#sw-sounds')) {
      setSounds(!soundsOn);
      e.target.closest('#sw-sounds').setAttribute('aria-checked', String(soundsOn));
    }
    if (e.target.closest('#do-install') && app.installEvent) {
      app.installEvent.prompt();
      await app.installEvent.userChoice.catch(() => {});
      app.installEvent = null;
      render(); renderInstallPills();
    }
    if (e.target.closest('#close-settings')) closeSheet();
  });
}
for (const id of ['top-settings', 'side-settings']) $(id).addEventListener('click', openSettings);
for (const id of ['top-install', 'side-install']) $(id).addEventListener('click', openSettings);

function rerenderAll() {
  document.title = 'Suelta';
  $('side-settings').innerHTML = `${icon.gear(16)}<span>${esc(T('Ajustes'))}</span>`;
  $('side-privacy').innerHTML = `${icon.lock()}<span>${esc(T('Todo se queda en este dispositivo. Lo que sueltas se borra.'))}</span>`;
  renderNav(); renderTopbar();
  if (app.section === 'write') renderCompose();
  if (app.section === 'drafts') renderDrafts();
  if (app.section === 'sea') startSeabed();
}

// ---------- Aviso ----------
let toastTimer = 0;
function toast(msg, ms = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- Instalación ----------
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  app.installEvent = e;
  renderInstallPills();
});
window.addEventListener('appinstalled', () => { app.installEvent = null; renderInstallPills(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ---------- Teclado en el móvil ----------
// Cuando aparece el teclado, la barra de escribir sube con él y se esconde la barra de pestañas.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const onResize = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const open = kb > 80;
    document.body.classList.toggle('kb-open', open);
    document.documentElement.style.setProperty('--kb', open ? kb + 'px' : '0px');
  };
  vv.addEventListener('resize', onResize);
  vv.addEventListener('scroll', onResize);
}

// ---------- Arranque ----------
(async function boot() {
  setLang(lang);
  try { await store.init(); } catch (e) { console.error(e); }
  app.current = store.state.drafts[0] && Date.now() - store.state.drafts[0].updated < 30 * 60 * 1000
    ? { ...store.state.drafts[0] } : blankLetter();
  rerenderAll();
  const hash = location.hash.replace('#', '');
  go(['write', 'drafts', 'sea'].includes(hash) ? hash : 'write');
})();
