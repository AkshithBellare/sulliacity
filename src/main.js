/**
 * Sullia City home page. It only shows data saved before the site was built, so it never calls an API.
 * Reads site.config.json (enabledSections) and data/*.json. A card with no data stays hidden.
 */

import siteConfig from '../site.config.json';
import weatherData from '../data/weather.json';
import ratesData from '../data/rates.json';
import newsData from '../data/news.json';
import eventsData from '../data/events.json';
import mandiData from '../data/mandi.json';
import powerData from '../data/powercuts.json';
import emergencyData from '../data/emergency.json';
import transitData from '../data/transit.json';
import leadersData from '../data/leaders.json';
import civicData from '../data/civic.json';
import placesData from '../data/map_places.json';
import searchWards from 'virtual:ward-names';
import listCounts from 'virtual:list-counts';

import { initAnalytics, trackEvent } from './analytics.js';
import { getLang, initLang, LOCAL_LANG, pickText, setLang, t } from './i18n.js';
import { activeOrigin, shareItem, slugify } from './share.js';
import { eventPageUrl, googleCalendarUrl, icsPath } from './calendar.js';

const BASE = import.meta.env.BASE_URL; // '/' normally, '/sulliacity/' on GitHub Pages
const STORAGE_PREFIX = siteConfig.storagePrefix;
const ENABLED = siteConfig.enabledSections || {};
const EVENTS_PER_PAGE = 4;
const TONES = { power: 'power', weather: 'weather', rates: 'gold', mandi: 'mandi', events: 'event', news: 'neutral', contacts: 'sos', transit: 'event', leaders: 'mandi', civic: 'power', people: 'people' };
const CARD_ICONS = { power: 'bolt', weather: 'cloud', rates: 'fuel', mandi: 'leaf', events: 'calendar', news: 'news', contacts: 'phone', transit: 'train', leaders: 'landmark', civic: 'cone', 'civic-atlas': 'pin', trivia: 'bulb', people: 'star' };

const state = { factIndex: 0, personId: '', eventsView: 'upcoming', eventsPage: 1, transitView: 'buses', factTopic: '', peopleField: '', peopleQuery: '', peopleShown: 12, searchIndex: [] };

/* The people and facts lists are separate files from this site. They load when needed (see loadList). */
let peopleData = null;
let factsData = null;
const LISTS = {
  people: { load: () => import('../data/people.json'), use: (data) => { peopleData = data; }, draw: () => renderPeople() },
  trivia: { load: () => import('../data/facts.json'), use: (data) => { factsData = data; }, draw: () => renderTrivia() },
};
const listState = {}; // people / trivia -> 'ready' or 'failed'; not set until then
const listLoads = {};
const jump = { id: '', until: 0 };
const noteJump = (id) => Object.assign(jump, { id, until: Date.now() + 3000 });

/* Line icons shared with the Puttur City site. */
const icons = {
  wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8c2.500-2 5-2 7.500 0s5 2 7.500 0 3.500-1.500 5-1M2 13c2.500-2 5-2 7.500 0s5 2 7.500 0 3.500-1.500 5-1M2 18c2.500-2 5-2 7.500 0s5 2 7.500 0 3.500-1.500 5-1" /></svg>',
  plane: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14 3 12l1-2 7 .500L15 4c1-1.500 3-1 2.500 1L15 11l6 3-1 2-7-2-3 5H8z" /></svg>',
  phone:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>',
  leaf:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V11" /><path d="M12 11c0-4 3-7 8-7 0 5-3 7-8 7Z" /><path d="M12 14c0-3-2.5-5-7-5 0 4 2.5 5 7 5Z" /></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>',
  locate:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>',
  share:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>',
  news: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="15" height="15" rx="2" /><path d="M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-4 0M7 9h7M7 13h7M7 17h4" /></svg>',
  train: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l-2 0M8 17l-2 4M16 17l2 4" /><circle cx="9" cy="14" r=".6" /><circle cx="15" cy="14" r=".6" /></svg>',
  landmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M3 10l9-6 9 6z" /></svg>',
  cone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3h4l4.5 15h-13zM8 10h8M6.5 15h11M3 21h18" /></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 19H7a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 11a4 4 0 0 1-.5 8Z" /></svg>',
  fuel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14M3 20h13M7 8h5v4H7zM15 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0v-5l-2.5-2.5" /></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 8v8M9.5 10h5M9.5 14h5" /></svg>',
  film: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21M7.5 12h9" /></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></svg>',
};

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Only http(s) links are allowed from data files. */
const safeUrl = (url) => (/^https?:\/\//.test(String(url || '')) ? esc(url) : '');
const isEnabled = (key) => ENABLED[key] !== false;
const telHref = (phone) => `tel:${String(phone).replace(/[^+\d]/g, '')}`;
const rupees = (n, digits = 0) =>
  `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;

function fmt(value, options) {
  const d = new Date(String(value).length === 10 ? `${value}T00:00:00+05:30` : value);
  if (Number.isNaN(d.getTime())) return '';
  const locale = getLang() === LOCAL_LANG ? 'kn-IN-u-nu-latn' : 'en-IN';
  return new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', ...options }).format(d);
}
const shortDate = (v) => fmt(v, { day: 'numeric', month: 'short' });
const dateTime = (v) => fmt(v, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const clock = (v) => fmt(v, { hour: 'numeric', minute: '2-digit' });
/** Today's date in India as YYYY-MM-DD, whatever the visitor's time zone. */
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const upcomingEvents = () =>
  (eventsData?.events || [])
    .filter((e) => e.verified !== false && (e.end_date || e.date) >= todayIST())
    .sort((a, b) => a.date.localeCompare(b.date));
const upcomingOutages = () => (powerData?.outages || []).filter((o) => o.date >= todayIST());
/** Hours since a time saved in the data. Missing or unreadable times count as very old. */
const ageHours = (iso) => {
  const at = Date.parse(iso || '');
  return Number.isNaN(at) ? Infinity : (Date.now() - at) / 3600e3;
};
/** A clear label for data that hasn't been refreshed for a while. */
const staleNote = (iso, hours) => (ageHours(iso) > hours ? ` · <strong class="stale-note">${esc(t('outOfDate'))}</strong>` : '');
const WEATHER_MAX_HOURS = 72; // after this, hide the weather because it's no use
const weatherNow = () => (ageHours(weatherData?.generated_at) <= WEATHER_MAX_HOURS ? weatherData?.current : null);
/** Prices more than 30 days old aren't shown. */
const mandiRows = () => (mandiData?.commodities || []).filter((c) => ageHours(c.arrival_date) <= 24 * 30);

const weatherLabel = (code, fallback) => {
  const key = `wmo${code}`;
  const label = t(key);
  return label === key ? fallback || '' : label;
};
const aqiLabel = (category) => {
  const key = `aqi${String(category || '').replaceAll(' ', '')}`;
  const label = t(key);
  return label === key ? category : label;
};

/* ---------- Dates ---------- */
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
function relativeDay(iso) {
  const gap = daysBetween(todayIST(), iso);
  if (gap === 0) return t('today');
  if (gap === 1) return t('tomorrow');
  if (gap === -1) return t('yesterday');
  return fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' });
}
function relativeTime(value) {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 0 || minutes >= 1440) return shortDate(value);
  return minutes < 60 ? `${Math.max(1, minutes)}${t('minAgo')}` : `${Math.floor(minutes / 60)}${t('hrAgo')}`;
}

/* ---------- Sharing ---------- */
const shares = new Map();
function shareButton(key, card) {
  shares.set(key, card);
  return `<button type="button" class="share-btn" data-share="${esc(key)}" aria-label="${esc(`${t('share')}: ${card.title}`)}" title="${esc(t('share'))}">${icons.share}</button>`;
}
/** Links to the section itself, so shared links never point to a page that doesn't exist. */
const sectionUrl = (id) => `${activeOrigin()}/#${id}`;

/** Fill a card, or hide it when its section is off or it has no data. */
function card(id, key, hasData, titleKey, sub, body, side = '') {
  const el = $(id);
  if (!el) return null;
  const show = isEnabled(key) && hasData;
  el.hidden = !show;
  if (!show) {
    el.innerHTML = '';
    return null;
  }
  el.innerHTML = `
    <div class="card-head"><div>
      <div class="card-title-row"><span class="card-badge card-badge--${TONES[id] || 'neutral'}" aria-hidden="true">${icons[CARD_ICONS[id]] || ''}</span><h3 id="${id}-h" class="card-title">${esc(t(titleKey))}</h3></div>
      ${sub ? `<p class="card-sub">${sub}</p>` : ''}
    </div>${side}</div>
    ${body()}`;
  return el;
}

const tabs = (action, current, items) => `<div class="segmented" role="group">${items
  .map(([id, key]) => `<button type="button" data-tab="${action}" data-view="${id}" aria-pressed="${current === id}">${esc(t(key))}</button>`).join('')}</div>`;
const sourceLink = (url, label = t('viewSource')) =>
  safeUrl(url) ? `<a class="mc-src" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : '';

/* Readable names for the websites we credit. Anything else shows its domain. */
const PUBLISHERS = {
  'en.wikipedia.org': 'Wikipedia', 'openstreetmap.org': 'OpenStreetMap', 
  'newskarnataka.com': 'News Karnataka', 'kambala.info': 'Kambala.info', 'indiarunning.com': 'India Running', 'khanlist.com': 'KhanList',
  'dk.nic.in': 'Dakshina Kannada district', 'sulliatown.mrc.gov.in': 'Sullia Town Panchayat', 'kn.wikipedia.org': 'Wikipedia (Kannada)', 'amarasuddi.com': 'Amara Suddi', 'deccanherald.com': 'Deccan Herald', 'udayavani.com': 'Udayavani', 'dioceseofmangalore.com': 'Diocese of Mangalore', 'catholictime.com': 'CatholicTime', 'kgis.ksrsac.in': 'KGIS', 'dataspace.copernicus.eu': 'Copernicus', 'prsindia.org': 'PRS Legislative Research', 'dkpolice.karnataka.gov.in': 'Dakshina Kannada Police', 'data.gov.in': 'data.gov.in', 'india.gov.in': 'India.gov.in',
  'fathermuller.edu.in': 'Father Muller', 'census2011.co.in': 'Census 2011', 'esa-worldcover.org': 'ESA WorldCover',
};
const publisher = (url) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return PUBLISHERS[host] || host;
  } catch {
    return '';
  }
};
/** "Source: A ↗ · B ↗", with one link per publisher. */
function credits(urls) {
  const seen = new Map();
  for (const url of urls) if (safeUrl(url) && !seen.has(publisher(url))) seen.set(publisher(url), url);
  return seen.size ? `${esc(t('sourceWord'))}: ${[...seen].map(([name, url]) => sourceLink(url, name)).join(' · ')}` : '';
}
const stat = (label, value) => `<div class="mc-stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;

/* ---------- Theme ---------- */
function initTheme() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const isDark =
      document.documentElement.dataset.theme === 'dark' ||
      (!document.documentElement.dataset.theme &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const next = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}:theme`, next);
    } catch {
      // Ignore storage errors
    }
    trackEvent('theme_toggle', { theme: next });
  });
}

/* ---------- Language Switch ---------- */
function initLangSwitch() {
  const wrap = document.getElementById('lang-switch');
  if (!wrap) return;
  const syncButtons = () => {
    const active = getLang();
    wrap.querySelectorAll('button[data-lang]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.lang === active ? 'true' : 'false');
    });
  };
  syncButtons();
  wrap.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-lang]');
    if (!btn) return;
    setLang(btn.dataset.lang);
    syncButtons();
    renderAll();
    trackEvent('lang_switch', { lang: getLang() });
  });
}

/* ---------- Page labels ---------- */
function renderChrome() {
  const text = {
    'hero-title': t('todayIn'),
    'hero-kicker': `${t('region')} · ${siteConfig.pinCode}`,
    'today-date': `${fmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })} · ${t('lastUpdated')} ${dateTime([weatherData, ratesData, newsData].map((d) => d?.generated_at || '').sort().pop())}`,
    'sos-label': t('emergency'),
    'search-trigger-label': t('searchPlaceholder'),
    'g-today-h': t('todayGroup'),
    'g-help-h': t('helpGroup'),
    'g-civic-h': t('civicGroup'),
    'g-atlas-h': t('atlasGroup'),
    'g-know-h': t('knowGroup'),
    'footer-credit-label': t('madeBy'),
    'footer-line1': t('footer1'),
    'footer-line2': t('footer2'),
  };
  for (const [id, value] of Object.entries(text)) {
    if ($(id)) $(id).textContent = value;
  }
  $('search-input').placeholder = t('searchPlaceholder');
  $('search-open').setAttribute('aria-label', t('search'));
  $('search-close').setAttribute('aria-label', t('close'));
  $('sos-panel').setAttribute('aria-label', t('sosHeading'));
  document.querySelectorAll('.map-link-text').forEach((el) => {
    el.textContent = t('interactiveMap');
  });
  document.querySelectorAll('.map-link-pill').forEach((el) => {
    el.setAttribute('aria-label', t('openMap'));
    el.title = t('openMap');
  });
}

/* ---------- Today at a glance ---------- */
function eventTile() {
  const events = upcomingEvents();
  const next = events[0];
  if (!isEnabled('events') || !next) return '';
  // City events can be weeks apart, so always show the next one.
  const onToday = next.date <= todayIST();
  const more = events.length - 1;
  const time = next.start_time ? clock(`${next.date}T${next.start_time}:00+05:30`) : '';
  const venue = /registration/i.test(next.venue || '') ? '' : pickText(next.venue, next.venue_local);
  const sub = [time, venue, more ? `+${more} ${t('moreSoon')}` : ''].filter(Boolean).join(' · ');
  return `<a class="tile tile--event" href="#events"><span class="tile-label">${icons.calendar}${esc(onToday ? t('eventToday') : `${t('nextEvent')} · ${relativeDay(next.date)}`)}</span>
    <span class="tile-value tile-value--text">${esc(pickText(next.title, next.title_local))}</span><span class="tile-sub">${esc(sub)}</span></a>`;
}

function renderTodayStrip() {
  const tile = (href, tone, icon, label, value, sub) => `<a class="tile tile--${tone}" href="${href}">
    <span class="tile-label">${icons[icon]}${esc(label)}</span><span class="tile-value">${esc(value)}</span><span class="tile-sub">${esc(sub)}</span></a>`;
  const tiles = [];
  if (isEnabled('power') && powerData?.generated_at) {
    const next = upcomingOutages()[0];
    tiles.push(tile('#power', 'power', 'bolt', t('powerTile'), next ? relativeDay(next.date) : t('noneListed'), next ? `${next.start_time}–${next.end_time} · ${next.feeder}` : `${t('checked')} ${shortDate(powerData.generated_at)}`));
  }
  const c = isEnabled('weather') && weatherNow();
  if (c) {
    const day = (weatherData.daily || []).find((d) => d.date === todayIST());
    tiles.push(tile('#weather', 'weather', 'cloud', t('weatherTitle'), `${Math.round(c.temp_c)}°C`, [weatherLabel(c.weather_code, c.label), day && `${Math.round(day.temp_min_c)}° / ${Math.round(day.temp_max_c)}°`].filter(Boolean).join(' · ')));
  }
  tiles.push(eventTile());
  const crop = isEnabled('mandi') && mandiRows()[0];
  if (crop) tiles.push(tile('#mandi', 'price', 'leaf', cropName(crop), rupees(crop.modal_price), `${crop.variety} · ${shortDate(crop.arrival_date)}`));
  if (c && weatherData.aqi) tiles.push(tile('#weather', 'neutral', 'leaf', t('air'), `${t('aqiLabel')} ${weatherData.aqi.value}`, aqiLabel(weatherData.aqi.category)));
  const f = isEnabled('rates') && ratesData?.fuel;
  if (f?.petrol_inr) tiles.push(tile('#rates', 'fuel', 'fuel', t('petrol'), rupees(f.petrol_inr, 2), `${t('perLitre')} · ${t('diesel')} ${rupees(f.diesel_inr, 2)}`));
  const g = isEnabled('rates') && ratesData?.metals;
  if (g?.gold_22k_10g_inr) tiles.push(tile('#rates', 'gold', 'coin', t('gold22k'), rupees(g.gold_22k_10g_inr), `${rupees(g.gold_22k_10g_inr / 10)} ${t('perGram')}`));
  const el = $('today');
  el.innerHTML = tiles.filter(Boolean).join('');
  el.hidden = !el.children.length;
  balanceTiles();
}

// Same balancing as Puttur: fit columns at a 170px minimum, and let a text tile span two slots
// rather than leave one tile alone on the last row.
const TILE_MIN_WIDTH = 170;
const TILE_GAP = 14;
function balanceTiles() {
  const el = $('today');
  const count = el.children.length;
  if (!count) return;
  const fit = Math.max(1, Math.floor((el.clientWidth + TILE_GAP) / (TILE_MIN_WIDTH + TILE_GAP)));
  const textTile = el.querySelector('.tile--person, .tile--event');
  const layout = (units) => {
    const rows = Math.ceil(units / fit);
    const cols = Math.ceil(units / rows);
    return { cols, lonely: rows > 1 && units % cols === 1 };
  };
  let wide = false;
  let { cols } = layout(count);
  if (layout(count).lonely && textTile && fit > 2 && !layout(count + 1).lonely) {
    wide = true;
    ({ cols } = layout(count + 1));
  }
  el.style.setProperty('--tile-cols', String(cols));
  el.querySelectorAll('.tile--span2').forEach((t) => t.classList.remove('tile--span2'));
  if (wide) textTile.classList.add('tile--span2');
}

/* ---------- Sections: top links, Explore grid and footer ---------- */
const GROUPS = [
  ['g-today', 'todayGroup', [['power', 'powerTitle', 'power'], ['weather', 'weatherTitle', 'weather'], ['rates', 'ratesTitle', 'gold'], ['mandi', 'mandiTitle', 'mandi'], ['events', 'eventsTitle', 'event'], ['news', 'newsTitle', 'neutral']]],
  ['g-help', 'helpGroup', [['contacts', 'contactsTitle', 'sos'], ['transit', 'transitTitle', 'event']]],
  ['g-civic', 'civicGroup', [['leaders', 'leadersTitle', 'mandi'], ['civic', 'civicTitle', 'power']]],
  ['g-atlas', 'atlasGroup', [['civic-atlas', 'atlasTitle', 'weather']]],
  ['g-know', 'knowGroup', [['trivia', 'triviaTitle', 'mandi'], ['people', 'peopleTitle', 'people']]],
];
const visibleGroups = () => GROUPS.map(([id, key, items]) => [id, key, items.filter(([card]) => $(card) && !$(card).hidden)]).filter(([, , items]) => items.length);

function exploreLine(id) {
  const c = weatherNow();
  switch (id) {
    case 'power': return upcomingOutages()[0] ? relativeDay(upcomingOutages()[0].date) : t('noneListed');
    case 'weather': return `${Math.round(c.temp_c)}°C · ${weatherLabel(c.weather_code, c.label)}`;
    case 'rates': return `${t('petrol')} ${rupees(ratesData.fuel.petrol_inr, 2)}`;
    case 'mandi': return `${cropName(mandiRows()[0])} ${rupees(mandiRows()[0].modal_price)}`;
    case 'events': return upcomingEvents()[0] ? pickText(upcomingEvents()[0].title, upcomingEvents()[0].title_local) : t('noEvents');
    case 'news': return `${newsData.items.length} ${t('headlines')}`;
    case 'trivia': return `${listCounts.facts} ${t('factsLine')}`;
    case 'people': return `${listCounts.people} ${t('peopleLine')}`;
    default: return t({ contacts: 'contactsLine', transit: 'transitLine', leaders: 'leadersLine', civic: 'civicLine', 'civic-atlas': 'atlasLine' }[id]);
  }
}

function renderExplore() {
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>';
  $('explore').innerHTML = `
    <div class="explore-head"><h2 id="explore-h">${esc(t('exploreTitle'))}</h2><p>${esc(t('exploreSub'))}</p></div>
    <div class="explore-map-banner">
      <a class="explore-map-main" href="${BASE}map.html">
        <span class="explore-map-badge" aria-hidden="true">${icons.pin}</span>
        <span class="explore-map-copy"><span class="explore-map-kicker">${esc(t('mapKicker'))}</span><strong>${esc(t('mapTitle'))}</strong>
          <span class="explore-map-sub">${placesData.places.length} ${esc(t('mapLine'))}</span></span>
        <span class="explore-map-cta"><span>${esc(t('openMapShort'))}</span>${arrow}</span>
      </a>
      <div class="explore-map-chips">
        ${placesData.categories.map((k) => `<a class="explore-map-chip" href="${BASE}map.html?category=${esc(k.id)}">${esc(pickText(k.label, k.label_local))}</a>`).join('')}
        <a class="explore-map-chip explore-map-chip--tour" href="${BASE}map.html?tour=1"><svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none" /></svg><span>${esc(t('miniTour'))}</span></a>
      </div>
    </div>
    <ul class="explore-grid">${visibleGroups().flatMap(([, , items]) => items).map(([id, key, tone]) => `
      <li><a class="explore-card explore-card--${tone}" href="#${id}"><span class="explore-icon">${icons[CARD_ICONS[id]]}</span>
        <span class="explore-text"><strong>${esc(t(key))}</strong><span>${esc(exploreLine(id))}</span></span></a></li>`).join('')}</ul>`;
}

function syncGroupVisibilityAndNav() {
  document.querySelectorAll('main .group').forEach((group) => {
    group.hidden = !Array.from(group.querySelectorAll('.card')).some((c) => !c.hidden);
  });
  const groups = visibleGroups();
  $('section-nav').innerHTML = `<div class="section-nav-inner">${groups.map(([, , items], i) =>
    `${i ? '<span class="nav-sep" aria-hidden="true"></span>' : ''}${items.map(([id, key]) => `<a href="#${id}" data-nav="${id}">${esc(t(key))}</a>`).join('')}`).join('')}</div>`;
  $('footer-nav').innerHTML = groups.map(([gid, key, items]) => `<div class="footer-group"><a class="footer-group-title" href="#${gid}">${esc(t(key))}</a>
    ${items.map(([id, label]) => `<a href="#${id}">${esc(t(label))}</a>`).join('')}
    ${gid === 'g-help' ? `<a href="${BASE}map.html">${esc(t('mapTitle'))}</a>` : ''}${gid === 'g-atlas' ? `<a href="${BASE}atlas.html">${esc(t('openAtlas'))}</a>` : ''}</div>`).join('');
  $('section-nav').querySelector('.section-nav-inner').addEventListener('scroll', updateNavFade, { passive: true });
  updateNavFade();
  updateActiveNav();
}

function updateNavFade() {
  const inner = document.querySelector('.section-nav-inner');
  if (!inner) return;
  const max = inner.scrollWidth - inner.clientWidth;
  inner.classList.toggle('fade-left', inner.scrollLeft > 4);
  inner.classList.toggle('fade-right', max > 4 && inner.scrollLeft < max - 4);
}

let navTarget = '';
/** Highlight the section on screen. With cards side by side, the one just jumped to wins. */
function updateActiveNav() {
  const nav = $('section-nav');
  const line = nav.getBoundingClientRect().bottom + 24;
  let current = '';
  let top = -Infinity;
  for (const link of nav.querySelectorAll('[data-nav]')) {
    const r = $(link.dataset.nav).getBoundingClientRect();
    if (r.top > line || r.bottom <= line) continue;
    if (link.dataset.nav === navTarget) {
      current = navTarget;
      break;
    }
    if (r.top > top) [current, top] = [link.dataset.nav, r.top];
  }
  const inner = nav.querySelector('.section-nav-inner');
  for (const link of nav.querySelectorAll('[data-nav]')) {
    const on = link.dataset.nav === current;
    if (on && link.getAttribute('aria-current') !== 'true') {
      inner.scrollTo({ left: link.offsetLeft - (inner.clientWidth - link.offsetWidth) / 2, behavior: 'smooth' });
    }
    if (on) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

/** After a jump, briefly glow the card so it's easy to spot. */
function glow(id) {
  const el = $(id);
  if (!el?.classList.contains('card')) return;
  navTarget = id;
  el.classList.remove('card--glow');
  void el.offsetWidth;
  el.classList.add('card--glow');
  setTimeout(() => el.classList.remove('card--glow'), 1250);
}

/* ---------- Cards ---------- */
function renderPower() {
  const rows = upcomingOutages();
  const minutes = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const pct = (hm) => Math.max(0, Math.min(100, ((minutes(hm) - 360) / 840) * 100)); // the bar runs 6 am to 8 pm
  card('power', 'power', Boolean(powerData?.generated_at), 'powerTitle', `MESCOM · ${esc(t('checked'))} ${esc(dateTime(powerData?.generated_at))}${staleNote(powerData?.generated_at, 72)}`, () => `
    ${rows.length ? `<div class="outage-list">${rows.slice(0, 8).map((o) => `
      <article class="outage"><div class="outage-head"><span class="outage-feeder">${esc(o.feeder)}${o.subdivision ? ` · ${esc(o.subdivision)}` : ''}</span><span class="outage-time">${esc(relativeDay(o.date))}, ${esc(o.start_time)}–${esc(o.end_time)}</span></div>
        <div class="timeline" aria-hidden="true"><div class="timeline-fill" style="left:${pct(o.start_time).toFixed(1)}%;width:${Math.max(2, pct(o.end_time) - pct(o.start_time)).toFixed(1)}%"></div></div>
        <p class="outage-areas">${esc(o.area)}</p>${o.reason ? `<span class="chip">${esc(o.reason)}</span>` : ''}</article>`).join('')}</div>`
    : `<div class="calm-state"><strong>${esc(t('powerCalm'))}</strong><span>${esc(t('powerCalm2'))}</span></div>`}
    <p class="card-foot">${esc(t('sourceWord'))}: ${sourceLink('https://mescom.karnataka.gov.in/7/power-outages/en', 'MESCOM')}</p>`);
}

function renderWeather() {
  const c = weatherNow();
  const aqi = weatherData?.aqi;
  const days = (weatherData?.daily || []).filter((d) => d.date >= todayIST()).slice(0, 5);
  const maxRain = Math.max(10, ...days.map((d) => d.rain_mm || 0));
  const title = c ? `${Math.round(c.temp_c)}°C · ${weatherLabel(c.weather_code, c.label)}` : '';
  card('weather', 'weather', Boolean(c), 'weatherTitle', `${esc(t('siteName'))} · ${esc(t('updated'))} ${esc(dateTime(weatherData?.generated_at))}${staleNote(weatherData?.generated_at, 36)}`, () => `
    <div class="weather-now">
      <div class="weather-temp"><strong>${Math.round(c.temp_c)}°C</strong><span>${esc(weatherLabel(c.weather_code, c.label))} · ${esc(t('feelsLike'))} ${Math.round(c.apparent_temp_c)}°C</span></div>
      <div class="weather-stats"><span>${esc(t('humidity'))} <strong>${esc(c.humidity_pct)}%</strong></span><span>${esc(t('wind'))} <strong>${esc(c.wind_kmh)} km/h</strong></span>
        ${days[0] ? `<span>${esc(t('todayRain'))} <strong>${esc(days[0].rain_mm)} mm</strong></span>` : ''}
        ${aqi ? `<span title="${esc(t('usAqi'))}">${esc(t('aqiLabel'))} <strong>${esc(aqi.value)} · ${esc(aqiLabel(aqi.category))}</strong></span>` : ''}</div>
    </div>
    <div class="weather-days">${days.map((d) => `
      <div class="weather-day"><div class="weather-day-name"><strong>${esc(relativeDay(d.date))}</strong><span>${esc(weatherLabel(d.weather_code, d.label))}</span></div>
        <div class="weather-day-rain"><div class="rain-track" aria-hidden="true"><span class="rain-fill" style="width:${Math.round(((d.rain_mm || 0) / maxRain) * 100)}%"></span></div><span>${d.rain_mm > 0 ? `${esc(d.rain_mm)} mm` : `${esc(d.rain_prob_pct)}%`}</span></div>
        <div class="weather-day-temp"><span>${Math.round(d.temp_min_c)}°</span><strong>${Math.round(d.temp_max_c)}°</strong></div></div>`).join('')}</div>
    <div class="imd-box imd-box--quiet"><span>${esc(t('imdQuiet'))}</span><a href="https://mausam.imd.gov.in/responsive/districtWiseWarningGIS.php" target="_blank" rel="noopener noreferrer">${esc(t('imdLink'))} ↗</a></div>
    <p class="card-foot">${esc(t('sourceWord'))}: ${sourceLink('https://open-meteo.com/', 'Open-Meteo')} · ${esc(t('aqiLabel'))}: ${esc(t('usAqi'))}</p>`,
  c ? shareButton('weather', { theme: 'blue', badge: t('weatherTitle'), title, lines: [], externalUrl: sectionUrl('weather') }) : '');
}

function renderRates() {
  const f = ratesData?.fuel || {};
  const m = ratesData?.metals || {};
  const row = (name, sub, value) => `<div class="rates-row"><div class="rates-name"><strong>${esc(name)}</strong><span>${esc(sub)}</span></div><div class="rates-val"><strong>${esc(value)}</strong></div></div>`;
  const group = (label, asOf, rows) => rows ? `<div class="rates-group"><div class="day-label"><span>${esc(label)}</span><span>${esc(shortDate(asOf))}</span></div>${rows}</div>` : '';
  const fuelDate = Object.values(f.as_of || {}).sort()[0];
  card('rates', 'rates', Boolean(f.petrol_inr || m.gold_22k_10g_inr), 'ratesTitle', `${esc(t('dk'))} · ${esc(t('updated'))} ${esc(dateTime(ratesData?.generated_at))}${staleNote(ratesData?.generated_at, 72)}`, () => `
    <div class="rates-stack">
      ${group(t('fuelHead'), fuelDate, [f.petrol_inr && row(t('petrol'), t('perLitre'), rupees(f.petrol_inr, 2)), f.diesel_inr && row(t('diesel'), t('perLitre'), rupees(f.diesel_inr, 2)), f.lpg_14kg_inr && row('LPG', t('perCylinder'), rupees(f.lpg_14kg_inr, 2))].filter(Boolean).join(''))}
      ${group(t('goldHead'), m.as_of, [['22K', m.gold_22k_10g_inr], ['24K', m.gold_24k_10g_inr]].filter(([, v]) => v).map(([k, v]) => row(k, `${rupees(v / 10)} ${t('perGram')}`, rupees(v))).join(''))}
    </div>
    <p class="card-foot">${esc(t('ratesNote'))} ${esc(t('sourceWord'))}: ${sourceLink(f.source_urls?.petrol_inr || m.source_url, 'Goodreturns')}</p>`,
  f.petrol_inr ? shareButton('rates', { theme: 'amber', badge: t('ratesTitle'), title: `${t('petrol')} ${rupees(f.petrol_inr, 2)}`, lines: [`${t('diesel')} ${rupees(f.diesel_inr, 2)}`], externalUrl: sectionUrl('rates') }) : '');
}

const CROPS_KN = { Arecanut: 'ಅಡಿಕೆ', 'Black Pepper': 'ಕಾಳುಮೆಣಸು', Rubber: 'ರಬ್ಬರ್', Cocoa: 'ಕೋಕೋ', Copra: 'ಕೊಬ್ಬರಿ', Coconut: 'ತೆಂಗಿನಕಾಯಿ' };
function cropName(c) {
  return pickText(c.name, CROPS_KN[c.name] || c.name);
}

/** Stays hidden until the refresh has saved real Sulya APMC prices. */
function renderMandi() {
  const rows = mandiRows();
  card('mandi', 'mandi', rows.length > 0, 'mandiTitle', `${esc(mandiData.market)} · ${esc(t('auctionOf'))} ${esc(shortDate(mandiData.arrival_date))}`, () => `
    <div class="rates-head" aria-hidden="true"><span>${esc(t('crop'))}</span><span>${esc(t('modalRate'))}</span><span>${esc(t('minMax'))}</span></div>
    <div class="rates">${rows.map((c) => `<div class="rate-row"><div class="rate-crop"><strong>${esc(cropName(c))}</strong><span>${esc(c.variety)} · ${esc(shortDate(c.arrival_date))}</span></div>
      <strong class="rate-price">${esc(rupees(c.modal_price))}</strong><span class="rate-range">${esc(rupees(c.min_price))}–${esc(rupees(c.max_price))}</span></div>`).join('')}</div>
    <p class="card-foot">${esc(t('mandiNote'))} ${esc(t('checked'))} ${esc(dateTime(mandiData.updated_at))}. ${esc(t('sourceWord'))}: ${sourceLink(mandiData.sourceUrl, mandiData.source)}</p>`);
}

function renderNews() {
  const items = (newsData?.items || []).slice(0, 8);
  const sub = `${esc(t('updated'))} ${esc(dateTime(newsData?.generated_at))}${staleNote(newsData?.generated_at, 72)}${getLang() === LOCAL_LANG ? ` · ${esc(t('newsEn'))}` : ''}`;
  card('news', 'news', items.length > 0, 'newsTitle', sub, () => `
    <div class="news-list">${items.map((n) => `
      <article class="news-item"><div class="news-row"><a class="news-title" href="${safeUrl(n.url)}" target="_blank" rel="noopener noreferrer" lang="en">${esc(n.title)}</a>
        ${shareButton(`news:${n.id}`, { title: n.title, text: `${n.title} (${n.source})`, externalUrl: n.url, attachImage: false })}</div>
        <div class="news-meta"><span>${esc(n.source)} · ${esc(relativeTime(n.published_at))}</span></div></article>`).join('')}</div>
    <p class="card-foot"><a href="https://news.google.com/search?q=Sullia&hl=en-IN&gl=IN&ceid=IN:en" target="_blank" rel="noopener noreferrer">${esc(t('moreNews'))}</a> · ${esc(t('newsSub'))} · ${esc(t('newsVia'))}</p>`);
}

/* Events: same layout as the Puttur City card (date column, category, map search, calendar links, tabs, pages). */
function renderEvents() {
  const all = (eventsData?.events || []).filter((e) => e.verified !== false);
  const today = todayIST();
  const coming = upcomingEvents();
  const past = all.filter((e) => (e.end_date || e.date) < today).sort((a, b) => b.date.localeCompare(a.date));
  const month = coming.filter((e) => e.date <= addDays(today, 30));
  const options = [['upcoming', 'upcoming']];
  if (month.length && month.length < coming.length) options.push(['month', 'thisMonth']);
  if (past.length) options.push(['past', 'past']);
  if (!options.some(([id]) => id === state.eventsView)) state.eventsView = 'upcoming';
  const pool = { upcoming: coming, month, past }[state.eventsView];
  const pages = Math.max(1, Math.ceil(pool.length / EVENTS_PER_PAGE));
  state.eventsPage = Math.min(Math.max(1, state.eventsPage), pages);
  const page = state.eventsPage;
  const lang = getLang();

  const row = (e) => {
    const title = pickText(e.title, e.title_local);
    const venue = pickText(e.venue, e.venue_local);
    const total = e.end_date ? daysBetween(e.date, e.end_date) + 1 : 1;
    const ongoing = total > 1 && e.date <= today && today <= e.end_date;
    const dateSub = ongoing ? `${t('day')} ${daysBetween(e.date, today) + 1} ${t('ofWord')} ${total}` : total > 1 ? `${total} ${t('days')}` : e.start_time ? clock(`${e.date}T${e.start_time}:00+05:30`) : '';
    const range = total > 1 ? `${shortDate(e.date)} – ${shortDate(e.end_date)}` : '';
    const category = e.category ? t(`cat${e.category[0].toUpperCase()}${e.category.slice(1)}`) : '';
    const isPast = state.eventsView === 'past';
    const google = googleCalendarUrl({ ...e, title, venue }, { pageUrl: eventPageUrl(e.id, activeOrigin()) });
    // English venue names give better results in map search.
    const place = /registration/i.test(e.venue || '') ? '' : e.venue;
    return `<article class="event${isPast ? ' event--past' : ''}" id="event-${esc(e.id)}">
      <div class="event-date"><strong>${esc(ongoing ? t('today') : relativeDay(e.date))}</strong>${dateSub ? `<span>${esc(dateSub)}</span>` : ''}</div>
      <div class="event-body">
        <div class="event-head"><strong><a href="${safeUrl(e.url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a></strong>${category ? `<span class="chip chip--event">${esc(category)}</span>` : ''}
          ${shareButton(`event:${e.id}`, { theme: 'blue', badge: t('eventsTitle'), title, highlight: range || relativeDay(e.date), lines: [venue], externalUrl: eventPageUrl(e.id, activeOrigin()) })}</div>
        <span>${esc([range, venue].filter(Boolean).join(' · '))}</span>
        <span class="event-source">${credits([e.sourceUrl || e.url])}</span>
        ${place ? `<a class="event-map-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}" target="_blank" rel="noopener noreferrer">${esc(t('searchMaps'))} <span aria-hidden="true">↗</span></a>` : ''}
        ${isPast ? '' : `<div class="event-cal"><span>${esc(t('addToCal'))}</span><a href="${safeUrl(google)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`${title}: ${t('addCal')}`)}">${esc(t('calendarGoogle'))}</a><a href="${esc(BASE + icsPath(e.id, lang, LOCAL_LANG).slice(1))}" aria-label="${esc(`${title}: ${t('calFile')}`)}">${esc(t('calendarApple'))}</a></div>`}
      </div></article>`;
  };

  card('events', 'events', all.length > 0, 'eventsTitle', `${esc(t('comingUp'))} · ${esc(t('updated'))} ${esc(shortDate(eventsData.updated_at))}${staleNote(eventsData.updated_at, 96)}`, () => `
    <div class="event-list">${pool.length ? pool.slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE).map(row).join('') : `<div class="calm-state"><strong>${esc(t('noEvents'))}</strong></div>`}</div>
    ${pages > 1 ? `<nav class="event-pager" aria-label="${esc(t('eventsTitle'))}"><button type="button" class="pager-btn" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← ${esc(t('prev'))}</button>
      <span class="pager-info">${page} / ${pages}</span><button type="button" class="pager-btn" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>${esc(t('next'))} →</button></nav>` : ''}
    <p class="card-foot">${esc(t('eventsCredit'))} ${esc(t('eventsFoot'))}</p>`,
  options.length > 1 ? tabs('eventsView', state.eventsView, options) : '');
}

const contactRow = (c) => `<div class="contact"><div class="contact-text"><strong>${esc(pickText(c.name, c.name_local))}</strong><span>${esc(c.phone)}${c.notes ? ` · ${esc(pickText(c.notes, c.notes_local))}` : ''}</span></div>
  <div class="row-actions"><a class="call-btn" href="${esc(telHref(c.phone))}" aria-label="${esc(`${pickText(c.name, c.name_local)}, ${c.phone}`)}">${icons.phone}</a></div></div>`;
const dial = (cls) => ['112', '108', '100', '101'].map((n) => (emergencyData?.contacts || []).find((c) => c.phone === n)).filter(Boolean)
  .map((c) => `<a class="${cls}" href="${esc(telHref(c.phone))}"><strong>${esc(c.phone)}</strong><span>${esc(pickText(c.name, c.name_local))}</span></a>`).join('');

function renderContacts() {
  const contacts = emergencyData?.contacts || [];
  const groups = [['Emergency', 'grpEmergency'], ['Medical', 'grpMedical'], ['Helpline', 'grpHelpline'], ['City services', 'grpCity']]
    .map(([cat, key], i, all) => [key, contacts.filter((c) => c.category === cat || (i === all.length - 1 && !all.some(([known]) => known === c.category)))]).filter(([, list]) => list.length);
  // Keep open groups open when the language changes.
  const open = new Set([...document.querySelectorAll('#contacts details[open]')].map((d) => d.dataset.group));
  card('contacts', 'contacts', contacts.length > 0, 'contactsTitle', `${esc(t('contactsSub'))} · ${contacts.length} ${esc(t('verifiedNums'))}`, () => `
    <div class="quick-dial">${dial('dial')}</div>
    <div class="contact-groups">${groups.map(([key, list]) => `<details class="contact-group" data-group="${key}" ${open.has(key) ? 'open' : ''}>
      <summary><span>${esc(t(key))} <em>${list.length}</em></span>${icons.chevron}</summary><div class="contact-list">${list.map(contactRow).join('')}</div></details>`).join('')}</div>
    <p class="card-foot">${credits(contacts.map((c) => c.sourceUrl))}</p>`);

  $('sos-panel').innerHTML = `
    <div class="sos-head"><div><h2>${esc(t('sosHeading'))}</h2><p>${esc(t('sosSub'))}</p></div>
      <button type="button" id="sos-close" class="mc-close" aria-label="${esc(t('close'))}">×</button></div>
    <div class="quick-dial">${dial('dial')}</div>
    <div class="contact-list">${contacts.filter((c) => c.priority === 'high' && !['112', '108', '100', '101'].includes(c.phone)).map(contactRow).join('')}</div>`;
}

/* No live lookups: hubs come from data/transit.json, and live status is only linked to. */
const TRANSIT_MODES = { buses: 'Bus', trains: 'Train', air: 'Air' };
const LIVE_LINKS = {
  buses: [['https://ksrtc.in/', 'ksrtcLink']],
  trains: [['https://enquiry.indianrail.gov.in/mntes/', 'ntesLink']],
  air: [['https://www.adani.com/mangaluru-airport', 'airportLink']],
};

function renderTransit() {
  const view = state.transitView;
  const hubs = (transitData?.hubs || []).filter((h) => h.mode === TRANSIT_MODES[view]);
  card('transit', 'transit', hubs.length > 0, 'transitTitle', esc(t('transitLine')), () => `
    <div class="live-links">${LIVE_LINKS[view].map(([url, key]) => `<a class="btn" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${esc(t(key))} ↗</a>`).join('')}</div>
    <div class="transit-list">${hubs.map((h) => `
      <article class="transit-row transit-row--bus"><div class="transit-body">
        <div class="transit-head"><strong>${esc(pickText(h.name, h.name_local))}</strong>${h.code ? `<span class="chip">${esc(h.code)}</span>` : ''}</div>
        <span class="transit-route">${esc(pickText(h.notes, h.notes_local))}</span>
        ${placesData.places.some((p) => p.id === h.id) ? `<span class="mc-links-row"><a href="${BASE}map.html?place=${esc(h.id)}">${esc(t('seeMap'))}</a></span>` : ''}
      </div></article>`).join('')}</div>
    <p class="card-foot">${esc(pickText(transitData.note, transitData.note_local))} ${esc(t('checked'))} ${esc(shortDate(transitData.updated_at))}. ${credits(hubs.map((h) => h.sourceUrl))}</p>`,
  tabs('transitView', view, [['buses', 'busesTab'], ['trains', 'trainsTab'], ['air', 'airTab']]));
}

function renderLeaders() {
  const reps = leadersData?.representatives || [];
  card('leaders', 'leaders', reps.length > 0, 'leadersTitle', `${esc(t('checked'))} ${esc(shortDate(leadersData?.updated_at))}`, () => `
    <div class="leader-list">${reps.map((r) => `
      <div class="leader-row"><div class="leader-body"><div class="leader-head"><strong>${esc(pickText(r.name, r.name_local))}</strong><span class="chip">${esc(pickText(r.role, r.role_local))}</span></div>
        <span>${esc([pickText(r.constituency, r.constituency_local), pickText(r.party, r.party_local)].filter(Boolean).join(' · '))}</span></div>${sourceLink(r.sourceUrl)}</div>`).join('')}</div>
    <p class="card-foot">${esc(pickText(leadersData.note, leadersData.note_local))}</p>`);
}

function renderCivic() {
  const portals = civicData?.portals || [];
  card('civic', 'civic', portals.length > 0, 'civicTitle', esc(t('civicLine')), () => `
    <div class="leader-list">${portals.map((p) => `
      <a class="leader-row mc-portal" href="${safeUrl(p.url)}" target="_blank" rel="noopener noreferrer"><span class="leader-body"><strong>${esc(pickText(p.name, p.name_local))}</strong>
        <span>${esc(pickText(p.description, p.description_local))}</span></span><b aria-hidden="true">↗</b></a>`).join('')}</div>
    <p class="card-foot">${credits(portals.map((p) => p.url))}</p>`);
}

function renderAtlasTeaser() {
  const el = $('civic-atlas');
  el.hidden = !isEnabled('atlas') || !searchWards.length;
  el.innerHTML = el.hidden ? '' : `
    <div class="atlas-card-head"><div class="atlas-card-copy"><span class="atlas-card-kicker">${esc(t('atlasKicker'))}</span>
      <h3 id="civic-atlas-h" class="atlas-card-title">${esc(t('atlasTitle'))}</h3><p class="atlas-card-sub">${esc(t('atlasSub'))}</p></div>
      <a class="atlas-card-cta" href="${BASE}atlas.html"><span>${esc(t('openAtlas'))}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></a></div>
    <div class="atlas-card-chips"><span class="atlas-card-chip">${esc(t('wardsCount'))}</span><span class="atlas-card-chip">${esc(t('mapped'))}</span></div>
    <p class="card-foot">${esc(t('atlasCredit'))}</p>`;
}

/** Loads a list once, draws its card, then updates search. After a failure, the Try again button reloads the page. */
function loadList(id) {
  if (listState[id] === 'ready') return Promise.resolve();
  listLoads[id] ||= LISTS[id].load().then((mod) => {
    LISTS[id].use(mod.default);
    listState[id] = 'ready';
  }, () => {
    listState[id] = 'failed';
  }).then(() => {
    LISTS[id].draw();
    buildSearchIndex();
    // A list that loads above the section someone just jumped to would push it away, so go back to it.
    if (Date.now() < jump.until) $(jump.id)?.scrollIntoView({ block: 'start' });
  });
  return listLoads[id];
}

/** What a card shows until its list is ready. */
const listStatus = (id) => `<p class="list-wait" role="status">${esc(t(listState[id] === 'failed' ? 'listFailed' : 'listLoading'))}</p>${listState[id] === 'failed' ? `<button type="button" class="btn${id === 'trivia' ? ' btn--on-dark' : ''}" data-retry="${id}">${esc(t('tryAgain'))}</button>` : ''}`;

function initLists() {
  if (window.location.hash.length > 1) noteJump(window.location.hash.slice(1));
  // Scrolling by hand cancels the jump.
  for (const type of ['wheel', 'touchmove', 'keydown']) window.addEventListener(type, () => { jump.until = 0; }, { passive: true });
  const ids = Object.keys(LISTS).filter((id) => !$(id).hidden);
  if (!('IntersectionObserver' in window)) {
    ids.forEach(loadList);
    return;
  }
  const seen = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
    seen.unobserve(e.target);
    loadList(e.target.id);
  }), { rootMargin: '700px 0px' });
  ids.forEach((id) => seen.observe($(id)));
}

function renderTrivia() {
  const el = $('trivia');
  el.hidden = !isEnabled('trivia') || !listCounts.facts;
  if (el.hidden) return;
  if (!factsData) {
    el.innerHTML = `<h3 class="card-title" id="trivia-h">${esc(t('triviaTitle'))}</h3>${listStatus('trivia')}`;
    return;
  }
  const facts = factsData;
  const topics = [...new Map(facts.map((f) => [f.category, pickText(f.category, f.category_local)]))];
  const pool = facts.filter((f) => !state.factTopic || f.category === state.factTopic);
  const at = ((state.factIndex % pool.length) + pool.length) % pool.length;
  const fact = pool[at];
  const text = pickText(fact.fact, fact.fact_local);
  shares.set('fact', { theme: 'trivia', badge: t('triviaTitle'), title: text, sharePath: `/share/fact/${slugify(fact.id)}.html` });
  el.innerHTML = `<h3 class="card-title" id="trivia-h">${esc(t('triviaTitle'))}</h3>
    <p class="trivia-fact" aria-live="polite">${esc(text)}</p>
    <div class="trivia-foot"><span>${esc(pickText(fact.category, fact.category_local))} · ${at + 1} / ${pool.length} · ${esc(t('sourceWord'))}: ${[fact.sourceUrl, ...(fact.moreSources || [])].map((url) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${esc(publisher(url))} ↗</a>`).join(', ')}</span>
      <div class="trivia-actions"><button type="button" class="btn btn--on-dark" data-share="fact">${icons.share}<span>${esc(t('share'))}</span></button>
        <label class="trivia-topic"><span class="visually-hidden">${esc(t('topic'))}</span><select id="trivia-topic"><option value="">${esc(t('allTopics'))}</option>${topics.map(([id, name]) => `<option value="${esc(id)}" ${id === state.factTopic ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
        <button type="button" class="btn btn--on-dark" id="trivia-prev">${esc(t('prevFact'))}</button>
        <button type="button" class="btn btn--on-dark" id="trivia-next">${esc(t('nextFact'))}</button></div></div>`;
}

const personName = (p) => pickText(p.name, p.name_local);
function personPhoto(p) {
  if (p.photo) return `<img class="person-photo" src="${esc(BASE + p.photo.src.slice(1))}" alt="${esc(personName(p))}" width="320" height="400" loading="lazy" decoding="async" />`;
  const words = p.name.replace(/^(Sir|Rani|Dr) /, '').split(/\s+/);
  return `<span class="person-photo person-photo--initials" aria-hidden="true">${esc(words[0][0] + (words.length > 1 ? words[words.length - 1][0] : ''))}</span>`;
}

function peopleList(people, current) {
  const q = state.peopleQuery.trim().toLowerCase();
  const hits = people.filter((x) => x !== current && (!state.peopleField || x.category === state.peopleField)
    && (!q || `${x.name} ${x.name_local} ${x.field} ${x.field_local}`.toLowerCase().includes(q)));
  const shown = hits.slice(0, state.peopleShown);
  return `${shown.length ? `<ul class="people-grid">${shown.map((x) => `<li><button type="button" class="person-chip" data-person="${esc(x.id)}">${personPhoto(x)}
      <span class="person-chip-text"><strong>${esc(personName(x))}</strong><span>${esc(pickText(x.field, x.field_local))}</span></span></button></li>`).join('')}</ul>` : `<p class="card-sub">${esc(t('noPeople'))}</p>`}
    ${hits.length > shown.length ? `<button type="button" class="btn people-more" id="people-more">${esc(t('showMore'))} (${hits.length - shown.length})</button>` : ''}`;
}

function featuredPerson() {
  const people = peopleData?.people || [];
  return people.find((p) => p.id === state.personId) || people.find((p) => p.born?.length === 10 && p.born.slice(5) === todayIST().slice(5))
    || people[daysBetween('2026-01-01', todayIST()) % people.length];
}

/** Opens a GitHub issue form with questions already filled in. Nothing is sent until the visitor submits it. */
function suggestPersonUrl() {
  const body = ["**Person's name:**", '**Connection to Sullia town or taluk** (born here, or lived or worked here, and roughly when):', '**What are they known for?**',
    '**A source we can check** (Wikipedia, a news article, an official page):', '**A free-to-use photo, if you know one** (for example on Wikimedia Commons):'].join('\n\n');
  return `${siteConfig.repoUrl}/issues/new?${new URLSearchParams({ title: 'Suggest a person: ', body })}`;
}

function renderPeople() {
  if (!peopleData) {
    card('people', 'people', listCounts.people > 0, 'peopleTitle', esc(t('peopleSub')), () => listStatus('people'));
    return;
  }
  const people = peopleData.people;
  const birthday = people.find((p) => p.born?.length === 10 && p.born.slice(5) === todayIST().slice(5));
  const chosen = people.find((p) => p.id === state.personId);
  // Someone born today comes first; otherwise the featured person changes daily.
  const p = chosen || birthday || people[daysBetween('2026-01-01', todayIST()) % people.length];
  const years = p.born && p.died ? `${p.born.slice(0, 4)}–${p.died.slice(0, 4)}` : p.born ? `${t('bornWord')} ${p.born.slice(0, 4)}` : '';
  const meta = [years, pickText(p.field, p.field_local)].filter(Boolean).join(' · ');
  const other = getLang() === LOCAL_LANG ? p.name : p.name_local;
  const ph = p.photo;
  const credit = ph ? ` · ${esc(t('photo'))}: <a href="${safeUrl(ph.file)}" target="_blank" rel="noopener noreferrer">${esc(ph.author)}</a>, ${safeUrl(ph.license_url) ? `<a href="${safeUrl(ph.license_url)}" target="_blank" rel="noopener noreferrer">${esc(ph.license)}</a>` : esc(ph.license)}, ${esc(t('cropped'))}` : '';
  card('people', 'people', true, 'peopleTitle', esc(t('peopleSub')), () => `
    <article class="person-feature" id="person-feature" aria-live="polite">${personPhoto(p)}
      <div class="person-body"><div class="person-body-head"><span class="person-badge">${icons.star}${esc(p === birthday ? t('birthday') : chosen ? t('peopleTitle') : t('featured'))}</span>
          ${shareButton('person', { theme: 'green', badge: t('peopleTitle'), title: personName(p), highlight: meta, lines: [pickText(p.contribution, p.contribution_local)], externalUrl: sectionUrl('people') })}</div>
        <h3 class="person-name">${esc(personName(p))}</h3><p class="person-name-kn" lang="${getLang() === LOCAL_LANG ? 'en' : LOCAL_LANG}">${esc(other)}</p>
        <p class="person-meta">${esc(meta)}</p>
        <p class="person-contribution">${esc(pickText(p.bio, p.bio_local))}</p>
        <p class="person-foot"><a href="${safeUrl(p.source)}" target="_blank" rel="noopener noreferrer">${esc(t('sourceWord'))}: ${esc(publisher(p.source))} ↗</a>${credit}</p></div></article>
    <div class="people-tools"><label><span class="visually-hidden">${esc(t('findPerson'))}</span><input id="people-search" type="search" value="${esc(state.peopleQuery)}" placeholder="${esc(t('findPerson'))}" autocomplete="off" /></label>
      <label><span class="visually-hidden">${esc(t('field'))}</span><select id="people-field"><option value="">${esc(t('allFields'))}</option>${[...new Set(people.map((q) => q.category))].map((id) => `<option value="${esc(id)}" ${id === state.peopleField ? 'selected' : ''}>${esc(t(`field_${id}`))}</option>`).join('')}</select></label></div>
    <div id="people-list">${peopleList(people, p)}</div>
    <p class="card-foot">${siteConfig.repoUrl ? `${esc(t('suggestAsk'))} <a href="${esc(suggestPersonUrl())}" target="_blank" rel="noopener noreferrer">${esc(t('suggestPerson'))} ↗</a>. ` : ''}${esc(t('peopleFoot'))}</p>`);
}

/* One click handler for the page, so buttons still work after a card is redrawn. */
function initPageActions() {
  const refreshPeople = () => {
    $('people-list').innerHTML = peopleList(peopleData.people, featuredPerson());
  };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'people-search') return;
    state.peopleQuery = e.target.value;
    state.peopleShown = 12;
    refreshPeople(); // redraws only the list, so the search box keeps focus
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'people-field') {
      state.peopleField = e.target.value;
      state.peopleShown = 12;
      refreshPeople();
    } else if (e.target.id === 'trivia-topic') {
      state.factTopic = e.target.value;
      state.factIndex = 0;
      renderTrivia();
      $('trivia-topic').focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#people-more')) {
      const from = state.peopleShown;
      state.peopleShown += 12;
      refreshPeople();
      document.querySelectorAll('#people-list .person-chip')[from]?.focus({ preventScroll: true });
    } else if (e.target.closest('#trivia-prev')) {
      state.factIndex -= 1;
      renderTrivia();
      $('trivia-prev').focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', (e) => {
    const share = e.target.closest('[data-share]');
    if (share) {
      shareItem(shares.get(share.dataset.share));
      return;
    }
    const retry = e.target.closest('[data-retry]');
    if (retry) {
      // A browser can remember a failed module download until the page reloads.
      window.location.hash = retry.dataset.retry;
      window.location.reload();
      return;
    }
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      state[tab.dataset.tab] = tab.dataset.view;
      state.eventsPage = 1;
      (tab.dataset.tab === 'eventsView' ? renderEvents : renderTransit)();
      document.querySelector(`[data-tab="${tab.dataset.tab}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
      return;
    }
    const pager = e.target.closest('[data-page]');
    if (pager) {
      state.eventsPage = Number(pager.dataset.page);
      renderEvents();
      return;
    }
    const person = e.target.closest('[data-person]');
    if (person) {
      state.personId = person.dataset.person;
      renderPeople();
      const feature = $('person-feature');
      feature.tabIndex = -1;
      feature.focus({ preventScroll: true });
      feature.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.target.closest('#trivia-next')) {
      state.factIndex += 1;
      renderTrivia();
      $('trivia-next').focus({ preventScroll: true });
      return;
    }
    const link = e.target.closest('a[href^="#"]');
    if (link) {
      noteJump(link.getAttribute('href').slice(1));
      glow(jump.id);
    }
  });
  window.addEventListener('scroll', updateActiveNav, { passive: true });
  new ResizeObserver(balanceTiles).observe($('today'));
  window.addEventListener('resize', updateNavFade);
}

/** Calendar links open /?event=<id>: show the page with that event and highlight it. */
function openLinkedEvent() {
  const id = new URLSearchParams(window.location.search).get('event');
  const index = upcomingEvents().findIndex((e) => e.id === id);
  if (index < 0) return;
  state.eventsPage = Math.floor(index / EVENTS_PER_PAGE) + 1;
  renderEvents();
  $(`event-${id}`)?.scrollIntoView({ block: 'center' });
  glow('events');
}

/* ---------- Search ---------- */
function buildSearchIndex() {
  const idx = [];
  const add = (key, typeKey, href, en, local, meta = '', extra = '', external = false) => {
    if (!isEnabled(key) || !href) return;
    idx.push({ type: t(typeKey), title: pickText(en, local), meta, href, external, text: `${en} ${local || ''} ${meta} ${extra}`.toLowerCase() });
  };
  for (const c of emergencyData?.contacts || []) add('contacts', 'contactsTitle', telHref(c.phone), c.name, c.name_local, c.phone, `${c.category} ${c.category_local} ${c.notes}`);
  for (const p of placesData?.places || []) add('map', 'placesTitle', `${BASE}map.html?place=${encodeURIComponent(p.id)}`, p.name, p.name_local, pickText(p.description, p.description_local), `${p.categories.join(' ')} ${p.short || ''} ${p.tags.map((g) => `${g.en} ${g.kn}`).join(' ')}`);
  for (const [id, name, local] of searchWards) add('atlas', 'wardsTitle', `${BASE}atlas.html?ward=${encodeURIComponent(id)}`, name, local, '', 'ward');
  for (const h of transitData?.hubs || []) add('transit', 'transitTitle', '#transit', h.name, h.name_local, h.code, `${h.mode} ${h.mode_local} station stand`);
  const f = ratesData?.fuel || {};
  const m = ratesData?.metals || {};
  for (const [label, value, digits] of [['petrol', f.petrol_inr, 2], ['diesel', f.diesel_inr, 2], ['lpg', f.lpg_14kg_inr, 2], ['gold22k', m.gold_22k_10g_inr, 0], ['gold24k', m.gold_24k_10g_inr, 0]]) {
    if (value) add('rates', 'ratesTitle', '#rates', t(label), '', rupees(value, digits), `${label} fuel price rate`);
  }
  if (weatherNow()) add('weather', 'weatherTitle', '#weather', t('weatherTitle'), '', `${weatherData.current.temp_c}°C`, 'weather aqi rain temperature');
  for (const c of mandiRows()) add('mandi', 'mandiTitle', '#mandi', c.name, CROPS_KN[c.name], rupees(c.modal_price), `${c.variety} mandi apmc price rate`);
  for (const o of upcomingOutages()) add('power', 'powerTitle', '#power', o.feeder, '', shortDate(o.date), `${o.area} ${o.subdivision} power cut`);
  for (const e of upcomingEvents()) add('events', 'eventsTitle', '#events', e.title, e.title_local, shortDate(e.date), `${e.venue} ${e.venue_local}`);
  for (const r of leadersData?.representatives || []) add('leaders', 'leadersTitle', '#leaders', r.name, r.name_local, pickText(r.role, r.role_local), `${r.constituency} ${r.role}`);
  for (const p of civicData?.portals || []) add('civic', 'civicTitle', p.url, p.name, p.name_local, pickText(p.description, p.description_local), '', true);
  for (const p of peopleData?.people || []) add('people', 'peopleTitle', '#people', p.name, p.name_local, pickText(p.field, p.field_local), p.contribution);
  for (const x of factsData || []) add('trivia', 'triviaTitle', '#trivia', x.fact, x.fact_local, '', x.id);
  for (const n of newsData?.items || []) add('news', 'newsTitle', n.url, n.title, '', n.source, '', true);
  state.searchIndex = idx;
}

/** Opens a dialog, keeps Tab inside it, and returns focus to the button when closed. */
function dialogController({ panel, scrim, trigger, focusTarget, onOpen }) {
  const open = () => {
    if (!panel.hidden) return;
    panel.hidden = false;
    if (scrim) scrim.hidden = false;
    document.body.classList.add('no-scroll');
    trigger.setAttribute('aria-expanded', 'true');
    onOpen?.();
    setTimeout(() => focusTarget().focus(), 20);
  };
  const close = (restoreFocus = true) => {
    if (panel.hidden) return;
    panel.hidden = true;
    if (scrim) scrim.hidden = true;
    document.body.classList.remove('no-scroll');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  };
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = [...panel.querySelectorAll('a[href], button, input')].filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  trigger.addEventListener('click', () => (panel.hidden ? open() : close()));
  scrim?.addEventListener('click', () => close());
  return { open, close };
}

function initSearchAndSos() {
  const sosPanel = $('sos-panel');
  const sos = dialogController({
    panel: sosPanel, scrim: $('sos-scrim'), trigger: $('sos-open'), focusTarget: () => $('sos-close'),
  });
  sosPanel.addEventListener('click', (e) => {
    if (e.target.closest('#sos-close')) sos.close();
  });
  // Swipe down on the sheet's header to close it on phones.
  let startY = null;
  sosPanel.addEventListener('touchstart', (e) => {
    startY = e.target.closest('.sos-head') ? e.touches[0].clientY : null;
  }, { passive: true });
  sosPanel.addEventListener('touchend', (e) => {
    if (startY !== null && e.changedTouches[0].clientY - startY > 60) sos.close();
    startY = null;
  });

  const dialog = $('search-dialog');
  const input = $('search-input');
  const results = $('search-results');
  const renderResults = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      results.innerHTML = `<p class="mc-empty">${esc(t('searchEmpty'))}</p><div class="suggestions">${t('searchWords').split('|').map((w) => `<button type="button" class="btn" data-suggest="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
      return;
    }
    const hits = state.searchIndex.filter((item) => words.every((w) => item.text.includes(w))).slice(0, 20);
    results.innerHTML = hits.length
      ? hits.map((h) => `<a class="mc-hit" href="${esc(h.href)}" ${h.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>
          <span class="mc-when">${esc(h.type)}</span><strong>${esc(h.title)}</strong>${h.meta ? `<small>${esc(h.meta)}</small>` : ''}</a>`).join('')
      : `<p class="mc-empty">${esc(t('searchNoResults'))}</p>`;
  };
  const search = dialogController({
    panel: dialog, trigger: $('search-open'), focusTarget: () => input,
    onOpen: () => {
      renderResults();
      // Search also covers people and facts, so load both, then show any new matches.
      Promise.all(Object.keys(LISTS).filter((id) => !$(id).hidden).map(loadList)).then(renderResults);
    },
  });
  $('search-close').addEventListener('click', () => search.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) search.close();
  });
  results.addEventListener('click', (e) => {
    const word = e.target.closest('[data-suggest]');
    if (word) {
      input.value = word.dataset.suggest;
      renderResults();
      input.focus();
      return;
    }
    if (e.target.closest('a')) search.close(false);
  });
  input.addEventListener('input', renderResults);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') results.querySelector('a')?.click();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      search.close();
      sos.close();
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && sosPanel.hidden &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      search.open();
    }
  });
}

function initBackToTop() {
  const btn = $('to-top');
  const onScroll = () => {
    btn.hidden = window.scrollY < 480;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ---------- Start ---------- */
function renderAll() {
  renderChrome();
  renderTodayStrip();
  renderPower();
  renderRates();
  renderMandi();
  renderWeather();
  renderEvents();
  renderNews();
  renderContacts();
  renderTransit();
  renderLeaders();
  renderCivic();
  renderAtlasTeaser();
  renderTrivia();
  renderPeople();
  syncGroupVisibilityAndNav();
  renderExplore();
  buildSearchIndex();
}

initAnalytics();
initLang();
initTheme();
initLangSwitch();
initSearchAndSos();
initBackToTop();
renderAll();
initPageActions();
initLists();
openLinkedEvent();
