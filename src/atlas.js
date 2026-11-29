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

const STORAGE_PREFIX = siteConfig.storagePrefix || 'city-portal';
const LOCAL_LANG = siteConfig.localLang || 'hi';
const LOCAL_LABEL = siteConfig.localLangLabel || 'हिन्दी';

const LEVELS = snapshot?.levels || [];
const OVERLAYS = snapshot?.overlays || [];
const THEMES = enrichment?.themes || [];
const METRICS = enrichment?.metrics || {};

const SVG_W = 1000;
const SVG_H = 820;
const PAD = 48;

const state = {
  lang: 'en',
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

/* ---------- Choropleth Color Ramp ---------- */
function activeLevel() {
  return LEVELS.find((l) => l.id === state.levelId) || LEVELS[0];
}

function activeTheme() {
  return THEMES.find((t) => t.id === state.themeId) || null;
}

function colorForValue(val, theme) {
  if (!theme || val == null || Number.isNaN(Number(val))) return 'var(--zone-a-fill)';
  const palette = theme.palette || ['#e5f5e0', '#a1d99b', '#41ab5d', '#006d2c'];
  const min = theme.min ?? 0;
  const max = theme.max ?? 100;
  const ratio = Math.max(0, Math.min(1, (Number(val) - min) / Math.max(0.0001, max - min)));
  const idx = Math.min(palette.length - 1, Math.floor(ratio * palette.length));
  return palette[idx];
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

/* ---------- Pan & Zoom ---------- */
function applyTransform() {
  if (!els.stage) return;
  els.stage.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale})`;
}

function resetView() {
  if (!els.viewport) return;
  const rect = els.viewport.getBoundingClientRect();
  const s = Math.min(rect.width / SVG_W, rect.height / SVG_H) * 0.92;
  state.scale = Math.max(0.45, Math.min(2.2, s));
  state.tx = (rect.width - SVG_W * state.scale) / 2;
  state.ty = (rect.height - SVG_H * state.scale) / 2 + 24;
  applyTransform();
}

function bindPanZoom() {
  if (!els.viewport) return;
  els.viewport.style.touchAction = 'none';
  const pointers = new Map();
  let lastDist = 0;

  els.viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('path[data-fid], circle[data-oid]')) return;
    els.viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastDist = 0;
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
      if (lastDist > 0) {
        state.scale = Math.max(0.4, Math.min(4.5, state.scale * (dist / lastDist)));
        applyTransform();
      }
      lastDist = dist;
    }
  });

  const end = (e) => {
    pointers.delete(e.pointerId);
    lastDist = 0;
  };
  els.viewport.addEventListener('pointerup', end);
  els.viewport.addEventListener('pointercancel', end);

  els.viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      state.scale = Math.max(0.4, Math.min(4.5, state.scale * (e.deltaY < 0 ? 1.12 : 0.89)));
      applyTransform();
    },
    { passive: false }
  );
}

/* ---------- UI Chrome ---------- */
function renderTabsAndChips() {
  if (els.modeTabs) {
    els.modeTabs.innerHTML = LEVELS.map(
      (lv) => `
      <button type="button" class="mode-tab ${lv.id === state.levelId ? 'is-active' : ''}" data-level="${esc(lv.id)}" role="tab" aria-selected="${lv.id === state.levelId}">
        ${esc(lv.label)}
      </button>`
    ).join('');
    els.modeTabs.onclick = (e) => {
      const btn = e.target.closest('button[data-level]');
      if (!btn) return;
      state.levelId = btn.dataset.level;
      state.selectedFeatureId = null;
      els.detailSheet?.classList.remove('is-open');
      renderTabsAndChips();
      renderMap();
    };
  }

  if (els.overlayChips) {
    els.overlayChips.innerHTML = OVERLAYS.map(
      (ov) => `
      <button type="button" class="overlay-chip ${state.activeOverlays.has(ov.id) ? 'is-active' : ''}" data-overlay="${esc(ov.id)}" aria-pressed="${state.activeOverlays.has(ov.id)}">
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${esc(ov.color || 'var(--accent)')};margin-right:6px;"></span>
        ${esc(ov.label)}
      </button>`
    ).join('');
    els.overlayChips.onclick = (e) => {
      const btn = e.target.closest('button[data-overlay]');
      if (!btn) return;
      const id = btn.dataset.overlay;
      if (state.activeOverlays.has(id)) state.activeOverlays.delete(id);
      else state.activeOverlays.add(id);
      renderTabsAndChips();
      renderMap();
    };
  }

  if (els.layersCount) {
    els.layersCount.textContent = String(state.activeOverlays.size);
  }

  if (els.themeStrip) {
    if (!THEMES.length) {
      els.themeStrip.hidden = true;
    } else {
      els.themeStrip.hidden = false;
      els.themeStrip.innerHTML = [
        { id: 'none', label: 'Boundaries Only' },
        ...THEMES,
      ]
        .map(
          (th) => `
        <button type="button" class="theme-chip ${th.id === state.themeId ? 'is-active' : ''}" data-theme-id="${esc(th.id)}" role="radio" aria-checked="${th.id === state.themeId}">
          ${esc(th.label)}
        </button>`
        )
        .join('');
      els.themeStrip.onclick = (e) => {
        const btn = e.target.closest('button[data-theme-id]');
        if (!btn) return;
        state.themeId = btn.dataset.themeId;
        renderTabsAndChips();
        renderMap();
      };
    }
  }

  if (els.snapshotPill) {
    els.snapshotPill.textContent = snapshot?.source ? `Source: ${snapshot.source}` : 'Civic Data Atlas';
  }
}

function renderLegend() {
  if (!els.legend) return;
  const theme = activeTheme();
  if (!theme) {
    els.legend.innerHTML = `<div style="font-size:12px;font-weight:600;">${esc(activeLevel()?.label || 'Boundaries')}</div>`;
    return;
  }
  const palette = theme.palette || ['#e5f5e0', '#a1d99b', '#41ab5d', '#006d2c'];
  els.legend.innerHTML = `
    <div style="font-size:12px;font-weight:700;margin-bottom:6px;">${esc(theme.label)} ${theme.unit ? `(${esc(theme.unit)})` : ''}</div>
    <div style="display:flex;height:10px;border-radius:999px;overflow:hidden;min-width:140px;">
      ${palette.map((c) => `<span style="flex:1;background:${esc(c)};"></span>`).join('')}
    </div>
    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:4px;">
      <span>${esc(theme.min ?? 0)}</span>
      <span>${esc(theme.max ?? 100)}</span>
    </div>
  `;
}

/* ---------- SVG Map Render ---------- */
function renderMap() {
  if (!els.svg) return;
  const level = activeLevel();
  const theme = activeTheme();
  const features = level?.features || [];

  els.svg.setAttribute('viewBox', `0 0 ${SVG_W} ${SVG_H}`);
  els.svg.setAttribute('width', String(SVG_W));
  els.svg.setAttribute('height', String(SVG_H));

  const polyMarkup = features
    .map((f) => {
      const fid = f.id || f.properties?.id || f.properties?.name;
      const metrics = METRICS[fid] || f.properties?.metrics || {};
      const val = theme ? metrics[theme.metricKey] : null;
      const fill = state.selectedFeatureId === fid ? 'var(--selected-fill)' : theme ? colorForValue(val, theme) : 'var(--zone-a-fill)';
      const stroke = state.selectedFeatureId === fid ? 'var(--selected-stroke)' : 'var(--zone-a-stroke)';
      return `<path data-fid="${esc(fid)}" d="${geometryToPath(f.geometry)}" fill="${fill}" stroke="${stroke}" stroke-width="${state.selectedFeatureId === fid ? 2.6 : 1.2}" style="cursor:pointer;transition:fill .15s ease;" />`;
    })
    .join('');

  const overlayMarkup = OVERLAYS.filter((ov) => state.activeOverlays.has(ov.id))
    .map((ov) => {
      const color = ov.color || 'var(--accent)';
      return (ov.features || [])
        .map((f, idx) => {
          if (f.geometry?.type === 'Point') {
            const [lon, lat] = f.geometry.coordinates;
            const [x, y] = project(lat, lon);
            return `<circle data-oid="${esc(ov.id)}:${idx}" cx="${x}" cy="${y}" r="6" fill="${esc(color)}" stroke="#fff" stroke-width="1.8" style="cursor:pointer;" />`;
          }
          return `<path d="${geometryToPath(f.geometry)}" fill="none" stroke="${esc(color)}" stroke-width="2.5" stroke-linecap="round" />`;
        })
        .join('');
    })
    .join('');

  els.svg.innerHTML = `<g id="atlas-polys">${polyMarkup}</g><g id="atlas-overlays">${overlayMarkup}</g>`;

  els.svg.onclick = (e) => {
    const poly = e.target.closest('path[data-fid]');
    if (poly) {
      const fid = poly.dataset.fid;
      const feat = features.find((f) => (f.id || f.properties?.id || f.properties?.name) === fid);
      if (feat) openDetail(feat);
    }
  };

  renderLegend();
}

function openDetail(feat) {
  const fid = feat.id || feat.properties?.id || feat.properties?.name;
  state.selectedFeatureId = fid;
  renderMap();
  if (!els.detailSheet) return;
  const props = feat.properties || {};
  const metrics = METRICS[fid] || props.metrics || {};

  els.detailSheet.classList.add('is-open');
  els.detailSheet.innerHTML = `
    <div style="padding:18px 20px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div>
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--accent);">${esc(activeLevel()?.label || 'Area')}</span>
          <h2 style="margin:4px 0 0;font-family:var(--font-display);font-size:20px;">${esc(props.name || fid)}</h2>
          ${props.parent ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(props.parent)}</div>` : ''}
        </div>
        <button type="button" id="detail-close" style="min-width:44px;min-height:44px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:12px;font-size:18px;cursor:pointer;" aria-label="Close inspector">×</button>
      </div>
      ${
        THEMES.length
          ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:14px;">
              ${THEMES.map(
                (th) => `
                <div style="padding:10px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line);">
                  <div style="font-size:11px;color:var(--muted);">${esc(th.label)}</div>
                  <strong style="font-size:17px;">${metrics[th.metricKey] != null ? esc(metrics[th.metricKey]) : '—'}${th.unit && metrics[th.metricKey] != null ? ` ${esc(th.unit)}` : ''}</strong>
                </div>`
              ).join('')}
            </div>`
          : ''
      }
      ${props.notes ? `<p style="margin:12px 0 0;font-size:13px;color:var(--ink-2);line-height:1.5;">${esc(props.notes)}</p>` : ''}
    </div>
  `;
  els.detailSheet.querySelector('#detail-close')?.addEventListener('click', () => {
    state.selectedFeatureId = null;
    els.detailSheet.classList.remove('is-open');
    renderMap();
  });
  trackEvent('atlas_feature_select', { id: fid });
}

/* ---------- Search & Controls ---------- */
function bindSearchAndControls() {
  if (els.searchInput && els.searchResults) {
    els.searchInput.addEventListener('input', () => {
      const q = els.searchInput.value.trim().toLowerCase();
      if (!q) {
        els.searchResults.hidden = true;
        return;
      }
      const features = activeLevel()?.features || [];
      const hits = features
        .filter((f) => String(f.properties?.name || f.id || '').toLowerCase().includes(q))
        .slice(0, 8);
      els.searchResults.hidden = false;
      els.searchResults.innerHTML = hits.length
        ? hits
            .map(
              (f) =>
                `<button type="button" data-hit="${esc(f.id || f.properties?.id || f.properties?.name)}" style="display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;font-size:13px;">${esc(f.properties?.name || f.id)}</button>`
            )
            .join('')
        : `<div style="padding:10px 12px;font-size:13px;color:var(--muted);">No matching areas</div>`;
    });

    els.searchResults.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-hit]');
      if (!btn) return;
      const feat = (activeLevel()?.features || []).find(
        (f) => (f.id || f.properties?.id || f.properties?.name) === btn.dataset.hit
      );
      if (feat) openDetail(feat);
      els.searchResults.hidden = true;
    });
  }

  document.getElementById('zoom-in')?.addEventListener('click', () => {
    state.scale = Math.min(4.5, state.scale * 1.22);
    applyTransform();
  });
  document.getElementById('zoom-out')?.addEventListener('click', () => {
    state.scale = Math.max(0.4, state.scale * 0.82);
    applyTransform();
  });
  document.getElementById('zoom-reset')?.addEventListener('click', resetView);

  document.getElementById('locate-me')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('GPS location is not supported in this browser.');
      return;
    }
    showToast('Checking your area via GPS…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const match = (activeLevel()?.features || []).find((f) => pointInFeature(longitude, latitude, f));
        if (match) {
          openDetail(match);
          showToast(`You are in ${match.properties?.name || match.id}`);
        } else {
          showToast('Your GPS position is outside the current atlas boundary.');
        }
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
    });
  }
}

/* ---------- Boot ---------- */
initAnalytics();
renderTabsAndChips();
renderMap();
bindPanZoom();
bindSearchAndControls();
resetView();
