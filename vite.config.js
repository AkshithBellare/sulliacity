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

// Set only by `npm run build:pages`, which makes the GitHub Pages copy.
const PAGES = Boolean(process.env.VITE_PAGES);
const base = process.env.BASE_PATH || '/';

const localLang = siteConfig.localLang || 'kn';

function injectSiteMetadata() {
  return {
    name: 'inject-site-metadata',
    transformIndexHtml(html) {
      const page = PAGES ? html.replace('<head>', '<head>\n    <meta name="robots" content="noindex, nofollow" />') : html;
      // Vite adds the base folder to files such as scripts and images, but not to ordinary links.
      return page
        .replace(/(<a\b[^>]*\shref=")\/(?!\/)/g, (_, start) => start + base)
        .replaceAll('__SITE_NAME__', siteConfig.siteName || 'City Portal')
        .replaceAll('__NATIVE_NAME__', siteConfig.nativeName || '')
        .replaceAll('__SITE_DOMAIN__', PAGES ? resolvedSiteUrl.replace('https://', '') : siteConfig.domain || 'sulliacity.vercel.app')
        .replaceAll('__SITE_URL__', resolvedSiteUrl)
        .replaceAll('__SITE_TAGLINE__', siteConfig.tagline || '')
        .replaceAll('__SITE_REGION__', siteConfig.region || '')
        .replaceAll('__SITE_PIN__', siteConfig.pinCode || '')
        .replaceAll('__LOCAL_LANG__', localLang)
        .replaceAll('__LOCAL_LANG_LABEL__', siteConfig.localLangLabel || 'ಕನ್ನಡ');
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
            pageUrl: eventPageUrl(event.id, resolvedSiteUrl),
            startsLabel: 'Starts',
            updatedAt: data.updated_at,
            siteName: siteConfig.siteName || 'City Portal',
            domain: siteConfig.domain || 'sulliacity.vercel.app',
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

/** Ward ids and names only, so home page search doesn't have to bundle the ward polygons. */
function wardNames() {
  const id = 'virtual:ward-names';
  return {
    name: 'ward-names',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(source) {
      if (source !== `\0${id}`) return null;
      const snapshot = JSON.parse(readFileSync(resolve(process.cwd(), 'data/atlas_snapshot.json'), 'utf-8'));
      const rows = (snapshot.levels || []).flatMap((level) => level.features).map((f) => [f.id, f.properties.name, f.properties.name_local]);
      return `export default ${JSON.stringify(rows)};`;
    },
  };
}

/** How many people and facts there are, so the home page can show both numbers before either list loads. */
function listCounts() {
  const id = 'virtual:list-counts';
  const read = (name) => JSON.parse(readFileSync(resolve(process.cwd(), `data/${name}.json`), 'utf-8'));
  return {
    name: 'list-counts',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (source) => (source === `\0${id}` ? `export default ${JSON.stringify({ people: read('people').people.length, facts: read('facts').length })};` : null),
  };
}

export default defineConfig({
  base,
  plugins: [injectSiteMetadata(), eventCalendars(), wardNames(), listCounts()],
  build: {
    outDir: PAGES ? 'dist-pages' : 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        map: resolve(process.cwd(), 'map.html'),
        atlas: resolve(process.cwd(), 'atlas.html'),
      },
      output: {
        // The road and water shapes rarely change, so they get their own cacheable file.
        manualChunks: (id) => (id.includes('data/map_geo.json') ? 'map-geo' : undefined),
      },
    },
  },
});
