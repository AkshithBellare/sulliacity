import { defineConfig } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildIcs, eventPageUrl, icsPath } from './src/calendar.js';

const siteConfig = JSON.parse(
  readFileSync(resolve(process.cwd(), 'site.config.json'), 'utf-8')
);

const resolvedSiteUrl = String(
  process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    process.env.CF_PAGES_URL ||
    siteConfig.canonicalUrl
).replace(/\/+$/, '');

const localLang = siteConfig.localLang || 'hi';

function injectSiteMetadata() {
  return {
    name: 'inject-site-metadata',
    transformIndexHtml(html) {
      return html
        .replaceAll('__SITE_NAME__', siteConfig.siteName || 'City Portal')
        .replaceAll('__NATIVE_NAME__', siteConfig.nativeName || '')
        .replaceAll('__SITE_DOMAIN__', siteConfig.domain || 'cityportal.example')
        .replaceAll('__SITE_URL__', resolvedSiteUrl)
        .replaceAll('__SITE_TAGLINE__', siteConfig.tagline || '')
        .replaceAll('__SITE_REGION__', siteConfig.region || '')
        .replaceAll('__SITE_PIN__', siteConfig.pinCode || '')
        .replaceAll('__LOCAL_LANG__', localLang)
        .replaceAll('__LOCAL_LANG_LABEL__', siteConfig.localLangLabel || 'हिन्दी');
    },
  };
}

/** One .ics per verified event and language, keyed by URL path. */
function buildCalendarFiles() {
  const path = resolve(process.cwd(), 'data/events.json');
  const files = new Map();
  if (!existsSync(path)) return files;
  const data = JSON.parse(readFileSync(path, 'utf-8'));
  for (const event of data.events || []) {
    if (event.verified === false) continue;
    for (const lang of ['en', localLang]) {
      const title = lang === localLang ? event.title_local || event.title : event.title;
      const venue = lang === localLang ? event.venue_local || event.venue : event.venue;
      files.set(
        icsPath(event.id, lang, localLang),
        buildIcs(
          { ...event, title, venue },
          {
            pageUrl: eventPageUrl(event.id, resolvedSiteUrl, lang, localLang),
            startsLabel: 'Starts',
            updatedAt: data.updated_at,
            siteName: siteConfig.siteName || 'City Portal',
            domain: siteConfig.domain || 'cityportal.example',
          }
        )
      );
    }
  }
  return files;
}

/** Serves the .ics files in dev and writes them to dist/ on build. */
function eventCalendars() {
  return {
    name: 'event-calendars',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0];
        const ics = path.startsWith('/calendar/') ? buildCalendarFiles().get(path) : null;
        if (!ics) return next();
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
        res.end(ics);
      });
    },
    generateBundle() {
      for (const [path, source] of buildCalendarFiles()) {
        this.emitFile({ type: 'asset', fileName: path.slice(1), source });
      }
    },
  };
}

export default defineConfig({
  plugins: [injectSiteMetadata(), eventCalendars()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        map: resolve(process.cwd(), 'map.html'),
        atlas: resolve(process.cwd(), 'atlas.html'),
      },
    },
  },
});
