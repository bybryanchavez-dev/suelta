// Idioma de la app: español por defecto, inglés si el navegador está en otro idioma.
// Los textos se escriben en español y se traducen con T().

const KEY = 'suelta.lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'es';
  return nav.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export let lang = detect();

export function setLang(l) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch {}
  document.documentElement.lang = l;
}

export function T(es, ...args) {
  let s = lang === 'en' ? (EN[es] ?? es) : es;
  args.forEach((a) => { s = s.replace('%@', a); });
  return s;
}

export function wordsLabel(n) {
  if (lang === 'es') return n === 1 ? '1 palabra' : `${n} palabras`;
  return n === 1 ? '1 word' : `${n} words`;
}

export function longDate(d) {
  const s = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US',
    { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function relativeDate(ts) {
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return T('Ahora mismo');
  const rtf = new Intl.RelativeTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { numeric: 'auto' });
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [u, s] of units) {
    if (diff >= s) return rtf.format(-Math.floor(diff / s), u);
  }
  return T('Ahora mismo');
}

export function formatDuration(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const EN = {
  // Navegación
  'Escribir': 'Write',
  'Sin enviar': 'Unsent',
  'El fondo del mar': 'The Seabed',
  'Todo se queda en este dispositivo. Lo que sueltas se borra.': 'Everything stays on this device. What you let go is erased.',
  'Nueva carta': 'New letter',
  'Ajustes': 'Settings',
  'Cerrar': 'Close',

  // Escribir
  '¿Qué llevas dentro?': 'What are you carrying?',
  'Escribe sin filtro. Nadie más va a leer esto.': 'Write without a filter. No one else will read this.',
  '¿Cómo te sientes?': 'How do you feel?',
  'Nota de voz': 'Voice note',
  'Borrar la nota de voz': 'Delete the voice note',
  'Reproducir': 'Play',
  'Pausa': 'Pause',
  'Grabar': 'Record',
  'Parar': 'Stop',
  'Dictar': 'Dictate',
  'Para dictar, toca el micrófono de tu teclado. El dictado del sistema no pasa por Suelta.':
    'To dictate, tap the microphone on your keyboard. System dictation never goes through Suelta.',
  'Enviar': 'Send',
  'Permite el micrófono para grabar notas de voz.': 'Allow the microphone to record voice notes.',
  'Este navegador no puede grabar audio.': "This browser can't record audio.",

  // Sin enviar
  'Nada pendiente': 'Nothing pending',
  'Las cartas que empieces y no sueltes esperan aquí, para que puedas volver a leerlas.':
    "Letters you start and don't let go wait here, so you can read them again.",
  'Escribir una carta': 'Write a letter',
  'Vuelve a leerlas. Cuando estés listo, suéltalas.': "Read them again. When you're ready, let them go.",
  'Ahora mismo': 'Just now',
  'Abrir': 'Open',
  'Enviar…': 'Send…',
  'Borrar sin enviar': 'Delete without sending',
  '¿Borrar esta carta sin enviarla?': 'Delete this letter without sending it?',
  'Borrar': 'Delete',
  'Más opciones': 'More options',

  // Enviar
  '¿Para quién es?': 'Who is it for?',
  'Escríbelo como te salga. Nadie lo va a recibir.': 'Write it however it comes out. No one will receive it.',
  'Para…': 'To…',
  'Para: %@': 'To: %@',
  'Cancelar': 'Cancel',
  'Siguiente': 'Next',
  'Atrás': 'Back',
  '¿Cómo quieres soltarla?': 'How do you want to let it go?',
  'Se borra de este dispositivo. No queda ninguna copia.': "It's erased from this device. No copy remains.",
  'Se borra de este dispositivo. Solo queda su silueta en el fondo, sin palabras.':
    "It's erased from this device. Only its silhouette remains on the seabed, with no words.",
  'Mantén pulsado para soltar': 'Press and hold to let go',

  // Destinos
  'Que vuele': 'Let it fly',
  'Al fondo del mar': 'To the bottom of the sea',
  'A la papelera': 'To the trash',
  'Un avión de papel se la lleva lejos.': 'A paper plane carries it far away.',
  'Se hunde y descansa con las demás. No se puede rescatar.': "It sinks and rests with the others. It can't be recovered.",
  'Se arruga y desaparece para siempre.': "It's crumpled up and gone for good.",
  'Ya se fue.': "It's gone.",
  'Lo que escribiste vuela lejos de ti.': 'What you wrote is flying far away from you.',
  'Descansa en el fondo del mar.': 'It rests at the bottom of the sea.',
  'Está ahí, pero ya no es tuyo para cargarlo.': "It's there, but it's no longer yours to carry.",
  'Ya no existe.': 'It no longer exists.',
  'No queda ninguna copia.': 'No copy remains.',
  'Listo': 'Done',

  // Fondo del mar
  'Aún no hay nada aquí. Lo que envíes al mar vendrá a descansar a este lugar.':
    'Nothing here yet. What you send to the sea will come to rest in this place.',
  'Una carta descansa aquí. No se puede rescatar.': "One letter rests here. It can't be recovered.",
  '%@ cartas descansan aquí. No se pueden rescatar.': "%@ letters rest here. They can't be recovered.",

  // Ajustes
  'Idioma': 'Language',
  'Mostrar una frase al soltar': 'Show a quote after letting go',
  'Al soltar una carta verás una frase breve de psicología según lo que sentías.':
    "After letting a letter go you'll see a short psychology quote based on what you were feeling.",
  'Sonidos': 'Sounds',
  'Instalar Suelta': 'Install Suelta',
  'Instalar': 'Install',
  'Añádela a tu pantalla de inicio y se abrirá como una app, también sin internet.':
    'Add it to your home screen and it opens like an app, even offline.',
  'En iPhone o iPad: toca Compartir y luego "Añadir a pantalla de inicio".':
    'On iPhone or iPad: tap Share, then "Add to Home Screen".',
  'En Android: abre el menú ⋮ de Chrome y toca "Instalar app" o "Añadir a pantalla de inicio".':
    'On Android: open Chrome\'s ⋮ menu and tap "Install app" or "Add to Home screen".',
  'En el ordenador: usa el icono de instalar en la barra de direcciones.':
    'On a computer: use the install icon in the address bar.',
  'Ya está instalada en este dispositivo.': "It's already installed on this device.",
  'Privacidad': 'Privacy',
  'Suelta no tiene servidores, cuentas ni estadísticas. Tus cartas se guardan cifradas solo en este navegador y nada sale de tu dispositivo. Si borras los datos del navegador, también se borran tus cartas.':
    "Suelta has no servers, accounts or analytics. Your letters are stored encrypted only in this browser and nothing leaves your device. If you clear your browser data, your letters are erased too.",
  'Código abierto en GitHub': 'Open source on GitHub',
  'Si estás pasando por algo muy difícil, habla también con alguien de confianza o con un profesional. Suelta es un ritual, no un sustituto de la ayuda.':
    "If you're going through something very hard, please also talk to someone you trust or a professional. Suelta is a ritual, not a substitute for help.",
  'Instala Suelta en tu pantalla de inicio': 'Install Suelta on your home screen',
  'Ahora no': 'Not now',

  // Sentimientos
  'Estrés': 'Stress', 'Enojo': 'Anger', 'Ansiedad': 'Anxiety', 'Tristeza': 'Sadness',
  'Miedo': 'Fear', 'Culpa': 'Guilt', 'Nostalgia': 'Nostalgia', 'Confusión': 'Confusion',
  'Cansancio': 'Exhaustion', 'Alegría': 'Joy', 'Gratitud': 'Gratitude', 'Amor': 'Love',
  'Alivio': 'Relief', 'Esperanza': 'Hope',

  // Destinatarios
  'Para mí': 'Myself', 'Mi yo del pasado': 'My past self', 'Mi ex': 'My ex',
  'Mi familia': 'My family', 'Mamá': 'Mom', 'Papá': 'Dad', 'Mi hermana': 'My sister',
  'Mi hermano': 'My brother', 'Mi pareja': 'My partner', 'Un amigo': 'A friend',
  'Dios': 'God', 'Mi fe': 'My faith', 'Mi psicólogo': 'My therapist',
  'Alguien que ya no está': "Someone who's gone", 'Mi jefe': 'My boss', 'El universo': 'The universe',
};
