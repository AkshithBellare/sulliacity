import { inject, track } from '@vercel/analytics';

let initialized = false;

/**
 * Initializes Vercel Web Analytics once per page load.
 * In local dev (`vite`), runs in development mode so events log locally without polluting production data.
 */
export function initAnalytics() {
  if (initialized) return;
  initialized = true;
  // The GitHub Pages copy has no analytics.
  if (import.meta.env.VITE_PAGES) return;
  // Vercel serves the analytics script only on deployments; a local preview would log a 404.
  if (!import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(window.location.hostname)) return;
  try {
    inject({ mode: import.meta.env.DEV ? 'development' : 'production' });
  } catch {
    // Analytics should never block or break the page.
  }
}

/**
 * Tracks a custom event with flat primitive properties (string | number | boolean).
 */
export function trackEvent(name, props) {
  try {
    if (!props) {
      track(name);
      return;
    }
    const clean = {};
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === '') continue;
      clean[k] = typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : String(v);
    }
    track(name, Object.keys(clean).length ? clean : undefined);
  } catch {
    // Ignore analytics errors.
  }
}
