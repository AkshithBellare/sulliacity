/**
 * Town traffic simulation, drawn on one canvas.
 *
 * Vehicles drive along the road graph, keep left, queue behind the vehicle in front
 * and stop at red lights. It's illustrative, not live data. OpenStreetMap shows no traffic
 * signals in Sullia, so the few lights are illustrative too (at most MAX_LIGHTS).
 */
const MAX_LIGHTS = 3;
const CYCLE = [['g', 7], ['y', 1.6], ['r', 0.8]]; // one direction's turn: green, amber, then all red
const TURN = CYCLE.reduce((sum, [, s]) => sum + s, 0);
const FULL = TURN * 2;
// Traffic stays behind the places: softened normally, and almost gone while someone is
// looking at a place. Each pair is [normal, looking at a place].
const VEHICLE_ALPHA = [0.55, 0.16];
const LIGHT_ALPHA = [0.42, 0.1];
const WAKE_SECONDS = 5; // tapping a vehicle brings all traffic back for this long
const COUNTDOWN_ZOOM = 2.6;
const SPRITE_PX = 5; // sprite pixels per board unit

/** len and wid in board units; speed in units per second; share is the mix on the road. */
const KINDS = {
  car: { len: 8, wid: 4, speed: 17, share: 30, colors: ['#e2453c', '#f4f6f7', '#2f7fc2', '#3a4650', '#f0a93a', '#2fa58e', '#aab6bd'] },
  bike: { len: 4.8, wid: 2, speed: 20, share: 28, colors: ['#d9503f', '#2374a8', '#2e9a6e', '#7a4fc0', '#e07a2e'] },
  auto: { len: 6, wid: 3.6, speed: 14, share: 16, colors: ['#f7c928'] },
  jeep: { len: 8, wid: 4.2, speed: 15, share: 12, colors: ['#476b45', '#8b6b43', '#f1efe6', '#3f5d78'] },
  privatebus: { len: 13, wid: 4.8, speed: 12.5, share: 5, colors: ['#2374a8', '#e08a1e', '#2e8f63', '#b23a7c'] },
  bus: { len: 14, wid: 5, speed: 14, share: 4, colors: ['#d8392f'] },
  truck: { len: 12, wid: 5, speed: 11.5, share: 5, colors: ['#d98a2b', '#3f8dac', '#5f9e57'] },
};

function drawSprite(g, kind, color) {
  const { len, wid } = KINDS[kind];
  const [l, w] = [len / 2, wid / 2];
  const rect = (x, y, a, b, r, fill, stroke) => {
    g.beginPath();
    g.roundRect(x, y, a, b, r);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 0.5;
      g.stroke();
    }
  };
  g.fillStyle = 'rgba(16,28,30,.22)';
  g.beginPath();
  g.ellipse(0.2, 0.9, l + 0.3, w + 0.2, 0, 0, Math.PI * 2);
  g.fill();

  if (kind === 'bike') {
    rect(-l, -0.75, len, 1.5, 0.7, color, '#fff');
    rect(l - 1.6, -1.1, 0.5, 2.2, 0.2, '#222a2d');
    g.fillStyle = '#fff';
    g.strokeStyle = '#222a2d';
    g.lineWidth = 0.4;
    g.beginPath();
    g.arc(-0.3, 0, 1.05, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (kind === 'auto') {
    rect(-l, -w, len, wid, 1.3, color, '#1d2426');
    rect(-l + 0.2, -w + 0.3, len * 0.58, wid - 0.6, 1, '#252b2d');
    rect(l - 2, -w + 0.6, 1.1, wid - 1.2, 0.4, '#c7f0ff');
  } else if (kind === 'car') {
    rect(-l, -w, len, wid, 1.5, color, '#fff');
    rect(-l + 1.6, -w + 0.55, len - 3.7, wid - 1.1, 0.9, '#25404d');
    rect(-l + 2.5, -w + 0.65, len - 5.5, wid - 1.3, 0.6, color);
  } else if (kind === 'jeep') {
    rect(-l, -w, len, wid, 0.7, color, '#fff');
    rect(-l + 0.5, -w + 0.5, len * 0.58, wid - 1, 0.5, '#d8c398');
    for (let x = -l + 1.5; x < len * 0.1; x += 1.3) rect(x, -w + 0.6, 0.25, wid - 1.2, 0.1, 'rgba(90,60,20,.35)');
    rect(len * 0.1, -w + 0.6, 0.8, wid - 1.2, 0.3, '#a9d7e2');
    rect(-l - 0.7, -0.9, 0.9, 1.8, 0.5, '#232a24');
  } else if (kind === 'truck') {
    rect(-l, -w, len * 0.72, wid, 0.5, color, '#fff');
    for (let x = -l + 2; x < len * 0.2; x += 2) rect(x, -w + 0.4, 0.35, wid - 0.8, 0.1, 'rgba(0,0,0,.22)');
    rect(l - len * 0.25, -w + 0.2, len * 0.25, wid - 0.4, 1, '#f5f1e6', '#5b676b');
    rect(l - 1.8, -w + 0.7, 1, wid - 1.4, 0.3, '#57a9c6');
  } else {
    rect(-l, -w, len, wid, 1.2, color, '#fff');
    rect(-l + 0.9, -w + 0.7, len - 3.2, wid - 1.4, 0.7, 'rgba(255,255,255,.32)');
    rect(-l + 2.5, -0.9, 2.4, 1.8, 0.4, 'rgba(255,255,255,.75)');
    rect(0.6, -0.9, 2.4, 1.8, 0.4, 'rgba(255,255,255,.75)');
    rect(l - 1.5, -w + 0.5, 1, wid - 1, 0.3, '#c7f0ff');
  }
  if (kind !== 'bike') {
    for (const side of [-1, 1]) {
      rect(l - 0.6, side * (w - 0.9) - 0.4, 0.7, 0.8, 0.3, '#fff3b0');
      rect(-l - 0.05, side * (w - 0.9) - 0.4, 0.5, 0.8, 0.2, '#ff4a4a');
    }
  }
}

export function createTraffic({ canvas, graph, signals, center, getView, isDark, isFocused, bounds }) {
  // Some roads run past the edge of the drawn map; don't show or tap vehicles out there.
  const onMap = (v) => v.x >= 0 && v.x <= bounds.width && v.y >= bounds.top && v.y <= bounds.height;
  const ctx = canvas.getContext('2d');
  const { nodes, adj } = graph;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = window.matchMedia('(max-width: 719px), (pointer: coarse)').matches;
  const TOTAL = small ? 90 : 150;

  /* ---------- Directed road edges ---------- */
  const edges = [];
  const outgoing = nodes.map(() => []);
  for (let a = 0; a < nodes.length; a += 1) {
    if (!graph.inMainGroup(a)) continue;
    const seen = new Set();
    for (const { to, tier } of adj[a]) {
      if (seen.has(to)) continue;
      seen.add(to);
      const [p, q] = [nodes[a], nodes[to]];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 0.5) continue;
      const edge = { id: edges.length, a, b: to, len, ux: (q.x - p.x) / len, uy: (q.y - p.y) / len, major: tier === 'major', queue: [] };
      edges.push(edge);
      outgoing[a].push(edge);
    }
  }

  /* ---------- Signals ---------- */
  // OSM often marks one signal per approach, so nearby ones are grouped onto one junction.
  const lights = new Map();
  for (const [x, y] of signals) {
    if ([...lights.values()].some((l) => Math.hypot(l.x - x, l.y - y) < 26)) continue;
    let best = -1;
    let score = 20;
    for (let i = 0; i < nodes.length; i += 1) {
      if (!graph.inMainGroup(i)) continue;
      const d = Math.hypot(nodes[i].x - x, nodes[i].y - y) + (outgoing[i].length >= 3 ? 0 : 9);
      if (d < score) {
        score = d;
        best = i;
      }
    }
    if (best < 0 || lights.has(best)) continue;
    // Point direction 0 along the first road; the other direction takes the cross street.
    const first = outgoing[best][0];
    lights.set(best, { x: nodes[best].x, y: nodes[best].y, ux: first.ux, uy: first.uy, offset: (lights.size * 5.3) % FULL });
  }
  const mapped = lights.size;
  // Illustrative signals: main-road junctions, best first, spaced well apart.
  const junctions = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const majors = outgoing[i].filter((e) => e.major).length;
    const n = nodes[i];
    if (outgoing[i].length < 3 || majors < 1 || n.x < 60 || n.y < 60 || n.x > 2340 || n.y > 2290) continue;
    const dist = Math.hypot(n.x - center.x, n.y - center.y);
    junctions.push({ i, value: majors + outgoing[i].length * 0.5 + 4 * Math.exp(-((dist / 380) ** 2)) });
  }
  junctions.sort((a, b) => b.value - a.value);
  for (const { i } of junctions) {
    if (lights.size >= mapped + MAX_LIGHTS) break;
    const n = nodes[i];
    if ([...lights.values()].some((l) => Math.hypot(l.x - n.x, l.y - n.y) < 78)) continue;
    const first = outgoing[i].find((e) => e.major);
    lights.set(i, { x: n.x, y: n.y, ux: first.ux, uy: first.uy, offset: (lights.size * 5.3) % FULL });
  }
  const dirOf = (light, e) => (Math.abs(e.ux * light.ux + e.uy * light.uy) > 0.707 ? 0 : 1);

  let clock = 0;
  /** Light colour and seconds until it changes, for one direction at a junction. */
  function lightState(light, dir) {
    const t = (clock + light.offset + (dir ? TURN : 0)) % FULL;
    let end = 0;
    for (const [color, seconds] of CYCLE) {
      end += seconds;
      if (t < end && color !== 'r') return { color, left: end - t };
    }
    return { color: 'r', left: FULL - t };
  }

  /* ---------- Vehicles ---------- */
  const mix = Object.entries(KINDS).flatMap(([k, v]) => Array(v.share).fill(k));
  const spriteCache = new Map();
  function sprite(kind, color) {
    const key = kind + color;
    if (!spriteCache.has(key)) {
      const c = document.createElement('canvas');
      const { len, wid } = KINDS[kind];
      c.width = Math.ceil((len + 3) * SPRITE_PX);
      c.height = Math.ceil((wid + 3.4) * SPRITE_PX);
      const g = c.getContext('2d');
      g.setTransform(SPRITE_PX, 0, 0, SPRITE_PX, c.width / 2, c.height / 2);
      drawSprite(g, kind, color);
      spriteCache.set(key, c);
    }
    return spriteCache.get(key);
  }

  // More vehicles start on major roads and near the centre. Most drivers also pick major
  // roads and go straight on, so the highways stay busiest.
  const weights = [];
  let weightTotal = 0;
  for (const e of edges) {
    const mid = { x: (nodes[e.a].x + nodes[e.b].x) / 2, y: (nodes[e.a].y + nodes[e.b].y) / 2 };
    const dist = Math.hypot(mid.x - center.x, mid.y - center.y);
    weightTotal += e.len * (e.major ? 2.6 : 1) * (0.35 + 2.4 * Math.exp(-((dist / 480) ** 2)));
    weights.push(weightTotal);
  }
  function randomEdge() {
    const r = Math.random() * weightTotal;
    let lo = 0;
    let hi = weights.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (weights[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    return edges[lo];
  }

  function nextEdge(e) {
    const options = outgoing[e.b].filter((o) => o.b !== e.a);
    if (!options.length) return null;
    const scored = options.map((o) => (o.major ? 5 : 1) * (0.15 + Math.max(0, e.ux * o.ux + e.uy * o.uy) ** 2 * 3));
    let r = Math.random() * scored.reduce((s, v) => s + v, 0);
    for (let i = 0; i < options.length; i += 1) {
      r -= scored[i];
      if (r <= 0) return options[i];
    }
    return options[options.length - 1];
  }

  function place(v) {
    for (let tries = 0; tries < 30; tries += 1) {
      const e = randomEdge();
      const s = Math.random() * e.len;
      if (e.queue.some((o) => Math.abs(o.s - s) < (o.kind.len + v.kind.len) / 2 + 2)) continue;
      v.edge = e;
      v.s = s;
      v.v = v.kind.speed * 0.6;
      v.angle = Math.atan2(e.uy, e.ux);
      v.lane = e.major ? 3.1 : 1.8;
      v.stuck = 0;
      v.plan = [];
      e.queue.push(v);
      e.queue.sort((a, b) => b.s - a.s);
      return true;
    }
    return false;
  }
  function fillPlan(v) {
    let last = v.plan[v.plan.length - 1] || v.edge;
    let ahead = v.plan.reduce((s, e) => s + e.len, 0);
    while (last && ahead < 44 && v.plan.length < 8) {
      last = nextEdge(last);
      if (!last) return;
      v.plan.push(last);
      ahead += last.len;
    }
  }

  const vehicles = [];
  for (let i = 0; i < TOTAL; i += 1) {
    const type = mix[Math.floor(Math.random() * mix.length)];
    const kind = KINDS[type];
    const color = kind.colors[Math.floor(Math.random() * kind.colors.length)];
    const v = { type, kind, img: sprite(type, color), pace: 0.82 + Math.random() * 0.36, wobble: type === 'bike' ? (Math.random() - 0.5) * 1.8 : 0, x: 0, y: 0 };
    if (place(v)) vehicles.push(v);
  }

  function leave(v) {
    const i = v.edge.queue.indexOf(v);
    if (i >= 0) v.edge.queue.splice(i, 1);
  }

  /** Free road ahead of a vehicle, up to the next vehicle or red light. */
  function freeRoad(v) {
    const q = v.edge.queue;
    const i = q.indexOf(v);
    const half = v.kind.len / 2;
    let gap = 60;
    // After a long wait, ignore vehicles ahead so a blocked loop can clear. Never ignore lights.
    const patient = v.stuck < 9;
    if (i > 0 && patient) gap = q[i - 1].s - v.s - half - q[i - 1].kind.len / 2;
    let ahead = v.edge.len - v.s;
    let edge = v.edge;
    for (let n = 0; n <= v.plan.length && ahead < gap + half; n += 1) {
      const light = lights.get(edge.b);
      // Stop just before the junction, unless already too close to stop for amber.
      if (light) {
        const room = ahead - half - 6;
        const { color } = lightState(light, dirOf(light, edge));
        if (room > -2 && (color === 'r' || (color === 'y' && room > 3))) {
          gap = Math.min(gap, room);
          v.atLight = room < 5;
          break;
        }
      }
      edge = v.plan[n];
      if (!edge) break;
      const tail = edge.queue[edge.queue.length - 1];
      if (tail && tail !== v && patient) gap = Math.min(gap, ahead + tail.s - half - tail.kind.len / 2);
      ahead += edge.len;
    }
    return gap;
  }

  function step(dt) {
    clock += dt;
    for (const v of vehicles) {
      fillPlan(v);
      v.atLight = false;
      const gap = freeRoad(v);
      const top = v.kind.speed * v.pace * (v.edge.major ? 1.2 : 0.85);
      const target = Math.max(0, Math.min(top, (gap - 1.6) * 1.7));
      v.v += Math.max(-70 * dt, Math.min(15 * dt, target - v.v));
      if (v.v < 0.5 && !v.atLight) v.stuck += dt;
      else if (v.v > 3) v.stuck = 0;
      v.s += v.v * dt;
      while (v.s > v.edge.len) {
        const next = v.plan.shift();
        const rest = v.s - v.edge.len;
        leave(v);
        if (!next) {
          place(v); // reached a dead end or the edge of the map
          break;
        }
        v.edge = next;
        v.s = rest;
        const at = next.queue.findIndex((o) => o.s < rest);
        if (at < 0) next.queue.push(v);
        else next.queue.splice(at, 0, v);
      }
      if (v.stuck > 20) {
        leave(v);
        place(v);
      }
      const turn = Math.atan2(v.edge.uy, v.edge.ux) - v.angle;
      v.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * (1.5 + v.v * 0.35));
      v.lane += ((v.edge.major ? 3.1 : 1.8) - v.lane) * Math.min(1, dt * 3);
      locate(v);
    }
  }

  function locate(v) {
    // Keep left: offset to the left of the direction of travel.
    const p = nodes[v.edge.a];
    const off = v.lane + v.wobble;
    v.x = p.x + v.edge.ux * v.s + Math.sin(v.angle) * off;
    v.y = p.y + v.edge.uy * v.s - Math.cos(v.angle) * off;
  }
  vehicles.forEach(locate);

  /* ---------- Drawing ---------- */
  const COLORS = { r: '#ff3b30', y: '#ffc02e', g: '#2fd566' };
  function drawLight(light, dir, dark, size, countdown) {
    const { color, left } = lightState(light, dir);
    // Each direction gets its own post, on opposite corners of the junction.
    const k = dir ? 1 : -1;
    const px = light.x + k * (light.ux + light.uy) * 9.5;
    const py = light.y + k * (light.uy - light.ux) * 9.5;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(size, size);
    ctx.fillStyle = 'rgba(16,28,30,.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.6, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c5a5e';
    ctx.fillRect(-0.5, -10, 1, 10);
    ctx.fillStyle = '#1e272a';
    ctx.strokeStyle = '#f6c945';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.roundRect(-2.6, -21, 5.2, 13, 1.5);
    ctx.fill();
    ctx.stroke();
    ['r', 'y', 'g'].forEach((c, i) => {
      const y = -18.6 + i * 4.1;
      const lit = c === color;
      if (lit) {
        const glow = ctx.createRadialGradient(0, y, 0.5, 0, y, dark ? 6.5 : 4);
        glow.addColorStop(0, `${COLORS[c]}66`);
        glow.addColorStop(1, `${COLORS[c]}00`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, y, dark ? 6.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lit ? COLORS[c] : '#48565a';
      ctx.beginPath();
      ctx.arc(0, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
    if (!countdown) {
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#11181a';
    ctx.beginPath();
    ctx.roundRect(-3.6, -28, 7.2, 5.8, 1);
    ctx.fill();
    ctx.fillStyle = COLORS[color];
    ctx.font = '700 4.6px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(left)), 0, -24.9);
    ctx.restore();
  }

  const beam = document.createElement('canvas');
  beam.width = 80;
  beam.height = 48;
  {
    const g = beam.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 80, 0);
    grad.addColorStop(0, 'rgba(255,240,170,.75)');
    grad.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 19);
    g.lineTo(80, 0);
    g.lineTo(80, 48);
    g.lineTo(0, 29);
    g.fill();
  }

  let awake = 0; // 1 = fully visible after a tap
  let awakeLeft = 0;
  let focus = 0; // 0 = normal, 1 = someone is looking at a place
  let dpr = 1;
  let [cw, ch] = [0, 0];
  function draw() {
    const { tx, ty, scale, width, height } = getView();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (cw !== width || ch !== height || dpr !== ratio) {
      [cw, ch, dpr] = [width, height, ratio];
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    // The canvas sits inside the moving map, so cancel the map's transform to keep it
    // sized to the screen and sharp at any zoom.
    canvas.style.transform = `translate(${-tx / scale}px, ${-ty / scale}px) scale(${1 / scale})`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = scale * dpr;
    const [x0, y0, x1, y1] = [-tx / scale - 16, -ty / scale - 16, (width - tx) / scale + 16, (height - ty) / scale + 16];
    const dark = isDark();
    const fade = ([normal, focused]) => {
      const base = normal + (focused - normal) * focus;
      return base + (1 - base) * awake;
    };
    ctx.globalAlpha = fade(VEHICLE_ALPHA);
    for (const v of vehicles) {
      if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1 || !onMap(v)) continue;
      const c = Math.cos(v.angle) * k;
      const s = Math.sin(v.angle) * k;
      ctx.setTransform(c, s, -s, c, (v.x * scale + tx) * dpr, (v.y * scale + ty) * dpr);
      if (dark) ctx.drawImage(beam, v.kind.len / 2 - 0.6, -4.2, 14, 8.4);
      const w = v.img.width / SPRITE_PX;
      const h = v.img.height / SPRITE_PX;
      ctx.drawImage(v.img, -w / 2, -h / 2, w, h);
    }
    ctx.setTransform(k, 0, 0, k, tx * dpr, ty * dpr);
    const size = Math.max(0.34, Math.min(0.72, 0.8 / Math.sqrt(scale)));
    ctx.globalAlpha = fade(LIGHT_ALPHA);
    if (scale > 0.75) {
      for (const light of lights.values()) {
        if (light.x < x0 || light.x > x1 || light.y < y0 || light.y > y1 + 20) continue;
        drawLight(light, 0, dark, size, scale >= COUNTDOWN_ZOOM);
        drawLight(light, 1, dark, size, scale >= COUNTDOWN_ZOOM);
      }
    }
  }

  // Let queues form before anyone sees the map.
  for (let i = 0; i < 240; i += 1) step(0.05);

  return {
    frame(dt) {
      awakeLeft = Math.max(0, awakeLeft - dt);
      const wakeTarget = awakeLeft > 0 ? 1 : 0;
      awake = still ? wakeTarget : awake + (wakeTarget - awake) * Math.min(1, dt * (wakeTarget ? 12 : 2.5));
      const target = isFocused() ? 1 : 0;
      focus = still ? target : focus + (target - focus) * Math.min(1, dt * 5);
      if (!still) step(Math.min(dt, 0.05));
      draw();
    },
    draw,
    /** Nearest vehicle to a board position, for tap-to-honk. */
    hit(x, y, radius) {
      let best = null;
      let bestD = radius;
      for (const v of vehicles) {
        const d = Math.hypot(v.x - x, v.y - y);
        if (d < bestD && onMap(v)) {
          bestD = d;
          best = v;
        }
      }
      return best;
    },
    /** Show traffic clearly; each tap restarts the timer. */
    wake() {
      awakeLeft = WAKE_SECONDS;
    },
    awake: () => awake,
    focus: () => focus,
    stats: () => ({
      vehicles: vehicles.length,
      signals: lights.size,
      mappedSignals: mapped,
      waiting: vehicles.filter((v) => v.atLight && v.v < 1).length,
      stuck: vehicles.filter((v) => v.stuck > 9).length,
      moving: vehicles.filter((v) => v.v > 3).length,
    }),
    lights: () => [...lights.values()].map((l) => ({ x: l.x, y: l.y, states: [lightState(l, 0).color, lightState(l, 1).color] })),
  };
}
