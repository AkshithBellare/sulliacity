/**
 * City Portal — Interactive Illustrated City Map Engine (Map 1)
 *
 * Reads `data/map_geo.json` and `data/map_places.json`.
 * Provides smooth pan/zoom (mouse + touch pinch), category filtering,
 * GPS Locate Me, guided mini-tour, responsive place drawer, and mounts
 * the city-specific `src/easter-egg.js` plug-in.
 */

import siteConfig from '../site.config.json';
import mapGeo from '../data/map_geo.json';
import mapPlaces from '../data/map_places.json';
import { initAnalytics, trackEvent } from './analytics.js';
import { initEasterEgg } from './easter-egg.js';

const STORAGE_PREFIX = siteConfig.storagePrefix || 'city-portal';
const LOCAL_LANG = siteConfig.localLang || 'hi';
const LOCAL_LABEL = siteConfig.localLangLabel || 'हिन्दी';

const BOARD_W = mapGeo?.board?.width || 2400;
const BOARD_H = mapGeo?.board?.height || 2350;
const PROJ = mapGeo?.projection || {};

const state = {
  lang: 'en',
  activeCategory: 'all',
  selectedId: null,
  tx: 0,
  ty: 0,
  scale: mapPlaces?.initialZoom || 0.72,
  minScale: 0.35,
  maxScale: 2.6,
  tourActive: false,
  tourIndex: 0,
};

const els = {
  viewport: document.getElementById('map-viewport'),
  world: document.getElementById('map-world'),
  baseLayer: document.getElementById('map-base-layer'),
  tourLayer: document.getElementById('tour-layer'),
  userLayer: document.getElementById('user-location-layer'),
  landmarksLayer: document.getElementById('landmarks-layer'),
  easterEggLayer: document.getElementById('easter-egg-layer'),
  filterStrip: document.getElementById('filter-strip'),
  mobileFilter: document.getElementById('mobile-filter'),
  placeSheet: document.getElementById('place-sheet'),
  toast: document.getElementById('map-toast'),
  tourBar: document.getElementById('tour-bar'),
  tourStatus: document.getElementById('tour-status'),
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function project(lat, lon) {
  if (PROJ.scale && PROJ.west != null && PROJ.north != null) {
    const x = PROJ.offX + (lon - PROJ.west) * (PROJ.cosLat || 1) * PROJ.scale;
    const y = PROJ.offY + (PROJ.north - lat) * PROJ.scale;
    return { x, y };
  }
  return { x: BOARD_W / 2, y: BOARD_H / 2 };
}

function getPlaceCoords(p) {
  if (typeof p.x === 'number' && typeof p.y === 'number') return { x: p.x, y: p.y };
  if (typeof p.lat === 'number' && typeof p.lon === 'number') return project(p.lat, p.lon);
  return { x: BOARD_W / 2, y: BOARD_H / 2 };
}

let toastTimer = 0;
function showToast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

/* ---------- Viewport Transform (60fps Pan + Zoom + Pinch) ---------- */
function applyTransform() {
  if (!els.world) return;
  els.world.style.width = `${BOARD_W}px`;
  els.world.style.height = `${BOARD_H}px`;
  els.world.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale})`;
}

function clampScale(s) {
  return Math.max(state.minScale, Math.min(state.maxScale, s));
}

function centerOn(x, y, nextScale = state.scale) {
  const rect = els.viewport.getBoundingClientRect();
  state.scale = clampScale(nextScale);
  state.tx = rect.width / 2 - x * state.scale;
  state.ty = rect.height / 2 - y * state.scale;
  applyTransform();
}

function recenter() {
  const c = mapPlaces?.initialCenter;
  if (c && typeof c.lat === 'number' && typeof c.lon === 'number') {
    const pt = project(c.lat, c.lon);
    centerOn(pt.x, pt.y, mapPlaces?.initialZoom || 0.72);
  } else {
    centerOn(BOARD_W / 2, BOARD_H / 2, mapPlaces?.initialZoom || 0.72);
  }
}

function zoomAt(factor, clientX, clientY) {
  const rect = els.viewport.getBoundingClientRect();
  const cx = clientX - rect.left;
  const cy = clientY - rect.top;
  const wx = (cx - state.tx) / state.scale;
  const wy = (cy - state.ty) / state.scale;
  state.scale = clampScale(state.scale * factor);
  state.tx = cx - wx * state.scale;
  state.ty = cy - wy * state.scale;
  applyTransform();
}

function bindPointerPanZoom() {
  if (!els.viewport) return;
  els.viewport.style.touchAction = 'none';
  const pointers = new Map();
  let lastDist = 0;
  let lastMid = null;

  els.viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.landmark-pin')) return;
    els.viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastDist = 0;
    lastMid = null;
  });

  els.viewport.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      state.tx += e.clientX - prev.x;
      state.ty += e.clientY - prev.y;
      applyTransform();
    } else if (pointers.size === 2) {
      const [p1, p2] = Array.from(pointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      if (lastDist > 0 && lastMid) {
        state.tx += mid.x - lastMid.x;
        state.ty += mid.y - lastMid.y;
        zoomAt(dist / lastDist, mid.x, mid.y);
      }
      lastDist = dist;
      lastMid = mid;
    }
  });

  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    lastDist = 0;
    lastMid = null;
  };
  els.viewport.addEventListener('pointerup', endPointer);
  els.viewport.addEventListener('pointercancel', endPointer);

  els.viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAt(factor, e.clientX, e.clientY);
    },
    { passive: false }
  );
}

/* ---------- Base SVG Geometry Layer ---------- */
function renderBaseLayer() {
  if (!els.baseLayer) return;
  const roads = mapGeo?.roads || {};
  const waterPolys = mapGeo?.waterPolys || [];
  const waterLines = mapGeo?.waterLines || [];
  const rail = mapGeo?.rail || [];
  const boundary = mapGeo?.cityBoundary || mapGeo?.cmcBoundary || '';

  els.baseLayer.innerHTML = `
    <svg viewBox="0 0 ${BOARD_W} ${BOARD_H}" width="${BOARD_W}" height="${BOARD_H}" aria-hidden="true">
      <rect width="${BOARD_W}" height="${BOARD_H}" fill="var(--map-land-a)" />
      ${boundary ? `<path d="${boundary}" fill="var(--map-town-core)" stroke="var(--map-boundary)" stroke-width="5" stroke-dasharray="14 10" />` : ''}
      <g fill="var(--map-water)" opacity="0.85">
        ${waterPolys.map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-water)" stroke-width="10" stroke-linecap="round">
        ${waterLines.map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-sub)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
        ${(roads.local || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-edge)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">
        ${(roads.secondary || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-sub)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
        ${(roads.secondary || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-edge)" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
        ${(roads.major || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-main)" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
        ${(roads.major || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="var(--map-road-dash)" stroke-width="2" stroke-dasharray="12 12">
        ${(roads.major || []).map((d) => `<path d="${d}" />`).join('')}
      </g>
      <g fill="none" stroke="#5b6670" stroke-width="6" stroke-dasharray="14 8">
        ${rail.map((d) => `<path d="${d}" />`).join('')}
      </g>
    </svg>
  `;
}

/* ---------- Categories & Landmark Pins ---------- */
function renderFilters() {
  const cats = [{ id: 'all', label: 'All' }, ...(mapPlaces?.categories || [])];
  if (els.filterStrip) {
    els.filterStrip.innerHTML = cats
      .map(
        (c) => `
      <button type="button" class="filter-chip ${state.activeCategory === c.id ? 'is-active' : ''}" data-cat="${esc(c.id)}" role="tab" aria-selected="${state.activeCategory === c.id}">
        ${esc(state.lang === LOCAL_LANG && c.label_local ? c.label_local : c.label)}
      </button>`
      )
      .join('');
    els.filterStrip.onclick = (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      state.activeCategory = btn.dataset.cat;
      renderFilters();
      renderLandmarks();
    };
  }
}

function visiblePlaces() {
  const all = mapPlaces?.places || [];
  if (state.activeCategory === 'all') return all;
  return all.filter((p) => p.category === state.activeCategory);
}

function renderLandmarks() {
  if (!els.landmarksLayer) return;
  const places = visiblePlaces();
  els.landmarksLayer.innerHTML = places
    .map((p) => {
      const { x, y } = getPlaceCoords(p);
      const name = state.lang === LOCAL_LANG && p.name_local ? p.name_local : p.name;
      const isSelected = state.selectedId === p.id;
      return `
        <button
          type="button"
          class="landmark-pin ${isSelected ? 'is-selected' : ''}"
          data-id="${esc(p.id)}"
          style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%);min-width:44px;min-height:44px;border:0;background:transparent;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;"
          aria-label="${esc(name)}"
        >
          <span style="width:28px;height:28px;border-radius:50%;background:${isSelected ? 'var(--gold)' : 'var(--accent)'};color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,.22);border:2px solid var(--surface);">
            ${esc(p.icon || '●')}
          </span>
          <span style="background:var(--label-bg);color:var(--ink);font-size:12px;font-weight:700;padding:3px 8px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,.14);white-space:nowrap;">
            ${esc(name)}
          </span>
        </button>`;
    })
    .join('');

  els.landmarksLayer.onclick = (e) => {
    const btn = e.target.closest('button[data-id]');
    if (!btn) return;
    const place = (mapPlaces?.places || []).find((p) => p.id === btn.dataset.id);
    if (place) selectPlace(place);
  };
}

function selectPlace(place) {
  state.selectedId = place.id;
  renderLandmarks();
  const { x, y } = getPlaceCoords(place);
  centerOn(x, y, Math.max(state.scale, 1.0));
  openPlaceSheet(place);
  trackEvent('map_place_select', { id: place.id });
}

function openPlaceSheet(place) {
  if (!els.placeSheet) return;
  const name = state.lang === LOCAL_LANG && place.name_local ? place.name_local : place.name;
  const desc = state.lang === LOCAL_LANG && place.description_local ? place.description_local : place.description;
  const gmapsUrl =
    typeof place.lat === 'number' && typeof place.lon === 'number'
      ? `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`
      : '';

  els.placeSheet.classList.add('is-open');
  els.placeSheet.innerHTML = `
    <div style="padding:18px 20px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div>
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--accent);">${esc(place.category || 'Landmark')}</span>
          <h2 style="margin:4px 0 0;font-family:var(--font-display);font-size:20px;">${esc(name)}</h2>
        </div>
        <button type="button" id="sheet-close" style="min-width:44px;min-height:44px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:12px;font-size:18px;cursor:pointer;" aria-label="Close details">×</button>
      </div>
      ${desc ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.5;color:var(--ink-2);">${esc(desc)}</p>` : ''}
      ${place.hours ? `<p style="margin:8px 0 0;font-size:13px;color:var(--muted);">Hours: ${esc(place.hours)}</p>` : ''}
      <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">
        ${gmapsUrl ? `<a href="${esc(gmapsUrl)}" target="_blank" rel="noopener noreferrer" style="padding:10px 14px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:13px;text-decoration:none;">Open in Google Maps ↗</a>` : ''}
      </div>
    </div>
  `;
  els.placeSheet.querySelector('#sheet-close')?.addEventListener('click', () => {
    state.selectedId = null;
    els.placeSheet.classList.remove('is-open');
    renderLandmarks();
  });
}

/* ---------- Guided Tour ---------- */
function bindTour() {
  const toggleBtn = document.getElementById('tour-toggle');
  const nextBtn = document.getElementById('tour-next');
  const stopBtn = document.getElementById('tour-stop');
  const stops = (mapPlaces?.places || []).slice(0, 6);
  if (!toggleBtn || !stops.length) return;

  const visitStop = () => {
    const p = stops[state.tourIndex % stops.length];
    selectPlace(p);
    if (els.tourStatus) {
      els.tourStatus.textContent = `Stop ${(state.tourIndex % stops.length) + 1}/${stops.length}: ${p.name}`;
    }
  };

  toggleBtn.addEventListener('click', () => {
    state.tourActive = !state.tourActive;
    if (els.tourBar) els.tourBar.hidden = !state.tourActive;
    if (state.tourActive) {
      state.tourIndex = 0;
      visitStop();
    }
  });

  nextBtn?.addEventListener('click', () => {
    state.tourIndex = (state.tourIndex + 1) % stops.length;
    visitStop();
  });

  stopBtn?.addEventListener('click', () => {
    state.tourActive = false;
    if (els.tourBar) els.tourBar.hidden = true;
  });
}

/* ---------- GPS Locate Me ---------- */
function bindControls() {
  document.getElementById('zoom-in')?.addEventListener('click', () => {
    const rect = els.viewport.getBoundingClientRect();
    zoomAt(1.22, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.getElementById('zoom-out')?.addEventListener('click', () => {
    const rect = els.viewport.getBoundingClientRect();
    zoomAt(0.82, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.getElementById('recenter')?.addEventListener('click', recenter);

  document.getElementById('locate-me')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('GPS location is not supported in this browser.');
      return;
    }
    showToast('Locating you…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = project(pos.coords.latitude, pos.coords.longitude);
        if (els.userLayer) {
          els.userLayer.innerHTML = `<div style="position:absolute;left:${pt.x}px;top:${pt.y}px;transform:translate(-50%,-50%);width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 8px rgba(37,99,235,.25);"></div>`;
        }
        centerOn(pt.x, pt.y, 1.15);
        showToast('Centered on your GPS position.');
      },
      () => showToast('Could not access GPS location.')
    );
  });

  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const next = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}:theme`, next);
    } catch {
      // ignore
    }
  });

  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      state.lang = state.lang === 'en' ? LOCAL_LANG : 'en';
      document.documentElement.lang = state.lang;
      langBtn.textContent = state.lang === 'en' ? LOCAL_LABEL : 'EN';
      renderFilters();
      renderLandmarks();
    });
  }
}

/* ---------- Boot ---------- */
initAnalytics();
renderBaseLayer();
renderFilters();
renderLandmarks();
bindPointerPanZoom();
bindControls();
bindTour();
recenter();

initEasterEgg({
  layerEl: els.easterEggLayer,
  toggleBtn: document.getElementById('easter-egg-toggle'),
  geo: mapGeo,
  places: mapPlaces,
  project,
  panTo: centerOn,
  showToast,
});
