#!/usr/bin/env node
/**
 * Generate static Open Graph preview cards (dist/og/home.png, dist/og/<type>/<slug>.png)
 * and lightweight redirect share pages (dist/share/<type>/<slug>.html) at build time.
 *
 * Reads all branding & metadata from `site.config.json`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = process.cwd();
const DIST = resolve(ROOT, process.env.VITE_PAGES ? 'dist-pages' : 'dist');

function readJson(relPath, fallback = null) {
  const full = resolve(ROOT, relPath);
  if (!existsSync(full)) return fallback;
  return JSON.parse(readFileSync(full, 'utf-8'));
}

const siteConfig = readJson('site.config.json', {
  siteName: 'City Portal',
  domain: 'sulliacity.vercel.app',
  canonicalUrl: 'https://sulliacity.vercel.app',
  tagline: 'Civic & daily guide',
  region: 'India',
});

const CANONICAL = String(
  process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    process.env.CF_PAGES_URL ||
    siteConfig.canonicalUrl ||
    'https://sulliacity.vercel.app'
).replace(/\/+$/, '');

const SITE_NAME = siteConfig.siteName || 'City Portal';
const DOMAIN = (() => {
  try {
    return new URL(CANONICAL).host;
  } catch {
    return siteConfig.domain || 'sulliacity.vercel.app';
  }
})();

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function escapeXml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Splits text into lines of up to `width` characters. Nothing is ever cut off. */
function wrapText(text, width) {
  const lines = [''];
  for (const word of String(text || '').trim().split(/\s+/)) {
    const line = lines[lines.length - 1];
    if (!line || line.length + word.length + 1 <= width) lines[lines.length - 1] = line ? `${line} ${word}` : word;
    else lines.push(word);
  }
  return lines;
}

/** The largest text size at which the whole title and subtitle fit above the footer line. */
export function layoutCard(title, subtitle) {
  const subtitleLines = wrapText(subtitle, 66);
  const subtitleHeight = subtitleLines.length * 36;
  for (let size = 54; size >= 18; size -= 1) {
    // 1008 px is the space between the margins. Bold sans-serif letters average about 0.56 of the text size.
    const lines = wrapText(title, Math.floor(1008 / (size * 0.56)));
    const step = Math.round(size * 1.24);
    const top = 160 + size;
    const subtitleTop = top + (lines.length - 1) * step + 50;
    if (subtitleTop + subtitleHeight - 36 <= 485) return { size, step, top, lines, subtitleLines, subtitleTop };
  }
  throw new Error(`Share card text doesn't fit: ${title.slice(0, 60)}`);
}

function buildOgSvg({ badge, title, subtitle, accent = '#a8480f', bg = '#fbf4ec' }) {
  const c = layoutCard(title, subtitle);
  const text = (lines, y, step, attrs) => lines
    .map((line, i) => `<text x="96" y="${y + i * step}" font-family="sans-serif" ${attrs}>${escapeXml(line)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="${bg}" />
    <rect x="40" y="40" width="1120" height="550" rx="28" fill="#FFFFFF" stroke="#eadccb" stroke-width="2" />
    <rect x="40" y="40" width="16" height="550" rx="8" fill="${accent}" />
    <text x="96" y="120" font-family="sans-serif" font-size="24" font-weight="700" fill="${accent}">${escapeXml(badge)}</text>
    ${text(c.lines, c.top, c.step, `font-size="${c.size}" font-weight="800" fill="#2a1a10"`)}
    ${text(c.subtitleLines, c.subtitleTop, 36, 'font-size="28" font-weight="500" fill="#5d4c40"')}
    <line x1="96" y1="505" x2="1104" y2="505" stroke="#eadccb" stroke-width="2" />
    <text x="96" y="555" font-family="sans-serif" font-size="24" font-weight="700" fill="#2a1a10">${escapeXml(SITE_NAME)}</text>
    <text x="1104" y="555" text-anchor="end" font-family="sans-serif" font-size="22" fill="#6e5b4d">${escapeXml(DOMAIN)}</text>
  </svg>`;
}

function writePng(relOut, svg) {
  const full = resolve(DIST, relOut);
  mkdirSync(dirname(full), { recursive: true });
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } });
  writeFileSync(full, resvg.render().asPng());
}

function writeShareHtml(relOut, { title, description, ogImage, redirectTo }) {
  const full = resolve(DIST, relOut);
  mkdirSync(dirname(full), { recursive: true });
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
${process.env.VITE_PAGES ? '  <meta name="robots" content="noindex, nofollow" />\n' : ''}  <title>${escapeXml(title)} — ${escapeXml(SITE_NAME)}</title>
  <meta name="description" content="${escapeXml(description)}" />
  <meta property="og:title" content="${escapeXml(title)}" />
  <meta property="og:description" content="${escapeXml(description)}" />
  <meta property="og:image" content="${escapeXml(CANONICAL)}/${escapeXml(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta http-equiv="refresh" content="0;url=${escapeXml(redirectTo)}" />
</head>
<body><p>Redirecting to <a href="${escapeXml(redirectTo)}">${escapeXml(SITE_NAME)}</a>…</p></body>
</html>`;
  writeFileSync(full, html, 'utf-8');
}

function main() {
  if (!existsSync(DIST)) {
    console.error('dist/ does not exist; run vite build first.');
    process.exit(1);
  }

  // Home OG card
  writePng(
    'og/home.png',
    buildOgSvg({
      badge: (siteConfig.region || SITE_NAME).toUpperCase(),
      title: SITE_NAME,
      subtitle: siteConfig.tagline || 'Live civic & daily guide',
    })
  );

  // Share pages for trivia facts
  const facts = readJson('data/facts.json', []);
  let count = 1;
  for (const f of Array.isArray(facts) ? facts : []) {
    const slug = slugify(f.id || f.fact);
    if (!slug) continue;
    const ogRel = `og/fact/${slug}.png`;
    writePng(
      ogRel,
      buildOgSvg({
        badge: 'DID YOU KNOW?',
        title: f.fact,
        subtitle: f.category || SITE_NAME,
        accent: '#1f6b5c',
      })
    );
    writeShareHtml(`share/fact/${slug}.html`, {
      title: `Did You Know? — ${SITE_NAME}`,
      description: f.fact,
      ogImage: ogRel,
      redirectTo: `${CANONICAL}/#trivia`,
    });
    count += 1;
  }

  console.log(`Generated ${count} OG card(s) and static share page(s) in ${DIST.split('/').pop()}/.`);
}

main();
