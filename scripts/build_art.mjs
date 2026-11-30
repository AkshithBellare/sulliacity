#!/usr/bin/env node
/**
 * Draws the main image in light and dark versions: a hanging footbridge over the
 * Payaswini, with areca palms, a tiled house and the Western Ghats behind.
 * It's an illustration, not an exact drawing of the bridge at Aramburu.
 *
 * Run: node scripts/build_art.mjs <png-folder>
 * then convert the PNGs to .webp and .jpg in public/assets/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const out = process.argv[2] || '.';
mkdirSync(out, { recursive: true });
const W = 1280;
const H = 714;

const THEMES = {
  light: {
    sky: ['#d5e9de', '#f8ecd2', '#f9c995'], sun: '#f29a4a', glow: 0.5, cloud: '#ffffff', stars: 0,
    hills: ['#b5cfbd', '#86b39a', '#4f8a6c'], river: ['#8cc9b8', '#3d9583', '#1f6b5c'], glint: '#e9fbf3',
    bank: '#477c4b', bank2: '#2f6140', rock: '#8a8f80', post: '#5d4030', plank: '#b87743', plank2: '#8d5630', cable: '#49352a',
    trunk: '#8c7558', ring: '#6d593f', leaf: ['#2f8057', '#1f6546', '#4a9c69'], nut: '#e8731c', nut2: '#c6550e',
    roof: '#bd5129', roof2: '#923a1b', wall: '#fbefd9', door: '#73482c', window: '#73482c', mist: 0.42, person: '#a8480f',
  },
  dark: {
    sky: ['#0d1f25', '#1d3b3d', '#694737'], sun: '#f5dfb0', glow: 0.22, cloud: '#36545a', stars: 1,
    hills: ['#244a4a', '#1b3d39', '#14302b'], river: ['#2d6a66', '#174a49', '#0b2d2e'], glint: '#a9dccd',
    bank: '#173a2c', bank2: '#102b22', rock: '#4a554f', post: '#9a7352', plank: '#b5794a', plank2: '#7a4d2f', cable: '#c6a27d',
    trunk: '#594b3b', ring: '#3f352a', leaf: ['#246247', '#194c38', '#32755a'], nut: '#e8813a', nut2: '#b85a1c',
    roof: '#8f4326', roof2: '#6b2f19', wall: '#8d8069', door: '#3d2a1d', window: '#ffd27a', mist: 0.14, person: '#f1a46c',
  },
};

// Repeatable "random" numbers, so each run draws the same picture.
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const f = (n) => n.toFixed(1);

/** Areca palm: a slim ringed trunk, a green crownshaft, arching fronds and orange nuts. */
function areca(x, base, h, t, lean = 0) {
  const tx = x + lean;
  const ty = base - h;
  const w = Math.max(3, h * 0.026);
  const rings = Array.from({ length: Math.floor(h / 20) }, (_, i) => {
    const k = (i + 1) / (Math.floor(h / 20) + 1);
    return `<path d="M${f(x + lean * k * k - w / 2)},${f(base - h * k)}h${f(w)}" stroke="${t.ring}" stroke-width="1.6" opacity=".6"/>`;
  }).join('');
  const len = h * 0.31;
  const top = ty - h * 0.1;
  const fronds = [-158, -130, -104, -76, -50, -22, 4, -182].map((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const l = len * (0.86 + rnd() * 0.2);
    const [ex, ey] = [tx + Math.cos(a) * l, top + Math.sin(a) * l * 0.55 + l * 0.34];
    const [cx, cy] = [tx + Math.cos(a) * l * 0.55, top + Math.sin(a) * l * 0.85 - l * 0.08];
    const leaves = Array.from({ length: 9 }, (_, j) => {
      const k = 0.22 + j * 0.085;
      const px = (1 - k) ** 2 * tx + 2 * (1 - k) * k * cx + k * k * ex;
      const py = (1 - k) ** 2 * top + 2 * (1 - k) * k * cy + k * k * ey;
      const s = len * 0.2 * (1 - Math.abs(k - 0.5));
      return `M${f(px)},${f(py)}l${f(Math.cos(a) * s * 0.6 - 2)},${f(s)}M${f(px)},${f(py)}l${f(Math.cos(a) * s * 0.9)},${f(-s * 0.28)}`;
    }).join('');
    return `<g stroke="${t.leaf[i % 3]}" fill="none" stroke-linecap="round"><path d="M${f(tx)},${f(top)}Q${f(cx)},${f(cy)} ${f(ex)},${f(ey)}" stroke-width="${f(Math.max(2, h * 0.012))}"/><path d="${leaves}" stroke-width="${f(Math.max(1.6, h * 0.0105))}"/></g>`;
  }).join('');
  const nuts = [-1, 1].map((side) => Array.from({ length: 11 }, (_, i) => `<circle cx="${f(tx + side * (w * 0.8 + (i % 3) * h * 0.016))}" cy="${f(ty + 4 + Math.floor(i / 3) * h * 0.02)}" r="${f(Math.max(2, h * 0.0105))}" fill="${i % 2 ? t.nut : t.nut2}"/>`).join('')).join('');
  return `<path d="M${f(x)},${base}Q${f(x)},${f(base - h * 0.5)} ${f(tx)},${f(ty)}" stroke="${t.trunk}" stroke-width="${f(w)}" fill="none" stroke-linecap="round"/>${rings}
    <path d="M${f(tx)},${f(ty + 2)}L${f(tx)},${f(top)}" stroke="${t.leaf[2]}" stroke-width="${f(w * 1.35)}" stroke-linecap="round"/>${fronds}${nuts}`;
}

function bridge(t) {
  const [x0, x1, towerTop, deckEnd] = [330, 1010, 292, 452];
  const deck = (x) => deckEnd + 30 * (1 - ((x - 670) / 340) ** 2);
  const cable = (x) => towerTop + 118 * (1 - ((x - 670) / 340) ** 2);
  const curve = (fn, dy = 0) => Array.from({ length: 41 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 40;
    return `${i ? 'L' : 'M'}${f(x)},${f(fn(x) + dy)}`;
  }).join('');
  const xs = Array.from({ length: 33 }, (_, i) => x0 + 10 + i * 20.6);
  const tower = (x) => `<path d="M${x - 17},560L${x - 11},${towerTop - 10}M${x + 17},560L${x + 11},${towerTop - 10}" stroke="${t.post}" stroke-width="11" stroke-linecap="round"/>
    <path d="M${x - 21},${towerTop - 6}h42M${x - 14},366h28M${x - 16},420h32" stroke="${t.post}" stroke-width="8" stroke-linecap="round"/>
    <path d="M${x - 14},370L${x + 15},418M${x + 14},370L${x - 15},418" stroke="${t.post}" stroke-width="4"/>
    <path d="M${x - 34},566q34,-24 68,0v26h-68z" fill="${t.rock}"/>`;
  const px = 590;
  return `<path d="M${x0},${towerTop}L120,505M${x1},${towerTop}L1200,505" stroke="${t.cable}" stroke-width="4.5"/>
    ${tower(x0)}${tower(x1)}
    <path d="${curve(cable, -8)}" stroke="${t.cable}" stroke-width="3" fill="none" opacity=".55"/>
    <path d="${xs.map((x) => `M${f(x)},${f(cable(x))}V${f(deck(x))}`).join('')}" stroke="${t.cable}" stroke-width="1.9" opacity=".85"/>
    <path d="${curve(cable)}" stroke="${t.cable}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="${curve(deck, -33)}" stroke="${t.cable}" stroke-width="2" fill="none"/>
    <path d="${curve(deck)}" stroke="${t.plank}" stroke-width="13" fill="none"/>
    <path d="${curve(deck, 7)}" stroke="${t.plank2}" stroke-width="4" fill="none"/>
    <path d="${Array.from({ length: 67 }, (_, i) => x0 + i * 10.2).map((x) => `M${f(x)},${f(deck(x) - 6)}v12`).join('')}" stroke="${t.plank2}" stroke-width="1.5"/>
    <g transform="translate(${px} ${f(deck(px) - 7)})"><path d="M-4,0L-1,-18M5,0L0,-18" stroke="${t.cable}" stroke-width="4" stroke-linecap="round"/>
      <path d="M-7,-18Q0,-46 7,-18Z" fill="${t.person}"/><circle cy="-43" r="5.500" fill="${t.post}"/><path d="M-13,-47Q0,-57 13,-47Z" fill="${t.plank}"/></g>`;
}

function scene(t) {
  seed = 7;
  const [a, b, c] = t.sky;
  const hill = (pts, fill, o = 1) => `<path d="M0,560L${pts}L1280,560Z" fill="${fill}" opacity="${o}"/>`;
  const smooth = (base, amp, step, phase) => Array.from({ length: Math.ceil(W / step) + 1 }, (_, i) =>
    `${i * step},${f(base - amp * (0.55 * Math.sin(i * 0.071 * (step / 16) + phase) + 0.3 * Math.sin(i * 0.163 * (step / 16) + phase * 2) + 0.15 * Math.sin(i * 0.39 * (step / 16))))}`).join('L');
  const glints = Array.from({ length: 48 }, () => {
    const y = 520 + rnd() * 170;
    const spread = 190 + (y - 520) * 2;
    const x = 670 + (rnd() - 0.5) * spread * 1.6;
    return `<path d="M${f(x)},${f(y)}q${f(10 + rnd() * 14)},-3 ${f(26 + rnd() * 38)},0" stroke="${t.glint}" stroke-width="${f(1.2 + rnd() * 1.8)}" fill="none" stroke-linecap="round" opacity="${f(0.25 + rnd() * 0.5)}"/>`;
  }).join('');
  const stars = t.stars ? Array.from({ length: 70 }, () => `<circle cx="${f(rnd() * W)}" cy="${f(rnd() * 230)}" r="${f(0.6 + rnd() * 1.3)}" fill="#fff4d6" opacity="${f(0.3 + rnd() * 0.6)}"/>`).join('') : '';
  const scrub = (x0, x1, y, n) => Array.from({ length: n }, () => {
    const x = x0 + rnd() * (x1 - x0);
    return `<ellipse cx="${f(x)}" cy="${f(y + rnd() * 34)}" rx="${f(18 + rnd() * 26)}" ry="${f(10 + rnd() * 12)}" fill="${t.leaf[Math.floor(rnd() * 3)]}" opacity=".85"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
    <linearGradient id="river" x2="0" y2="1"><stop stop-color="${t.river[0]}"/><stop offset=".45" stop-color="${t.river[1]}"/><stop offset="1" stop-color="${t.river[2]}"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="${t.sun}" stop-opacity="${t.glow}"/><stop offset="1" stop-color="${t.sun}" stop-opacity="0"/></radialGradient>
    <linearGradient id="mist" x2="0" y2="1"><stop stop-color="${b}" stop-opacity="0"/><stop offset=".6" stop-color="${b}" stop-opacity="${t.mist}"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}
  <circle cx="800" cy="205" r="210" fill="url(#glow)"/><circle cx="800" cy="205" r="46" fill="${t.sun}"/>
  <g fill="${t.cloud}" opacity=".55"><path d="M180,150q22,-30 58,-16q26,-28 62,-4q38,-6 46,20z"/><path d="M965,112q20,-24 48,-12q24,-22 54,0q30,-2 36,12z"/></g>
  ${hill(smooth(325, 70, 16, 0.6), t.hills[0])}${hill(smooth(385, 58, 16, 2.3), t.hills[1])}
  <rect y="300" width="${W}" height="190" fill="url(#mist)"/>${hill(smooth(448, 36, 16, 4.1), t.hills[2])}
  <path d="M0,500Q320,478 640,500T1280,494V714H0Z" fill="url(#river)"/>${glints}
  <g>${[[70, 505, 220, 8], [150, 510, 180, -6], [1150, 505, 205, -10], [1225, 510, 235, 6], [1085, 500, 160, 5]].map(([x, y, h, l]) => areca(x, y, h, t, l)).join('')}</g>
  <g transform="translate(1108 452)"><path d="M-62,50V10H62V50Z" fill="${t.wall}"/><path d="M-78,14L-44,-30H44L78,14Z" fill="${t.roof}"/><path d="M-66,-2H66M-56,-16H56" stroke="${t.roof2}" stroke-width="3"/><path d="M-10,50V22H10V50Z" fill="${t.door}"/><path d="M-44,22h18v14h-18zM26,22h18v14H26z" fill="${t.window}"/></g>
  <path d="M0,486Q150,470 300,520Q392,552 362,596Q310,650 170,714H0Z" fill="${t.bank}"/><path d="M0,560Q160,548 262,600Q300,640 200,714H0Z" fill="${t.bank2}"/>
  <path d="M1280,482Q1120,480 1010,528Q930,560 990,612Q1050,662 1150,714H1280Z" fill="${t.bank}"/><path d="M1280,566Q1130,560 1070,612Q1040,654 1130,714H1280Z" fill="${t.bank2}"/>
  ${bridge(t)}
  <g fill="${t.rock}"><path d="M372,616q24,-22 52,-4q16,2 18,16h-80z"/><path d="M900,640q22,-26 54,-8q20,0 24,18h-90z"/><path d="M520,676q14,-14 34,-4l10,10h-50z"/></g>
  ${scrub(0, 250, 560, 13)}${scrub(1075, 1280, 560, 13)}
  <g>${[[52, 690, 430, 18], [178, 704, 350, -22], [1120, 706, 345, 22], [1232, 694, 450, -16]].map(([x, y, h, l]) => areca(x, y, h, t, l)).join('')}</g>
  ${scrub(0, 230, 668, 10)}${scrub(1080, 1280, 668, 10)}
</svg>`;
}

for (const [name, theme] of Object.entries(THEMES)) {
  const svg = scene(theme);
  writeFileSync(resolve(out, `hero-${name}.png`), new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng());
  console.log(`hero-${name}.png`);
}
