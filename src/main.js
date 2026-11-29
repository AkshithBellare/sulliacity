/**
 * City Portal — Modular, Config-Driven Main Entrypoint
 *
 * Reads `site.config.json` (`enabledSections`) and `data/*.json`.
 * Any disabled or empty section stays cleanly hidden.
 */

import siteConfig from '../site.config.json';
import weatherData from '../data/weather.json';
import ratesData from '../data/rates.json';
import newsData from '../data/news.json';
import eventsData from '../data/events.json';
import emergencyData from '../data/emergency.json';
import transitData from '../data/transit.json';
import leadersData from '../data/leaders.json';
import civicData from '../data/civic.json';
import factsData from '../data/facts.json';
import peopleData from '../data/people.json';
import atlasSnapshot from '../data/atlas_snapshot.json';

import { initAnalytics, trackEvent } from './analytics.js';
import { getLang, initLang, LOCAL_LANG, pickText, setLang, t } from './i18n.js';
import { activeOrigin, shareItem, slugify } from './share.js';
import { eventPageUrl, googleCalendarUrl, icsPath } from './calendar.js';

const STORAGE_PREFIX = siteConfig.storagePrefix || 'city-portal';
const ENABLED = siteConfig.enabledSections || {};

const state = {
  factIndex: 0,
  searchIndex: [],
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isEnabled(key) {
  return ENABLED[key] !== false;
}

function formatDateHeading() {
  try {
    return new Intl.DateTimeFormat(getLang() === LOCAL_LANG ? `${LOCAL_LANG}-IN` : 'en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

function formatShortDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(`${iso}T00:00:00+05:30`);
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d);
  } catch {
    return iso;
  }
}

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

/* ---------- Static Chrome & Labels ---------- */
function renderChrome() {
  const heroTitle = document.getElementById('hero-title');
  if (heroTitle) heroTitle.textContent = t('todayIn');
  const todayDate = document.getElementById('today-date');
  if (todayDate) todayDate.textContent = formatDateHeading();
  const sosLabel = document.getElementById('sos-label');
  if (sosLabel) sosLabel.textContent = t('emergency');
  const searchTriggerLabel = document.getElementById('search-trigger-label');
  if (searchTriggerLabel) searchTriggerLabel.textContent = t('searchPlaceholder');
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.placeholder = t('searchPlaceholder');

  document.querySelectorAll('.map-link-text').forEach((el) => {
    el.textContent = t('interactiveMap');
  });

  const groupLabels = {
    'g-today-h': t('todayGroup'),
    'g-help-h': t('helpGroup'),
    'g-civic-h': t('civicGroup'),
    'g-atlas-h': t('atlasGroup'),
    'g-know-h': t('knowGroup'),
  };
  for (const [id, text] of Object.entries(groupLabels)) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
}

/* ---------- Today at a Glance Strip ---------- */
function renderTodayStrip() {
  const el = document.getElementById('today');
  if (!el) return;
  const tiles = [];

  if (isEnabled('weather') && weatherData?.current) {
    const c = weatherData.current;
    tiles.push(`
      <a class="tile tile--weather" href="#weather">
        <span class="tile-label">${esc(t('weatherTitle'))}</span>
        <strong class="tile-value">${esc(c.temp_c)}°C</strong>
        <span class="tile-sub">${esc(c.label || '')}${weatherData.aqi?.value ? ` · ${esc(t('aqiLabel'))} ${esc(weatherData.aqi.value)}` : ''}</span>
      </a>
    `);
  }

  if (isEnabled('rates') && ratesData?.fuel?.petrol_inr) {
    tiles.push(`
      <a class="tile tile--rates" href="#rates">
        <span class="tile-label">${esc(t('petrol'))} / ${esc(t('diesel'))}</span>
        <strong class="tile-value">₹${esc(ratesData.fuel.petrol_inr)}</strong>
        <span class="tile-sub">${esc(t('diesel'))} ₹${esc(ratesData.fuel.diesel_inr || '—')}</span>
      </a>
    `);
  }

  if (isEnabled('rates') && ratesData?.metals?.gold_22k_10g_inr) {
    tiles.push(`
      <a class="tile tile--gold" href="#rates">
        <span class="tile-label">${esc(t('gold22k'))} (10g)</span>
        <strong class="tile-value">₹${Number(ratesData.metals.gold_22k_10g_inr).toLocaleString('en-IN')}</strong>
        <span class="tile-sub">${esc(t('gold24k'))} ₹${Number(ratesData.metals.gold_24k_10g_inr || 0).toLocaleString('en-IN')}</span>
      </a>
    `);
  }

  const upcomingEvents = (eventsData?.events || []).filter((e) => e.verified !== false);
  if (isEnabled('events') && upcomingEvents.length) {
    tiles.push(`
      <a class="tile tile--events" href="#events">
        <span class="tile-label">${esc(t('eventsTitle'))}</span>
        <strong class="tile-value">${upcomingEvents.length}</strong>
        <span class="tile-sub">${esc(upcomingEvents[0].title)}</span>
      </a>
    `);
  }

  if (!tiles.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = tiles.join('');
}

/* ---------- Explore Banner (Map 1 & Map 2) ---------- */
function renderExplore() {
  const el = document.getElementById('explore');
  if (!el) return;
  el.innerHTML = `
    <div class="explore-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">
      <a class="card" href="/map.html" style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px 18px;text-decoration:none;color:inherit;">
        <div>
          <span class="card-kicker" style="font-size:12px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:.05em;">${esc(t('interactiveMap'))}</span>
          <h2 id="explore-h" style="margin:4px 0 2px;font-family:var(--font-display);font-size:18px;">${esc(t('openMap'))}</h2>
          <p style="margin:0;font-size:13px;color:var(--muted);">Illustrated landmarks, neighborhoods, guided tour &amp; local Easter egg</p>
        </div>
        <span style="font-size:20px;color:var(--accent);font-weight:700;" aria-hidden="true">→</span>
      </a>
      ${
        isEnabled('atlas')
          ? `<a class="card" href="/atlas.html" style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px 18px;text-decoration:none;color:inherit;">
              <div>
                <span class="card-kicker" style="font-size:12px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:.05em;">${esc(t('atlasTitle'))}</span>
                <h2 style="margin:4px 0 2px;font-family:var(--font-display);font-size:18px;">${esc(t('openAtlas'))}</h2>
                <p style="margin:0;font-size:13px;color:var(--muted);">Administrative boundaries, choropleth data lenses &amp; GPS Locate Me</p>
              </div>
              <span style="font-size:20px;color:var(--accent);font-weight:700;" aria-hidden="true">→</span>
            </a>`
          : ''
      }
    </div>
  `;
}

/* ---------- Card Renderers ---------- */
function renderWeather() {
  const el = document.getElementById('weather');
  if (!el) return;
  if (!isEnabled('weather') || !weatherData?.current) {
    el.hidden = true;
    return;
  }
  const c = weatherData.current;
  const daily = (weatherData.daily || []).slice(0, 5);
  const aqi = weatherData.aqi;

  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="weather-h" class="card-title">${esc(t('weatherTitle'))}</h3>
        <p class="card-sub">${esc(weatherData.location?.name || siteConfig.siteName)} · ${esc(weatherData.source || 'Open-Meteo')}</p>
      </div>
      <span class="badge" style="background:var(--weather-soft);color:var(--weather);border:1px solid var(--weather-line);padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;">
        ${esc(c.label || 'Live')}
      </span>
    </div>
    <div style="display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin:10px 0 14px;">
      <strong style="font-family:var(--font-display);font-size:40px;line-height:1;color:var(--weather);">${esc(c.temp_c)}°C</strong>
      <div style="font-size:13px;color:var(--ink-2);display:flex;gap:12px;flex-wrap:wrap;">
        <span>${esc(t('feelsLike'))} ${esc(c.apparent_temp_c ?? c.temp_c)}°C</span>
        <span>${esc(t('humidity'))} ${esc(c.humidity_pct ?? '—')}%</span>
        <span>${esc(t('wind'))} ${esc(c.wind_kmh ?? '—')} km/h</span>
        ${aqi?.value != null ? `<span><strong>${esc(t('aqiLabel'))} ${esc(aqi.value)}</strong> (${esc(aqi.category || '')})</span>` : ''}
      </div>
    </div>
    ${
      daily.length
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px;">
            ${daily
              .map(
                (d) => `
              <div style="background:var(--surface-2);border:1px solid var(--line-soft);border-radius:12px;padding:8px 10px;text-align:center;">
                <div style="font-size:12px;font-weight:600;color:var(--muted);">${esc(formatShortDate(d.date))}</div>
                <div style="font-size:14px;font-weight:700;margin:4px 0;">${esc(d.temp_max_c)}° / ${esc(d.temp_min_c)}°</div>
                <div style="font-size:11px;color:var(--weather);">${esc(d.rain_prob_pct ?? 0)}% ${esc(t('rain'))}</div>
              </div>`
              )
              .join('')}
          </div>`
        : ''
    }
  `;
}

function renderRates() {
  const el = document.getElementById('rates');
  if (!el) return;
  if (!isEnabled('rates') || (!ratesData?.fuel && !ratesData?.metals)) {
    el.hidden = true;
    return;
  }
  const f = ratesData.fuel || {};
  const m = ratesData.metals || {};
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="rates-h" class="card-title">${esc(t('ratesTitle'))}</h3>
        <p class="card-sub">${esc(ratesData.region || siteConfig.region)}</p>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:8px;">
      ${f.petrol_inr ? `<div style="background:var(--surface-2);border:1px solid var(--line-soft);border-radius:12px;padding:12px;"><div style="font-size:12px;color:var(--muted);">${esc(t('petrol'))} / L</div><strong style="font-size:20px;">₹${esc(f.petrol_inr)}</strong></div>` : ''}
      ${f.diesel_inr ? `<div style="background:var(--surface-2);border:1px solid var(--line-soft);border-radius:12px;padding:12px;"><div style="font-size:12px;color:var(--muted);">${esc(t('diesel'))} / L</div><strong style="font-size:20px;">₹${esc(f.diesel_inr)}</strong></div>` : ''}
      ${m.gold_22k_10g_inr ? `<div style="background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:12px;padding:12px;"><div style="font-size:12px;color:var(--gold);">${esc(t('gold22k'))} (10g)</div><strong style="font-size:20px;color:var(--gold);">₹${Number(m.gold_22k_10g_inr).toLocaleString('en-IN')}</strong></div>` : ''}
      ${m.gold_24k_10g_inr ? `<div style="background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:12px;padding:12px;"><div style="font-size:12px;color:var(--gold);">${esc(t('gold24k'))} (10g)</div><strong style="font-size:20px;color:var(--gold);">₹${Number(m.gold_24k_10g_inr).toLocaleString('en-IN')}</strong></div>` : ''}
    </div>
    ${ratesData.disclaimer ? `<p style="margin:10px 0 0;font-size:12px;color:var(--muted);">${esc(ratesData.disclaimer)}</p>` : ''}
  `;
}

function renderNews() {
  const el = document.getElementById('news');
  if (!el) return;
  const items = (newsData?.items || []).slice(0, 8);
  if (!isEnabled('news') || !items.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="news-h" class="card-title">${esc(t('newsTitle'))}</h3>
        <p class="card-sub">Credited &amp; linked to original publishers</p>
      </div>
    </div>
    <ul style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:10px;">
      ${items
        .map(
          (item) => `
        <li style="border-bottom:1px solid var(--line-soft);padding-bottom:10px;">
          <a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;color:var(--ink);text-decoration:none;display:block;line-height:1.4;">
            ${esc(pickText(item.title, item.title_local))}
          </a>
          <div style="font-size:12px;color:var(--muted);margin-top:3px;">
            ${esc(item.source || 'News')}${item.published_at ? ` · ${esc(formatShortDate(String(item.published_at).slice(0, 10)))}` : ''}
          </div>
        </li>`
        )
        .join('')}
    </ul>
  `;
}

function renderEvents() {
  const el = document.getElementById('events');
  if (!el) return;
  const items = (eventsData?.events || []).filter((e) => e.verified !== false).slice(0, 8);
  if (!isEnabled('events') || !items.length) {
    el.hidden = true;
    return;
  }
  const origin = activeOrigin();
  const lang = getLang();
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="events-h" class="card-title">${esc(t('eventsTitle'))}</h3>
        <p class="card-sub">${items.length} verified listing${items.length === 1 ? '' : 's'}</p>
      </div>
    </div>
    <ul style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:10px;">
      ${items
        .map((ev) => {
          const title = pickText(ev.title, ev.title_local);
          const venue = pickText(ev.venue, ev.venue_local);
          const gcal = googleCalendarUrl({ ...ev, title, venue }, { pageUrl: eventPageUrl(ev.id, origin, lang, LOCAL_LANG) });
          const ics = icsPath(ev.id, lang, LOCAL_LANG);
          return `
          <li style="border-bottom:1px solid var(--line-soft);padding-bottom:10px;display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
            <div>
              <div style="font-size:12px;font-weight:700;color:var(--event);">${esc(formatShortDate(ev.date))}${ev.start_time ? ` · ${esc(ev.start_time)}` : ''}</div>
              <div style="font-weight:600;margin:2px 0;">${esc(title)}</div>
              ${venue ? `<div style="font-size:12px;color:var(--muted);">${esc(venue)}</div>` : ''}
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <a href="${esc(gcal)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;padding:4px 8px;border-radius:8px;border:1px solid var(--event-line);background:var(--event-soft);color:var(--event);text-decoration:none;font-weight:600;">+ Cal</a>
              <a href="${esc(ics)}" download style="font-size:12px;padding:4px 8px;border-radius:8px;border:1px solid var(--line);color:var(--ink-2);text-decoration:none;font-weight:600;">.ics</a>
            </div>
          </li>`;
        })
        .join('')}
    </ul>
  `;
}

function renderContacts() {
  const el = document.getElementById('contacts');
  const sosPanel = document.getElementById('sos-panel');
  const contacts = emergencyData?.contacts || [];
  if (!isEnabled('contacts') || !contacts.length) {
    if (el) el.hidden = true;
    return;
  }

  if (el) {
    el.hidden = false;
    el.innerHTML = `
      <div class="card-head">
        <div>
          <h3 id="contacts-h" class="card-title">${esc(t('contactsTitle'))}</h3>
          <p class="card-sub">Tap any number to call</p>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        ${contacts
          .map(
            (c) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line-soft);">
            <div>
              <div style="font-weight:600;font-size:14px;">${esc(pickText(c.name, c.name_local))}</div>
              <div style="font-size:12px;color:var(--muted);">${esc(c.category || '')}${c.notes ? ` · ${esc(c.notes)}` : ''}</div>
            </div>
            <a href="tel:${esc(String(c.phone).replace(/[^+\d]/g, ''))}" style="padding:8px 12px;border-radius:999px;background:var(--sos-soft);color:var(--sos);border:1px solid var(--sos-line);font-weight:700;font-size:13px;text-decoration:none;white-space:nowrap;">
              ${esc(c.phone)}
            </a>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  if (sosPanel) {
    const topSos = contacts.filter((c) => c.priority === 'high').slice(0, 6);
    const list = topSos.length ? topSos : contacts.slice(0, 6);
    sosPanel.innerHTML = `
      <div style="padding:14px 16px;">
        <div style="font-weight:700;font-size:15px;color:var(--sos);">${esc(t('sosHeading'))}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">${esc(t('sosSub'))}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
          ${list
            .map(
              (c) => `
            <a href="tel:${esc(String(c.phone).replace(/[^+\d]/g, ''))}" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:12px;background:var(--sos-soft);border:1px solid var(--sos-line);color:var(--ink);text-decoration:none;font-size:13px;">
              <span style="font-weight:600;">${esc(pickText(c.name, c.name_local))}</span>
              <strong style="color:var(--sos);">${esc(c.phone)}</strong>
            </a>`
            )
            .join('')}
        </div>
      </div>
    `;
  }
}

function renderTransit() {
  const el = document.getElementById('transit');
  if (!el) return;
  const hubs = transitData?.hubs || [];
  const routes = transitData?.routes || [];
  if (!isEnabled('transit') || (!hubs.length && !routes.length)) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="transit-h" class="card-title">${esc(t('transitTitle'))}</h3>
        <p class="card-sub">Rail, bus, metro &amp; airport hubs</p>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
      ${hubs
        .map(
          (h) => `
        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line-soft);">
          <div style="display:flex;justify-content:space-between;gap:8px;">
            <strong style="font-size:14px;">${esc(h.name)}</strong>
            ${h.code ? `<span style="font-size:12px;font-weight:700;color:var(--accent);">${esc(h.code)}</span>` : ''}
          </div>
          ${h.notes ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(h.notes)}</div>` : ''}
        </div>`
        )
        .join('')}
      ${routes
        .map(
          (r) => `
        <div style="display:flex;justify-content:space-between;gap:8px;padding:8px 10px;border-bottom:1px solid var(--line-soft);font-size:13px;">
          <span><strong>${esc(r.name)}</strong>${r.mode ? ` · ${esc(r.mode)}` : ''}</span>
          <span style="color:var(--muted);">${esc(r.schedule || '')}</span>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderLeaders() {
  const el = document.getElementById('leaders');
  if (!el) return;
  const list = leadersData?.representatives || [];
  if (!isEnabled('leaders') || !list.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="leaders-h" class="card-title">${esc(t('leadersTitle'))}</h3>
        <p class="card-sub">Verified public representatives &amp; officials</p>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
      ${list
        .map(
          (rep) => `
        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line-soft);">
          <div style="font-size:12px;font-weight:700;color:var(--accent);">${esc(rep.role)}</div>
          <div style="font-weight:700;font-size:15px;margin:2px 0;">${esc(rep.name)}</div>
          <div style="font-size:12px;color:var(--muted);">${esc(rep.constituency || '')}${rep.party ? ` · ${esc(rep.party)}` : ''}</div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderCivic() {
  const el = document.getElementById('civic');
  if (!el) return;
  const portals = civicData?.portals || [];
  if (!isEnabled('civic') || !portals.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="civic-h" class="card-title">${esc(t('civicTitle'))}</h3>
        <p class="card-sub">Official citizen portals &amp; grievances</p>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
      ${portals
        .map(
          (p) => `
        <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line-soft);color:inherit;text-decoration:none;">
          <div>
            <div style="font-weight:600;font-size:14px;">${esc(p.name)}</div>
            ${p.description ? `<div style="font-size:12px;color:var(--muted);">${esc(p.description)}</div>` : ''}
          </div>
          <span style="color:var(--accent);font-weight:700;">↗</span>
        </a>`
        )
        .join('')}
    </div>
  `;
}

function renderAtlasTeaser() {
  const el = document.getElementById('civic-atlas');
  if (!el) return;
  const levels = atlasSnapshot?.levels || [];
  if (!isEnabled('atlas') || !levels.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div>
        <h3 id="civic-atlas-h" class="card-title">${esc(t('atlasTitle'))}</h3>
        <p class="card-sub" style="margin-top:4px;">${esc(atlasSnapshot.description || 'Explore administrative boundaries, choropleth data layers, and civic overlays.')}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          ${levels
            .map(
              (lv) => `<span style="font-size:12px;padding:4px 10px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-weight:600;">${esc(lv.label)}: ${(lv.features || []).length}</span>`
            )
            .join('')}
        </div>
      </div>
      <a href="/atlas.html" style="padding:10px 16px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:14px;text-decoration:none;">
        ${esc(t('openAtlas'))} →
      </a>
    </div>
  `;
}

function renderTrivia() {
  const el = document.getElementById('trivia');
  if (!el) return;
  const facts = Array.isArray(factsData) ? factsData : [];
  if (!isEnabled('trivia') || !facts.length) {
    el.hidden = true;
    return;
  }
  const current = facts[state.factIndex % facts.length];
  el.hidden = false;
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
      <div>
        <span style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--trivia-muted);">${esc(t('triviaTitle'))}</span>
        <p id="trivia-h" style="margin:8px 0 0;font-size:18px;font-weight:600;line-height:1.45;color:var(--trivia-ink);">
          ${esc(pickText(current.fact, current.fact_local))}
        </p>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" id="trivia-next" style="padding:8px 14px;border-radius:999px;border:1px solid var(--trivia-line);background:transparent;color:var(--trivia-ink);font-weight:600;cursor:pointer;">
          ${esc(t('nextFact'))}
        </button>
        <button type="button" id="trivia-share" style="padding:8px 14px;border-radius:999px;border:1px solid var(--trivia-line);background:var(--trivia-ink);color:var(--trivia-bg);font-weight:600;cursor:pointer;">
          ${esc(t('share'))}
        </button>
      </div>
    </div>
  `;
  el.querySelector('#trivia-next')?.addEventListener('click', () => {
    state.factIndex = (state.factIndex + 1) % facts.length;
    renderTrivia();
  });
  el.querySelector('#trivia-share')?.addEventListener('click', () => {
    shareItem({
      theme: 'trivia',
      badge: t('triviaTitle'),
      title: pickText(current.fact, current.fact_local),
      sharePath: `/share/fact/${slugify(current.id || current.fact)}.html`,
    });
  });
}

function renderPeople() {
  const el = document.getElementById('people');
  if (!el) return;
  const people = peopleData?.people || [];
  if (!isEnabled('people') || !people.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head">
      <div>
        <h3 id="people-h" class="card-title">${esc(t('peopleTitle'))}</h3>
        <p class="card-sub">Verified notable figures connected to ${esc(siteConfig.siteName)}</p>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:10px;">
      ${people
        .slice(0, 8)
        .map(
          (p) => `
        <article style="padding:12px;border-radius:14px;background:var(--surface-2);border:1px solid var(--line-soft);">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--people);">${esc(p.field || p.category)}</div>
          <h4 style="margin:4px 0;font-size:15px;">${esc(p.name)}</h4>
          <p style="margin:0;font-size:13px;color:var(--ink-2);line-height:1.45;">${esc(p.contribution || p.bio)}</p>
          ${p.source ? `<a href="${esc(p.source)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:12px;color:var(--accent);">${esc(t('viewSource'))} ↗</a>` : ''}
        </article>`
        )
        .join('')}
    </div>
  `;
}

/* ---------- Hide Empty Groups & Build Section Nav ---------- */
function syncGroupVisibilityAndNav() {
  document.querySelectorAll('main .group').forEach((group) => {
    const visibleCards = Array.from(group.querySelectorAll('.card')).filter((c) => !c.hidden);
    group.hidden = visibleCards.length === 0;
  });

  const navItems = [
    { id: 'weather', label: t('weatherTitle') },
    { id: 'rates', label: t('ratesTitle') },
    { id: 'news', label: t('newsTitle') },
    { id: 'events', label: t('eventsTitle') },
    { id: 'contacts', label: t('contactsTitle') },
    { id: 'transit', label: t('transitTitle') },
    { id: 'leaders', label: t('leadersTitle') },
    { id: 'civic', label: t('civicTitle') },
    { id: 'civic-atlas', label: t('atlasTitle') },
    { id: 'trivia', label: t('triviaTitle') },
    { id: 'people', label: t('peopleTitle') },
  ].filter((item) => {
    const target = document.getElementById(item.id);
    return target && !target.hidden;
  });

  const navHtml = navItems
    .map((item) => `<a class="nav-pill" href="#${item.id}">${esc(item.label)}</a>`)
    .join('');

  const sectionNav = document.getElementById('section-nav');
  if (sectionNav) sectionNav.innerHTML = `<div class="section-nav-inner">${navHtml}</div>`;
  const footerNav = document.getElementById('footer-nav');
  if (footerNav) footerNav.innerHTML = navHtml;
}

/* ---------- Instant Search (/) ---------- */
function buildSearchIndex() {
  const idx = [];
  if (isEnabled('contacts')) {
    for (const c of emergencyData?.contacts || []) {
      idx.push({
        type: t('contactsTitle'),
        title: pickText(c.name, c.name_local),
        meta: `${c.phone} · ${c.category || ''}`,
        href: `tel:${String(c.phone).replace(/[^+\d]/g, '')}`,
        searchText: `${c.name} ${c.name_local || ''} ${c.phone} ${c.category || ''}`.toLowerCase(),
      });
    }
  }
  if (isEnabled('news')) {
    for (const n of newsData?.items || []) {
      idx.push({
        type: t('newsTitle'),
        title: pickText(n.title, n.title_local),
        meta: n.source || '',
        href: n.url,
        external: true,
        searchText: `${n.title} ${n.source || ''}`.toLowerCase(),
      });
    }
  }
  if (isEnabled('events')) {
    for (const e of eventsData?.events || []) {
      idx.push({
        type: t('eventsTitle'),
        title: pickText(e.title, e.title_local),
        meta: `${e.date}${e.venue ? ` · ${e.venue}` : ''}`,
        href: '#events',
        searchText: `${e.title} ${e.venue || ''} ${e.category || ''}`.toLowerCase(),
      });
    }
  }
  if (isEnabled('transit')) {
    for (const h of transitData?.hubs || []) {
      idx.push({
        type: t('transitTitle'),
        title: h.name,
        meta: h.notes || h.code || '',
        href: '#transit',
        searchText: `${h.name} ${h.code || ''} ${h.notes || ''}`.toLowerCase(),
      });
    }
  }
  if (isEnabled('people')) {
    for (const p of peopleData?.people || []) {
      idx.push({
        type: t('peopleTitle'),
        title: p.name,
        meta: p.field || p.category || '',
        href: '#people',
        searchText: `${p.name} ${p.field || ''} ${p.contribution || ''}`.toLowerCase(),
      });
    }
  }
  state.searchIndex = idx;
}

function initSearchAndSos() {
  const sosOpen = document.getElementById('sos-open');
  const sosPanel = document.getElementById('sos-panel');
  if (sosOpen && sosPanel) {
    sosOpen.addEventListener('click', () => {
      const next = sosPanel.hidden;
      sosPanel.hidden = !next;
      sosOpen.setAttribute('aria-expanded', next ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      if (!sosPanel.hidden && !sosPanel.contains(e.target) && !sosOpen.contains(e.target)) {
        sosPanel.hidden = true;
        sosOpen.setAttribute('aria-expanded', 'false');
      }
    });
  }

  const dialog = document.getElementById('search-dialog');
  const openBtn = document.getElementById('search-open');
  const closeBtn = document.getElementById('search-close');
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');

  if (!dialog || !openBtn || !input || !results) return;

  const renderResults = (q) => {
    const query = q.trim().toLowerCase();
    if (!query) {
      results.innerHTML = `<p style="padding:16px;color:var(--muted);font-size:14px;">${esc(t('searchEmpty'))}</p>`;
      return;
    }
    const matches = state.searchIndex.filter((item) => item.searchText.includes(query)).slice(0, 12);
    if (!matches.length) {
      results.innerHTML = `<p style="padding:16px;color:var(--muted);font-size:14px;">${esc(t('searchNoResults'))}</p>`;
      return;
    }
    results.innerHTML = matches
      .map(
        (m) => `
      <a href="${esc(m.href)}" ${m.external ? 'target="_blank" rel="noopener noreferrer"' : ''} class="search-hit" style="display:block;padding:12px 16px;border-bottom:1px solid var(--line-soft);text-decoration:none;color:inherit;">
        <div style="font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;">${esc(m.type)}</div>
        <div style="font-weight:600;font-size:14px;">${esc(m.title)}</div>
        ${m.meta ? `<div style="font-size:12px;color:var(--muted);">${esc(m.meta)}</div>` : ''}
      </a>`
      )
      .join('');
  };

  const openSearch = () => {
    dialog.hidden = false;
    renderResults(input.value);
    setTimeout(() => input.focus(), 20);
  };
  const closeSearch = () => {
    dialog.hidden = true;
  };

  openBtn.addEventListener('click', openSearch);
  closeBtn?.addEventListener('click', closeSearch);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closeSearch();
  });
  results.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeSearch();
  });
  input.addEventListener('input', () => renderResults(input.value));

  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape' && !dialog.hidden) {
      closeSearch();
    }
  });
}

/* ---------- Back to Top ---------- */
function initBackToTop() {
  const btn = document.getElementById('to-top');
  if (!btn) return;
  const onScroll = () => {
    btn.hidden = window.scrollY < 480;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ---------- Boot ---------- */
function renderAll() {
  renderChrome();
  renderTodayStrip();
  renderExplore();
  renderWeather();
  renderRates();
  renderNews();
  renderEvents();
  renderContacts();
  renderTransit();
  renderLeaders();
  renderCivic();
  renderAtlasTeaser();
  renderTrivia();
  renderPeople();
  syncGroupVisibilityAndNav();
  buildSearchIndex();
}

initAnalytics();
initLang();
initTheme();
initLangSwitch();
initSearchAndSos();
initBackToTop();
renderAll();
