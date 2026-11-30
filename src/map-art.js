/**
 * The illustrated world under the landmarks, in two layers:
 *   buildBaseSvg: still land, hills, the Payaswini, roads, lamps, areca gardens and labels
 *   buildLifeSvg: river ripples, drifting mist and birds (road traffic is in map-traffic.js)
 * Keeping them apart means animation never repaints the roads. Roads and water are real
 * OpenStreetMap shapes. Trees, lamps and hills are illustrations.
 */
const f1 = (n) => n.toFixed(1);

/** Repeatable "random" numbers, so the scenery is the same on every visit. */
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function points(d) {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const out = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i], y: nums[i + 1] });
  return out;
}

/** Tests for water, using the same shapes that are drawn. */
export function waterTester(geo) {
  const ctx = document.createElement('canvas').getContext('2d');
  const water = geo.waterPolys.map((d) => new Path2D(d));
  return (x, y) => water.some((p) => ctx.isPointInPath(p, x, y, 'evenodd'));
}

/** Illustrative hills: [x, y, width, height, strength]. They are larger in the east, towards the Ghats. */
const HILLS = [
  [2160, 620, 330, 230, 0.8], [2230, 1130, 290, 260, 0.85], [2080, 1640, 300, 210, 0.75], [1760, 330, 260, 170, 0.65],
  [1830, 1010, 220, 170, 0.55], [300, 800, 260, 190, 0.55], [360, 1760, 300, 220, 0.6], [760, 2130, 250, 160, 0.55], [1500, -120, 260, 140, 0.55], [620, -160, 260, 130, 0.5],
];

/** Plants areca gardens in rows near the river, and woodland on the hills, clear of roads, water and places. */
function plants(geo, inWater, blocked) {
  const rand = seeded(41);
  const { width, height, top = 0 } = geo.board;
  // Road points in a grid, so checking for a nearby road is quick.
  const cell = 24;
  const roads = new Set();
  for (const d of [...geo.roads.major, ...geo.roads.secondary, ...geo.roads.local]) {
    const pts = points(d);
    for (let i = 1; i < pts.length; i += 1) {
      const [a, b] = [pts[i - 1], pts[i]];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10));
      for (let k = 0; k <= n; k += 1) roads.add(`${Math.floor((a.x + ((b.x - a.x) * k) / n) / cell)},${Math.floor((a.y + ((b.y - a.y) * k) / n) / cell)}`);
    }
  }
  const free = (x, y, room) => x > 12 && x < width - 12 && y > top + 30 && y < height - 8 && !inWater(x, y) && !inWater(x + 10, y) && !inWater(x - 10, y)
    && !roads.has(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) && !blocked(x, y, room);

  const palms = [];
  const shore = geo.waterPolys.flatMap(points).filter((_, i) => i % 5 === 0);
  for (const q of shore) {
    if (palms.length > 210) break;
    const side = rand() < 0.5 ? -1 : 1;
    const [cx, cy] = [q.x + (rand() - 0.5) * 60, q.y + side * (50 + rand() * 55)];
    if (palms.some((o) => Math.hypot(o.cx - cx, o.cy - cy) < 120 && (o.cx !== cx || o.cy !== cy))) continue;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        const [x, y] = [cx + (col - 2) * 17 + row * 5, cy + (row - 1) * 15];
        if (free(x, y, 46)) palms.push({ x, y, cx, cy, s: 0.5 + rand() * 0.12 });
      }
    }
  }
  const trees = [];
  for (const [cx, cy, rx, ry, strength] of HILLS) {
    for (let i = 0; i < 46 * strength; i += 1) {
      const a = rand() * Math.PI * 2;
      const k = Math.sqrt(rand()) * 0.95;
      const [x, y] = [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
      if (free(x, y, 58) && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < 18)) trees.push({ x, y, s: 0.55 + rand() * 0.45, c: Math.floor(rand() * 3) });
    }
  }
  return { palms: palms.sort((a, b) => a.y - b.y), trees: trees.sort((a, b) => a.y - b.y) };
}

function roadLamps(geo, test) {
  const lamps = [];
  const add = (paths, step, offset, limit) => {
    let side = 1;
    for (const d of paths) {
      const pts = points(d);
      let next = step * 0.4;
      for (let i = 1; i < pts.length && lamps.length < limit; i += 1) {
        const [a, b] = [pts[i - 1], pts[i]];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 0.5) continue;
        for (; next <= len && lamps.length < limit; next += step) {
          const x = a.x + ((b.x - a.x) * next) / len - ((b.y - a.y) / len) * offset * side;
          const y = a.y + ((b.y - a.y) * next) / len + ((b.x - a.x) / len) * offset * side;
          if (x < 40 || y < (geo.board.top || 0) + 40 || x > 2360 || y > 2310 || test(x, y) || lamps.some((l) => Math.hypot(l.x - x, l.y - y) < 62)) continue;
          lamps.push({ x, y });
          side *= -1;
        }
        next -= len;
      }
    }
  };
  add(geo.roads.major, 70, 9, 95);
  add(geo.roads.secondary, 90, 6.5, 170);
  return lamps;
}

const palmSvg = (p, i) => `<g transform="translate(${f1(p.x)} ${f1(p.y)}) scale(${p.s.toFixed(2)})">
  <ellipse cx="3" cy="14" rx="11" ry="3.600" fill="rgba(40,32,18,.16)"/><g class="palm-sway" style="--palm-delay:${((i % 9) * 0.4).toFixed(1)}s">
  <path d="M0 13V-24" stroke="#9b8465" stroke-width="2.600"/><path d="M0 -24V-31" stroke="#5fae74" stroke-width="3.600" stroke-linecap="round"/><g fill="none" stroke-linecap="round" stroke-width="3.200">
  <path d="M0-31Q-11-38-16-28" stroke="#1f6b45"/><path d="M0-31Q11-39 16-28" stroke="#2f8a58"/><path d="M0-31Q-6-46-12-42" stroke="#3a9c66"/><path d="M0-31Q7-46 13-41" stroke="#277a4e"/></g>
  <circle cx="-2.400" cy="-21.500" r="2" fill="#e8731c"/><circle cx="2.400" cy="-21.500" r="2" fill="#c6550e"/></g></g>`;

const TREE = [['#2f8a55', '#48a86c', '#74c98d'], ['#3d9150', '#5bb068', '#8ad08a'], ['#237a56', '#3a9c70', '#62bb8f']];
const treeSvg = (t) => `<g transform="translate(${f1(t.x)} ${f1(t.y)}) scale(${t.s.toFixed(2)})"><ellipse cx="2" cy="6" rx="11" ry="4" fill="rgba(21,42,36,.16)"/>
  <rect x="-1.500" y="-5" width="3" height="11" fill="#7d5a3c"/><circle cy="-11" r="10.500" fill="${TREE[t.c][0]}"/><circle cx="-3" cy="-14" r="7.500" fill="${TREE[t.c][1]}"/><circle cx="-5" cy="-16.500" r="3.400" fill="${TREE[t.c][2]}"/></g>`;

/** Area names. Most positions are from OpenStreetMap; the last four are the middles of KGIS wards. */
const AREAS = [
  ['Bolubailu', 'ಬೊಳುಬೈಲು', 12.58455, 75.36947], ['Iranthamajalu', 'ಇರಂತಮಜಲು', 12.55531, 75.35995], ['Parivarakana', 'ಪರಿವಾರಕಾನ', 12.53996, 75.40245],
  ['Veenu Nagar', 'ವೀಣು ನಗರ', 12.57615, 75.3861], ['Sonangeri', 'ಸೋಣಂಗೇರಿ', 12.59212, 75.39091],
  ['Kerpala', 'ಕೇರ್ಪಳ', 12.55239, 75.38395], ['Boodu', 'ಬೂಡು', 12.55182, 75.38883], ['Kodiyalbail', 'ಕೊಡಿಯಾಲಬೈಲು', 12.56793, 75.40077], ['Beeramangila', 'ಬೀರಮಂಗಿಲ', 12.56462, 75.38548],
];

/** Road signs where each road leaves the map (positions from OpenStreetMap road numbers). map.js adds the Puttur and Mangaluru signs. */
const SIGNS = [
  { x: 2270, y: 2196, text: 'Madikeri →', sub: 'ಮಡಿಕೇರಿ →', ref: 'NH 275' },
  { x: 2270, y: 104, text: 'Subrahmanya →', sub: 'ಸುಬ್ರಹ್ಮಣ್ಯ →', ref: 'SH 85' },
];

export function buildBaseSvg(geo, { project, isLocal, places }) {
  const { width, height, top = 0 } = geo.board;
  const { major, secondary, local } = geo.roads;
  const test = waterTester(geo);
  const blocked = (x, y, r) => places.some((p) => Math.hypot(p.x - x, p.y - y) < r);
  const one = (list) => list.join('');
  const line = (d, color, w, extra = '') => `<path d="${d}" stroke="${color}" stroke-width="${w}" ${extra}/>`;
  const [majorD, secondaryD, localD, waterD] = [major, secondary, local, geo.waterPolys].map(one);
  const { palms, trees } = plants(geo, test, blocked);
  const lamps = roadLamps(geo, test);
  const name = (en, kn) => (isLocal ? kn : en.toUpperCase());

  return `
  <svg class="town-base-svg" viewBox="0 ${top} ${width} ${height - top}" width="${width}" height="${height - top}" style="width:${width}px;height:${height - top}px;margin-top:${top}px" aria-hidden="true">
    <defs>
      <linearGradient id="terrain-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="var(--map-land-b)"/><stop offset=".5" stop-color="var(--map-land-a)"/><stop offset="1" stop-color="var(--map-land-c)"/>
      </linearGradient>
      <radialGradient id="lamp-glow"><stop offset="0" stop-color="#ffe7a0" stop-opacity=".75"/><stop offset=".5" stop-color="#f7b04e" stop-opacity=".24"/><stop offset="1" stop-color="#f2a649" stop-opacity="0"/></radialGradient>
    </defs>
    <rect y="${top}" width="${width}" height="${height - top}" fill="url(#terrain-grad)"/>
    <g fill="var(--map-hill)">${HILLS.map(([x, y, rx, ry, o]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" opacity="${o}"/><ellipse cx="${x - rx * 0.08}" cy="${y - ry * 0.12}" rx="${f1(rx * 0.62)}" ry="${f1(ry * 0.58)}" opacity="${f1(o * 0.7)}"/>`).join('')}</g>
    ${geo.cityBoundary ? `<path d="${geo.cityBoundary}" fill="var(--map-town-core)" fill-opacity=".6"/>` : ''}
    <path d="${one(geo.parks)}" fill="var(--map-park)"/>

    <path d="${one(geo.waterLines)}" fill="none" stroke="var(--map-water)" stroke-width="2.6" stroke-linecap="round"/>
    <g fill-rule="evenodd"><path d="${waterD}" fill="var(--map-water)" stroke="var(--map-bank)" stroke-width="5" stroke-linejoin="round"/><path d="${waterD}" fill="var(--map-water)"/></g>
    ${geo.cityBoundary ? `<path d="${geo.cityBoundary}" fill="none" stroke="var(--map-boundary)" stroke-width="2.6" stroke-dasharray="10 8" opacity=".6"/>` : ''}

    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${line(localD, 'var(--map-road-edge)', 4.2, 'opacity=".5"')}${line(localD, 'var(--map-road-sub)', 2.7)}
      ${line(secondaryD, 'var(--map-road-edge)', 9.6)}${line(majorD, 'var(--map-road-edge)', 16)}
      ${line(secondaryD, 'var(--map-road-main)', 6.8)}${line(majorD, 'var(--map-road-main)', 12)}
      ${line(majorD, 'var(--map-road-dash)', 1.3, 'stroke-dasharray="6 6"')}
    </g>

    <g class="road-lamps">${lamps.map((l, i) => `<g class="road-lamp" transform="translate(${f1(l.x)} ${f1(l.y)}) scale(.58)">
      <circle class="lamp-halo" cx="4" cy="-13" r="54" fill="url(#lamp-glow)" style="animation-delay:${((i % 8) * 0.45).toFixed(2)}s"/><ellipse cy="1.500" rx="4.200" ry="1.800" fill="rgba(21,42,36,.22)"/>
      <path d="M0,1V-12Q0,-15 3.500,-15H5.500" stroke="#5c6b6b" stroke-width="1.900" fill="none" stroke-linecap="round"/><circle class="lamp-bulb" cx="5.500" cy="-14.200" r="2.800"/></g>`).join('')}</g>
    <g>${trees.map(treeSvg).join('')}</g>
    <g>${palms.map(palmSvg).join('')}</g>

    <g font-family="Bricolage Grotesque, Noto Sans Kannada, sans-serif" font-weight="700" fill="var(--map-label)" text-anchor="middle" opacity=".72">
      ${AREAS.map(([en, kn, lat, lon]) => { const p = project(lat, lon); return `<text x="${f1(p.x)}" y="${f1(p.y)}" font-size="10.500" letter-spacing="${isLocal ? 0.3 : 1.6}">${name(en, kn)}</text>`; }).join('')}
    </g>
    <g font-family="Bricolage Grotesque, Noto Sans Kannada, sans-serif" font-weight="700" fill="var(--map-water-label)" text-anchor="middle">
      <text transform="translate(1480 2050) rotate(25)" font-size="17" letter-spacing="${isLocal ? 1 : 4}">${name('Payaswini', 'ಪಯಸ್ವಿನಿ')}</text>
    </g>
    <g font-family="Inter, Noto Sans Kannada, sans-serif" text-anchor="middle">${SIGNS.map((s) => `<g transform="translate(${s.x} ${s.y}) scale(.8)">
      <path d="M-32,20V40M32,20V40" stroke="#6b7a78" stroke-width="3.500"/><rect x="-74" y="-26" width="148" height="50" rx="9" fill="#16653c" stroke="#fff" stroke-width="2.400"/>
      <text y="-4" font-size="15" font-weight="800" fill="#fff">${isLocal ? `${s.sub}` : s.text}</text><text y="14" font-size="11" font-weight="600" fill="#c7f0d6">${s.ref}${isLocal ? '' : ` · ${s.sub}`}</text></g>`).join('')}</g>
  </svg>`;
}

/* ---------- Moving layer ---------- */
const bird = (path, dur, begin, s) => `<g><g transform="scale(${s})"><g class="bird-bob" style="--bob-dur:1s">
  <path d="M-13,0Q-6,-8 0,-1Q6,-8 13,0" fill="none" stroke="var(--map-bird)" stroke-width="2.400" stroke-linecap="round"><animate attributeName="d" dur=".9s" repeatCount="indefinite" values="M-13,0Q-6,-8 0,-1Q6,-8 13,0;M-13,-5Q-6,-3 0,0Q6,-3 13,-5;M-13,0Q-6,-8 0,-1Q6,-8 13,0"/></path></g></g>
  <animateMotion dur="${dur}" begin="${begin}" repeatCount="indefinite" path="${path}"/></g>`;

export function buildLifeSvg(geo) {
  const { width, height, top = 0 } = geo.board;
  const inWater = waterTester(geo);
  const rand = seeded(19);
  const ripples = [];
  const shore = geo.waterPolys.flatMap(points);
  for (let i = 0; i < 4000 && ripples.length < 80; i += 1) {
    const q = shore[Math.floor(rand() * shore.length)];
    const [x, y] = [q.x + (rand() - 0.5) * 34, q.y + (rand() - 0.5) * 34];
    if (x < 0 || x > width || y < top || y > height || !inWater(x, y) || !inWater(x + 10, y)) continue;
    if (!ripples.some((w) => Math.hypot(w.x - x, w.y - y) < 46)) ripples.push({ x, y });
  }
  return `
  <svg class="map-life-svg" viewBox="0 ${top} ${width} ${height - top}" width="${width}" height="${height - top}" style="width:${width}px;height:${height - top}px;margin-top:${top}px" aria-hidden="true">
    <g fill="none" stroke="var(--map-foam)" stroke-width="1.500" stroke-linecap="round">${ripples.map((w, i) =>
      `<path class="sea-wave" style="animation-delay:-${((i * 0.61) % 5).toFixed(2)}s" d="M${f1(w.x)},${f1(w.y)}q2.500,-2 5,0t5,0"/>`).join('')}</g>
    <g class="hill-mist" pointer-events="none">${[[2120, 640, 250], [2180, 1180, 220], [1780, 330, 200]].map(([x, y, rx], i) =>
      `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="46" style="animation-delay:-${i * 7}s"/>`).join('')}</g>
    <g class="ambient-birds" pointer-events="none">
      ${[[0, 0, 0.9], [-46, 30, 0.72], [-58, -22, 0.66], [-98, 8, 0.6]].map(([dx, dy, s], i) => bird(`M${-150 + dx},${1500 + dy}Q${900 + dx},${900 + dy} ${1700 + dx},${1250 + dy}T${2700 + dx},${700 + dy}`, '58s', `-${18 + i * 0.3}s`, s)).join('')}
      ${[[0, 0, 0.8], [42, 26, 0.64]].map(([dx, dy, s], i) => bird(`M${2600 + dx},${420 + dy}Q${1700 + dx},${720 + dy} ${1000 + dx},${430 + dy}T${-200 + dx},${820 + dy}`, '66s', `-${30 + i * 0.4}s`, s)).join('')}
    </g>
  </svg>`;
}
