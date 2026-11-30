/**
 * City Portal — Thematic Civic Data Atlas Engine (Map 2)
 *
 * Boundary-agnostic and theme-agnostic polygon & overlay viewer.
 * Reads `data/atlas_snapshot.json` (arbitrary polygon levels + point/line overlays)
 * and `data/atlas_enrichment.json` (arbitrary choropleth data lenses & metrics).
 */

import siteConfig from '../site.config.json';
import snapshot from '../data/atlas_snapshot.json';
import enrichment from '../data/atlas_enrichment.json';
import { initAnalytics, trackEvent } from './analytics.js';
import { getLang, initLang, LOCAL_LANG, pickText, setLang } from './i18n.js';

const UI = {
  en: {
    back: 'Sullia City', badge: 'Taluk Atlas', find: 'Find a village or ward', ward: 'Ward', village: 'Village', area: 'Land area',
    rank: 'Rank', of: 'of', highest: 'highest first', layers: 'Map layers', none: 'No matching villages or wards', close: 'Close',
    locating: 'Finding your village or ward…', noGps: "Couldn't get your location. Check your browser's location permission.",
    outside: "You're outside Sullia taluk, or outside the town if you're viewing wards.", inWard: "You're in", source: 'Source', compared: 'Compared with other areas of the same type.',
    note: 'Permanent water is left out.', credit: `Boundaries: KGIS · As of ${snapshot.fetched_at.slice(0, 10)}`,
  },
  local: {
    back: 'ಸುಳ್ಯ', badge: 'ತಾಲೂಕು ಅಟ್ಲಾಸ್', find: 'ಗ್ರಾಮ ಅಥವಾ ವಾರ್ಡ್ ಹುಡುಕಿ', ward: 'ವಾರ್ಡ್', village: 'ಗ್ರಾಮ', area: 'ಭೂಪ್ರದೇಶ',
    rank: 'ಸ್ಥಾನ', of: '/', highest: 'ಹೆಚ್ಚಿನಿಂದ ಕಡಿಮೆಗೆ', layers: 'ನಕ್ಷೆಯ ಪದರಗಳು', none: 'ಯಾವುದೇ ಗ್ರಾಮ ಅಥವಾ ವಾರ್ಡ್ ಸಿಗಲಿಲ್ಲ', close: 'ಮುಚ್ಚಿ',
    locating: 'ನಿಮ್ಮ ಗ್ರಾಮ ಅಥವಾ ವಾರ್ಡ್ ಹುಡುಕಲಾಗುತ್ತಿದೆ…', noGps: 'ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಬ್ರೌಸರ್‌ನ ಸ್ಥಳ ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ.',
    outside: 'ನೀವು ಸುಳ್ಯ ತಾಲೂಕಿನ ಹೊರಗಿದ್ದೀರಿ (ವಾರ್ಡ್‌ಗಳನ್ನು ನೋಡುತ್ತಿದ್ದರೆ, ಪಟ್ಟಣದ ಹೊರಗಿದ್ದೀರಿ).', inWard: 'ನೀವು ಇರುವ ಸ್ಥಳ:', source: 'ಮೂಲ', compared: 'ಇದೇ ಬಗೆಯ ಇತರ ಪ್ರದೇಶಗಳೊಂದಿಗೆ ಹೋಲಿಕೆ.',
    note: 'ಶಾಶ್ವತ ಜಲಪ್ರದೇಶ ಸೇರಿಲ್ಲ.', credit: `ಗಡಿಗಳು: KGIS · ${snapshot.fetched_at.slice(0, 10)}ರಂತೆ`,
  },
};
const ui = (key) => (getLang() === LOCAL_LANG ? UI.local : UI.en)[key];
const label = (item) => pickText(item.label, item.label_local);

const STORAGE_PREFIX = siteConfig.storagePrefix || 'city-portal';
const LOCAL_LABEL = siteConfig.localLangLabel || 'ಕನ್ನಡ';

const LEVELS = snapshot?.levels || [];
const OVERLAYS = snapshot?.overlays || [];
const THEMES = enrichment?.themes || [];
const METRICS = enrichment?.metrics || {};

const SVG_W = 1000;
const SVG_H = 820;
const PAD = 48;

const state = {
  levelId: LEVELS[0]?.id || '',
  themeId: THEMES[0]?.id || 'none',
  activeOverlays: new Set(OVERLAYS.filter((o) => o.defaultVisible).map((o) => o.id)),
  selectedFeatureId: null,
  tx: 0,
  ty: 0,
  scale: 1,
};

const els = {
  viewport: document.getElementById('atlas-viewport'),
  stage: document.getElementById('atlas-stage'),
  svg: document.getElementById('atlas-svg'),
  modeTabs: document.getElementById('mode-tabs'),
  overlayChips: document.getElementById('overlay-chips'),
  themeStrip: document.getElementById('theme-strip'),
  legend: document.getElementById('atlas-legend'),
  snapshotPill: document.getElementById('snapshot-pill'),
  detailSheet: document.getElementById('detail-sheet'),
  layersSheet: document.getElementById('layers-sheet'),
  layersCount: document.getElementById('layers-count'),
  tooltip: document.getElementById('hover-tooltip'),
  toast: document.getElementById('atlas-toast'),
  searchInput: document.getElementById('atlas-search'),
  searchResults: document.getElementById('search-results'),
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ---------- Projection from snapshot.bbox ---------- */
const BBOX = snapshot?.bbox || { south: 28.5, west: 77.1, north: 28.7, east: 77.3 };
const MID_LAT = (BBOX.south + BBOX.north) / 2;
const COS_LAT = Math.cos((MID_LAT * Math.PI) / 180);
const SPAN_X = Math.max(0.0001, (BBOX.east - BBOX.west) * COS_LAT);
const SPAN_Y = Math.max(0.0001, BBOX.north - BBOX.south);
const PROJ_SCALE = Math.min((SVG_W - 2 * PAD) / SPAN_X, (SVG_H - 2 * PAD) / SPAN_Y);
const OFF_X = (SVG_W - SPAN_X * PROJ_SCALE) / 2;
const OFF_Y = (SVG_H - SPAN_Y * PROJ_SCALE) / 2;

function project(lat, lon) {
  return [
    Number((OFF_X + (lon - BBOX.west) * COS_LAT * PROJ_SCALE).toFixed(1)),
    Number((OFF_Y + (BBOX.north - lat) * PROJ_SCALE).toFixed(1)),
  ];
}

function ringToPath(ring) {
  if (!Array.isArray(ring) || ring.length < 2) return '';
  return (
    ring
      .map(([lon, lat], i) => {
        const [x, y] = project(lat, lon);
        return `${i === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join('') + 'Z'
  );
}

function geometryToPath(geom) {
  if (!geom) return '';
  if (geom.type === 'Polygon') {
    return (geom.coordinates || []).map(ringToPath).join(' ');
  }
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates || []).flatMap((poly) => poly.map(ringToPath)).join(' ');
  }
  if (geom.type === 'MultiLineString') {
    return (geom.coordinates || []).map((coordinates) => geometryToPath({ type: 'LineString', coordinates })).join('');
  }
  if (geom.type === 'LineString') {
    return (geom.coordinates || [])
      .map(([lon, lat], i) => {
        const [x, y] = project(lat, lon);
        return `${i === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join('');
  }
  return '';
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInFeature(lon, lat, feat) {
  const g = feat.geometry;
  if (!g) return false;
  if (g.type === 'Polygon') return pointInRing(lon, lat, g.coordinates[0] || []);
  if (g.type === 'MultiPolygon') return (g.coordinates || []).some((poly) => pointInRing(lon, lat, poly[0] || []));
  return false;
}

/* ---------- Colours and ranks ---------- */
const features = () => (LEVELS.find((l) => l.id === state.levelId) || LEVELS[0])?.features || [];
const activeTheme = () => THEMES.find((x) => x.id === state.themeId) || THEMES[0];
const metricsOf = (f) => METRICS[f.id] || {};
/** Villages and town wards are measured on separate colour scales. */
const scaleOf = (theme) => theme.scales[state.levelId] || theme;
const kindOf = (f) => (f.id.startsWith('ward-') ? `${ui('ward')} ${f.properties.number}` : ui('village'));
const wardName = (f) => pickText(f.properties.name, f.properties.name_local);

function colorFor(value, theme) {
  if (value == null) return 'var(--line)';
  return theme.palette[scaleOf(theme).breaks.filter((b) => value >= b).length];
}

/** 1 is the highest value. Wards with the same value share a rank. */
function rankOf(value, key) {
  return 1 + features().filter((f) => metricsOf(f)[key] > value).length;
}

let toastTimer = 0;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

/* ---------- Pan and zoom ---------- */
const MIN_SCALE = 0.3;
const MAX_SCALE = 24; // the town is small compared with the taluk
let suppressClick = false;

function applyTransform() {
  const { width, height } = els.viewport.getBoundingClientRect();
  state.tx = Math.min(width / 2, Math.max(width / 2 - SVG_W * state.scale, state.tx));
  state.ty = Math.min(height / 2, Math.max(height / 2 - SVG_H * state.scale, state.ty));
  els.stage.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale})`;
  els.stage.style.setProperty('--dot', String(5.5 / state.scale));
  els.stage.style.setProperty('--px', `${1 / state.scale}px`); // one screen pixel at any zoom
}

function zoomAt(factor, clientX, clientY) {
  const rect = els.viewport.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, state.scale * factor));
  state.tx = x - ((x - state.tx) * next) / state.scale;
  state.ty = y - ((y - state.ty) * next) / state.scale;
  state.scale = next;
  applyTransform();
}

function zoomCenter(factor) {
  const r = els.viewport.getBoundingClientRect();
  zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2);
}

/** Bounds of the level being shown, in drawing units. */
function levelBox() {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of features()) {
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const [lon, lat] of polys.flatMap((poly) => poly[0])) {
      const [x, y] = project(lat, lon);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function resetView() {
  const rect = els.viewport.getBoundingClientRect();
  const top = document.getElementById('atlas-topbar').getBoundingClientRect().bottom + 8;
  // On phones the legend runs along the bottom, so fit the city above it.
  const bottom = rect.width < 820 ? rect.height - els.legend.getBoundingClientRect().top + 10 : 24;
  const { x, y, w, h } = levelBox();
  const space = Math.max(160, rect.height - top - bottom);
  state.scale = Math.max(MIN_SCALE, Math.min((rect.width - 24) / w, space / h));
  state.tx = rect.width / 2 - (x + w / 2) * state.scale;
  state.ty = top + space / 2 - (y + h / 2) * state.scale;
  applyTransform();
}

function focusFeature(f) {
  const box = els.svg.querySelector(`path[data-fid="${f.id}"]`)?.getBBox();
  if (!box) return;
  const rect = els.viewport.getBoundingClientRect();
  const mobile = rect.width < 820;
  state.scale = Math.max(state.scale, Math.min(MAX_SCALE / 2, rect.width / (box.width * 3)));
  state.tx = rect.width * (mobile ? 0.5 : 0.6) - (box.x + box.width / 2) * state.scale;
  state.ty = rect.height * (mobile ? 0.38 : 0.55) - (box.y + box.height / 2) * state.scale;
  applyTransform();
}

function bindPanZoom() {
  const pointers = new Map();
  let lastDist = 0;
  let lastMid = null;
  let travelled = 0;

  // A drag can start on a ward. Moving more than 6px counts as a drag, not a tap.
  els.viewport.addEventListener('pointerdown', (e) => {
    if (!pointers.size) {
      travelled = 0;
      suppressClick = false;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastDist = 0;
    lastMid = null;
  });
  window.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travelled += Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    if (travelled > 6 || pointers.size > 1) suppressClick = true;
    if (pointers.size === 1 && suppressClick) {
      state.tx += e.clientX - prev.x;
      state.ty += e.clientY - prev.y;
      applyTransform();
    } else if (pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      if (lastDist > 0) {
        state.tx += mid.x - lastMid.x;
        state.ty += mid.y - lastMid.y;
        zoomAt(dist / lastDist, mid.x, mid.y);
      }
      lastDist = dist;
      lastMid = mid;
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    lastDist = 0;
    lastMid = null;
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  els.viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX, e.clientY);
  }, { passive: false });
}

/* ---------- Controls ---------- */
function renderControls() {
  els.modeTabs.innerHTML = LEVELS.map((lv) =>
    `<button type="button" class="mode-tab" role="tab" data-level="${esc(lv.id)}" aria-selected="${lv.id === state.levelId}">${esc(label(lv))}</button>`).join('');
  els.themeStrip.hidden = !THEMES.length;
  els.themeStrip.innerHTML = THEMES.map((th) =>
    `<button type="button" class="theme-pill" role="radio" data-theme-id="${esc(th.id)}" aria-checked="${th.id === state.themeId}">${esc(label(th))}</button>`).join('');
  els.overlayChips.innerHTML = OVERLAYS.map((ov) =>
    `<button type="button" class="overlay-chip" data-overlay="${esc(ov.id)}" aria-pressed="${state.activeOverlays.has(ov.id)}"><span class="swatch" style="background:${esc(ov.color)}"></span>${esc(label(ov))}</button>`).join('');
  els.layersCount.textContent = String(state.activeOverlays.size);
  els.layersSheet.innerHTML = `
    <div class="sheet-top"><h2>${esc(ui('layers'))}</h2><button type="button" class="mc-close" data-close aria-label="${esc(ui('close'))}">×</button></div>
    ${OVERLAYS.map((ov) => `<button type="button" class="layer-row" data-overlay="${esc(ov.id)}" aria-pressed="${state.activeOverlays.has(ov.id)}">
      <span class="swatch" style="background:${esc(ov.color)}"></span>${esc(label(ov))}<b aria-hidden="true">${state.activeOverlays.has(ov.id) ? '✓' : ''}</b></button>`).join('')}`;
}

function renderLegend() {
  const th = activeTheme();
  const edges = [scaleOf(th).min, ...scaleOf(th).breaks];
  const pct = th.unit === '%' ? '%' : '';
  els.legend.innerHTML = `
    <strong>${esc(label(th))} (${esc(th.unit)})</strong>
    <div class="legend-scale">${th.palette.map((c, i) => `<span><i style="background:${esc(c)}"></i>${esc(edges[i])}${pct}${i === 4 ? '+' : ''}</span>`).join('')}</div>
    <p>${esc(pickText(th.note, th.note_local))}</p>
    <p>${esc(ui('source'))}: ${esc(th.source)}</p>`;
}

/* ---------- Map ---------- */
function renderMap() {
  const th = activeTheme();
  els.svg.setAttribute('viewBox', `0 0 ${SVG_W} ${SVG_H}`);
  els.svg.style.width = `${SVG_W}px`;
  els.svg.style.height = `${SVG_H}px`;

  const wards = features().map((f) => {
    const value = metricsOf(f)[th.metricKey];
    const selected = f.id === state.selectedFeatureId;
    return `<path class="ward ${selected ? 'is-selected' : ''}" data-fid="${esc(f.id)}" tabindex="0" role="button" d="${geometryToPath(f.geometry)}" fill="${colorFor(value, th)}"
      aria-label="${esc(`${wardName(f)}, ${label(th)} ${value} ${th.unit}`)}" />`;
  });
  // Draw the selected ward last so its neighbours don't cover its outline.
  const selectedIndex = features().findIndex((f) => f.id === state.selectedFeatureId);
  if (selectedIndex >= 0) wards.push(wards.splice(selectedIndex, 1)[0]);

  const overlays = OVERLAYS.filter((ov) => state.activeOverlays.has(ov.id)).map((ov) =>
    ov.features.map((f, i) => {
      if (f.geometry.type === 'Point') {
        const [x, y] = project(f.geometry.coordinates[1], f.geometry.coordinates[0]);
        return `<circle data-point="${esc(ov.id)}:${i}" cx="${x}" cy="${y}" style="r:calc(var(--dot) * 1px);cursor:pointer" fill="${esc(ov.color)}" stroke="#fff" class="atlas-dot" />`;
      }
      const area = f.geometry.type.endsWith('Polygon');
      return `<path d="${geometryToPath(f.geometry)}" fill="${area ? esc(ov.color) : 'none'}" stroke="${esc(ov.color)}" class="${area ? 'atlas-area' : 'atlas-line'}" pointer-events="none" />`;
    }).join('')).join('');

  els.svg.innerHTML = `<g>${wards.join('')}</g><g>${overlays}</g>`;
  renderLegend();
}

function pointAt(target) {
  const ref = target.closest?.('[data-point]')?.dataset.point;
  if (!ref) return null;
  const [id, i] = ref.split(':');
  const ov = OVERLAYS.find((o) => o.id === id);
  const p = ov.features[Number(i)].properties;
  return `${label(ov)}: ${pickText(p.name, p.name_local)}`;
}

function closeSheets() {
  state.selectedFeatureId = null;
  for (const sheet of [els.detailSheet, els.layersSheet]) {
    sheet.classList.remove('is-open');
    sheet.inert = true;
  }
  document.body.classList.remove('has-sheet-open');
  renderMap();
}

function openSheet(sheet) {
  const other = sheet === els.detailSheet ? els.layersSheet : els.detailSheet;
  other.classList.remove('is-open');
  other.inert = true;
  sheet.inert = false;
  sheet.classList.add('is-open');
  // On desktop the panel doesn't cover the map controls, so they stay visible.
  document.body.classList.toggle('has-sheet-open', window.innerWidth < 820);
}

function openDetail(f, { focus = false } = {}) {
  state.selectedFeatureId = f.id;
  renderMap();
  if (focus) focusFeature(f);
  const m = metricsOf(f);
  const total = features().length;
  els.detailSheet.innerHTML = `
    <div class="sheet-top">
      <div><span class="mc-when">${esc(kindOf(f))}</span><h2>${esc(wardName(f))}</h2></div>
      <button type="button" class="mc-close" data-close aria-label="${esc(ui('close'))}">×</button>
    </div>
    <div class="metric-list">${THEMES.map((th) => {
      const v = m[th.metricKey];
      const { min, max } = scaleOf(th);
      const width = max > min ? (100 * (v - min)) / (max - min) : 0;
      return `<div class="metric-row"><span>${esc(label(th))}</span><strong>${esc(v)}${th.unit === '%' ? '%' : ` ${esc(th.unit)}`}</strong>
        <div class="metric-bar"><i style="width:${width.toFixed(1)}%"></i></div>
        <small>${esc(ui('rank'))} ${rankOf(v, th.metricKey)} ${esc(ui('of'))} ${total}, ${esc(ui('highest'))}</small></div>`;
    }).join('')}</div>
    <small>${esc(ui('area'))}: ${esc(m.land_km2)} km². ${esc(ui('note'))} ${esc(ui('compared'))}</small>`;
  openSheet(els.detailSheet);
  trackEvent('atlas_feature_select', { id: f.id });
}

/** Switch to the level that holds this area, and return the area. */
function showLevelOf(id) {
  const level = LEVELS.find((lv) => lv.features.some((f) => f.id === id));
  if (!level) return null;
  if (level.id !== state.levelId) {
    state.levelId = level.id;
    renderControls();
    renderMap();
  }
  return level.features.find((f) => f.id === id);
}

/* ---------- Events ---------- */
function bindEvents() {
  const findWard = (target) => {
    const id = target.closest?.('path[data-fid]')?.dataset.fid;
    return id && features().find((f) => f.id === id);
  };
  els.svg.addEventListener('click', (e) => {
    if (suppressClick) return;
    const point = pointAt(e.target);
    if (point) {
      showToast(point);
      return;
    }
    const ward = findWard(e.target);
    if (ward) openDetail(ward);
  });
  els.svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const ward = findWard(e.target);
    if (!ward) return;
    e.preventDefault();
    openDetail(ward);
    els.detailSheet.querySelector('[data-close]').focus();
  });
  if (window.matchMedia('(hover: hover)').matches) {
    els.svg.addEventListener('pointermove', (e) => {
      const ward = findWard(e.target);
      const th = activeTheme();
      const text = pointAt(e.target) || (ward && `${wardName(ward)}: ${metricsOf(ward)[th.metricKey]}${th.unit === '%' ? '%' : ` ${th.unit}`}`);
      els.tooltip.hidden = !text;
      if (!text) return;
      els.tooltip.textContent = text;
      els.tooltip.style.left = `${Math.min(e.clientX + 14, window.innerWidth - els.tooltip.offsetWidth - 10)}px`;
      els.tooltip.style.top = `${e.clientY + 14}px`;
    });
    els.svg.addEventListener('pointerleave', () => {
      els.tooltip.hidden = true;
    });
  }

  els.modeTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-level]');
    if (!btn) return;
    state.levelId = btn.dataset.level;
    renderControls();
    closeSheets();
    resetView();
  });
  els.themeStrip.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-id]');
    if (!btn) return;
    state.themeId = btn.dataset.themeId;
    renderControls();
    renderMap();
    els.themeStrip.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
  });
  const toggleOverlay = (e) => {
    const btn = e.target.closest('[data-overlay]');
    if (!btn) return;
    const id = btn.dataset.overlay;
    const parent = e.currentTarget;
    if (!state.activeOverlays.delete(id)) state.activeOverlays.add(id);
    renderControls();
    renderMap();
    parent.querySelector(`[data-overlay="${id}"]`)?.focus({ preventScroll: true });
  };
  els.overlayChips.addEventListener('click', toggleOverlay);
  els.layersSheet.addEventListener('click', toggleOverlay);
  document.getElementById('layers-btn').addEventListener('click', () => openSheet(els.layersSheet));

  for (const sheet of [els.detailSheet, els.layersSheet]) {
    sheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeSheets();
    });
    let startY = null;
    sheet.addEventListener('touchstart', (e) => {
      startY = sheet.scrollTop <= 0 ? e.touches[0].clientY : null;
    }, { passive: true });
    sheet.addEventListener('touchend', (e) => {
      if (startY !== null && e.changedTouches[0].clientY - startY > 60) closeSheets();
      startY = null;
    });
  }

  // Search
  const wrap = document.getElementById('search-wrap');
  const closeSearch = () => {
    wrap.classList.remove('is-open');
    els.searchResults.hidden = true;
    els.searchInput.value = '';
  };
  document.getElementById('search-toggle').addEventListener('click', () => {
    wrap.classList.add('is-open');
    els.searchInput.focus();
  });
  document.getElementById('search-close').addEventListener('click', closeSearch);
  els.searchInput.addEventListener('input', () => {
    const q = els.searchInput.value.trim().toLowerCase();
    els.searchResults.hidden = !q;
    if (!q) return;
    const hits = LEVELS.flatMap((lv) => lv.features).filter((f) => {
      const p = f.properties;
      return `${p.name} ${p.name_local} ${p.kgis_name}`.toLowerCase().includes(q) || String(p.number) === q;
    }).slice(0, 8);
    els.searchResults.innerHTML = hits.length
      ? hits.map((f) => `<button type="button" class="atlas-hit" data-hit="${esc(f.id)}">${esc(wardName(f))} <small>${esc(kindOf(f))}</small></button>`).join('')
      : `<div class="mc-empty">${esc(ui('none'))}</div>`;
  });
  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.searchResults.querySelector('button')?.click();
  });
  els.searchResults.addEventListener('click', (e) => {
    const id = e.target.closest('[data-hit]')?.dataset.hit;
    const ward = id && showLevelOf(id);
    if (!ward) return;
    closeSearch();
    openDetail(ward, { focus: true });
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeSearch();
    closeSheets();
  });

  document.getElementById('zoom-in').addEventListener('click', () => zoomCenter(1.35));
  document.getElementById('zoom-out').addEventListener('click', () => zoomCenter(0.74));
  document.getElementById('zoom-reset').addEventListener('click', resetView);
  window.addEventListener('resize', resetView);

  document.getElementById('locate-me').addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast(ui('noGps'));
      return;
    }
    showToast(ui('locating'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const ward = features().find((f) => pointInFeature(coords.longitude, coords.latitude, f));
        if (!ward) {
          showToast(ui('outside'));
          return;
        }
        openDetail(ward, { focus: true });
        showToast(`${ui('inWard')} ${wardName(ward)}`);
      },
      () => showToast(ui('noGps')),
      { timeout: 12000 }
    );
  });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const saved = document.documentElement.dataset.theme;
    const isDark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem(`${STORAGE_PREFIX}:theme`, isDark ? 'light' : 'dark');
    } catch {
      // Storage can be blocked; the theme still changes for this visit.
    }
  });
  document.getElementById('lang-toggle').addEventListener('click', () => {
    setLang(getLang() === LOCAL_LANG ? 'en' : LOCAL_LANG);
    renderText();
  });
}

function renderText() {
  document.getElementById('back-label').textContent = ui('back');
  document.getElementById('atlas-badge').textContent = ui('badge');
  document.getElementById('lang-toggle').textContent = getLang() === LOCAL_LANG ? 'EN' : LOCAL_LABEL;
  els.searchInput.placeholder = ui('find');
  els.searchInput.setAttribute('aria-label', ui('find'));
  els.snapshotPill.textContent = ui('credit');
  renderControls();
  renderMap();
  const open = state.selectedFeatureId && features().find((f) => f.id === state.selectedFeatureId);
  if (open) openDetail(open);
}

/* ---------- Start ---------- */
initAnalytics();
initLang();
els.detailSheet.inert = true;
els.layersSheet.inert = true;
renderText();
bindPanZoom();
bindEvents();
resetView();

// Links from home page search: /atlas.html?ward=<id>
const wanted = new URLSearchParams(window.location.search).get('ward');
const linked = wanted && showLevelOf(wanted);
if (linked) openDetail(linked, { focus: true });
