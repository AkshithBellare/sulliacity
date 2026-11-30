/**
 * Hybrid WhatsApp & Rich Image Sharing.
 *
 * - On mobile browsers that support `navigator.share({ files })`, renders a
 *   1200x630 branded PNG card on an offscreen <canvas> and shares it natively.
 * - Everywhere else, opens `https://wa.me/?text=...` pointing to the build-time
 *   static `/share/<type>/<slug>.html` URL so WhatsApp renders the OG card.
 */

import siteConfig from '../site.config.json';

const FALLBACK_ORIGIN = String(siteConfig.canonicalUrl || 'https://sulliacity.vercel.app').replace(/\/+$/, '');
const SITE_NAME = siteConfig.siteName || 'City Portal';
const SITE_INITIALS = SITE_NAME.split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((w) => w[0].toUpperCase())
  .join('') || 'CP';

export function activeOrigin() {
  if (typeof window !== 'undefined' && window.location?.origin && window.location.protocol === 'https:') {
    // BASE_URL adds the folder on GitHub Pages, such as /sulliacity/.
    return (window.location.origin + import.meta.env.BASE_URL).replace(/\/+$/, '');
  }
  return FALLBACK_ORIGIN;
}

const DOMAIN = (() => {
  try {
    return new URL(activeOrigin()).host;
  } catch {
    return siteConfig.domain || 'sulliacity.vercel.app';
  }
})();

export function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

const THEMES = {
  green: {
    bg: '#f2f5f3',
    card: '#FFFFFF',
    border: '#d8e2df',
    accent: '#a8480f',
    accentSoft: '#fcebdd',
    ink: '#12211f',
    ink2: '#4A5750',
    muted: '#5c6c69',
  },
  amber: {
    bg: '#FDF6EC',
    card: '#FFFFFF',
    border: '#F3D9B5',
    accent: '#9A4D09',
    accentSoft: '#FDF1E2',
    ink: '#12211f',
    ink2: '#4A5750',
    muted: '#5c6c69',
  },
  red: {
    bg: '#FDF2F0',
    card: '#FFFFFF',
    border: '#F5C9C4',
    accent: '#A3201A',
    accentSoft: '#FDECEA',
    ink: '#12211f',
    ink2: '#4A5750',
    muted: '#5c6c69',
  },
  blue: {
    bg: '#EFF3FA',
    card: '#FFFFFF',
    border: '#C9D6EE',
    accent: '#2B4C8C',
    accentSoft: '#E8EEF8',
    ink: '#12211f',
    ink2: '#4A5750',
    muted: '#5c6c69',
  },
  trivia: {
    bg: '#823609',
    card: '#a8480f',
    border: '#3c8582',
    accent: '#b9e4e0',
    accentSoft: '#12706d',
    ink: '#FFFFFF',
    ink2: '#d9f0ee',
    muted: '#b9e4e0',
  },
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  const joinedLen = lines.join(' ').length;
  if (lines.length === maxLines && joinedLen < words.join(' ').length - 2) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}…`;
  }
  return lines;
}

async function renderShareCardFile(card) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const t = THEMES[card.theme] || THEMES.green;
  const isDark = card.theme === 'trivia';
  const font = 'Inter, system-ui, -apple-system, sans-serif';

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, 1200, 630);

  drawRoundRect(ctx, 36, 36, 1128, 558, 28);
  ctx.fillStyle = t.card;
  ctx.fill();
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundRect(ctx, 36, 36, 14, 558, 7);
  ctx.fillStyle = isDark ? '#f29a5c' : t.accent;
  ctx.fill();

  const badgeText = String(card.badge || SITE_NAME).toUpperCase();
  ctx.font = `700 18px ${font}`;
  const badgeW = Math.min(540, Math.max(150, ctx.measureText(badgeText).width + 44));
  drawRoundRect(ctx, 88, 82, badgeW, 42, 21);
  ctx.fillStyle = t.accentSoft;
  ctx.fill();
  ctx.fillStyle = t.accent;
  ctx.fillText(badgeText, 110, 109);

  const titleSize = card.highlight ? 48 : isDark ? 40 : 46;
  const titleLH = Math.round(titleSize * 1.22);
  ctx.font = `800 ${titleSize}px ${font}`;
  ctx.fillStyle = t.ink;
  const titleLines = wrapCanvasText(ctx, card.title, 1020, card.highlight ? 2 : isDark ? 4 : 3);
  let y = 178;
  for (const line of titleLines) {
    ctx.fillText(line, 88, y);
    y += titleLH;
  }
  y += 12;

  if (card.highlight) {
    ctx.font = `800 54px ${font}`;
    ctx.fillStyle = t.accent;
    const hl = wrapCanvasText(ctx, card.highlight, 1020, 1);
    ctx.fillText(hl[0] || '', 88, y + 44);
    y += 74;
  }

  ctx.font = `500 25px ${font}`;
  ctx.fillStyle = t.ink2;
  const details = (card.lines || [])
    .filter(Boolean)
    .slice(0, 3)
    .flatMap((line) => wrapCanvasText(ctx, line, 1020, 2))
    .slice(0, 4);
  for (let i = 0; i < details.length; i += 1) {
    const ly = y + 28 + i * 36;
    if (ly > 488) break;
    ctx.fillText(details[i], 88, ly);
  }

  ctx.strokeStyle = t.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(88, 518);
  ctx.lineTo(1112, 518);
  ctx.stroke();

  drawRoundRect(ctx, 88, 535, 38, 38, 10);
  ctx.fillStyle = isDark ? '#FFFFFF' : '#a8480f';
  ctx.fill();
  ctx.font = `800 17px ${font}`;
  ctx.fillStyle = isDark ? '#a8480f' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(SITE_INITIALS, 107, 560);

  ctx.textAlign = 'left';
  ctx.font = `700 22px ${font}`;
  ctx.fillStyle = t.ink;
  ctx.fillText(SITE_NAME, 140, 560);

  ctx.textAlign = 'right';
  ctx.font = `500 20px ${font}`;
  ctx.fillStyle = t.muted;
  ctx.fillText(card.footer || DOMAIN, 1112, 560);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  const filename = `${slugify(card.title || SITE_NAME) || 'sullia-city'}.png`;
  return new File([blob], filename, { type: 'image/png' });
}

export function buildShareUrl(sharePath) {
  const origin = activeOrigin();
  if (!sharePath) return origin;
  if (/^https?:\/\//i.test(sharePath)) return sharePath;
  const clean = sharePath.startsWith('/') ? sharePath : `/${sharePath}`;
  return `${origin}${clean}`;
}

export function buildWhatsAppHref(card) {
  const url = card.externalUrl || buildShareUrl(card.sharePath);
  const parts = [card.text || card.title, url].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(parts.join('\n'))}`;
}

function isTouchDevice() {
  return (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0)
  );
}

export async function shareItem(card) {
  const url = card.externalUrl || buildShareUrl(card.sharePath);
  const text = card.text || card.title;

  if (isTouchDevice() && typeof navigator.share === 'function' && card.attachImage !== false) {
    try {
      const file = await renderShareCardFile(card);
      if (file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: card.title,
          text: `${text}\n${url}`,
        });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }

  const waHref = buildWhatsAppHref(card);
  window.open(waHref, '_blank', 'noopener,noreferrer');
}
