/**
 * Hand-built 2.5D miniatures, one for each place on Sullia's map. They show what a place is
 * known for or used for. They aren't exact drawings of its buildings.
 *
 * Each drawing sits on a small ground diamond. The helpers below place shapes on it:
 * x runs down-right, y runs down-left (both about -25 to 25) and z is height in pixels.
 */

const P = (x, y, z = 0) => [70 + (x - y), 106 + (x + y) * 0.4 - z];
const str = (pts) => pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
const poly = (pts, fill, extra = '') => `<polygon points="${str(pts)}" fill="${fill}" ${extra}/>`;

/** Ground tile and soft shadow. */
const ground = (fill = '#dfe6dd', edge = '#b4c2b7', s = 25) => `
  <ellipse class="iso-shadow" cx="70" cy="112" rx="${s * 2.1}" ry="${s * 0.64}" />
  ${poly([P(-s, -s, -3), P(s, -s, -3), P(s, s, -3), P(-s, s, -3)], edge)}
  ${poly([P(-s, -s), P(s, -s), P(s, s), P(-s, s)], fill, `stroke="${edge}" stroke-width="1.2"`)}`;

/** Flat patch on the ground. */
const patch = (x0, y0, x1, y1, fill, z = 0) => poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], fill);

/** Box with a top, a left wall (the y1 side) and a right wall (the x1 side). */
const box = (x0, y0, x1, y1, z0, z1, top, left, right) =>
  poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], left) +
  poly([P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1)], right) +
  poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], top);

/** Panel on a left wall (along x) or a right wall (along y), for windows, doors and signs. */
const onL = (y, a, b, z0, z1, fill, extra = '') => poly([P(a, y, z0), P(b, y, z0), P(b, y, z1), P(a, y, z1)], fill, extra);
const onR = (x, a, b, z0, z1, fill, extra = '') => poly([P(x, b, z0), P(x, a, z0), P(x, a, z1), P(x, b, z1)], fill, extra);
const rowL = (y, xs, w, z0, z1, fill) => xs.map((x) => onL(y, x, x + w, z0, z1, fill)).join('');
const rowR = (x, ys, w, z0, z1, fill) => ys.map((y) => onR(x, y, y + w, z0, z1, fill)).join('');

/** Hipped roof in Mangalore-tile red, with rows of tiles drawn in. */
const hip = (x0, y0, x1, y1, z, h, { l = '#c9512f', r = '#a53c20', line = '#8d3019', over = 3, ridge = 0.5 } = {}) => {
  const [a, b, c, d] = [x0 - over, y0 - over, x1 + over, y1 + over];
  const mx = (a + c) / 2;
  const my = (b + d) / 2;
  const rx = ((c - a) / 2) * ridge;
  const R0 = P(mx - rx, my, z + h);
  const R1 = P(mx + rx, my, z + h);
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const rows = [0.3, 0.6].map((t) => {
    const l0 = mix(P(a, d, z), R0, t);
    const l1 = mix(P(c, d, z), R1, t);
    const r1 = mix(P(c, b, z), R1, t);
    return `<path d="M${l0}L${l1}L${r1}" fill="none" stroke="${line}" stroke-width="1" opacity=".65"/>`;
  }).join('');
  return poly([P(a, b, z), P(c, b, z), R1, R0], r) + poly([P(a, d, z), P(c, d, z), R1, R0], l) +
    poly([P(c, d, z), P(c, b, z), R1], r) + rows +
    `<path d="M${R0}L${R1}" stroke="#e58a63" stroke-width="2" stroke-linecap="round"/>`;
};

const at = (x, y, z, inner) => {
  const [a, b] = P(x, y, z);
  return `<g transform="translate(${a.toFixed(1)} ${b.toFixed(1)})">${inner}</g>`;
};

const tree = (x, y, s = 1, c = ['#2f8a55', '#48a86c', '#6dc487']) => at(x, y, 0, `<g transform="scale(${s})">
  <ellipse rx="9" ry="3" fill="rgba(20,40,34,.2)"/><rect x="-1.6" y="-12" width="3.2" height="13" fill="#7d5a3c"/>
  <circle cy="-20" r="11" fill="${c[0]}"/><circle cx="-3" cy="-23" r="8" fill="${c[1]}"/><circle cx="-5" cy="-26" r="4" fill="${c[2]}"/></g>`);

const sign = (text, y, fill = '#a8480f', w = 40, ink = '#fff') => `<rect x="${70 - w / 2}" y="${y}" width="${w}" height="13" rx="4" fill="${fill}" stroke="#fff" stroke-width="1.4"/>
  <text x="70" y="${y + 9.6}" text-anchor="middle" font-size="8.4" font-weight="800" fill="${ink}" font-family="Inter, sans-serif" letter-spacing=".3">${text}</text>`;

const flag = (x, y, z, c) => at(x, y, z, `<path d="M0,0V-12" stroke="#6b4a2c" stroke-width="1.4"/><path d="M0,-12L9,-9.500L0,-7Z" fill="${c}"/>`);
const kalasha = (x, y, z, s = 1) => at(x, y, z, `<g transform="scale(${s})"><circle cy="-3" r="8" fill="#ffd966" opacity=".28"/><path d="M-3.500,0Q-5,-5 0,-6.500Q5,-5 3.500,0Z" fill="#ffd15c" stroke="#b87a14" stroke-width=".8"/><path d="M0,-6V-11" stroke="#e2a52c" stroke-width="2" stroke-linecap="round"/></g>`);
const wave = (x, y, w = 16) => at(x, y, 0, `<path d="M${-w / 2},0q${w / 4},-4 ${w / 2},0t${w / 2},0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`);

const bus = (x, y, c = '#d8392f') => {
  const [a, b, e, f] = [x - 10, y - 4, x + 10, y + 4];
  return box(a, b, e, f, 2, 13, '#f26c5f', c, '#ab241d') + onL(f, a + 1.5, e - 1.5, 7, 11, '#bfe8f7') + onR(e, b + 1, f - 1, 6.5, 11, '#d9f3fb') +
    onL(f, a, e, 4.6, 5.8, '#fff') + [a + 4, e - 5].map((q) => { const [u, v] = P(q, f, 2); return `<circle cx="${u}" cy="${v}" r="2.4" fill="#23282b"/>`; }).join('');
};

const awning = (x0, x1, y, z, c) => {
  const n = 5;
  const step = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) =>
    poly([P(x0 + i * step, y, z + 6), P(x0 + (i + 1) * step, y, z + 6), P(x0 + (i + 1) * step, y + 6, z), P(x0 + i * step, y + 6, z)], i % 2 ? '#fff' : c)).join('');
};
const heap = (x, y, z, colors) => at(x, y, z, colors.map((c, i) => `<circle cx="${(i % 3) * 3.6 - 3.6}" cy="${-Math.floor(i / 3) * 2.8}" r="2.2" fill="${c}"/>`).join(''));
const svg = (inner) => `<svg class="iso-svg" viewBox="0 0 140 136" aria-hidden="true">${inner}</svg>`;
/* ---------- Pieces used in Sullia's drawings ---------- */
const GRASS = ['#d3e5bd', '#a3bf8b'];
const LANE = ['#ece2d1', '#cdbda3'];
const EARTH = ['#ecd2b0', '#cda678'];
const areca = (x, y, s = 1) => at(x, y, 0, `<g transform="scale(${s})"><ellipse rx="7" ry="2.400" fill="rgba(40,30,15,.2)"/><path d="M0,0V-39" stroke="#9b8465" stroke-width="2.600"/><path d="M-1.300,-8h2.600M-1.300,-16h2.600M-1.300,-24h2.600M-1.300,-32h2.600" stroke="#6f5a41" stroke-width=".8"/>
  <path d="M0,-38V-45" stroke="#5fae74" stroke-width="3.400" stroke-linecap="round"/><g fill="none" stroke-linecap="round" stroke-width="2.800"><path d="M0,-45Q-11,-54 -17,-43" stroke="#1f6b45"/><path d="M0,-45Q11,-54 17,-43" stroke="#2f8a58"/><path d="M0,-45Q-6,-60 -12,-57" stroke="#3a9c66"/><path d="M0,-45Q6,-60 12,-57" stroke="#277a4e"/></g>
  <g fill="#e8731c"><circle cx="-3" cy="-36" r="1.900"/><circle cx="3" cy="-36" r="1.900"/><circle cx="-2" cy="-32.500" r="1.700"/><circle cx="2.400" cy="-32.500" r="1.700"/></g></g>`);
const river = (a = 4, b = 18) => poly([P(-25, a), P(25, a + 3), P(25, b + 3), P(-25, b)], '#4fa893') + wave(-12, (a + b) / 2, 15) + wave(9, (a + b) / 2 + 2, 18);
const windowsL = (y, xs, z, c = '#5d8ea3') => rowL(y, xs, 4, z, z + 6, c);
const windowsR = (x, ys, z, c = '#4d7b90') => rowR(x, ys, 4, z, z + 6, c);
/** A plain block with windows; each place adds its own details. */
const block = (x0, y0, x1, y1, h, [top, l, r], floors = 1) => {
  let out = box(x0, y0, x1, y1, 0, h, top, l, r);
  const step = h / floors;
  for (let f = 0; f < floors; f += 1) {
    const z = f * step + step * 0.36;
    const xs = [];
    const ys = [];
    for (let x = x0 + 3; x < x1 - 5; x += 8) xs.push(x);
    for (let y = y0 + 3; y < y1 - 5; y += 8) ys.push(y);
    out += windowsL(y1, xs, z) + windowsR(x1, ys, z);
  }
  return out;
};
const roundel = (x, y, z, fill, inner) => at(x, y, z, `<circle r="9" fill="${fill}" stroke="#fff" stroke-width="1.600"/>${inner}`);
const plus = (c = '#fff') => `<path d="M-1.800,-5.500h3.600v3.700h3.700v3.600h-3.700v3.700h-3.600v-3.700h-3.700v-3.600h3.700z" fill="${c}"/>`;
const person = (x, y, c, s = 1) => at(x, y, 0, `<g transform="scale(${s})"><ellipse rx="4" ry="1.500" fill="rgba(0,0,0,.18)"/><path d="M-3,0Q-4,-11 0,-12Q4,-11 3,0z" fill="${c}"/><circle cy="-14.500" r="2.800" fill="#8a5a3c"/></g>`);
const sack = (x, y, z = 0) => at(x, y, z, '<path d="M-6,0Q-8,-9 -4,-12h8Q8,-9 6,0z" fill="#c99f63" stroke="#8d6738" stroke-width=".8"/><path d="M-4,-12l4,-2.500l4,2.500" fill="none" stroke="#8d6738" stroke-width="1"/><g fill="#e8731c"><circle cx="-1.700" cy="-12" r="1.700"/><circle cx="2" cy="-12" r="1.700"/></g>');
const jeep = (x, y, c = '#476b45') => at(x, y, 0, `<ellipse cy="1" rx="19" ry="5" fill="rgba(0,0,0,.2)"/><path d="M-18,-3v-9h23l12,4v5z" fill="${c}"/><path d="M-17,-12v-10h20l5,10z" fill="#d8c398"/><path d="M-13,-13v-6h7v6zM-4,-13v-6h6l3,6z" fill="#a9d7e2"/><circle cx="-10" cy="-2" r="4.600" fill="#232a24"/><circle cx="10" cy="-2" r="4.600" fill="#232a24"/><circle cx="-10" cy="-2" r="1.700" fill="#cfd2c8"/><circle cx="10" cy="-2" r="1.700" fill="#cfd2c8"/><circle cx="16" cy="-6" r="1.400" fill="#ffe28a"/>`);
const desk = (x, y, z, inner) => at(x, y, z, inner);
const field = (fill, lines) => ground(...GRASS) + patch(-21, -19, 21, 19, fill) + lines;
const pline = (...pts) => `<path d="M${pts.map((q) => P(...q).map((n) => n.toFixed(1)).join(',')).join('L')}" fill="none" stroke="#fff" stroke-width="1.500"/>`;

export const LANDMARK_ART = {
  // A stepped shrine roof, brass finial, flagpole and oil lamps
  chennakeshava: svg(ground(...EARTH) + areca(-20, -15, 0.85) + box(-17, -15, 17, 15, 0, 5, '#d8cabb', '#a99583', '#8e7a68') + box(-12, -10, 12, 10, 5, 24, '#ead9be', '#c99d68', '#a77b49') + onL(10, -4, 4, 5, 19, '#6b3719') + rowL(10, [-10, 7], 2.5, 5, 23, '#8d5a30') + hip(-13, -11, 13, 11, 24, 17, { ridge: 0.25 }) + box(-5, -5, 5, 5, 37, 45, '#ead9be', '#c99d68', '#a77b49') + hip(-5, -5, 5, 5, 45, 13, { ridge: 0.05 }) + kalasha(0, 0, 57, 1.1) + at(19, 19, 0, '<path d="M0,0V-56" stroke="#c98e2b" stroke-width="2.600"/><path d="M-5,-2h10M-3,-13h6" stroke="#94641b" stroke-width="2"/><path d="M0,-56l11,3l-11,4z" fill="#d9481f"/>') + at(-15, 19, 5, '<path d="M0,0V-12M-5,-12h10" stroke="#8f6420" stroke-width="2"/><path d="M0,-14q-4,-5 0,-10q4,5 0,10" fill="#ffbf47"/>')),
  // The hanging footbridge over the Payaswini
  aramburu: svg(ground(...GRASS) + river(-8, 16) + areca(-22, -20, 0.8) + areca(22, 23, 0.72) + `<g stroke-linecap="round" fill="none"><path d="M28,101V49M36,103V50M104,101V49M112,103V50" stroke="#66452f" stroke-width="3.600"/><path d="M25,51h14M101,51h14M28,68h8M104,68h8" stroke="#66452f" stroke-width="3"/><path d="M32,50Q70,98 108,50" stroke="#49352a" stroke-width="2.200"/><path d="M32,50L13,96M108,50L127,96" stroke="#49352a" stroke-width="1.600"/><path d="M40,59V89M48,66V91M56,72V93M64,74V94M76,74V94M84,72V93M92,66V91M100,59V89" stroke="#705747" stroke-width="1"/><path d="M28,87Q70,102 112,87" stroke="#8d5630" stroke-width="7"/><path d="M28,85.500Q70,100.500 112,85.500" stroke="#c98447" stroke-width="3.600" stroke-dasharray="4 1"/></g><g transform="translate(68 92)"><path d="M-3,0Q-4,-11 0,-12Q4,-11 3,0z" fill="#d9481f"/><circle cy="-15" r="2.800" fill="#8a5a3c"/></g>`),
  // Several college blocks, with a clock tower and a graduation cap
  'kvg-campus': svg(ground(...GRASS) + patch(-4, -25, 4, 25, '#e8dcc6') + block(-23, -20, -5, 3, 26, ['#f4eee2', '#d9a36e', '#b97c48'], 2) + block(5, -22, 23, -3, 34, ['#f5eee2', '#e1c49e', '#bd996b'], 3) + box(-6, -10, 6, 2, 0, 50, '#f7efdf', '#c15e33', '#9b421f') + roundel(0, 2, 38, '#fff', '<path d="M0,0V-5M0,0l4,2" stroke="#42311f" stroke-width="1.400"/>') + hip(-6, -10, 6, 2, 50, 10, { ridge: 0.1, over: 1 }) + block(7, 5, 22, 18, 17, ['#f3eadc', '#86ad87', '#5c8a65']) + tree(-18, 17, 0.8) + at(0, -4, 66, '<path d="M-14,-2L0,-9l14,7L0,5z" fill="#2b3552" stroke="#fff"/><path d="M-7,2v6q7,5 14,0V2" fill="#394970"/><path d="M11,-1v9" stroke="#f7bf3c" stroke-width="1.600"/>')),
  // A long platform roof and a red state-run bus
  'ksrtc-stand': svg(ground(...LANE) + box(-22, -20, 22, -5, 0, 20, '#f3e7d3', '#d9c3a1', '#bb9f78') + rowL(-5, [-19, -9, 1, 11], 6, 3, 15, '#6f9eae') + poly([P(-25, -9, 25), P(25, -9, 25), P(25, 5, 21), P(-25, 5, 21)], '#c63b2d') + [-20, -7, 7, 20].map((x) => `<path d="M${P(x, 4)}L${P(x, 4, 21)}" stroke="#7c7468" stroke-width="2"/>`).join('') + bus(1, 15, '#cf3328') + person(-18, 10, '#2b6fa8', 0.8) + sign('KSRTC', 43, '#b92d22', 46)),
  // Two differently coloured private buses, with a conductor
  'private-stand': svg(ground(...LANE) + box(-21, -22, 11, -11, 0, 24, '#f6e8ba', '#3b978c', '#29756d') + rowL(-11, [-18, -8, 2], 6, 3, 13, '#f9db7a') + awning(-21, 11, -11, 19, '#f1aa28') + bus(-7, -1, '#2373b7') + bus(7, 17, '#e89427') + person(22, 1, '#b88a35', 0.95) + at(22, 1, 17, '<path d="M0,0l7,-5" stroke="#8a5a3c" stroke-width="2"/><path d="M8,-5l6,-3M8,-3l7,0" stroke="#e15738" stroke-width="1.400"/>')),
  // A concrete road bridge with piers and a small car
  'kanthamangala-bridge': svg(ground(...GRASS) + river(-12, 22) + [-13, 13].map((x) => box(x - 3, -7, x + 3, 8, -2, 17, '#cfc9bd', '#aaa395', '#898274')).join('') + box(-27, -7, 27, 7, 17, 22, '#70787a', '#c9c2b4', '#9e978a') + pline([-23, 0, 22.5], [-13, 0, 22.5]) + pline([-5, 0, 22.5], [5, 0, 22.5]) + pline([13, 0, 22.5], [23, 0, 22.5]) + [-7, 7].map((y) => `<path d="M${P(-27, y, 28)}L${P(27, y, 28)}" stroke="#efe7d8" stroke-width="2"/>${[-24, -12, 0, 12, 24].map((x) => `<path d="M${P(x, y, 22)}L${P(x, y, 28)}" stroke="#efe7d8" stroke-width="1.600"/>`).join('')}`).join('') + box(-6, -4, 5, 2, 23, 28, '#e15a37', '#c9421f', '#a52f13') + box(-3, -3, 3, 1, 28, 32, '#f3bd72', '#a9dbe5', '#78b6c4') + tree(-21, -20, 0.8)),
  // White church front with a tall bell tower and cross
  'st-brigid': svg(ground(...GRASS) + box(-9, -23, 15, 9, 0, 24, '#f4f0e7', '#f8f5ee', '#d7d1c5') + hip(-9, -23, 15, 9, 24, 15, { ridge: 0.72 }) + box(-19, 0, -5, 14, 0, 46, '#fffaf0', '#f9f4e9', '#d9d0be') + onL(14, -15, -9, 3, 15, '#805133') + roundel(-12, 14, 25, '#5b94af', '<path d="M0,-8V8M-8,0H8" stroke="#fff"/>') + onL(14, -15, -9, 33, 42, '#5e665f') + at(-12, 14, 39, '<path d="M-4,4q1,-3 1,-6q3,-4 6,0q0,3 1,6z" fill="#d7a13d"/>') + hip(-19, 0, -5, 14, 46, 17, { ridge: 0.02, over: 1, l: '#4d7a86', r: '#376270', line: '#285260' }) + at(-12, 7, 63, '<path d="M0,0V-14M-5,-9H5" stroke="#8d6325" stroke-width="2.400"/>') + rowR(15, [-17, -7], 5, 6, 18, '#78a9bd') + tree(19, 19, 0.7)),
  // Sacks of areca nut, a weighing scale and a market shed
  apmc: svg(ground(...EARTH) + [-20, 20].map((x) => `<path d="M${P(x, -19)}L${P(x, -19, 28)}" stroke="#795536" stroke-width="3"/>`).join('') + poly([P(-25, -23, 30), P(25, -23, 30), P(25, 2, 23), P(-25, 2, 23)], '#b95533') + [-20, 20].map((x) => `<path d="M${P(x, 1)}L${P(x, 1, 23)}" stroke="#795536" stroke-width="3"/>`).join('') + sack(-14, -5) + sack(-4, -6) + sack(-9, -4, 10) + sack(15, 2) + at(5, 14, 0, '<path d="M-13,0h26M0,0V-29M-15,-27h30" stroke="#56636a" stroke-width="2.600"/><path d="M-13,-27l-5,10h10zM13,-27l-5,14h10z" fill="none" stroke="#56636a"/><path d="M-19,-17h12q-6,6 -12,0M7,-13h12q-6,6 -12,0" fill="#d9a23b"/>') + heap(-15, 18, 0, ['#e8731c', '#c6550e', '#f19a42', '#e8731c', '#c6550e', '#f19a42'])),
  // A large hospital block with a book on its sign
  'kvg-hospital': svg(ground(...LANE) + block(-22, -18, 8, 8, 49, ['#f7f9f7', '#e4ecec', '#b9cccf'], 4) + block(7, -7, 22, 17, 25, ['#f4faf8', '#a3cdd0', '#72a9ad'], 2) + box(-12, 8, 4, 19, 0, 12, '#d34545', '#fff', '#d5dfe0') + roundel(-7, 8, 43, '#d33d42', plus()) + at(16, 17, 31, '<path d="M0,0Q-8,-5 -14,-2V-13q7,-2 14,3q7,-5 14,-3v11q-6,-3 -14,2z" fill="#fff7dc" stroke="#42688a" stroke-width="1.500"/><path d="M0,0v-10" stroke="#42688a"/>')),
  // A verandah, tiled roof and a covered entrance for patients
  'taluk-hospital': svg(ground(...GRASS) + block(-22, -18, 22, 2, 20, ['#efe7d2', '#f4dc9b', '#cfad68']) + hip(-22, -18, 22, 2, 20, 13, { ridge: 0.75 }) + [-18, -6, 6, 18].map((x) => box(x - 1, 8, x + 1, 10, 0, 14, '#fff', '#f7f3e5', '#d2c9b4')).join('') + poly([P(-22, 2, 18), P(22, 2, 18), P(22, 12, 14), P(-22, 12, 14)], '#36836d') + roundel(0, 10, 25, '#fff', plus('#cf373e')) + at(-16, 18, 0, '<circle cx="-4" cy="-3" r="4" fill="none" stroke="#384c54" stroke-width="1.600"/><path d="M-5,-15v9h11M6,-6v5M-5,-15h-4" stroke="#426e86" stroke-width="2" fill="none"/>')),
  // A sunrise above the entrance (jyothi means light)
  'jyothi-hospital': svg(ground(...LANE) + block(-17, -17, 17, 13, 35, ['#fff7e5', '#f5d9ae', '#d5ab75'], 3) + box(-8, 12, 8, 20, 0, 13, '#ee8d37', '#fff', '#d8ccb8') + at(0, 13, 43, '<path d="M-15,4A15,15 0 0 1 15,4z" fill="#f7ab30"/><g stroke="#f0782b" stroke-width="2"><path d="M0,-15v-6M-10,-11l-4,-5M10,-11l4,-5M-16,-4h-5M16,-4h5"/></g>') + roundel(0, 13, 34, '#d73f43', plus())),
  // Balconies full of plants
  'garden-city-hospital': svg(ground(...GRASS) + block(-19, -17, 15, 10, 41, ['#e7f1dc', '#b9d7aa', '#83aa78'], 3) + [11, 24, 37].map((z) => box(-19, 10, 15, 14, z, z + 3, '#805a3a', '#946a44', '#674526') + [-15, -7, 1, 9].map((x) => at(x, 13, z + 3, '<circle r="3.600" fill="#31814c"/><circle cx="-1" cy="-2" r="1.200" fill="#ef6383"/>')).join('')).join('') + roundel(15, -4, 50, '#cf3e47', plus()) + tree(20, 18, 0.8) + tree(-22, 20, 0.6)),
  // A curved corner block and a parked ambulance
  'svm-hospital': svg(ground(...LANE) + block(-21, -20, 5, 4, 33, ['#eee9f5', '#bcb1da', '#9184b5'], 3) + at(5, 4, 0, '<path d="M-15,0V-33Q0,-25 15,-33V0Q0,8 -15,0z" fill="#d9d2ec"/><path d="M-12,-25Q0,-18 12,-25v7Q0,-11 -12,-18zM-12,-13Q0,-6 12,-13v7Q0,1 -12,-6z" fill="#6391ad"/>') + roundel(-8, 4, 42, '#cf3e47', plus()) + at(5, 20, 0, '<path d="M-20,-3v-15h25l10,8v7z" fill="#fff" stroke="#b9c1c3"/><path d="M6,-16v7h8z" fill="#79b7cc"/><path d="M-17,-8h20" stroke="#d93d42" stroke-width="2.600"/><circle cx="-11" cy="-2" r="4" fill="#252d31"/><circle cx="9" cy="-2" r="4" fill="#252d31"/><path d="M-6,-21h7v3h-7z" fill="#3e79ca"/><g transform="translate(-8 -12) scale(.55)"><path d="M-2,-6h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#d93d42"/></g>')),
  // Red-fronted bay with a fire engine and its ladder
  'fire-station': svg(ground(...LANE) + box(-22, -21, 20, -5, 0, 25, '#f7ead2', '#d8493a', '#a92f26') + onL(-5, -19, -2, 2, 19, '#4a5560') + onL(-5, 1, 17, 2, 19, '#4a5560') + box(-13, 4, 14, 15, 4, 15, '#ef5a48', '#cf2f24', '#a3211a') + onL(15, -10, -4, 8, 13, '#bfe3ee') + at(2, 10, 18, '<path d="M-20,-9L20,7M-18,-13L22,3M-13,-10l2,-4M-5,-7l2,-4M3,-4l2,-4M11,-1l2,-4" stroke="#f4f0e4" stroke-width="1.800" fill="none"/>') + at(-8, 15, 4, '<circle r="4.500" fill="#252c31"/><circle r="1.800" fill="#c9d0d4"/>') + at(9, 15, 4, '<circle r="4.500" fill="#252c31"/><circle r="1.800" fill="#c9d0d4"/>')),
  // Khaki station, blue lamp and a police jeep
  police: svg(ground(...LANE) + block(-21, -20, 15, 1, 22, ['#ead5a6', '#c9a766', '#a88446']) + hip(-21, -20, 15, 1, 22, 12, { ridge: 0.65 }) + box(-5, 1, 7, 8, 0, 14, '#335e93', '#f2e5c8', '#c5ae7c') + at(1, 5, 37, '<path d="M0,-14l11,4v8q-1,9 -11,13q-10,-4 -11,-13v-8z" fill="#23558f" stroke="#fff" stroke-width="1.500"/><path d="M0,-8l2,5h5l-4,3l2,5l-5,-3l-5,3l2,-5l-4,-3h5z" fill="#f5c84b"/>') + jeep(2, 20, '#f5f5ef') + at(2, 20, 23, '<path d="M-5,0h5v-4h-5z" fill="#2f76d0"/><path d="M0,0h5v-4h-5z" fill="#df4040"/>')),
  // Office with stacks of files
  'taluk-office': svg(ground(...LANE) + block(-23, -20, 17, 4, 28, ['#f4e8d5', '#dfb88a', '#bd8f5d'], 2) + [-14, -3, 8].map((x) => box(x - 1.5, 5, x + 1.5, 9, 0, 18, '#fff', '#f4ebdb', '#cfbfa2')).join('') + poly([P(-17, 3, 22), P(12, 3, 22), P(12, 12, 18), P(-17, 12, 18)], '#a9492f') + flag(-3, -5, 28, '#2f7b59') + [0, 5, 10].map((z, i) => box(10 + i, 13, 23 - i, 22, z, z + 4, ['#d86042', '#4f91a2', '#e5b54b'][i], '#fff7df', '#d6c59f')).join('') + desk(17, 18, 18, '<path d="M-4,0h8l-2,-5h-4z" fill="#69412d"/><circle cy="-8" r="3" fill="#8f5b3b"/>')),
  // Arched hall, curtains and a microphone
  'town-hall': svg(ground(...LANE) + box(-23, -20, 23, 8, 0, 26, '#d8c0a6', '#e9c695', '#b98a5b') + at(-5, 9, 0, '<path d="M-24,2V-26Q0,-47 24,-18V14Q0,8 -24,2z" fill="#8e3331"/><path d="M-18,0V-23Q0,-38 18,-16V9Q0,4 -18,0z" fill="#4c2533"/><path d="M-18,0V-23q8,9 4,24zM18,9V-16q-10,8 -5,23z" fill="#d54c3e"/>') + at(10, 18, 0, '<path d="M0,0V-19M-5,0H5" stroke="#34383c" stroke-width="2"/><rect x="-3" y="-27" width="6" height="10" rx="3" fill="#707a80"/>') + box(-27, -23, 27, 10, 27, 31, '#c79c67', '#a77843', '#88592b')),
  // Columns, steps and the scales of justice
  court: svg(ground(...LANE) + box(-23, -21, 23, 16, 0, 4, '#e2ded5', '#c6bfb2', '#a9a194') + box(-19, -19, 19, 3, 4, 27, '#ece7dc', '#ddd3c0', '#b8ab93') + [-16, -8, 0, 8, 16].map((x) => box(x - 1.5, 7, x + 1.5, 10, 4, 25, '#fff', '#f8f4e9', '#cac1ae')).join('') + poly([P(-21, 11, 26), P(21, 11, 26), P(0, 11, 43)], '#d1b98f', 'stroke="#927a50"') + at(0, 11, 34, '<path d="M0,-9V8M-9,-6H9M-5,8H5" stroke="#68491d" stroke-width="1.800"/><path d="M-9,-6l-4,8h8zM9,-6l-4,8h8z" fill="#e7b83f" stroke="#68491d"/>')),
  // Bookshelves beside a lawyer's black gown
  'bar-association': svg(ground(...LANE) + block(-22, -19, 8, 5, 25, ['#e7ddcf', '#a5775a', '#80543d']) + box(-18, 5, 5, 13, 0, 24, '#775036', '#593a29', '#422a1f') + [2, 13].map((z) => [-16, -13, -10, -7, -4, -1].map((x, i) => onL(13.1, x, x + 2.3, z, z + 8 - (i % 2), ['#b94c3b', '#d8a13f', '#3f7c70', '#567fb0', '#9c5f91', '#e2d0a4'][i])).join('')).join('') + at(17, 15, 0, '<path d="M-10,0Q-11,-27 -4,-30H4Q11,-27 10,0z" fill="#202326"/><path d="M0,-29l-4,11l4,-2l4,2z" fill="#fff"/><circle cy="-36" r="5" fill="#8a5a3c"/>')),
  // A red post box and a letter
  'post-office': svg(ground(...LANE) + block(-22, -21, 13, 1, 22, ['#fff0cb', '#d94a38', '#a92e24']) + awning(-22, 13, 1, 17, '#f2b638') + at(11, 17, 0, '<ellipse rx="12" ry="4" fill="rgba(0,0,0,.2)"/><path d="M-10,0V-28Q0,-40 10,-28V0Q0,5 -10,0z" fill="#d42a25"/><path d="M-11,-28Q0,-42 11,-28Q0,-23 -11,-28z" fill="#f05a46"/><path d="M-6,-22H6" stroke="#2c1714" stroke-width="2.600"/><path d="M-6,-16H6v7H-6z" fill="#fff1cd"/>') + at(-13, 15, 13, '<path d="M-11,-7H11V8H-11z" fill="#fffdf5" stroke="#a9854d"/><path d="M-11,-7L0,2L11,-7" fill="none" stroke="#a9854d"/>')),
  // A lattice mast with signal waves
  bsnl: svg(ground(...LANE) + block(-23, -18, 4, 8, 22, ['#f1f5f4', '#8dbfcb', '#5f98a8']) + at(15, 6, 0, '<path d="M-11,0L-2,-69H2L11,0M-9,-13H9M-8,-28L8,-13M8,-28L-8,-13M-6,-43L6,-28M6,-43L-6,-28M-4,-58L4,-43M4,-58L-4,-43" fill="none" stroke="#c84836" stroke-width="2"/><circle cy="-70" r="2.600" fill="#ffd15a"/><path d="M-7,-64q-7,-6 0,-12M7,-64q7,-6 0,-12M-11,-60q-13,-10 0,-20M11,-60q13,-10 0,-20" fill="none" stroke="#2377a6" stroke-width="1.700"/>') + at(-9, 18, 5, '<path d="M-10,0q-2,-10 4,-13h12q6,3 4,13z" fill="#31566a"/><path d="M-13,-14q13,-10 26,0l-2,5h-6v-4h-10v4h-6z" fill="#1f3f50"/><circle cy="-5" r="4" fill="#e6eef0"/>')),
  // A yellow road roller
  pwd: svg(ground('#dad7ce', '#aaa69b') + block(-23, -22, 5, -7, 21, ['#eee7d8', '#d4ba8e', '#ac9065']) + patch(-25, 3, 25, 24, '#72767a') + at(6, 14, 0, '<circle cx="18" cy="-8" r="13" fill="#66717a" stroke="#333d43" stroke-width="2"/><circle cx="-16" cy="-6" r="10" fill="#30383d"/><circle cx="18" cy="-8" r="3" fill="#cbd2d5"/><path d="M-27,-9v-11h29l14,7v5z" fill="#f1b72b"/><path d="M-20,-20v-21H4v21M-24,-41H7" fill="none" stroke="#9c711a" stroke-width="3"/>') + at(-21, 19, 0, '<path d="M-5,0L0,-14L5,0z" fill="#ed6931"/><path d="M-3,-5H3" stroke="#fff" stroke-width="2"/>')),
  // A verandah bungalow and the jeep shed listed beside it
  'travellers-bungalow': svg(ground(...GRASS) + tree(-22, -18, 1) + box(-19, -17, 9, 5, 0, 17, '#f9eed6', '#f6e4bf', '#d3b983') + onL(5, -8, -2, 0, 13, '#704629') + windowsL(5, [-16, 2], 5) + hip(-23, -20, 12, 10, 18, 18, { ridge: 0.55 }) + [-20, -7, 8].map((x) => `<path d="M${P(x, 9)}L${P(x, 9, 18)}" stroke="#775034" stroke-width="2"/>`).join('') + poly([P(8, 5, 20), P(26, 5, 20), P(26, 24, 16), P(8, 24, 16)], '#6f8a7e') + jeep(12, 15)),
  // A workshop bay with a bus raised for repair
  'ksrtc-depot': svg(ground('#d2d4d0', '#9da39e') + box(-24, -21, 20, 2, 0, 34, '#8fa0a4', '#b7c4c5', '#819496') + onL(2, -20, -2, 0, 27, '#344249') + onL(2, 1, 17, 0, 27, '#46565e') + box(-18, 0, 13, 13, 8, 23, '#f4f1e7', '#c9372d', '#982219') + rowL(13, [-15, -8, -1, 6], 5, 16, 21, '#9fd0df') + [-13, 8].map((x) => `<path d="M${P(x, 12)}L${P(x, 12, 8)}" stroke="#f1b52c" stroke-width="5"/>`).join('') + at(19, 20, 0, '<circle cy="-8" r="9" fill="#282f33"/><circle cy="-8" r="3.500" fill="#b8c1c4"/>') + at(-15, 22, 5, '<path d="M-10,4L8,-10M5,-14l5,2l0,5l-5,1" fill="none" stroke="#5e6f78" stroke-width="3.400" stroke-linecap="round"/>')),
  // Pillared front and an open book
  nmc: svg(ground(...GRASS) + block(-23, -19, 23, 1, 30, ['#f4ecd9', '#e2b37d', '#bb8550'], 2) + box(-9, 1, 9, 10, 0, 33, '#fff8e7', '#f7ead0', '#d0b78d') + [-7, 5].map((x) => onL(10.1, x, x + 2, 0, 28, '#fff')).join('') + poly([P(-12, 11, 33), P(12, 11, 33), P(0, 11, 44)], '#b84f2e') + at(13, 22, 6, '<path d="M0,0Q-10,-6 -17,-2V-14q8,-3 17,3q9,-6 17,-3v12q-7,-4 -17,2z" fill="#fffdf2" stroke="#9e673a" stroke-width="1.600"/><path d="M0,0V-11" stroke="#9e673a"/>')),
  // Gears and a small robot arm
  'kvg-engineering': svg(ground(...LANE) + block(-22, -20, 18, 1, 30, ['#e9eff2', '#89a9bc', '#63869c'], 2) + at(-12, 16, 13, '<circle r="11" fill="#f0a832" stroke="#9d651b" stroke-width="4" stroke-dasharray="4 3"/><circle r="4" fill="#fff0c5"/>') + at(4, 18, 6, '<circle r="7" fill="#57808e" stroke="#335864" stroke-width="3" stroke-dasharray="3 2.500"/><circle r="2.500" fill="#e1eff2"/>') + at(19, 15, 0, '<path d="M-8,0H8V-5H-8z" fill="#344851"/><path d="M0,-5L-4,-22L10,-32" fill="none" stroke="#e5653b" stroke-width="5" stroke-linejoin="round"/><circle cx="-4" cy="-22" r="3.500" fill="#fff"/><path d="M10,-32l7,-4M10,-32l8,3" stroke="#344851" stroke-width="2.400"/>')),
  // A giant smiling tooth and toothbrush
  'kvg-dental': svg(ground(...LANE) + block(-23, -20, 9, 0, 28, ['#f2fbfb', '#b6dde1', '#80b9c0'], 2) + at(8, 17, 0, '<ellipse rx="17" ry="5" fill="rgba(0,0,0,.16)"/><path d="M-15,-27Q-14,-43 0,-36Q14,-43 15,-27Q16,-17 10,-1Q6,4 3,-13Q0,-18 -3,-13Q-6,4 -10,-1Q-16,-17 -15,-27z" fill="#fff" stroke="#8bb8c2" stroke-width="1.800"/><path d="M-6,-25q6,6 12,0" fill="none" stroke="#4f929e" stroke-width="1.800" stroke-linecap="round"/><circle cx="-6" cy="-30" r="1.400" fill="#34626b"/><circle cx="6" cy="-30" r="1.400" fill="#34626b"/><path d="M18,2L26,-34" stroke="#e45f8d" stroke-width="3.600"/><path d="M21,-35l8,2l-1,6l-8,-2z" fill="#5bc2d0"/>')),
  // A saw-toothed workshop roof, vice and tools
  'kvg-polytechnic': svg(ground(...EARTH) + box(-24, -20, 23, 4, 0, 18, '#d4c4ac', '#d19152', '#a66a31') + [-24, -8, 8].map((x) => poly([P(x, 4, 18), P(x + 15, 4, 18), P(x + 15, 4, 31)], '#eee5d4', 'stroke="#80694c"') + poly([P(x, 4, 18), P(x + 15, 4, 31), P(x + 15, -20, 31), P(x, -20, 18)], '#718d96')).join('') + rowL(4, [-20, -6, 8], 8, 5, 13, '#425f69') + at(0, 19, 0, '<path d="M-20,0V-9H20V0M-23,-9H23" stroke="#765035" stroke-width="4" fill="none"/><path d="M-12,-11v-8h8v-5h8v5h7v8z" fill="#487185"/><path d="M11,-16h13" stroke="#293d47" stroke-width="2.600"/>')),
  // A government college with a flag and banyan
  gfgc: svg(ground(...GRASS) + at(-18, -10, 0, '<path d="M-4,0v-20M3,0v-18" stroke="#795638" stroke-width="5"/><ellipse cy="-30" rx="21" ry="17" fill="#2f7a4a"/><ellipse cx="-5" cy="-34" rx="13" ry="10" fill="#4c9a62"/><path d="M-10,-18v12M10,-17v12" stroke="#795638" stroke-width="1.200"/>') + block(-6, -20, 23, 8, 27, ['#f9eccb', '#edce83', '#c9a355'], 2) + box(2, 8, 13, 15, 0, 14, '#397b65', '#fff4d9', '#c7ae78') + at(-13, 20, 0, '<path d="M0,0V-48" stroke="#737a75" stroke-width="2"/><path d="M0,-48h17v4H0z" fill="#f39a37"/><path d="M0,-44h17v4H0z" fill="#fff"/><path d="M0,-40h17v4H0z" fill="#318654"/>')),
  // A blue school block and a child skipping
  'st-joseph': svg(ground(...LANE) + block(-23, -20, 20, 0, 32, ['#e9f2fa', '#86b4d8', '#5c8fb6'], 3) + at(-2, 1, 40, '<path d="M0,-11L12,-4V4L0,11L-12,4V-4z" fill="#f2c34b" stroke="#fff" stroke-width="1.500"/><path d="M0,-6V6M-4,-2H4" stroke="#2d608d" stroke-width="2"/>') + person(10, 18, '#2d608d', 1.15) + at(10, 18, 4, '<path d="M-5,-10Q-17,-28 0,-31Q17,-28 5,-10" fill="none" stroke="#df4c5d" stroke-width="1.600"/>')),
  // Big crayons and alphabet blocks
  'rotary-primary': svg(ground(...GRASS) + block(-21, -20, 12, -1, 18, ['#fff2c5', '#f6c44c', '#d39a28']) + hip(-21, -20, 12, -1, 18, 12, { l: '#3c8fba', r: '#276f98', line: '#1b5b81' }) + box(-18, 10, -7, 20, 0, 11, '#f8836f', '#df4f45', '#b93630') + box(-5, 11, 6, 21, 0, 11, '#8ad0b1', '#3e9e78', '#297b5a') + box(-12, 10, -1, 20, 11, 22, '#8db9ec', '#477dbc', '#31629a') + ['A', 'ಅ', '1'].map((t, i) => at([-12, 1, -6][i], 20, [3, 3, 14][i], `<text text-anchor="middle" font-size="9" font-weight="800" fill="#fff">${t}</text>`)).join('') + at(19, 13, 0, '<path d="M-4,0V-29h7V0z" fill="#e45285"/><path d="M-4,-29L0,-38L3,-29z" fill="#b92e61"/><path d="M6,2V-20h6V2z" fill="#f09832"/><path d="M6,-20l3,-8l3,8z" fill="#c36712"/>')),
  // A bronze gong in a courtyard
  'rotary-high': svg(ground(...EARTH) + block(-23, -20, 2, 12, 25, ['#f4e5da', '#c57965', '#9e5344'], 2) + hip(-23, -20, 2, 12, 25, 10, { ridge: 0.65 }) + at(15, 12, 0, '<path d="M-15,0V-35H15V0" fill="none" stroke="#6d4328" stroke-width="3.600"/><path d="M-5,-35v8M5,-35v8" stroke="#49301f"/><circle cy="-19" r="12" fill="#d4a03c" stroke="#89601e" stroke-width="2"/><circle cy="-19" r="4" fill="#efc967"/><path d="M11,-9l8,12" stroke="#6d4328" stroke-width="2"/><circle cx="10" cy="-11" r="3" fill="#b84b39"/>')),
  // An iron-rail bell hanging from a tree
  'gandhinagar-school': svg(ground(...GRASS) + block(-5, -22, 23, 2, 22, ['#edf1dd', '#9ac28a', '#739b65']) + hip(-5, -22, 23, 2, 22, 11, { ridge: 0.7 }) + at(-16, 12, 0, '<path d="M0,0V-27L22,-36" fill="none" stroke="#765035" stroke-width="5"/><ellipse cy="-39" rx="19" ry="15" fill="#347f4a"/><ellipse cx="-5" cy="-43" rx="11" ry="9" fill="#57a262"/><path d="M19,-34v9" stroke="#3f352d"/><path d="M12,-25h15v4H12z" fill="#60666a"/>') + person(10, 19, '#e58334', 0.9) + person(19, 15, '#3575a7', 0.8)),
  // A wall clock on a saffron-coloured school
  'vivekananda-school': svg(ground(...LANE) + block(-22, -18, -4, 13, 23, ['#fff0dc', '#f0a75c', '#cd7c32'], 2) + block(8, -18, 23, 13, 23, ['#fff0dc', '#f0a75c', '#cd7c32'], 2) + box(-5, -14, 9, 16, 0, 38, '#fff3df', '#f7cf94', '#d4a362') + roundel(2, 16, 27, '#fffdf3', '<path d="M0,0V-6M0,0H5" stroke="#553519" stroke-width="1.600"/><path d="M0,-8v1M0,7v1M-8,0h1M7,0h1" stroke="#553519"/>') + onL(16.1, -1, 5, 0, 14, '#8e4728') + hip(-5, -14, 9, 16, 38, 11, { ridge: 0.2, over: 1, l: '#d96b2b', r: '#b34d18', line: '#963b0f' })),
  // A crisp dosa on a steel plate
  'durga-prasad': svg(ground(...EARTH) + block(-22, -21, 18, -3, 20, ['#f8efd2', '#8abb70', '#62934d']) + awning(-22, 18, -3, 18, '#e66a35') + at(2, 14, 0, '<ellipse rx="26" ry="10" fill="#aab3b6"/><ellipse cy="-2" rx="25" ry="9" fill="#eef2f2"/><path d="M-19,-5Q0,-22 21,-8Q16,-1 -15,0z" fill="#d9822b" stroke="#a85518"/><path d="M-14,-5Q3,-14 18,-8" stroke="#f4b85d" stroke-width="2" fill="none"/><circle cx="-9" cy="3" r="3.600" fill="#f4f6e9"/><circle cx="0" cy="4" r="3.600" fill="#c9502a"/><path d="M-5,-21q-4,-6 0,-11M5,-23q-4,-6 0,-11" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>')),
  // A flaming wok
  'all-season': svg(ground(...LANE) + block(-22, -21, 18, -2, 25, ['#f3d8c6', '#a93e3d', '#7d292c'], 2) + awning(-22, 18, -2, 19, '#f0bd42') + at(1, 17, 0, '<path d="M-13,0q-5,-11 3,-17q-1,8 4,9q-2,-11 7,-17q-1,10 6,12q5,-4 3,-9q10,12 3,22z" fill="#f17427"/><path d="M-6,0q-2,-8 5,-11q0,6 5,6q5,0 3,5z" fill="#ffd35a"/><path d="M-23,-18H22Q17,-2 0,-2T-23,-18z" fill="#2f363a"/><path d="M21,-17L36,-25" stroke="#6b4935" stroke-width="4"/><g fill="#f1ce62"><circle cx="-10" cy="-24" r="3"/><circle cx="2" cy="-29" r="2.600"/></g><circle cx="10" cy="-23" r="3" fill="#69a95a"/><circle cx="-3" cy="-21" r="3" fill="#e26341"/>')),
  // Puffed puris on a leaf-green plate
  santrupthi: svg(ground(...GRASS) + block(-22, -21, 18, -4, 22, ['#f5edcf', '#4f9a62', '#36784a']) + awning(-22, 18, -4, 18, '#f0c23f') + at(1, 16, 0, '<ellipse rx="25" ry="10" fill="#2f7d45"/><ellipse cy="-2" rx="23" ry="8.500" fill="#57a868"/><circle cx="-10" cy="-8" r="8" fill="#e9a840" stroke="#b97722"/><circle cx="3" cy="-10" r="8.500" fill="#f2b950" stroke="#b97722"/><ellipse cx="15" cy="-5" rx="6" ry="4" fill="#d8dee0"/><ellipse cx="15" cy="-6" rx="4.500" ry="2.500" fill="#c9622d"/><path d="M-14,-11q3,-3 6,-1M0,-14q3,-3 6,0" stroke="#fbe0a0" stroke-width="1.600" fill="none"/>')),
  // Meals on a steel plate under a blue awning
  samudra: svg(ground(...LANE) + block(-22, -21, 18, -4, 22, ['#f4f1e2', '#4d92b4', '#33708f']) + awning(-22, 18, -4, 18, '#2f7fa8') + at(1, 16, 0, '<ellipse rx="26" ry="11" fill="#98a4a9"/><ellipse cy="-2" rx="25" ry="10" fill="#e3e9eb"/><path d="M-13,-3q0,-11 10,-12q11,1 11,12z" fill="#fff" stroke="#d3d6d0"/><path d="M-5,-12q5,-4 8,2q-4,2 -8,-2z" fill="#e0a62e"/><ellipse cx="-18" cy="-5" rx="4" ry="2.500" fill="#b5532a"/><ellipse cx="15" cy="-6" rx="4.500" ry="2.800" fill="#5b9b4b"/><ellipse cx="17" cy="0" rx="4" ry="2.500" fill="#e8c34c"/>')),
  // Filter coffee poured between a tumbler and davara
  rasapaka: svg(ground(...GRASS) + areca(-21, -16, 0.8) + box(-13, -21, 22, -1, 0, 18, '#f6e1b9', '#b86d3e', '#914a25') + hip(-13, -21, 22, -1, 18, 14, { ridge: 0.6 }) + at(0, 18, 0, '<ellipse rx="22" ry="7" fill="rgba(0,0,0,.14)"/><path d="M-14,0q-5,-5 -5,-12H11q0,7 -5,12z" fill="#b7c2c7" stroke="#718087"/><ellipse cx="-4" cy="-12" rx="15" ry="4" fill="#65402c"/><g transform="translate(14 -37) rotate(-48)"><path d="M-7,-10H7L5,10H-5z" fill="#d7dfe2" stroke="#718087"/><ellipse cy="-10" rx="7" ry="2.500" fill="#65402c"/></g><path d="M7,-43Q-2,-34 -4,-13" stroke="#8b5738" stroke-width="3" fill="none"/>')),
  // A hotel tower with balconies, plus a suitcase
  'southern-residency': svg(ground(...LANE) + block(-19, -19, 10, 9, 55, ['#f2e7d5', '#cfae83', '#a7825a'], 5) + [14, 25, 36, 47].map((z) => onL(9.2, -18, 9, z - 2, z, '#fff2d7')).join('') + box(-11, 9, 4, 18, 0, 13, '#3e6a77', '#eadbbf', '#b59c74') + at(17, 18, 0, '<rect x="-10" y="-22" width="20" height="22" rx="3" fill="#b44a39" stroke="#74271d"/><path d="M-5,-22v-5H5v5M-5,-22V0M5,-22V0" fill="none" stroke="#f1ba70" stroke-width="2"/><circle cx="-6" cy="1" r="2" fill="#222"/><circle cx="6" cy="1" r="2" fill="#222"/>') + at(-5, -4, 60, '<path d="M-10,-4H10M-7,-4v-4q7,-5 14,0v4" fill="none" stroke="#315c68" stroke-width="2.400"/>')),
  // A cricket pitch with stumps, bat and ball
  'junior-college-ground': svg(field('#8fc46d', '<g transform="translate(70 106)"><ellipse rx="33" ry="13" fill="none" stroke="#fff" stroke-width="1.400"/></g>') + patch(-5, -14, 5, 14, '#d6b277') + [-12, 12].map((y) => at(0, y, 0, '<path d="M-4,0V-14M0,0V-14M4,0V-14M-5,-14H5" stroke="#f9e6b2" stroke-width="1.700"/>')).join('') + at(17, 10, 0, '<path d="M-5,0L3,-23l6,2l-8,23z" fill="#e0b46a" stroke="#91662d"/><path d="M6,-22l4,-12" stroke="#37454d" stroke-width="3"/><circle cx="-11" cy="-3" r="3.600" fill="#c9302e"/><path d="M-13,-4q2,2 4,0" stroke="#fff" fill="none"/>') + tree(-22, -20, 0.8) + tree(22, -20, 0.7)),
  // A clay tennis court and racket
  'tennis-ground': svg(field('#c96643', pline([-18, -16], [18, -16], [18, 16], [-18, 16], [-18, -16]) + pline([-18, -8], [18, -8]) + pline([-18, 8], [18, 8])) + poly([P(0, -19, 0), P(0, 19, 0), P(0, 19, 10), P(0, -19, 10)], 'rgba(255,255,255,.55)', 'stroke="#fff" stroke-width="1.400"') + at(16, 10, 5, '<ellipse cy="-20" rx="9" ry="12" fill="rgba(255,255,255,.35)" stroke="#275b82" stroke-width="2.600"/><path d="M-4,-29v18M0,-31v22M4,-29v18M-8,-24H8M-9,-20H9M-8,-16H8" stroke="#fff" stroke-width=".7"/><path d="M0,-8V7" stroke="#275b82" stroke-width="3.400"/><circle cx="-17" cy="-5" r="3.600" fill="#d8ed43"/>')),
  // A volleyball net, ball and whistle
  'kvg-ground': svg(field('#e4b56f', pline([-18, -13], [18, -13], [18, 13], [-18, 13], [-18, -13])) + [-17, 17].map((y) => `<path d="M${P(0, y)}L${P(0, y, 29)}" stroke="#365f70" stroke-width="2.600"/>`).join('') + poly([P(0, -17, 17), P(0, 17, 17), P(0, 17, 28), P(0, -17, 28)], 'rgba(255,255,255,.4)', 'stroke="#fff" stroke-width="1.500"') + at(10, -7, 36, '<circle r="8" fill="#f8edc6" stroke="#357ba2" stroke-width="1.400"/><path d="M-8,0Q0,-5 5,-7M-4,7Q0,-1 8,1M0,0Q-2,-5 -4,-7" fill="none" stroke="#e3a530" stroke-width="2"/>') + at(-16, 18, 4, '<path d="M-8,-5H8v5H2a5,5 0 1 1 -10,-2z" fill="#ef6837"/><path d="M7,-5q8,-9 4,-15" stroke="#295f7a" fill="none" stroke-width="1.500"/>')),
  // A river bend and a kingfisher
  paichar: svg(ground(...GRASS) + river(-3, 17) + areca(-20, -18, 0.9) + areca(-9, -22, 0.72) + tree(21, -17, 0.8) + at(7, 18, 0, '<path d="M-21,-10Q0,-17 23,-10" stroke="#72503a" stroke-width="3.600" fill="none"/><path d="M-5,-15Q-11,-29 2,-34Q13,-31 10,-17Q4,-11 -5,-15z" fill="#267ca3"/><path d="M0,-16Q-2,-25 8,-27Q12,-19 7,-15z" fill="#f08a3e"/><circle cx="3" cy="-33" r="7" fill="#1e6f9c"/><path d="M9,-35l17,2l-16,3z" fill="#322923"/><circle cx="6" cy="-34" r="1.500" fill="#fff"/><path d="M-5,-18l-9,7l11,-3z" fill="#145878"/>') + heap(-18, 19, 0, ['#8d9488', '#a9afa3', '#737a70'])),
  // A village office beneath areca palms
  'aletty-gp': svg(ground(...GRASS) + areca(-21, -11, 1) + areca(19, -20, 0.9) + areca(-16, -22, 0.75) + box(-13, -13, 18, 8, 0, 17, '#f5ead2', '#f1d8a1', '#cba969') + onL(8, -1, 7, 0, 12, '#7a4b2d') + windowsL(8, [-10, 11], 5) + hip(-15, -15, 20, 11, 17, 14, { ridge: 0.55 }) + at(16, 21, 0, '<path d="M-10,0V-18M10,0V-18" stroke="#70492f" stroke-width="2"/><path d="M-14,-24H14V-11H-14z" fill="#2f765f" stroke="#fff"/><path d="M-9,-20H9M-9,-16H5" stroke="#fff" stroke-width="1.400"/>')),
  // A vault door and bundles of notes
  sbi: svg(ground(...LANE) + block(-22, -20, 16, 1, 31, ['#e3edf7', '#4b7eb4', '#305f94'], 2) + at(-3, 13, 0, '<rect x="-15" y="-31" width="30" height="31" rx="3" fill="#8998a2" stroke="#485762" stroke-width="2"/><circle cy="-16" r="10" fill="#c7d0d5" stroke="#596873" stroke-width="2"/><path d="M0,-25V-7M-9,-16H9M-6,-22L6,-10M6,-22L-6,-10" stroke="#596873" stroke-width="1.600"/><circle cy="-16" r="3" fill="#f0c34d"/>') + at(19, 18, 0, '<path d="M-10,-5l10,-5l10,5l-10,5z" fill="#75b37a"/><path d="M-10,-5v5l10,5v-5zM10,-5v5L0,5V0z" fill="#417e4d"/><path d="M-3,-8l10,5" stroke="#fff2c8" stroke-width="3"/>')),
  // Stacks of coins and a key
  'karnataka-bank': svg(ground(...EARTH) + block(-22, -20, 16, 2, 26, ['#fff0dd', '#bd5968', '#913646'], 2) + box(-4, 2, 8, 10, 0, 14, '#f2bb42', '#fff0d1', '#ceb17d') + [[-13, 17, 4], [0, 20, 7], [13, 17, 3]].map(([x, y, n]) => Array.from({ length: n }, (_, i) => at(x, y, i * 3.2, '<ellipse rx="8" ry="3.600" fill="#f7c84d" stroke="#a97818"/><path d="M-8,0v2.500q8,5 16,0V0" fill="#d99d2d"/>')).join('')).join('') + at(17, 5, 33, '<circle r="6" fill="none" stroke="#f3ba35" stroke-width="3.600"/><path d="M6,0H22M16,0v6M21,0v5" stroke="#f3ba35" stroke-width="3.400"/>')),
};
