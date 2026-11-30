/** Small synthesized sounds for the map. There are no audio files, and nothing plays before the first tap. */
import siteConfig from '../site.config.json';

const KEY = `${siteConfig.storagePrefix}:map-sound`;
let ctx = null;
let out = null;
let on = true;
try {
  on = localStorage.getItem(KEY) !== 'off';
} catch {
  // Storage can be blocked; sound just starts on.
}

function ready() {
  if (!on || document.hidden || navigator.userActivation?.hasBeenActive === false) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain();
      out.gain.value = 0.3;
      const limiter = ctx.createDynamicsCompressor();
      out.connect(limiter).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, { at = 0, dur = 0.25, type = 'sine', gain = 0.25, to = freq } = {}) {
  const ac = ready();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.03, dur / 4));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Filtered noise, for waves, splashes and wind. */
function hiss({ at = 0, dur = 0.8, from = 500, to = 1400, gain = 0.2 } = {}) {
  const ac = ready();
  if (!ac) return;
  const t = ac.currentTime + at;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const env = ac.createGain();
  src.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(env).connect(out);
  src.start(t);
}

const bell = (f, at = 0) => [1, 2.01, 2.98, 4.2].forEach((m, i) => tone(f * m, { at, dur: 1.5 / (i + 1), gain: 0.17 / (i + 1) }));
const chime = (notes, gap = 0.12, type = 'triangle') => notes.forEach((n, i) => tone(n, { at: i * gap, dur: 0.32, type, gain: 0.2 }));

/** Several short hits in a row, for things like footsteps, stamps, machines and crackling. */
const beats = (n, gap, hit, start = 0) => {
  for (let i = 0; i < n; i += 1) hit(start + i * gap, i);
};
const thud = (at, f = 90, gain = 0.3) => tone(f, { at, dur: 0.14, to: f * 0.5, gain });
const click = (at, f = 2400, gain = 0.16) => hiss({ at, dur: 0.035, from: f, to: f * 0.7, gain });
const birds = (at, f = 2100) => beats(3, 0.09, (t) => tone(f, { at: t, dur: 0.07, to: f * 1.3, gain: 0.07 }), at);
const siren = (low, high, n, gap) => beats(n, gap, (t, i) => tone(i % 2 ? high : low, { at: t, dur: gap, to: i % 2 ? low : high, type: 'triangle', gain: 0.17 }));
const engine = (f, dur, at = 0) => { tone(f, { at, dur, type: 'sawtooth', to: f * 1.5, gain: 0.12 }); tone(f * 1.5, { at, dur, type: 'square', to: f * 2, gain: 0.03 }); };
const sizzle = (dur, at = 0, f = 4200) => { hiss({ at, dur, from: f, to: f * 1.3, gain: 0.16 }); beats(Math.round(dur * 9), 0.11, (t, i) => click(t, 2600 + ((i * 731) % 1700), 0.1), at); };
const clink = (at, f = 2300) => { tone(f, { at, dur: 0.3, gain: 0.1 }); tone(f * 1.52, { at, dur: 0.2, gain: 0.06 }); };
const notes = (list, gap, type = 'triangle', dur = 0.3, gain = 0.17, start = 0) => list.forEach((n, i) => n && tone(n, { at: start + i * gap, dur, type, gain }));
const toot = (f, dur, at = 0, type = 'sawtooth') => { tone(f, { at, dur, type, gain: 0.1 }); tone(f * 1.26, { at, dur, type, gain: 0.08 }); };
const bubbles = (at = 0, n = 5) => beats(n, 0.1, (t, i) => tone(380 + i * 90, { at: t, dur: 0.09, to: 900 + i * 80, gain: 0.11 }), at);
const wave = (at = 0, dur = 1.2, from = 320, to = 1100, gain = 0.2) => hiss({ at, dur, from, to, gain });

const heart = (n = 2, gap = 0.72) => beats(n, gap, (t) => { thud(t, 72, 0.4); thud(t + 0.17, 58, 0.3); });
const water = (at = 0, dur = 1.4) => { hiss({ at, dur, from: 700, to: 1100, gain: 0.12 }); hiss({ at: at + 0.15, dur: dur * 0.8, from: 1800, to: 1300, gain: 0.06 }); };
const steps = (at, n = 4, gap = 0.2, f = 260) => beats(n, gap, (t) => { thud(t, f, 0.16); click(t, 900, 0.07); }, at);
const page = (at, dur = 0.24) => hiss({ at, dur, from: 2200, to: 4800, gain: 0.12 });
const stamp = (at) => { thud(at, 140, 0.4); click(at, 950, 0.2); };
const clap = (at, n = 12) => beats(n, 0.055, (t, i) => click(t + ((i * 37) % 11) * 0.004, 1200 + ((i * 571) % 1300), 0.15), at);
const ringer = (at, dur, f = 1450) => beats(Math.round(dur / 0.05), 0.05, (t) => tone(f, { at: t, dur: 0.048, type: 'triangle', gain: 0.1 }), at);
const chat = (at, n = 7) => beats(n, 0.11, (t, i) => tone(230 + ((i * 97) % 160), { at: t, dur: 0.1, to: 260 + ((i * 53) % 140), type: 'triangle', gain: 0.09 }), at);

/** One sound for each place. Keys are ids in map_places.json, where sound_idea and sound_reason explain each choice. */
const PLACE_SOUNDS = {
  // Iconic places
  chennakeshava: () => { bell(587); bell(392, 0.6); },
  aramburu: () => { beats(4, 0.27, (t, i) => { thud(t, 210 + (i % 2) * 40, 0.24); click(t + 0.02, 1300, 0.12); }); tone(310, { at: 0.35, dur: 0.5, to: 390, type: 'sawtooth', gain: 0.035 }); water(0.2, 1.5); },
  'kvg-campus': () => { chat(0); notes([1175], 0.1, 'sine', 0.9, 0.2, 0.85); tone(2350, { at: 0.85, dur: 0.5, gain: 0.07 }); },
  'ksrtc-stand': () => { hiss({ dur: 0.5, from: 3800, to: 900, gain: 0.2 }); toot(196, 0.3, 0.55); toot(247, 0.5, 0.9); },
  'private-stand': () => { beats(2, 0.2, (t) => tone(2500, { at: t, dur: 0.15, to: 2750, type: 'triangle', gain: 0.11 })); notes([523, 659, 523, 784], 0.12, 'square', 0.13, 0.055, 0.55); },
  'kanthamangala-bridge': () => { water(0, 1.8); hiss({ at: 0.35, dur: 1, from: 150, to: 260, gain: 0.3 }); beats(2, 0.24, (t) => thud(t, 64, 0.32), 0.65); },
  'st-brigid': () => beats(3, 0.5, (t) => { tone(494, { at: t, dur: 0.9, gain: 0.2 }); tone(1186, { at: t, dur: 0.5, gain: 0.08 }); }),
  apmc: () => { beats(17, 0.052, (t, i) => click(t, 650 + ((i * 313) % 850), 0.23)); hiss({ dur: 0.9, from: 900, to: 600, gain: 0.09 }); clink(1.1, 640); thud(1.12, 110, 0.4); },
  // Hospitals: each has a heartbeat plus its own second sound. None use an alarm or a flatline.
  'kvg-hospital': () => { heart(); page(0.38); },
  'taluk-hospital': () => { heart(); steps(0.3, 4, 0.32, 330); },
  'jyothi-hospital': () => { heart(); hiss({ at: 0.25, dur: 1, from: 1100, to: 900, gain: 0.08 }); beats(6, 0.15, (t) => click(t, 1900, 0.1), 0.3); },
  'garden-city-hospital': () => { heart(); birds(0.35, 2300); birds(1.05, 2700); },
  'svm-hospital': () => { heart(); tone(2093, { at: 1.15, dur: 0.6, gain: 0.14 }); click(1.13, 3000, 0.14); },
  // Police and offices
  police: () => siren(560, 760, 3, 0.3),
  'fire-station': () => { beats(4, 0.14, (t) => tone(1245, { at: t, dur: 0.22, type: 'triangle', gain: 0.15 })); hiss({ at: 0.75, dur: 1, from: 2600, to: 1100, gain: 0.2 }); },
  'taluk-office': () => { page(0, 0.18); page(0.23, 0.18); page(0.46, 0.18); stamp(0.85); },
  'town-hall': () => { beats(2, 0.2, (t) => { thud(t, 120, 0.32); hiss({ at: t, dur: 0.09, from: 500, to: 300, gain: 0.15 }); }); clap(0.65, 16); },
  court: () => beats(2, 0.5, (t) => { thud(t, 230, 0.44); thud(t + 0.015, 150, 0.3); click(t, 1600, 0.16); }),
  'bar-association': () => { hiss({ dur: 0.42, from: 1300, to: 2600, gain: 0.14 }); hiss({ at: 0.5, dur: 0.42, from: 1200, to: 2400, gain: 0.14 }); thud(1.05, 95, 0.5); },
  'post-office': () => { beats(2, 0.22, (t) => { thud(t, 165, 0.36); click(t, 700, 0.2); }); hiss({ at: 0.65, dur: 0.22, from: 3600, to: 1400, gain: 0.14 }); thud(0.9, 250, 0.2); },
  bsnl: () => { [[697, 1209], [770, 1336], [852, 1477], [941, 1336]].forEach((pair, i) => pair.forEach((f) => tone(f, { at: i * 0.15, dur: 0.11, gain: 0.11 }))); beats(9, 0.06, (t) => { tone(400, { at: t, dur: 0.055, gain: 0.1 }); tone(450, { at: t, dur: 0.055, gain: 0.1 }); }, 0.85); },
  pwd: () => { tone(42, { dur: 1.5, type: 'sawtooth', to: 48, gain: 0.17 }); beats(22, 0.065, (t, i) => click(t, 420 + ((i * 271) % 600), 0.18)); },
  'travellers-bungalow': () => { thud(0, 125, 0.45); click(0.01, 600, 0.3); beats(3, 0.08, (t) => clink(t, 2900), 0.5); click(0.95, 1500, 0.3); thud(1, 280, 0.2); },
  'aletty-gp': () => { beats(5, 0.26, (t) => hiss({ at: t, dur: 0.22, from: 230, to: 340, gain: 0.16 })); beats(6, 0.085, (t, i) => hiss({ at: t, dur: 0.06, from: 3500 + (i % 2) * 900, to: 4100, gain: 0.1 }), 0.6); },
  'ksrtc-depot': () => { beats(4, 0.11, (t) => engine(34, 0.09, t)); engine(48, 0.85, 0.5); clink(0.95, 950); clink(1.2, 1250); },
  // Schools and colleges
  nmc: () => { beats(5, 0.12, (t, i) => tone(i % 2 ? 1320 : 1245, { at: t, dur: 0.25, gain: 0.12 })); beats(6, 0.11, (t, i) => hiss({ at: t, dur: 0.07, from: 3000 + (i % 2) * 900, to: 3800, gain: 0.15 }), 0.8); },
  'kvg-engineering': () => { tone(90, { dur: 0.9, to: 520, type: 'sawtooth', gain: 0.1 }); notes([880, 1175, 1568], 0.13, 'square', 0.09, 0.06, 0.95); },
  'kvg-dental': () => { beats(8, 0.11, (t, i) => hiss({ at: t, dur: 0.08, from: i % 2 ? 3400 : 2500, to: i % 2 ? 2500 : 3400, gain: 0.12 })); clink(1, 2700); },
  'kvg-polytechnic': () => beats(4, 0.36, (t, i) => { hiss({ at: t, dur: 0.28, from: i % 2 ? 4600 : 2500, to: i % 2 ? 2500 : 4600, gain: 0.21 }); tone(720, { at: t, dur: 0.22, type: 'sawtooth', to: 840, gain: 0.025 }); }),
  gfgc: () => { ringer(0, 0.8, 1180); beats(3, 0.22, (t) => hiss({ at: t, dur: 0.16, from: 500, to: 300, gain: 0.24 }), 0.9); },
  'st-joseph': () => { beats(4, 0.11, (t) => { tone(1760, { at: t, dur: 0.22, gain: 0.12 }); tone(2640, { at: t, dur: 0.14, gain: 0.06 }); }); beats(3, 0.31, (t) => { hiss({ at: t, dur: 0.17, from: 600, to: 2100, gain: 0.12 }); click(t + 0.17, 800, 0.22); }, 0.65); },
  'rotary-primary': () => { beats(8, 0.08, (t, i) => hiss({ at: t, dur: 0.065, from: i % 2 ? 1500 : 2300, to: 1900, gain: 0.14 })); tone(1047, { at: 0.8, dur: 0.6, type: 'triangle', gain: 0.22 }); tone(3140, { at: 0.8, dur: 0.18, gain: 0.07 }); },
  'rotary-high': () => { [147, 221, 311, 437].forEach((f, i) => tone(f, { dur: 1.4 - i * 0.2, gain: 0.18 / (i + 1) })); thud(1.35, 190, 0.35); click(1.35, 1000, 0.2); },
  'gandhinagar-school': () => { beats(3, 0.23, (t) => { tone(880, { at: t, dur: 0.35, type: 'triangle', gain: 0.17 }); tone(2430, { at: t, dur: 0.25, gain: 0.09 }); }); steps(0.75, 7, 0.1, 230); },
  'vivekananda-school': () => { beats(4, 0.25, (t, i) => click(t, i % 2 ? 1900 : 2500, 0.24)); ringer(1.05, 0.55, 1700); },
  // Food and stays
  'durga-prasad': () => { sizzle(1, 0, 3300); beats(2, 0.18, (t) => { hiss({ at: t, dur: 0.13, from: 3000, to: 5200, gain: 0.18 }); clink(t + 0.05, 1500); }, 1.05); },
  'all-season': () => { hiss({ dur: 1.3, from: 220, to: 520, gain: 0.24 }); beats(5, 0.22, (t) => { hiss({ at: t, dur: 0.15, from: 900, to: 2700, gain: 0.18 }); clink(t + 0.08, 820); }, 0.15); },
  rasapaka: () => beats(2, 0.65, (t, i) => { hiss({ at: t, dur: 0.5, from: 900 + i * 300, to: 2500 + i * 500, gain: 0.17 }); clink(t + 0.52, 1650 + i * 350); }),
  santrupthi: () => { sizzle(0.8, 0, 2400); bubbles(0.1, 5); clink(1.05, 1180); },
  samudra: () => { beats(2, 0.32, (t) => hiss({ at: t, dur: 0.16, from: 700, to: 420, gain: 0.2 })); beats(3, 0.13, (t) => clink(t, 2050), 0.75); },
  'southern-residency': () => { beats(10, 0.075, (t, i) => click(t, 520 + (i % 2) * 180, 0.15)); tone(1568, { at: 0.9, dur: 0.8, gain: 0.17 }); tone(3136, { at: 0.9, dur: 0.4, gain: 0.06 }); },
  // River and sports grounds
  'junior-college-ground': () => { thud(0.1, 420, 0.4); click(0.1, 1900, 0.35); hiss({ at: 0.45, dur: 1.1, from: 600, to: 1300, gain: 0.24 }); },
  'tennis-ground': () => { const hit = (t, f) => { thud(t, f, 0.36); tone(f * 2.4, { at: t, dur: 0.07, gain: 0.1 }); }; hit(0, 340); thud(0.4, 180, 0.22); hit(0.75, 390); },
  'kvg-ground': () => { beats(8, 0.045, (t, i) => tone(i % 2 ? 2800 : 2600, { at: t, dur: 0.045, type: 'triangle', gain: 0.1 })); thud(0.7, 155, 0.5); hiss({ at: 0.7, dur: 0.09, from: 900, to: 400, gain: 0.25 }); },
  paichar: () => { bubbles(0, 4); water(0, 1.5); tone(3100, { at: 0.55, dur: 0.12, to: 2500, gain: 0.1 }); tone(3500, { at: 0.75, dur: 0.22, to: 2300, gain: 0.1 }); },
  // Banks
  sbi: () => { beats(15, 0.045, (t) => hiss({ at: t, dur: 0.034, from: 2500, to: 3900, gain: 0.18 })); notes([1319, 1760], 0.12, 'sine', 0.32, 0.12, 0.85); },
  'karnataka-bank': () => { beats(5, 0.12, (t, i) => clink(t, 2500 + ((i * 433) % 900))); thud(0.9, 100, 0.4); click(0.93, 1000, 0.35); click(1.08, 1700, 0.25); },
};

const VEHICLE_SOUNDS = {
  car: () => toot(440, 0.2, 0, 'square'),
  bike: () => { engine(100, 0.45); tone(620, { at: 0.35, dur: 0.14, type: 'square', gain: 0.06 }); },
  auto: () => { tone(310, { dur: 0.14, type: 'square', gain: 0.08 }); tone(270, { at: 0.17, dur: 0.2, type: 'square', gain: 0.08 }); beats(6, 0.06, (t) => thud(t, 150, 0.1), 0.1); },
  jeep: () => { engine(62, 0.6); toot(349, 0.13, 0.4, 'square'); toot(349, 0.22, 0.58, 'square'); },
  privatebus: () => notes([523, 659, 523, 659], 0.11, 'square', 0.12, 0.06),
  bus: () => toot(233, 0.6),
  truck: () => { toot(165, 0.35); toot(165, 0.5, 0.42); },
};

/** A different sound for each filter, so people can tell which group they chose. */
const FILTER_SOUNDS = {
  all: () => notes([523, 659, 784], 0.06, 'sine', 0.16, 0.12),
  transit: () => toot(330, 0.12),
  food: () => clink(0, 1900),
  health: () => heart(1),
  civic: () => stamp(0),
  education: () => tone(1480, { dur: 0.4, gain: 0.15 }),
  heritage: () => tone(660, { dur: 0.7, gain: 0.16 }),
  nature: () => birds(0, 2300),
  work: () => beats(3, 0.06, (t, i) => clink(t, 2300 + i * 250)),
};

const SOUNDS = {
  pop: () => tone(520, { dur: 0.1, to: 860, gain: 0.16 }),
  close: () => tone(620, { dur: 0.1, to: 380, gain: 0.12 }),
  sign: () => { hiss({ dur: 0.55, from: 350, to: 1300, gain: 0.18 }); tone(230, { dur: 0.5, type: 'sawtooth', to: 170, gain: 0.07 }); }, // traffic passing by
  tour: () => { tone(1568, { dur: 0.3, gain: 0.15 }); tone(1976, { at: 0.18, dur: 0.6, gain: 0.15 }); }, // the tour guide's bell
  load: (n = 0) => { thud(0, 130, 0.36); beats(5, 0.035, (t, i) => click(t, 750 + i * 90, 0.2)); tone(440 * 2 ** (Math.min(n, 12) / 12), { at: 0.08, dur: 0.14, type: 'triangle', gain: 0.15 }); },
  deliver: () => { thud(0, 100, 0.4); notes([659, 784, 1047, 1319], 0.08, 'triangle', 0.3, 0.17, 0.12); },
  bump: () => { thud(0, 60, 0.5); hiss({ dur: 0.22, from: 900, to: 250, gain: 0.24 }); },
  boost: () => { engine(80, 0.55); hiss({ dur: 0.5, from: 300, to: 1700, gain: 0.18 }); },
  tick: () => tone(880, { dur: 0.09, type: 'square', gain: 0.08 }),
  go: () => chime([523, 784, 1047], 0.08),
  over: () => chime([784, 659, 523, 659, 1047], 0.14),
};

export const play = (name, arg) => SOUNDS[name]?.(arg);
export const playPlace = (p) => PLACE_SOUNDS[p.id]?.();
export const playFilter = (id) => (FILTER_SOUNDS[id] || FILTER_SOUNDS.all)();
export const playVehicle = (type) => (VEHICLE_SOUNDS[type] || VEHICLE_SOUNDS.car)();
/** For the automated check that every place has its own sound. */
export const placeSoundSources = () => Object.fromEntries(Object.entries(PLACE_SOUNDS).map(([id, fn]) => [id, fn.toString()]));
/** Vibrate, but only after a tap: browsers block it (and log a warning) before then. */
export const buzz = (pattern) => navigator.userActivation?.hasBeenActive !== false && navigator.vibrate?.(pattern);
export const soundOn = () => on;
export function toggleSound() {
  on = !on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // The choice still applies to this visit.
  }
  if (on) play('pop');
  return on;
}
