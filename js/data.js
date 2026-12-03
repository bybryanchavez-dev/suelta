import { T, lang } from './i18n.js';

// Color HSB (como en la app de Mac) → rgb CSS
export function hsb(h, s, b, a = 1) {
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = b * (1 - s), q = b * (1 - f * s), t = b * (1 - (1 - f) * s);
  const [r, g, bl] = [[b, t, p], [q, b, p], [p, b, t], [p, q, b], [t, p, b], [b, p, q]][((i % 6) + 6) % 6];
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(bl * 255)}, ${a})`;
}

function feeling(id, es, hue, sat = 0.55, bri = 0.85) {
  return { id, es, hue, sat, bri, get name() { return T(es); }, color: (a = 1) => hsb(hue, sat, bri, a) };
}

export const FEELINGS = [
  feeling('estres', 'Estrés', 0.07),
  feeling('enojo', 'Enojo', 0.00, 0.62),
  feeling('ansiedad', 'Ansiedad', 0.76),
  feeling('tristeza', 'Tristeza', 0.60),
  feeling('miedo', 'Miedo', 0.66, 0.30, 0.62),
  feeling('culpa', 'Culpa', 0.10, 0.50, 0.62),
  feeling('nostalgia', 'Nostalgia', 0.88, 0.35),
  feeling('confusion', 'Confusión', 0.50, 0.30, 0.66),
  feeling('cansancio', 'Cansancio', 0.58, 0.08, 0.62),
  feeling('alegria', 'Alegría', 0.13, 0.70, 0.95),
  feeling('gratitud', 'Gratitud', 0.34, 0.50, 0.72),
  feeling('amor', 'Amor', 0.95, 0.50, 0.92),
  feeling('alivio', 'Alivio', 0.45, 0.45, 0.80),
  feeling('esperanza', 'Esperanza', 0.55, 0.50, 0.92),
];
export const feelingById = (id) => FEELINGS.find((f) => f.id === id);

export const RECIPIENTS_ES = [
  'Para mí', 'Mi yo del pasado', 'Mi ex', 'Mi familia', 'Mamá', 'Papá',
  'Mi hermana', 'Mi hermano', 'Mi pareja', 'Un amigo', 'Dios', 'Mi fe',
  'Mi psicólogo', 'Alguien que ya no está', 'Mi jefe', 'El universo',
];

export const DESTINATIONS = {
  plane: {
    id: 'plane', tint: '#4090F2', rgb: [64, 143, 242],
    get title() { return T('Que vuele'); },
    get subtitle() { return T('Un avión de papel se la lleva lejos.'); },
    get farewell() { return [T('Ya se fue.'), T('Lo que escribiste vuela lejos de ti.')]; },
  },
  sea: {
    id: 'sea', tint: '#1A8099', rgb: [26, 128, 153],
    get title() { return T('Al fondo del mar'); },
    get subtitle() { return T('Se hunde y descansa con las demás. No se puede rescatar.'); },
    get farewell() { return [T('Descansa en el fondo del mar.'), T('Está ahí, pero ya no es tuyo para cargarlo.')]; },
  },
  trash: {
    id: 'trash', tint: '#6B6E78', rgb: [107, 110, 120],
    get title() { return T('A la papelera'); },
    get subtitle() { return T('Se arruga y desaparece para siempre.'); },
    get farewell() { return [T('Ya no existe.'), T('No queda ninguna copia.')]; },
  },
};

// Frases breves de psicología. Todas vienen de libros, charlas o artículos de sus autores
// y viajan con la app, para que funcione sin internet y sin enviar nada fuera.
function q(en, es, author, roleEN, roleES) {
  return { en, es, author, roleEN, roleES,
    get text() { return lang === 'es' ? es : en; },
    get role() { return lang === 'es' ? roleES : roleEN; } };
}
const rogers = (en, es) => q(en, es, 'Carl Rogers', 'psychologist', 'psicólogo');
const brown = (en, es) => q(en, es, 'Brené Brown', 'researcher and social worker', 'investigadora y trabajadora social');
const david = (en, es) => q(en, es, 'Susan David', 'psychologist', 'psicóloga');
const kierkegaard = (en, es) => q(en, es, 'Søren Kierkegaard', 'philosopher', 'filósofo');
const fromm = (en, es) => q(en, es, 'Erich Fromm', 'psychoanalyst', 'psicoanalista');
const neff = (en, es) => q(en, es, 'Kristin Neff', 'psychologist', 'psicóloga');

const Q = {
  acceptance: rogers('The curious paradox is that when I accept myself just as I am, then I can change.',
    'La curiosa paradoja es que cuando me acepto tal como soy, entonces puedo cambiar.'),
  goodLife: rogers('The good life is a process, not a state of being.', 'La buena vida es un proceso, no un estado del ser.'),
  nameIt: q('Name it to tame it.', 'Nómbralo para domarlo.', 'Daniel J. Siegel', 'psychiatrist', 'psiquiatra'),
  mentionable: q("Anything that's human is mentionable, and anything that is mentionable can be more manageable.",
    'Todo lo humano se puede nombrar, y lo que se puede nombrar se vuelve más manejable.',
    'Fred Rogers', "children's educator", 'educador infantil'),
  frankl: q('When we are no longer able to change a situation, we are challenged to change ourselves.',
    'Cuando ya no podemos cambiar una situación, tenemos el desafío de cambiarnos a nosotros mismos.',
    'Viktor Frankl', 'psychiatrist', 'psiquiatra'),
  brach: q('The boundary to what we can accept is the boundary to our freedom.',
    'El límite de lo que podemos aceptar es el límite de nuestra libertad.', 'Tara Brach', 'psychologist', 'psicóloga'),
  data: david('Emotions are data, not directives.', 'Las emociones son información, no órdenes.'),
  discomfort: david('Discomfort is the price of admission to a meaningful life.',
    'La incomodidad es el precio de entrada a una vida con sentido.'),
  waves: q("You can't stop the waves, but you can learn to surf.", 'No puedes detener las olas, pero puedes aprender a surfear.',
    'Jon Kabat-Zinn', 'mindfulness researcher', 'investigador de mindfulness'),
  lerner: q('Anger is a signal, and one worth listening to.', 'La ira es una señal, y vale la pena escucharla.',
    'Harriet Lerner', 'psychologist', 'psicóloga'),
  rosenberg: q('Every criticism, judgment, diagnosis, and expression of anger is the tragic expression of an unmet need.',
    'Toda crítica, juicio, diagnóstico y expresión de ira es la expresión trágica de una necesidad no satisfecha.',
    'Marshall Rosenberg', 'psychologist', 'psicólogo'),
  dizziness: kierkegaard('Anxiety is the dizziness of freedom.', 'La angustia es el vértigo de la libertad.'),
  backwards: kierkegaard('Life can only be understood backwards; but it must be lived forwards.',
    'La vida solo puede entenderse hacia atrás, pero debe vivirse hacia delante.'),
  grief: q('You will not “get over” the loss of a loved one; you will learn to live with it.',
    'No vas a “superar” la pérdida de un ser querido; vas a aprender a vivir con ella.',
    'Elisabeth Kübler-Ross & David Kessler', 'psychiatrist and grief expert', 'psiquiatra y experto en duelo'),
  parkes: q('The pain of grief is just as much a part of life as the joy of love.',
    'El dolor del duelo es tan parte de la vida como la alegría del amor.', 'Colin Murray Parkes', 'psychiatrist', 'psiquiatra'),
  jeffers: q('Feel the fear and do it anyway.', 'Siente el miedo y hazlo de todos modos.', 'Susan Jeffers', 'psychologist', 'psicóloga'),
  vulnerability: brown('Vulnerability is the birthplace of innovation, creativity and change.',
    'La vulnerabilidad es la cuna de la innovación, la creatividad y el cambio.'),
  shame: brown('Shame is “I am bad.” Guilt is “I did something bad.”',
    'La vergüenza dice “soy malo”. La culpa dice “hice algo malo”.'),
  joy: brown('Joy is the most vulnerable emotion we experience.', 'La alegría es la emoción más vulnerable que experimentamos.'),
  rest: brown('Let go of exhaustion as a status symbol and productivity as self-worth.',
    'Suelta el agotamiento como símbolo de estatus y la productividad como medida de tu valor.'),
  beatYourself: neff('Please do not beat yourself up for beating yourself up.', 'Por favor, no te castigues por castigarte.'),
  goodFriend: neff('At the most basic level, self-compassion simply requires being a good friend to ourselves.',
    'En lo más básico, la autocompasión solo requiere ser un buen amigo de uno mismo.'),
  eger: q('Suffering is universal. But victimhood is optional.', 'El sufrimiento es universal. Pero ser víctima es opcional.',
    'Edith Eger', 'psychologist and Holocaust survivor', 'psicóloga y sobreviviente del Holocausto'),
  emmons: q('Gratitude is an affirmation of goodness.', 'La gratitud es una afirmación de lo bueno.',
    'Robert Emmons', 'psychologist', 'psicólogo'),
  activity: fromm('Love is an activity, not a passive affect.', 'El amor es una actividad, no un afecto pasivo.'),
  mature: fromm('Immature love says: “I love you because I need you.” Mature love says: “I need you because I love you.”',
    'El amor inmaduro dice: “te amo porque te necesito”. El amor maduro dice: “te necesito porque te amo”.'),
};

const GENERAL = [Q.acceptance, Q.nameIt, Q.mentionable, Q.frankl, Q.brach, Q.data];
const BY_FEELING = {
  estres: [Q.waves, Q.discomfort, Q.nameIt],
  enojo: [Q.lerner, Q.rosenberg, Q.data],
  ansiedad: [Q.dizziness, Q.waves, Q.nameIt],
  tristeza: [Q.grief, Q.parkes, Q.discomfort],
  miedo: [Q.jeffers, Q.vulnerability],
  culpa: [Q.shame, Q.beatYourself, Q.acceptance],
  nostalgia: [Q.backwards, Q.parkes],
  confusion: [Q.goodLife, Q.nameIt, Q.backwards],
  cansancio: [Q.rest, Q.goodFriend],
  alegria: [Q.joy, Q.goodLife],
  gratitud: [Q.emmons, Q.joy],
  amor: [Q.activity, Q.mature, Q.parkes],
  alivio: [Q.acceptance, Q.brach],
  esperanza: [Q.eger, Q.frankl],
};

export function pickQuote(feelings) {
  const pool = feelings.flatMap((f) => BY_FEELING[f] || []);
  const list = pool.length ? pool : GENERAL;
  return list[Math.floor(Math.random() * list.length)];
}
