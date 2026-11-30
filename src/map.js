/**
 * Illustrated map of Sullia town.
 * Camera, clustering and landmark physics follow the Puttur City map. Traffic is in
 * map-traffic.js, scenery in map-art.js, miniatures in landmark-art.js and the game
 * in easter-egg.js.
 */
import siteConfig from '../site.config.json';
import geo from '../data/map_geo.json';
import mapData from '../data/map_places.json';
import { initAnalytics, trackEvent } from './analytics.js';
import { initEasterEgg } from './easter-egg.js';
import { getLang, initLang, LOCAL_LANG, pickText, setLang } from './i18n.js';
import { LANDMARK_ART } from './landmark-art.js';
import { buildBaseSvg, buildLifeSvg } from './map-art.js';
import { buzz, placeSoundSources, play, playFilter, playPlace, playVehicle, soundOn, toggleSound } from './map-audio.js';
import { createTraffic } from './map-traffic.js';
import { buildRoadGraph, buildRouteSampler } from './tour-router.js';

const TEXT = {
  en: {
    back: 'Sullia City', badge: 'Town Map', tour: 'Tour', tilt: 'Tilt', filter: 'Filter places', all: 'All places', next: 'Next', stop: 'Stop',
    hintAll: 'Drag to explore. Tap a place or a vehicle.', hintSome: (a, b) => `Showing ${a} of ${b} places. Zoom in or tap +N.`, hintShort: (a, b) => `${a} of ${b} places. Tap +N.`,
    directions: 'Directions ↗', nextPlace: 'Next place →', source: 'Source', close: 'Close', call: 'Call', hours: 'Listed hours', phone: 'Phone', website: 'Website', open: 'Open', nearby: 'Nearby', via: 'from', signSub: 'Open map', signLabel: (c) => `Towards ${c}. Opens the ${c} map in a new tab.`, location: 'Location', away: 'away', more: 'more places nearby',
    driving: (n, i, t) => `🚗 To ${n} · ${i}/${t}`, parked: (n, i, t) => `📍 ${n} · ${i}/${t}`,
    locating: 'Finding your location…', noGps: "Couldn't get your location. Check your browser's location permission.", outside: "You're outside this map.", here: "You're here",
    noTilt: 'Tilt needs a phone with motion access turned on.', soundOn: 'Sound on', soundOff: 'Sound off',
  },
  local: {
    back: 'ಸುಳ್ಯ ಸಿಟಿ', badge: 'ನಗರ ನಕ್ಷೆ', tour: 'ಪ್ರವಾಸ', tilt: 'ಓರೆ', filter: 'ಸ್ಥಳಗಳನ್ನು ಆರಿಸಿ', all: 'ಎಲ್ಲಾ ಸ್ಥಳಗಳು', next: 'ಮುಂದೆ', stop: 'ನಿಲ್ಲಿಸಿ',
    hintAll: 'ಎಳೆದು ನೋಡಿ. ಸ್ಥಳ ಅಥವಾ ವಾಹನ ಒತ್ತಿ.', hintSome: (a, b) => `${b}ರಲ್ಲಿ ${a} ಸ್ಥಳಗಳು. ಜೂಮ್ ಮಾಡಿ ಅಥವಾ +N ಒತ್ತಿ.`, hintShort: (a, b) => `${a}/${b} ಸ್ಥಳಗಳು. +N ಒತ್ತಿ.`,
    directions: 'ದಾರಿ ತೋರಿಸಿ ↗', nextPlace: 'ಮುಂದಿನ ಸ್ಥಳ →', source: 'ಮೂಲ', close: 'ಮುಚ್ಚಿ', call: 'ಕರೆ', hours: 'ಸಮಯ (ಪಟ್ಟಿಯಂತೆ)', phone: 'ಫೋನ್', website: 'ಜಾಲತಾಣ', open: 'ತೆರೆಯಿರಿ', nearby: 'ಹತ್ತಿರದಲ್ಲಿ', via: 'ಮೂಲ:', signSub: 'ನಕ್ಷೆ ತೆರೆಯಿರಿ', signLabel: (c) => `${c} ಕಡೆಗೆ. ${c} ನಕ್ಷೆ ಹೊಸ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ತೆರೆಯುತ್ತದೆ.`, location: 'ಸ್ಥಳದ ಮೂಲ', away: 'ದೂರ', more: 'ಹತ್ತಿರದ ಇತರ ಸ್ಥಳಗಳು',
    driving: (n, i, t) => `🚗 ${n} ಕಡೆಗೆ · ${i}/${t}`, parked: (n, i, t) => `📍 ${n} · ${i}/${t}`,
    locating: 'ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…', noGps: 'ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಬ್ರೌಸರ್‌ನ ಸ್ಥಳ ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ.', outside: 'ನೀವು ಈ ನಕ್ಷೆಯ ಹೊರಗಿದ್ದೀರಿ.', here: 'ನೀವು ಇಲ್ಲಿದ್ದೀರಿ',
    noTilt: 'ಓರೆ ಸೌಲಭ್ಯಕ್ಕೆ ಚಲನೆಯ ಅನುಮತಿ ಇರುವ ಫೋನ್ ಬೇಕು.', soundOn: 'ಧ್ವನಿ ಆನ್', soundOff: 'ಧ್ವನಿ ಆಫ್',
  },
};
/**
 * Lines for vehicles: [roman spelling, Kannada script, English, Kannada meaning].
 * Arebhashe (Hone, Banne, Tindane): Kannada Wikipedia's article on Arebhashe.
 * Tulu: published phrase lists (Wikivoyage, yogish.com and raveeshkumar.com), as credited on the
 * Mangaluru map. A local speaker should still check the spellings (see BUILD_REPORT.md).
 */
const HONE = ['Hone!', 'ಹೋನೆ!', "I'll go!", 'ಹೋಗುತ್ತೇನೆ!'];
const BANNE = ['Banne!', 'ಬನ್ನೆ!', "I'll come!", 'ಬರುತ್ತೇನೆ!'];
const TINDANE = ['Tindane!', 'ತಿಂದನೆ!', "I'll eat!", 'ತಿನ್ನುತ್ತೇನೆ!'];
const POYI = ['Poyi!', 'ಪೋಯಿ!', "Let's go!", 'ಹೋಗೋಣ!'];
const ENCHA = ['Encha ullar?', 'ಎಂಚ ಉಲ್ಲರ್?', 'How are you?', 'ಹೇಗಿದ್ದೀರಿ?'];
const BALE = ['Bale, bale!', 'ಬಲೆ, ಬಲೆ!', 'Come, come!', 'ಬನ್ನಿ, ಬನ್ನಿ!'];
const VANAS = ['Vanas aanda?', 'ವಣಸ್ ಆಂಡಾ?', 'Had your meal?', 'ಊಟ ಆಯ್ತಾ?'];
const SOLMELU = ['Solmelu!', 'ಸೊಲ್ಮೆಲು!', 'Thank you!', 'ಧನ್ಯವಾದ!'];
const PHRASES = {
  car: [HONE, ENCHA, ['Daane aand?', 'ದಾನೆ ಆಂಡ್?', 'What happened?', 'ಏನಾಯ್ತು?']],
  bike: [POYI, HONE, BANNE],
  auto: [['Ir dura povondullar?', 'ಈರ್ ದೂರ ಪೋವೊಂದುಲ್ಲರ್?', 'Where are you going?', 'ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತಿದ್ದೀರಿ?'], BANNE, BALE],
  jeep: [HONE, BALE, POYI],
  privatebus: [BALE, POYI, BANNE],
  bus: [['Maatergla swaagata!', 'ಮಾತೆರೆಗ್ಲಾ ಸ್ವಾಗತ!', "Everyone's welcome!", 'ಎಲ್ಲರಿಗೂ ಸ್ವಾಗತ!'], SOLMELU],
  truck: [TINDANE, VANAS, SOLMELU],
};
const tx8 = (key) => (getLang() === LOCAL_LANG ? TEXT.local : TEXT.en)[key];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const board = geo.board;
const proj = geo.projection;
const project = (lat, lon) => ({ x: proj.offX + (lon - proj.west) * proj.cosLat * proj.scale, y: proj.offY + (proj.north - lat) * proj.scale });
const places = mapData.places.map((p) => ({ ...p, ...project(p.lat, p.lon) }));
const home = project(mapData.initialCenter.lat, mapData.initialCenter.lon);
const nameOf = (p) => pickText(p.name, p.name_local);
const labelOf = (p) => pickText(p.short || p.name, p.short_local || p.name_local);
const TOP = board.top || 0;
const isMobile = () => window.innerWidth < 720;
const isDark = () => {
  const saved = document.documentElement.dataset.theme;
  return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const viewport = $('map-viewport');
const world = $('map-world');
const landmarksLayer = $('landmarks-layer');
const placeSheet = $('place-sheet');
const fxLayer = $('fx-layer');
const toast = $('map-toast');

/* Signs to our other city maps, where NH 275 leaves the map towards Puttur and Mangaluru. Each opens that city's map page. */
const SISTERS = [
  { en: 'Puttur', kn: 'ಪುತ್ತೂರು', road: 'NH 275', url: 'https://putturcity.vercel.app/map.html', x: 112, y: 232 },
  { en: 'Mangaluru', kn: 'ಮಂಗಳೂರು', road: 'NH 275 → NH 73', url: 'https://akshithbellare.github.io/mangalorecity/map.html', x: 330, y: 190 },
].map((city) => {
  const el = document.createElement('a');
  el.className = 'sister-sign';
  el.href = city.url;
  el.target = '_blank';
  el.rel = 'noopener';
  el.style.left = `${city.x}px`;
  el.style.top = `${city.y}px`;
  el.addEventListener('click', () => play('sign'));
  return { ...city, el };
});

/* ---------- Camera ---------- */
const MIN = 0.42;
const MAX = 5.6;
const cam = { x: 0, y: 0, scale: 1 };
let flyTo = null;
let gameOn = false;

function clampCamera() {
  const { clientWidth: w, clientHeight: h } = viewport;
  const axis = (value, start, end, span, pad = Math.min(140, span * 0.25)) => {
    const [a, b] = [start * cam.scale, end * cam.scale];
    return b - a <= span ? (span - a - b) / 2 : clamp(value, span - b - pad, pad - a);
  };
  cam.x = axis(cam.x, 0, board.width, w);
  // No extra room above or below: the mapped land already runs past the last places.
  cam.y = axis(cam.y, TOP, board.height, h, 0);
}

let lastIconScale = '';
function applyCamera() {
  world.style.transform = `translate3d(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px, 0) scale(${cam.scale.toFixed(4)})`;
  // Landmarks grow a little as you zoom in, but far less than the map itself.
  const onScreen = clamp(0.95 * cam.scale ** 0.26, 0.74, 1.32) * (window.innerWidth <= 430 ? 0.8 : isMobile() ? 0.88 : 1);
  const icon = (onScreen / cam.scale).toFixed(3);
  if (icon !== lastIconScale) {
    lastIconScale = icon;
    for (const { el } of marks.values()) el.style.transform = `translate(-50%, -82%) scale(${icon})`;
    for (const { el } of SISTERS) el.style.transform = `translate(-50%, -100%) scale(${icon})`;
    const bubble = String(1 / cam.scale);
    fxLayer.style.setProperty('--bubble-scale', bubble);
    $('user-location-layer').style.setProperty('--icon-scale', bubble);
  }
}

function setCamera(x, y, scale) {
  flyTo = null;
  cam.scale = clamp(scale, MIN, MAX);
  cam.x = viewport.clientWidth / 2 - x * cam.scale;
  cam.y = viewport.clientHeight / 2 - y * cam.scale;
  clampCamera();
  applyCamera();
}

function centerOn(x, y, scale = cam.scale, { animate = true, top = 0, bottom = 0 } = {}) {
  const s = clamp(scale, MIN, MAX);
  const target = { x: viewport.clientWidth / 2 - x * s, y: top + (viewport.clientHeight - top - bottom) / 2 - y * s, scale: s };
  velocity.x = 0;
  velocity.y = 0;
  if (animate && !reducedMotion) {
    flyTo = target;
    return;
  }
  flyTo = null;
  Object.assign(cam, target);
  clampCamera();
  applyCamera();
  cluster(true);
  updateVisible(true);
}

function zoomAt(factor, sx, sy) {
  const next = clamp(cam.scale * factor, MIN, MAX);
  cam.x = sx - ((sx - cam.x) * next) / cam.scale;
  cam.y = sy - ((sy - cam.y) * next) / cam.scale;
  cam.scale = next;
  flyTo = null;
  clampCamera();
  applyCamera();
  cluster();
  updateVisible();
}

const wide = project(mapData.desktopView.lat, mapData.desktopView.lon);
/** Wide screens open far enough out to show every iconic place. Phones open on the town centre. */
const homeView = (animate) => (isMobile() ? centerOn(home.x, home.y, mapData.mobileZoom, { animate })
  : centerOn(wide.x, wide.y, Math.min(mapData.desktopView.zoom, (viewport.clientHeight - 230) / 1080), { animate, top: 70 }));
const toWorld = (sx, sy) => ({ x: (sx - cam.x) / cam.scale, y: (sy - cam.y) / cam.scale });

/* ---------- Landmarks, with +N grouping ---------- */
const marks = new Map(); // place id -> { el, body, label, badge }
const visible = new Set();
const groups = new Map(); // shown place id -> the places grouped under it
let category = 'all';
let gameBuyer = null; // the place ordering areca nut in the game, which is never grouped
const MAJOR = 14; // the highest-ranked places may sit closer together. Iconic ones are never grouped with each other
let selectedId = null;
let clusteredAt = 0;
let clusteredKey = '';
const inCategory = () => places.filter((p) => category === 'all' || p.categories.includes(category));

function renderLandmarks() {
  landmarksLayer.innerHTML = '';
  places.forEach((p, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'landmark';
    el.dataset.id = p.id;
    el.dataset.category = p.category;
    el.style.setProperty('--x', `${p.x.toFixed(1)}px`);
    el.style.setProperty('--y', `${p.y.toFixed(1)}px`);
    el.style.setProperty('--idle-delay', `${(i * 0.31).toFixed(2)}s`);
    el.innerHTML = `<span class="landmark-stage"><span class="landmark-physics">
      <span class="landmark-icon-wrap">${LANDMARK_ART[p.art]}<span class="cluster-badge" hidden></span></span>
      <span class="landmark-label"><span class="landmark-dot"></span><span class="landmark-label-text"></span></span></span></span>`;
    landmarksLayer.append(el);
    marks.set(p.id, { el, body: el.querySelector('.landmark-physics'), label: el.querySelector('.landmark-label-text'), badge: el.querySelector('.cluster-badge') });
  });
}

function cluster(force = false) {
  const key = `${category}|${selectedId}`;
  if (!force && key === clusteredKey && Math.abs(cam.scale / clusteredAt - 1) < 0.03) return;
  clusteredAt = cam.scale;
  clusteredKey = key;
  const pinned = (p) => Number(p.id === selectedId || p.id === gameBuyer);
  const active = inCategory().sort((a, b) => pinned(b) - pinned(a) || a.rank - b.rank);
  // Allow for wide name labels: places side by side need more room than stacked ones.
  const spread = (isMobile() ? 0.84 : 1) * clamp(1.12 - cam.scale * 0.09, 0.72, 1.1) * (category === 'all' ? 1 : 0.85);
  const [needX, needY] = [172 * spread, 112 * spread];
  groups.clear();
  for (const p of active) {
    let host = null;
    let best = 1;
    for (const id of groups.keys()) {
      const a = groups.get(id)[0];
      const tight = category !== 'all' ? 1 : p.iconic && a.iconic ? 0.4 : p.rank < MAJOR && a.rank < MAJOR ? 0.66 : 1;
      const d = Math.hypot(((p.x - a.x) * cam.scale) / (needX * tight), ((p.y - a.y) * cam.scale) / (needY * tight));
      if (d < best) {
        best = d;
        host = id;
      }
    }
    if (host) groups.get(host).push(p);
    else groups.set(p.id, [p]);
  }
  const ids = new Set(active.map((p) => p.id));
  for (const p of places) {
    const { el, badge } = marks.get(p.id);
    const members = groups.get(p.id);
    el.classList.toggle('is-filtered-out', !ids.has(p.id));
    el.classList.toggle('is-clustered', ids.has(p.id) && !members);
    if (!members) {
      visible.delete(p.id);
      el.classList.remove('is-visible');
      el.tabIndex = -1;
      continue;
    }
    el.tabIndex = 0;
    const extra = members.length - 1;
    badge.hidden = extra === 0;
    badge.textContent = `+${extra}`;
    el.setAttribute('aria-label', extra ? `${nameOf(p)}, ${extra} ${tx8('more')}` : nameOf(p));
  }
  const hint = groups.size < active.length ? tx8(isMobile() ? 'hintShort' : 'hintSome')(groups.size, active.length) : tx8('hintAll');
  $('map-hint').textContent = hint;
}

function updateVisible(first = false) {
  const { clientWidth: w, clientHeight: h } = viewport;
  const entering = [];
  for (const id of groups.keys()) {
    const p = groups.get(id)[0];
    const sx = p.x * cam.scale + cam.x;
    const sy = p.y * cam.scale + cam.y;
    const margin = visible.has(id) ? 110 : 50;
    const inside = sx > -margin && sx < w + margin && sy > -margin && sy < h + margin;
    if (inside === visible.has(id)) continue;
    const { el, body } = marks.get(id);
    if (inside) {
      visible.add(id);
      body.style.transform = lean.css;
      el.style.setProperty('--pop-delay', `${Math.min(entering.length * (first ? 60 : 40), 420)}ms`);
      entering.push(el);
    } else {
      visible.delete(id);
      el.classList.remove('is-visible');
    }
  }
  if (entering.length) {
    void landmarksLayer.offsetWidth; // restart the pop-in animation
    entering.forEach((el) => el.classList.add('is-visible'));
  }
}

function expandGroup(id) {
  const members = groups.get(id);
  const mid = (k) => members.reduce((s, p) => s + p[k], 0) / members.length;
  play('pop');
  centerOn(mid('x'), mid('y'), Math.max(cam.scale * 1.75, 2.1));
}

/* ---------- Effects and place card ---------- */
let toastTimer = 0;
function showToast(msg, ms = 3200) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, ms);
}

function bubble(x, y, text, meaning = '') {
  const el = document.createElement('span');
  el.className = 'honk-bubble';
  el.textContent = text;
  if (meaning) {
    const small = document.createElement('small');
    small.textContent = meaning;
    el.append(small);
  }
  el.style.setProperty('--hx', `${x.toFixed(1)}px`);
  el.style.setProperty('--hy', `${y.toFixed(1)}px`);
  fxLayer.append(el);
  setTimeout(() => el.remove(), 2400);
}

let lastLine = null;
function honk(type, x, y) {
  const lines = PHRASES[type] || PHRASES.car;
  const fresh = lines.filter((l) => l !== lastLine);
  lastLine = (fresh.length ? fresh : lines)[Math.floor(Math.random() * (fresh.length || lines.length))];
  const [roman, script, en, kn] = lastLine;
  bubble(x, y, pickText(roman, script), pickText(en, kn));
  traffic.wake();
  playVehicle(type);
  buzz(12);
}

function sparkle(id) {
  const host = marks.get(id).el.querySelector('.landmark-icon-wrap');
  const add = (cls, vars = {}) => {
    const el = document.createElement('span');
    el.className = cls;
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
    host.append(el);
    setTimeout(() => el.remove(), 800);
  };
  add('fx-ring');
  ['#ffd166', '#ff6b6b', '#4ecdc4', '#ffffff', '#ffd166', '#5fc9c2', '#ff9f6b', '#ffffff'].forEach((color, i) => {
    const angle = (Math.PI * i) / 4 + Math.random() * 0.4;
    const far = 32 + Math.random() * 26;
    add('fx-spark', { '--dx': `${Math.cos(angle) * far}px`, '--dy': `${Math.sin(angle) * far - 14}px`, '--spark-color': color });
  });
}

function select(id) {
  const p = places.find((q) => q.id === id);
  if (!p) return;
  if (category !== 'all' && !p.categories.includes(category)) setCategory('all');
  marks.get(selectedId)?.el.classList.remove('is-selected');
  selectedId = id;
  cluster(true);
  updateVisible();
  const { el } = marks.get(id);
  el.classList.remove('is-tapped');
  void el.offsetWidth;
  el.classList.add('is-selected', 'is-tapped');
  setTimeout(() => el.classList.remove('is-tapped'), 600);
  sparkle(id);
  playPlace(p);
  buzz(14);
  renderSheet(p);
  const top = isMobile() ? document.querySelector('.map-topbar').offsetHeight + 40 : 0; // the drawing stands above its map point, so aim a little lower
  centerOn(p.x, p.y, Math.max(cam.scale, isMobile() ? 1.9 : 2.2), { top, bottom: isMobile() ? placeSheet.offsetHeight + 12 : 0 });
  trackEvent('map_place_select', { id, source: tour.active ? 'tour' : 'tap' });
}

let userAt = null;
function kmBetween(a, b) {
  const rad = Math.PI / 180;
  return 6371 * Math.hypot((a.lat - b.lat) * rad, (a.lon - b.lon) * rad * Math.cos(a.lat * rad));
}
const kmText = (km) => (km < 0.05 ? '< 50 m' : km < 1 ? `${Math.max(1, Math.round(km * 10)) * 100} m` : `${km.toFixed(1)} km`);
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const PUBLISHERS = {
  'en.wikipedia.org': 'Wikipedia', 'kn.wikipedia.org': 'Wikipedia (Kannada)', 'openstreetmap.org': 'OpenStreetMap', 'kgis.ksrsac.in': 'KGIS',
  'dkpolice.karnataka.gov.in': 'Dakshina Kannada Police', 'dioceseofmangalore.com': 'Diocese of Mangalore', 'deccanherald.com': 'Deccan Herald',
  'srikateeltravels.com': 'Sri Kateel Travels', 'justdial.com': 'Justdial', 'restaurant-guru.in': 'Restaurant Guru', 'en.wikivoyage.org': 'Wikivoyage', 'newskarnataka.com': 'News Karnataka', 'tripadvisor.com': 'Tripadvisor',
};
function credit(url, label) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return `<a class="sheet-source" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}: ${esc(PUBLISHERS[host] || host)} ↗</a>`;
}

function renderSheet(p) {
  const cat = mapData.categories.find((c) => c.id === (category !== 'all' && p.categories.includes(category) ? category : p.category));
  const away = userAt ? ` · ${kmText(kmBetween(userAt, p))} ${tx8('away')}` : '';
  const tips = p.tips.filter((tip) => !tip.until || tip.until >= todayIST());
  const near = places.filter((q) => q !== p).map((q) => ({ q, km: kmBetween(p, q) })).sort((a, b) => a.km - b.km).slice(0, 3);
  const tel = p.phone ? `tel:${p.phone.replace(/[^+\d]/g, '')}` : '';
  const row = (icon, label, value) => `<li><span aria-hidden="true">${icon}</span><div><small>${esc(label)}</small>${value}</div></li>`;
  const rows = [
    p.hours && row('🕒', `${tx8('hours')}, ${tx8('via')} ${p.hoursSource}`, `<b>${esc(pickText(p.hours.en, p.hours.kn))}</b>`),
    p.phone && row('📞', tx8('phone'), `<a href="${esc(tel)}">${esc(p.phone)}</a>`),
    p.website && row('🌐', tx8('website'), `<a href="${esc(p.website)}" target="_blank" rel="noopener noreferrer">${esc(new URL(p.website).hostname.replace('www.', ''))} ↗</a>`),
  ].filter(Boolean);
  placeSheet.innerHTML = `
    <div class="sheet-head">
      <span class="sheet-art" aria-hidden="true">${LANDMARK_ART[p.art]}</span>
      <div><p class="sheet-kicker">${esc(pickText(cat.label, cat.label_local))}${away}</p><h2 class="sheet-title">${esc(nameOf(p))}</h2></div>
      <button type="button" class="mc-close" data-act="close" aria-label="${esc(tx8('close'))}">×</button>
    </div>
    <div class="sheet-body" tabindex="0">
      <p class="sheet-tagline">${esc(pickText(p.description, p.description_local))}</p>
      <div class="sheet-tags">${p.tags.map((g) => `<span class="sheet-tag">${esc(pickText(g.en, g.kn))}</span>`).join('')}</div>
      ${tips.length ? `<ul class="sheet-tips">${tips.map((tip) => `<li>${esc(pickText(tip.en, tip.kn))}</li>`).join('')}</ul>` : ''}
      ${rows.length ? `<ul class="sheet-rows">${rows.join('')}</ul>` : ''}
      <p class="sheet-near-title">${esc(tx8('nearby'))}</p>
      <div class="sheet-near">${near.map(({ q, km }) => `<button type="button" data-near="${esc(q.id)}">${esc(labelOf(q))} <small>${kmText(km)}</small></button>`).join('')}</div>
      ${credit(p.sourceUrl, tx8('source'))}${p.locationUrl && p.locationUrl !== p.sourceUrl ? credit(p.locationUrl, tx8('location')) : ''}
    </div>
    <div class="sheet-actions">
      <a class="sheet-btn sheet-btn--primary" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener noreferrer">${esc(tx8('directions'))}</a>
      ${tel ? `<a class="sheet-btn sheet-btn--call" href="${esc(tel)}">${esc(tx8('call'))}</a>` : ''}
      <button type="button" class="sheet-btn" data-act="next">${esc(tx8('nextPlace'))}</button>
    </div>`;
  placeSheet.inert = false;
  placeSheet.classList.add('is-open');
  document.body.classList.add('has-sheet-open');
}

function closeSheet() {
  if (!selectedId && !placeSheet.classList.contains('is-open')) return;
  marks.get(selectedId)?.el.classList.remove('is-selected');
  selectedId = null;
  placeSheet.classList.remove('is-open');
  placeSheet.inert = true;
  document.body.classList.remove('has-sheet-open');
  cluster(true);
  updateVisible();
}

function setCategory(id) {
  category = id;
  renderFilters();
  cluster(true);
  updateVisible(true);
}

/* Wide screens show every category. Phones get one button that opens a menu, as on the Puttur map. */
let filterOpen = false;
function toggleFilter(open) {
  if (filterOpen === open) return;
  filterOpen = open;
  $('mobile-filter').classList.toggle('is-open', open);
  document.querySelector('.map-topbar').classList.toggle('is-filter-open', open);
  $('mobile-filter-trigger').setAttribute('aria-expanded', String(open));
  $('mobile-filter-panel').hidden = !open;
}

function renderFilters() {
  toggleFilter(false);
  const options = [{ id: 'all', label: tx8('all') }, ...mapData.categories];
  const name = (c) => esc(pickText(c.label, c.label_local));
  const count = (c) => (c.id === 'all' ? places : places.filter((p) => p.categories.includes(c.id))).length;
  const current = options.find((c) => c.id === category);
  $('mobile-filter').innerHTML = `
    <div class="mobile-filter-bar">
      <button type="button" id="mobile-filter-trigger" class="mobile-filter-trigger${category === 'all' ? '' : ' is-filtered'}" aria-expanded="false" aria-controls="mobile-filter-panel">
        <svg class="mobile-filter-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        <span class="mobile-filter-label">${name(current)}</span><span class="mobile-filter-badge">${count(current)}</span>
        <svg class="mobile-filter-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      ${category === 'all' ? '' : `<button type="button" class="mobile-filter-clear" data-cat="all" aria-label="${esc(tx8('all'))}">×</button>`}
    </div>
    <div id="mobile-filter-panel" class="mobile-filter-panel" role="group" aria-label="${esc(tx8('filter'))}" hidden><div class="mobile-filter-grid">${options.map((c) => `
      <button type="button" class="mobile-filter-opt${c.id === 'all' ? ' mobile-filter-opt--all' : ''}${c === current ? ' is-active' : ''}" data-cat="${c.id}" aria-pressed="${c === current}">
        <span class="mobile-filter-opt-label">${name(c)}</span><span class="mobile-filter-opt-count">${count(c)}</span></button>`).join('')}</div></div>`;
  const strip = $('filter-strip');
  strip.innerHTML = options
    .map((c) => `<button type="button" class="filter-chip" data-cat="${c.id}" aria-pressed="${category === c.id}">${esc(pickText(c.label, c.label_local))}</button>`).join('');
}

/* ---------- Dragging, pinching and tapping ---------- */
const pointers = new Map();
const velocity = { x: 0, y: 0 };
let dragged = false;
let dragging = false;
let travelled = 0;
let pinch = null;

viewport.addEventListener('pointerdown', (e) => {
  if (gameOn) return;
  flyTo = null;
  if (!pointers.size) {
    dragged = false;
    travelled = 0;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  velocity.x = 0;
  velocity.y = 0;
  dragging = pointers.size === 1;
  pinch = null;
  if (tour.active && !e.target.closest('.tour-car')) stopTour();
});
window.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev || gameOn) return;
  const [dx, dy] = [e.clientX - prev.x, e.clientY - prev.y];
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    travelled += Math.hypot(dx, dy);
    if (travelled < 7) return;
    dragged = true;
    cam.x += dx;
    cam.y += dy;
    velocity.x = velocity.x * 0.45 + dx * 0.55;
    velocity.y = velocity.y * 0.45 + dy * 0.55;
    clampCamera();
    applyCamera();
    updateVisible();
  } else if (pointers.size === 2) {
    dragged = true;
    const [a, b] = [...pointers.values()];
    const now = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (pinch) {
      cam.x += now.x - pinch.x;
      cam.y += now.y - pinch.y;
      if (pinch.d > 10) zoomAt(now.d / pinch.d, now.x, now.y);
    }
    pinch = now;
  }
});
function endPointer(e) {
  if (!pointers.delete(e.pointerId)) return;
  pinch = null;
  dragging = false;
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

viewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!gameOn) zoomAt(Math.exp(-clamp(e.deltaY, -80, 80) * 0.0032), e.clientX, e.clientY);
}, { passive: false });

viewport.addEventListener('click', (e) => {
  if (dragged || gameOn) return;
  if (e.target.closest('.sister-sign')) return;
  const mark = e.target.closest('.landmark');
  if (mark) {
    if (e.target.closest('.cluster-badge')) expandGroup(mark.dataset.id);
    else select(mark.dataset.id);
    return;
  }
  const at = toWorld(e.clientX, e.clientY);
  const sprite = e.target.closest('[data-vehicle]');
  if (sprite) {
    honk(sprite.dataset.vehicle, at.x, at.y);
    return;
  }
  // Fingers are less precise than a mouse.
  const hit = traffic.hit(at.x, at.y, (e.pointerType === 'mouse' ? 18 : 24) / cam.scale);
  if (hit) honk(hit.type, hit.x, hit.y);
  else closeSheet();
});

/* ---------- Landmarks lean when you drag or tilt ---------- */
const lean = { x: 0, y: 0, rot: 0, spin: 0, css: '' };
const tilt = { on: false, x: 0, rot: 0 };
function updateLean() {
  const moving = dragging && dragged && !gameOn;
  const targetRot = moving ? clamp(-velocity.x * 0.55, -11, 11) : tilt.rot;
  lean.spin = (lean.spin + (targetRot - lean.rot) * 0.18) * 0.76;
  lean.rot += lean.spin;
  lean.x += ((moving ? clamp(-velocity.x * 0.35, -9, 9) : tilt.x) - lean.x) * 0.2;
  lean.y += ((moving ? clamp(-velocity.y * 0.25, -7, 7) : 0) - lean.y) * 0.2;
  const css = Math.abs(lean.rot) + Math.abs(lean.x) + Math.abs(lean.y) + Math.abs(lean.spin) < 0.03 ? ''
    : `translate3d(${lean.x.toFixed(2)}px, ${lean.y.toFixed(2)}px, 0) rotate(${lean.rot.toFixed(2)}deg)`;
  if (css === lean.css) return;
  lean.css = css;
  for (const id of visible) marks.get(id).body.style.transform = css;
}
function onTilt(e) {
  tilt.rot = clamp((e.gamma || 0) * 0.35, -12, 12);
  tilt.x = clamp((e.gamma || 0) * 0.25, -9, 9);
}
async function toggleTilt() {
  const btn = $('tilt-toggle');
  if (tilt.on) {
    window.removeEventListener('deviceorientation', onTilt);
    Object.assign(tilt, { on: false, x: 0, rot: 0 });
  } else {
    try {
      if (!('DeviceOrientationEvent' in window) || !window.matchMedia('(pointer: coarse)').matches) throw new Error('no tilt');
      if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') throw new Error('denied');
      window.addEventListener('deviceorientation', onTilt);
      tilt.on = true;
    } catch {
      showToast(tx8('noTilt'));
    }
  }
  btn.setAttribute('aria-pressed', String(tilt.on));
}

/* ---------- Guided tour: a car drives the real roads between stops ---------- */
const tour = { active: false, index: 0, drive: null, timer: 0, els: null };
const ICONIC = places.filter((p) => p.iconic).map((p) => p.id);
const TOUR_STOPS = 12;
let TOUR = [];

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The tour can't reach places far from a connected road, such as the Government First Grade College. */
const MAX_ROAD_GAP = 100;
const byRoad = (p) => graph.nodes.some((n, i) => graph.inMainGroup(i) && Math.hypot(n.x - p.x, n.y - p.y) <= MAX_ROAD_GAP);

/** A new 12-stop tour each time: every iconic place, plus others from as many different categories as possible. */
function planTour() {
  const iconic = ICONIC.map((id) => places.find((p) => p.id === id));
  const others = shuffled(places.filter((p) => !p.iconic && byRoad(p)));
  const extras = [];
  for (const unique of [true, false]) {
    for (const p of others) {
      if (iconic.length + extras.length >= TOUR_STOPS) break;
      if (!extras.includes(p) && (!unique || !extras.some((q) => q.category === p.category))) extras.push(p);
    }
  }
  // Start at the KSRTC bus stand, then always drive to the nearest remaining stop.
  const start = iconic.find((p) => p.id === 'ksrtc-stand');
  const rest = [...iconic, ...extras].filter((p) => p !== start);
  const route = [start];
  while (rest.length) {
    const here = route[route.length - 1];
    rest.sort((p, q) => Math.hypot(p.x - here.x, p.y - here.y) - Math.hypot(q.x - here.x, q.y - here.y));
    route.push(rest.shift());
  }
  return route;
}

function tourOverlay() {
  if (tour.els) return tour.els;
  $('tour-layer').innerHTML = `<svg class="tour-overlay-svg" viewBox="0 0 ${board.width} ${board.height}" width="${board.width}" height="${board.height}" style="overflow:visible">
    <path class="tour-route-preview" style="stroke-width:7"/><path class="tour-route-trail" style="stroke-width:5"/>
    <g class="tour-car" data-vehicle="car"><g transform="scale(.62)"><circle class="tour-car-pulse" r="24"/><circle r="30" fill="transparent"/>
      <ellipse cy="3.500" rx="18" ry="10.500" fill="rgba(16,28,30,.28)"/><g fill="#1e2729"><rect x="-13" y="-10.500" width="7" height="3" rx="1"/><rect x="7" y="-10.500" width="7" height="3" rx="1"/><rect x="-13" y="7.500" width="7" height="3" rx="1"/><rect x="7" y="7.500" width="7" height="3" rx="1"/></g>
      <rect x="-17" y="-9" width="34" height="18" rx="6" fill="#e5484d" stroke="#fff" stroke-width="2"/><rect x="-9" y="-6.600" width="18" height="13.200" rx="3.400" fill="#bfe9ff"/><rect x="-5.500" y="-5.200" width="10.500" height="10.400" rx="2.400" fill="#f26b6f"/>
      <g fill="#fff6c4"><circle cx="16" cy="-5" r="1.900"/><circle cx="16" cy="5" r="1.900"/></g><rect class="tour-car-brake" x="-17.600" y="-6" width="2.200" height="3.800" rx="1" fill="#ff2e4c"/><rect class="tour-car-brake" x="-17.600" y="2.400" width="2.200" height="3.800" rx="1" fill="#ff2e4c"/></g></g></svg>`;
  const q = (s) => $('tour-layer').querySelector(s);
  tour.els = { preview: q('.tour-route-preview'), trail: q('.tour-route-trail'), car: q('.tour-car') };
  return tour.els;
}

function updateTourText() {
  if (!tour.active) return;
  const i = tour.drive ? tour.drive.index : tour.index;
  $('tour-status').textContent = tx8(tour.drive ? 'driving' : 'parked')(nameOf(TOUR[i]), i + 1, TOUR.length);
}

function driveTo(index, from) {
  clearTimeout(tour.timer);
  closeSheet();
  flyTo = null;
  const dest = TOUR[index % TOUR.length];
  const els = tourOverlay();
  const sampler = buildRouteSampler(from ? graph.shortestPath(from, dest) : graph.approachPath(dest, 110));
  els.preview.setAttribute('d', sampler.svgD);
  els.trail.setAttribute('d', sampler.svgD);
  const length = els.trail.getTotalLength();
  els.trail.style.strokeDasharray = String(length);
  els.car.style.display = '';
  els.car.classList.remove('is-parked');
  tour.drive = { sampler, length, index: index % TOUR.length, start: performance.now(), angle: sampler.sampleAt(0).angle, ms: reducedMotion ? 300 : clamp(1300 + sampler.totalLen * 8, 1600, 6000) };
  updateTourText();
}

function arrive() {
  tour.index = tour.drive.index;
  tour.drive = null;
  tour.els.car.classList.add('is-parked');
  select(TOUR[tour.index].id);
  updateTourText();
  tour.timer = setTimeout(() => {
    if (tour.active) driveTo(tour.index + 1, TOUR[tour.index]);
  }, 4600);
}

function moveTourCar(now) {
  const d = tour.drive;
  const raw = Math.min(1, (now - d.start) / d.ms);
  const t = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
  const at = d.sampler.sampleAt(t);
  d.angle += (((at.angle - d.angle + 540) % 360) - 180) * 0.22;
  tour.els.car.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${d.angle.toFixed(1)})`);
  tour.els.trail.style.strokeDashoffset = String((1 - t) * d.length);
  const s = isMobile() ? 1.9 : 2.3;
  cam.scale += (s - cam.scale) * 0.08;
  cam.x += (viewport.clientWidth / 2 - at.x * cam.scale - cam.x) * 0.13;
  cam.y += (viewport.clientHeight / 2 - at.y * cam.scale - cam.y) * 0.13;
  clampCamera();
  if (raw >= 1) arrive();
}

function startTour() {
  game.stop();
  setCategory('all');
  TOUR = planTour();
  tour.active = true;
  $('tour-bar').hidden = false;
  $('tour-toggle').setAttribute('aria-pressed', 'true');
  play('tour');
  driveTo(0, null);
  trackEvent('map_tour_start', { page: 'map' });
}

function stopTour() {
  if (!tour.active) return;
  clearTimeout(tour.timer);
  Object.assign(tour, { active: false, drive: null });
  $('tour-bar').hidden = true;
  $('tour-toggle').setAttribute('aria-pressed', 'false');
  tour.els.car.style.display = 'none';
  tour.els.preview.setAttribute('d', '');
  tour.els.trail.setAttribute('d', '');
}

/* ---------- Main loop ---------- */
let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (document.hidden) return;

  const before = cam.scale;
  let moved = false;
  if (gameOn) {
    game.frame(dt, now);
    cluster();
    updateVisible();
  } else if (tour.drive) {
    moveTourCar(now);
    moved = true;
  } else if (flyTo) {
    const k = 1 - 0.86 ** (dt * 60);
    for (const key of ['x', 'y', 'scale']) cam[key] += (flyTo[key] - cam[key]) * k;
    if (Math.abs(flyTo.x - cam.x) + Math.abs(flyTo.y - cam.y) < 0.8 && Math.abs(flyTo.scale - cam.scale) < 0.003) {
      Object.assign(cam, flyTo);
      flyTo = null;
    }
    clampCamera();
    moved = true;
  } else if (!pointers.size && Math.abs(velocity.x) + Math.abs(velocity.y) > 0.15) {
    cam.x += velocity.x * dt * 60;
    cam.y += velocity.y * dt * 60;
    velocity.x *= 0.91 ** (dt * 60);
    velocity.y *= 0.91 ** (dt * 60);
    clampCamera();
    moved = true;
  }
  if (moved) {
    applyCamera();
    if (cam.scale !== before) cluster();
    updateVisible();
  }
  updateLean();
  traffic.frame(dt);
}

/* ---------- Text and buttons ---------- */
function syncSound() {
  const btn = $('sound-toggle');
  btn.classList.toggle('is-muted', !soundOn());
  btn.setAttribute('aria-pressed', String(soundOn()));
  btn.setAttribute('aria-label', tx8(soundOn() ? 'soundOn' : 'soundOff'));
}

function renderText() {
  for (const [id, key] of [['back-label', 'back'], ['map-badge', 'badge'], ['tour-label', 'tour'], ['tilt-label', 'tilt'], ['tour-next', 'next'], ['tour-stop', 'stop']]) $(id).textContent = tx8(key);
  $('lang-toggle').textContent = getLang() === LOCAL_LANG ? 'EN' : siteConfig.localLangLabel;
  $('map-base-layer').innerHTML = buildBaseSvg(geo, { project, isLocal: getLang() === LOCAL_LANG, places });
  for (const p of places) marks.get(p.id).label.textContent = labelOf(p);
  for (const { el, en, kn, road } of SISTERS) {
    el.innerHTML = `<span class="sister-board"><b>← ${esc(pickText(en, kn))}</b><small>${esc(road)}</small><em>${esc(tx8('signSub'))} ↗</em></span><i></i>`;
    el.setAttribute('aria-label', tx8('signLabel')(pickText(en, kn)));
  }
  renderFilters();
  cluster(true);
  updateTourText();
  syncSound();
  if (selectedId) renderSheet(places.find((p) => p.id === selectedId));
  game?.refreshText();
}

document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#mobile-filter')) toggleFilter(false);
});
document.querySelector('.map-topbar').addEventListener('click', (e) => {
  if (e.target.closest('#mobile-filter-trigger')) {
    if (!filterOpen) closeSheet();
    toggleFilter(!filterOpen);
    return;
  }
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  const onPhone = Boolean(chip.closest('#mobile-filter'));
  closeSheet();
  setCategory(chip.dataset.cat);
  (onPhone ? $('mobile-filter-trigger') : $('filter-strip').querySelector('[aria-pressed="true"]')).focus({ preventScroll: true });
  playFilter(category);
  const list = inCategory();
  if (category === 'all') {
    homeView(true);
    return;
  }
  // Zoom out enough to show the whole category.
  const [xs, ys] = [list.map((p) => p.x), list.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fit = Math.min((viewport.clientWidth - 200) / (x1 - x0 || 1), (viewport.clientHeight - 330) / (y1 - y0 || 1));
  centerOn((x0 + x1) / 2, (y0 + y1) / 2, clamp(fit, MIN, 2), { top: 70 });
});
placeSheet.addEventListener('click', (e) => {
  const near = e.target.closest('[data-near]')?.dataset.near;
  if (near) {
    stopTour();
    select(near);
    return;
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'close') {
    play('close');
    stopTour();
    closeSheet();
  } else if (act === 'next') {
    stopTour();
    const list = inCategory();
    select(list[(list.findIndex((p) => p.id === selectedId) + 1) % list.length].id);
  }
});
let swipeY = null;
placeSheet.addEventListener('touchstart', (e) => {
  swipeY = placeSheet.scrollTop <= 0 ? e.touches[0].clientY : null;
}, { passive: true });
placeSheet.addEventListener('touchend', (e) => {
  if (swipeY !== null && e.changedTouches[0].clientY - swipeY > 60) closeSheet();
  swipeY = null;
});

const zoomButton = (factor) => {
  play('pop');
  const c = toWorld(viewport.clientWidth / 2, viewport.clientHeight / 2);
  centerOn(c.x, c.y, (flyTo?.scale || cam.scale) * factor);
};
$('zoom-in').addEventListener('click', () => zoomButton(1.4));
$('zoom-out').addEventListener('click', () => zoomButton(0.7));
$('recenter').addEventListener('click', () => {
  stopTour();
  closeSheet();
  play('pop');
  homeView(true);
});
$('tour-toggle').addEventListener('click', () => (tour.active ? stopTour() : startTour()));
$('tour-next').addEventListener('click', () => {
  if (!tour.active) return;
  if (tour.drive) tour.drive.start = -Infinity; // finish this drive now
  else driveTo(tour.index + 1, TOUR[tour.index]);
});
$('tour-stop').addEventListener('click', stopTour);
$('tilt-toggle').addEventListener('click', toggleTilt);
$('sound-toggle').addEventListener('click', () => {
  toggleSound();
  syncSound();
});
$('lang-toggle').addEventListener('click', () => {
  setLang(getLang() === LOCAL_LANG ? 'en' : LOCAL_LANG);
  renderText();
});
$('theme-toggle').addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(`${siteConfig.storagePrefix}:theme`, next);
  } catch {
    // Storage can be blocked; the theme still changes for this visit.
  }
  play('pop');
});
$('locate-me').addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast(tx8('noGps'));
    return;
  }
  showToast(tx8('locating'));
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const p = project(coords.latitude, coords.longitude);
    if (p.x < 0 || p.y < TOP || p.x > board.width || p.y > board.height) {
      showToast(tx8('outside'));
      return;
    }
    userAt = { lat: coords.latitude, lon: coords.longitude };
    $('user-location-layer').innerHTML = `<div class="mc-you" style="left:${p.x}px;top:${p.y}px"></div>`;
    showToast(tx8('here'));
    centerOn(p.x, p.y, 2.4);
  }, () => showToast(tx8('noGps')), { enableHighAccuracy: true, timeout: 10000 });
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !gameOn) {
    if (filterOpen) {
      toggleFilter(false);
      $('mobile-filter-trigger').focus();
    } else closeSheet();
  }
});
window.addEventListener('resize', () => {
  clampCamera();
  applyCamera();
  cluster(true);
  updateVisible();
});

/* ---------- Start ---------- */
initAnalytics();
initLang();
placeSheet.inert = true;
world.style.width = `${board.width}px`;
world.style.height = `${board.height}px`;

// Main roads only: side streets would slow the tour and scatter the traffic.
const graph = buildRoadGraph({ roads: { ...geo.roads, local: [] } });
$('map-life-layer').innerHTML = buildLifeSvg(geo, { project });
if (reducedMotion) $('map-life-layer').querySelector('svg').pauseAnimations();
const traffic = createTraffic({
  canvas: $('traffic-canvas'),
  graph,
  signals: geo.signals || [],
  center: home,
  bounds: { width: board.width, height: board.height, top: TOP },
  isDark,
  // Looking at a place: a card is open, a category is chosen, or a place is hovered or focused.
  isFocused: () => Boolean(selectedId || category !== 'all' || hoveredPlace),
  getView: () => ({ tx: cam.x, ty: cam.y, scale: cam.scale, width: viewport.clientWidth, height: viewport.clientHeight }),
});

let hoveredPlace = null;
if (window.matchMedia('(hover: hover)').matches) {
  landmarksLayer.addEventListener('pointerover', (e) => {
    hoveredPlace = e.target.closest('.landmark');
  });
  landmarksLayer.addEventListener('pointerout', (e) => {
    hoveredPlace = e.relatedTarget?.closest?.('.landmark') || null;
  });
}
landmarksLayer.addEventListener('focusin', (e) => {
  if (e.target.matches(':focus-visible')) hoveredPlace = e.target;
});
landmarksLayer.addEventListener('focusout', () => {
  hoveredPlace = null;
});

for (const { el, en } of SISTERS) {
  el.addEventListener('click', () => trackEvent('sister_sign_click', { city: en }));
  landmarksLayer.after(el);
}

let game = null;
renderLandmarks();
game = initEasterEgg({
  layerEl: $('easter-egg-layer'),
  viewport,
  toggleBtn: $('easter-egg-toggle'),
  graph,
  places,
  center: home,
  getView: () => ({ tx: cam.x, ty: cam.y, scale: cam.scale, width: viewport.clientWidth, height: viewport.clientHeight }),
  setCamera,
  isDark,
  labelOf,
  celebrate(id) {
    const { el } = marks.get(id);
    el.classList.remove('is-tapped');
    void el.offsetWidth;
    el.classList.add('is-tapped');
    setTimeout(() => el.classList.remove('is-tapped'), 600);
    sparkle(id);
    playPlace(places.find((p) => p.id === id));
  },
  setBuyer(id) {
    gameBuyer = id;
    for (const [key, { el }] of marks) el.classList.toggle('is-buyer', key === id);
    cluster(true);
    updateVisible();
  },
  onStart() {
    stopTour();
    closeSheet();
    setCategory('all');
    pointers.clear();
    gameOn = true;
  },
  onStop() {
    gameOn = false;
    homeView(true);
  },
});
renderText();
homeView(false);
requestAnimationFrame(frame);

// Links: ?place=<id>, ?category=<id>, ?tour=1 and ?debug (used by the automated checks)
const params = new URLSearchParams(window.location.search);
if (params.has('debug')) window.cityMap = { traffic, game, cam, graph, project, select, centerOn, planTour, sounds: placeSoundSources, playAll: () => places.every((p) => (playPlace(p), true)) };
if (params.get('tour') === '1') startTour();
else if (places.some((p) => p.id === params.get('place'))) select(params.get('place'));
else if (mapData.categories.some((c) => c.id === params.get('category'))) $('filter-strip').querySelector(`[data-cat="${params.get('category')}"]`).click();
