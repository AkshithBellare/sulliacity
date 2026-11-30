/**
 * Adike Jeep: a 30-second delivery game played on the town map itself.
 *
 * Drive a hill jeep on Sullia's real mapped roads, load sacks of areca nut (adike) and take
 * them to the place that's ordering. Its miniature jumps and plays its own sound.
 *
 *   Sack        +10       up to 5 on board
 *   Delivery    +25 each  adds 2 seconds
 *   Pothole     hop over it for +15; hitting one costs 2 seconds, slows you down and ends your streak
 * Bonus time adds up to 5 seconds at most. Doing things quickly multiplies points, up to x5.
 *
 * Desktop: the jeep heads for the cursor with no button held; click or press Space to hop.
 *          Arrow keys and WASD also steer.
 * Touch: drag anywhere to steer. Hop with the button or a second finger.
 * Leave at any time with the Exit button or Esc.
 *
 * The jeep moves along the road graph and steering picks the turn, so it can't leave the road.
 * The arrow follows the shortest route on that same graph.
 */
import siteConfig from '../site.config.json';
import { trackEvent } from './analytics.js';
import { getLang, LOCAL_LANG } from './i18n.js';
import { buzz, play } from './map-audio.js';

const TEXT = {
  en: {
    name: 'Adike Jeep', play: 'Play Adike Jeep', tag: '30-second delivery game', best: 'Best', go: 'Go!', last: 'Last 10 seconds!', hop: 'Hop', exit: 'Exit', ouch: 'Pothole! −2 s', nice: 'Nice hop!', full: 'Jeep full!',
    order: (p) => `${p} wants areca nut`, goal: 'Load sacks of areca nut on the road, then follow the arrow to the place that ordered them.',
    rules: [['sack', 'Areca nut sack', '+10'], ['drop', 'Each sack delivered', '+25'], ['pit', 'Hop over a pothole', '+15'], ['hit', 'Hit a pothole', '−2 s']],
    mouse: 'Move the mouse to steer. Click or press Space to hop. Arrow keys and WASD also work.', touch: 'Drag to steer. Tap Hop, or tap with a second finger, to jump.',
    start: 'Start', again: 'Play again', close: 'Back to map', over: "Time's up!", record: 'New best score!', sacks: 'Sacks', drops: 'Deliveries', streak: 'Best streak', score: 'Score',
  },
  local: {
    name: 'ಅಡಿಕೆ ಜೀಪ್', play: 'ಅಡಿಕೆ ಜೀಪ್ ಆಡಿ', tag: '30 ಸೆಕೆಂಡ್‌ಗಳ ಆಟ', best: 'ಗರಿಷ್ಠ', go: 'ಹೊರಡಿ!', last: 'ಕೊನೆಯ 10 ಸೆಕೆಂಡ್!', hop: 'ಜಿಗಿ', exit: 'ನಿರ್ಗಮಿಸಿ', ouch: 'ಗುಂಡಿ! −2 ಸೆ', nice: 'ಒಳ್ಳೆ ಜಿಗಿತ!', full: 'ಜೀಪ್ ತುಂಬಿದೆ!',
    order: (p) => `${p}: ಅಡಿಕೆ ಬೇಕು`, goal: 'ರಸ್ತೆಯಲ್ಲಿರುವ ಅಡಿಕೆ ಮೂಟೆಗಳನ್ನು ತುಂಬಿಕೊಳ್ಳಿ. ನಂತರ ಬಾಣದ ದಾರಿಯಲ್ಲಿ, ಅಡಿಕೆ ಕೇಳಿದ ಸ್ಥಳಕ್ಕೆ ತಲುಪಿಸಿ.',
    rules: [['sack', 'ಅಡಿಕೆ ಮೂಟೆ', '+10'], ['drop', 'ತಲುಪಿಸಿದ ಪ್ರತಿ ಮೂಟೆ', '+25'], ['pit', 'ಗುಂಡಿಯ ಮೇಲೆ ಜಿಗಿದರೆ', '+15'], ['hit', 'ಗುಂಡಿಗೆ ಬಿದ್ದರೆ', '−2 ಸೆ']],
    mouse: 'ತಿರುಗಿಸಲು ಮೌಸ್ ಸರಿಸಿ. ಜಿಗಿಯಲು ಕ್ಲಿಕ್ ಮಾಡಿ ಅಥವಾ ಸ್ಪೇಸ್ ಒತ್ತಿ. ಬಾಣದ ಕೀಗಳು ಮತ್ತು WASD ಕೂಡ ಬಳಸಬಹುದು.', touch: 'ತಿರುಗಿಸಲು ಎಳೆಯಿರಿ. ‘ಜಿಗಿ’ ಒತ್ತಿ ಅಥವಾ ಎರಡನೇ ಬೆರಳಿನಿಂದ ತಟ್ಟಿ ಜಿಗಿಯಿರಿ.',
    start: 'ಆರಂಭಿಸಿ', again: 'ಮತ್ತೆ ಆಡಿ', close: 'ನಕ್ಷೆಗೆ ಹಿಂತಿರುಗಿ', over: 'ಸಮಯ ಮುಗಿಯಿತು!', record: 'ಹೊಸ ಗರಿಷ್ಠ ಅಂಕ!', sacks: 'ಮೂಟೆಗಳು', drops: 'ತಲುಪಿಸಿದ್ದು', streak: 'ಉತ್ತಮ ಸರಣಿ', score: 'ಅಂಕ',
  },
};
const t = (key) => (getLang() === LOCAL_LANG ? TEXT.local : TEXT.en)[key];

const ROUND = 30;
const MAX_BONUS = 5;
const HOLD = 5;
const SPEED = 92; // board units a second
const HOP = 0.62;
const HOP_WAIT = 0.35;
const STREAK_SECONDS = 3.2;
const LOOK = 24; // how far down each road to look when choosing a turn, in board units
const BEST_KEY = `${siteConfig.storagePrefix}:jeep-best`;
const KEYS = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

const SACK = '<path d="M-9,11Q-13,-3 -6,-9H6Q13,-3 9,11Z" fill="#c99f63" stroke="#7f5a2e" stroke-width="1.500"/><g fill="#e8731c"><circle cx="-4" cy="-10" r="3"/><circle cx="3" cy="-11" r="3"/><circle cy="-7" r="3"/></g>';
const ICONS = {
  sack: `<svg viewBox="-20 -16 40 30">${SACK}</svg>`,
  drop: `<svg viewBox="-20 -16 40 30"><g transform="translate(-8 2) scale(.72)">${SACK}</g><path d="M3,-2H15M10,-8l6,6l-6,6" fill="none" stroke="#1f6b5c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pit: '<svg viewBox="-20 -16 40 30"><ellipse cy="8" rx="13" ry="5" fill="#4b3a2d"/><path d="M-15,4Q0,-24 15,4" fill="none" stroke="#1f6b5c" stroke-width="2.600" stroke-dasharray="3 3"/><path d="M11,-2l4,7l3,-7z" fill="#1f6b5c"/></svg>',
  hit: '<svg viewBox="-20 -16 40 30"><ellipse cy="4" rx="16" ry="8" fill="#8b7765"/><ellipse cy="5" rx="12" ry="5" fill="#3d2f25"/><path d="M-5,-12l5,7l5,-7" fill="none" stroke="#c9302e" stroke-width="3"/></svg>',
};
const JEEP_ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 27V17h22l11 4v6z" fill="#476b45"/><path d="M5 17V8h19l5 9z" fill="#e2cf9f"/><path d="M9 16v-5h6v5zM18 16v-5h4l3 5z" fill="#a9d7e2"/><circle cx="11" cy="28" r="5" fill="#232a24"/><circle cx="29" cy="28" r="5" fill="#232a24"/><circle cx="11" cy="28" r="2" fill="#d5d8cf"/><circle cx="29" cy="28" r="2" fill="#d5d8cf"/><circle cx="34" cy="23" r="1.600" fill="#ffe28a"/><g fill="#e8731c"><circle cx="9" cy="6" r="2.200"/><circle cx="14" cy="5" r="2.200"/></g></svg>';

export function initEasterEgg({ layerEl, viewport, toggleBtn, graph, places, center, getView, setCamera, labelOf, celebrate, setBuyer, isDark, onStart, onStop }) {
  const { nodes } = graph;
  // Each road once in each direction. Very short duplicates are dropped.
  const roads = nodes.map((n, i) => {
    if (!graph.inMainGroup(i)) return [];
    return [...new Set(graph.adj[i].map((e) => e.to))].map((to) => ({ a: i, b: to, len: Math.hypot(nodes[to].x - n.x, nodes[to].y - n.y) })).filter((e) => e.len > 0.2);
  });
  const roadBetween = (a, b) => roads[a].find((e) => e.b === b);
  const posOn = (e, s) => ({ x: nodes[e.a].x + ((nodes[e.b].x - nodes[e.a].x) * s) / e.len, y: nodes[e.a].y + ((nodes[e.b].y - nodes[e.a].y) * s) / e.len });

  let phase = 'off'; // off, intro, count, play, over
  let canvas = null;
  let ctx = null;
  let ui = null;
  let game = null; // everything that changes during a round
  let countdown = 0;
  let lastTick = 0;
  let lastHud = '';
  let lastResult = false;
  let pointerMode = 'mouse';
  let steer = null; // { id, ox, oy, x, y, touch }
  let best = 0;
  const keys = new Set();
  try {
    best = Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    // Storage can be blocked; the best score just won't be saved.
  }

  /** Road distance from every junction to one junction. */
  function distancesTo(target) {
    const dist = new Float64Array(nodes.length).fill(Infinity);
    const heap = [[0, target]];
    dist[target] = 0;
    while (heap.length) {
      const [d, u] = heap[0];
      const last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c += 1;
          if (heap[c][0] >= last[0]) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      if (d > dist[u]) continue;
      for (const e of roads[u]) {
        const nd = d + e.len;
        if (nd >= dist[e.b]) continue;
        dist[e.b] = nd;
        let i = heap.length;
        heap.push(null);
        while (i > 0 && heap[(i - 1) >> 1][0] > nd) {
          heap[i] = heap[(i - 1) >> 1];
          i = (i - 1) >> 1;
        }
        heap[i] = [nd, e.b];
      }
    }
    return dist;
  }

  function nearestNode(p) {
    let found = -1;
    let d = Infinity;
    for (let i = 0; i < nodes.length; i += 1) {
      const q = roads[i].length ? Math.hypot(nodes[i].x - p.x, nodes[i].y - p.y) : Infinity;
      if (q < d) [found, d] = [i, q];
    }
    return { node: found, gap: d };
  }
  // Only places beside a connected road, close enough to the centre for a 30-second round.
  const buyers = places.map((p) => ({ p, ...nearestNode(p) })).filter((b) => b.gap <= 45 && Math.hypot(b.p.x - center.x, b.p.y - center.y) < 480);
  const startNode = nearestNode(places.find((p) => p.id === 'ksrtc-stand') || center).node;
  const distCache = new Map();
  const distancesOf = (node) => {
    if (!distCache.has(node)) {
      if (distCache.size > 40) distCache.delete(distCache.keys().next().value);
      distCache.set(node, distancesTo(node));
    }
    return distCache.get(node);
  };

  /* ---------- Round ---------- */
  /** A random junction within a range of road distances from the jeep, away from other things. */
  function spot(min, max, clear) {
    const from = distancesOf(game.edge.b);
    const pool = [];
    for (let i = 0; i < nodes.length; i += 1) if (roads[i].length && from[i] >= min && from[i] <= max) pool.push(i);
    for (let n = 0; n < 40 && pool.length; n += 1) {
      const i = pool[Math.floor(Math.random() * pool.length)];
      const q = nodes[i];
      if ([...game.sacks, ...game.pits].every((o) => Math.hypot(o.x - q.x, o.y - q.y) > clear) && Math.hypot(q.x - game.order.x, q.y - game.order.y) > 22) return { node: i, x: q.x, y: q.y };
    }
    return null;
  }
  function restock() {
    while (game.sacks.length < 7) {
      const s = spot(game.sacks.length < 3 ? 28 : 60, game.sacks.length < 3 ? 110 : 260, 18);
      if (!s) break;
      game.sacks.push({ ...s, born: game.clock });
    }
    while (game.pits.length < (game.time < 10 ? 7 : 5)) {
      const s = spot(70, 280, 26);
      if (!s) break;
      game.pits.push({ ...s, done: false });
    }
    // Drop anything left far behind, so new things appear near the jeep.
    const from = distancesOf(game.edge.b);
    game.sacks = game.sacks.filter((s) => from[s.node] < 420);
    game.pits = game.pits.filter((s) => from[s.node] < 420 && !s.gone);
  }
  function nextOrder() {
    const from = distancesOf(game.edge.b);
    const options = buyers.filter((b) => b.p.id !== game.order?.place.id && from[b.node] > 110 && from[b.node] < 330);
    const list = options.length ? options : [...buyers].filter((b) => b.p.id !== game.order?.place.id).sort((a, b) => from[a.node] - from[b.node]).slice(0, 4);
    const b = list[Math.floor(Math.random() * list.length)];
    game.order = { place: b.p, node: b.node, x: nodes[b.node].x, y: nodes[b.node].y };
    setBuyer(b.p.id);
  }
  function reset() {
    const edge = [...roads[startNode]].sort((a, b) => b.len - a.len)[0];
    game = {
      edge, s: 0, v: 0, angle: Math.atan2(nodes[edge.b].y - nodes[edge.a].y, nodes[edge.b].x - nodes[edge.a].x), x: 0, y: 0, hop: 0, hopWait: 0, slow: 0, flipWait: 0,
      sacks: [], pits: [], pops: [], dust: [], order: null, load: 0, time: ROUND, bonus: 0, score: 0, picked: 0, drops: 0, streak: 0, bestStreak: 0, streakLeft: 0, clock: 0, arrow: null, next: null, shake: 0, warned: false,
    };
    Object.assign(game, posOn(edge, 0));
    nextOrder();
    restock();
    lastHud = '';
  }
  function pop(text, kind = 'good') {
    game.pops.push({ x: game.x, y: game.y - 12, text, kind, t: 0 });
  }
  function score(points) {
    game.streak += 1;
    game.streakLeft = STREAK_SECONDS;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    const won = points * clamp(1 + Math.floor((game.streak - 1) / 3), 1, 5);
    game.score += won;
    return won;
  }
  const addTime = (s) => {
    const extra = Math.min(s, MAX_BONUS - game.bonus);
    game.bonus += extra;
    game.time += extra;
    return extra;
  };

  function hop() {
    if (phase !== 'play' || game.hop > 0 || game.hopWait > 0) return;
    game.hop = HOP;
    play('boost');
    buzz(10);
  }

  /* ---------- Driving ---------- */
  function steering() {
    let [x, y] = [0, 0];
    for (const k of keys) {
      x += KEYS[k][0];
      y += KEYS[k][1];
    }
    if (x || y) {
      const l = Math.hypot(x, y);
      return { x: x / l, y: y / l };
    }
    if (!steer) return null;
    const { tx, ty, scale } = getView();
    const [dx, dy] = steer.touch ? [steer.x - steer.ox, steer.y - steer.oy] : [steer.x - (game.x * scale + tx), steer.y - (game.y * scale + ty)];
    const l = Math.hypot(dx, dy);
    return l < (steer.touch ? 10 : 16) ? null : { x: dx / l, y: dy / l };
  }
  /** How well the best route down this road matches the steering direction (1 is a perfect match). */
  function match(e, s, origin, want, left = LOOK, depth = 0) {
    const room = e.len - s;
    if (room >= left || depth > 7) {
      const q = posOn(e, Math.min(e.len, s + left));
      const l = Math.hypot(q.x - origin.x, q.y - origin.y) || 1;
      return ((q.x - origin.x) * want.x + (q.y - origin.y) * want.y) / l;
    }
    const on = roads[e.b].filter((o) => o.b !== e.a);
    if (!on.length) {
      const q = nodes[e.b];
      const l = Math.hypot(q.x - origin.x, q.y - origin.y);
      return l < 1 ? -1 : ((q.x - origin.x) * want.x + (q.y - origin.y) * want.y) / l - 0.1;
    }
    return Math.max(...on.map((o) => match(o, 0, origin, want, left - room, depth + 1)));
  }
  function turnAt(e, want) {
    const options = roads[e.b].filter((o) => o.b !== e.a);
    if (!options.length) return roadBetween(e.b, e.a); // a dead end: turn around
    if (options.length === 1) return options[0];
    const n = nodes[e.b];
    const straight = { x: Math.cos(game.angle), y: Math.sin(game.angle) };
    return options.map((o) => [match(o, 0, n, want || straight), o]).sort((a, b) => b[0] - a[0])[0][1];
  }

  function drive(dt) {
    const want = steering();
    const g = game;
    g.flipWait -= dt;
    if (want && g.flipWait <= 0) {
      const back = roadBetween(g.edge.b, g.edge.a);
      if (back && match(back, back.len - g.s, g, want) > match(g.edge, g.s, g, want) + 0.75) {
        g.s = back.len - g.s;
        g.edge = back;
        g.v *= 0.3;
        g.flipWait = 0.35;
      }
    }
    g.slow = Math.max(0, g.slow - dt);
    const top = want ? SPEED * (g.slow ? 0.45 : 1) * (g.hop > 0 ? 1.18 : 1) : 0;
    g.v += clamp(top - g.v, -190 * dt, 230 * dt);
    g.s += g.v * dt;
    for (let n = 0; g.s > g.edge.len && n < 40; n += 1) {
      const rest = g.s - g.edge.len;
      g.edge = turnAt(g.edge, want);
      g.s = rest;
    }
    Object.assign(g, posOn(g.edge, clamp(g.s, 0, g.edge.len)));
    const [p, q] = [nodes[g.edge.a], nodes[g.edge.b]];
    const turn = Math.atan2(q.y - p.y, q.x - p.x) - g.angle;
    g.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 11);
    if (g.v > 40 && g.hop <= 0 && Math.random() < dt * 22) g.dust.push({ x: g.x - Math.cos(g.angle) * 7 + (Math.random() - 0.5) * 4, y: g.y - Math.sin(g.angle) * 7, t: 0 });
  }

  /** Where the jeep should go next: a nearby sack, or the place that ordered once there's something to deliver. */
  function chooseTarget() {
    const g = game;
    const from = distancesOf(g.edge.b);
    const near = [...g.sacks].sort((a, b) => from[a.node] - from[b.node])[0];
    const toOrder = from[g.order.node];
    if (!g.load) return near || g.order;
    if (g.load >= 3 || !near || g.time < 9) return g.order;
    return from[near.node] < toOrder * 0.5 ? near : g.order;
  }
  function guide() {
    const g = game;
    const target = chooseTarget();
    const dist = distancesOf(target.node);
    // Work out whether going on or turning back is shorter, then look a little way along that route.
    const ahead = g.edge.len - g.s + dist[g.edge.b];
    const behind = g.s + dist[g.edge.a];
    let node = ahead <= behind ? g.edge.b : g.edge.a;
    let left = LOOK;
    let at = { x: g.x, y: g.y };
    for (let n = 0; n < 60; n += 1) {
      const q = nodes[node];
      const l = Math.hypot(q.x - at.x, q.y - at.y);
      if (l >= left) {
        at = { x: at.x + ((q.x - at.x) * left) / l, y: at.y + ((q.y - at.y) * left) / l };
        break;
      }
      left -= l;
      at = q;
      if (node === target.node) break;
      node = [...roads[node]].sort((a, b) => a.len + dist[a.b] - (b.len + dist[b.b]))[0].b;
    }
    g.next = { x: at.x, y: at.y };
    g.target = target;
    const l = Math.hypot(at.x - g.x, at.y - g.y);
    if (l > 1) g.arrow = Math.atan2(at.y - g.y, at.x - g.x);
  }

  function collide() {
    const g = game;
    const airborne = g.hop > 0.08 && g.hop < HOP - 0.04;
    g.sacks = g.sacks.filter((s) => {
      if (Math.hypot(s.x - g.x, s.y - g.y) > 11) return true;
      if (g.load >= HOLD) {
        if (g.clock - (g.fullAt ?? -9) > 1.5) {
          g.fullAt = g.clock;
          pop(t('full'), 'info');
        }
        return true;
      }
      g.load += 1;
      g.picked += 1;
      pop(`+${score(10)}`);
      play('load', g.streak);
      buzz(12);
      return false;
    });
    for (const pit of g.pits) {
      const d = Math.hypot(pit.x - g.x, pit.y - g.y);
      if (!pit.done && d < 7) {
        pit.done = true;
        if (airborne) {
          pop(`${t('nice')} +${score(15)}`);
          play('tick');
        } else {
          g.time = Math.max(0, g.time - 2);
          g.slow = 0.9;
          g.streak = 0;
          g.shake = 0.35;
          pop(t('ouch'), 'bad');
          play('bump');
          buzz([40, 30, 40]);
        }
      } else if (pit.done && d > 30) pit.gone = true;
    }
    if (g.load && Math.hypot(g.order.x - g.x, g.order.y - g.y) < 14) {
      const extra = addTime(2);
      pop(`+${score(25 * g.load)}${extra ? ` · +${extra} s` : ''}`);
      g.drops += 1;
      g.load = 0;
      play('deliver');
      celebrate(g.order.place.id);
      buzz([20, 30, 50]);
      nextOrder();
    }
  }

  const zoom = () => (viewport.clientWidth < 720 ? 2.5 : 3);
  function follow(dt, snap = false) {
    const { tx, ty, scale, width, height } = getView();
    const s = snap ? zoom() : scale + (zoom() - scale) * Math.min(1, dt * 5);
    const now = { x: (width / 2 - tx) / scale, y: (height / 2 - ty) / scale };
    const lead = { x: game.x + Math.cos(game.angle) * game.v * 0.22, y: game.y + Math.sin(game.angle) * game.v * 0.22 };
    const k = snap ? 1 : Math.min(1, dt * 5.5);
    setCamera(now.x + (lead.x - now.x) * k, now.y + (lead.y - now.y) * k, s);
  }

  function frame(dtRaw, now) {
    if (phase === 'off') return;
    const dt = Math.min(0.05, dtRaw);
    const g = game;
    g.clock += dt;
    if (phase === 'count') {
      countdown -= dt;
      const n = Math.ceil(countdown);
      if (n !== lastTick && n > 0) play('tick');
      lastTick = n;
      ui.big.textContent = n > 0 ? String(n) : t('go');
      if (countdown <= 0) {
        phase = 'play';
        play('go');
        setTimeout(() => {
          if (phase === 'play') ui.big.textContent = '';
        }, 700);
      }
    } else if (phase === 'play') {
      g.time -= dt;
      g.hopWait = Math.max(0, g.hopWait - dt);
      if (g.hop > 0) {
        g.hop -= dt;
        if (g.hop <= 0) {
          g.hop = 0;
          g.hopWait = HOP_WAIT;
        }
      }
      g.streakLeft -= dt;
      if (g.streakLeft <= 0) g.streak = 0;
      drive(dt);
      collide();
      restock();
      if (g.time <= 10 && !g.warned) {
        g.warned = true;
        ui.big.textContent = t('last');
        setTimeout(() => {
          if (phase === 'play') ui.big.textContent = '';
        }, 1100);
      }
      if (g.time <= 0) {
        finish();
        return;
      }
    }
    guide();
    g.shake = Math.max(0, g.shake - dt);
    for (const list of [g.pops, g.dust]) for (const o of list) o.t += dt;
    g.pops = g.pops.filter((o) => o.t < 1.2);
    g.dust = g.dust.filter((o) => o.t < 0.6);
    follow(dt);
    draw(now);
    updateHud();
  }

  /* ---------- Drawing ---------- */
  function ellipse(x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  /** A solid box in the jeep's own space: x forward, y to the side, z up. Only faces towards the viewer are drawn. */
  function solid([x0, y0, x1, y1, z0, z1], top, side, edge) {
    const [c, s] = [Math.cos(game.angle), Math.sin(game.angle)];
    const at = (x, y, z) => [x * c - y * s, (x * s + y * c) * 0.82 - z * 0.8];
    const base = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const face = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.15;
      ctx.stroke();
    };
    for (let i = 0; i < 4; i += 1) {
      const [p, q] = [base[i], base[(i + 1) % 4]];
      const [nx, ny] = [q[1] - p[1], p[0] - q[0]];
      if (nx * s + ny * c <= 0) continue; // faces away
      face([at(...p, z0), at(...q, z0), at(...q, z1), at(...p, z1)], nx * c - ny * s > 0 ? side : edge);
    }
    face(base.map((p) => at(...p, z1)), top);
  }
  function drawJeep(now) {
    const g = game;
    const air = g.hop > 0 ? Math.sin(((HOP - g.hop) / HOP) * Math.PI) * 13 : g.v > 20 ? Math.abs(Math.sin(now / 70)) * 0.45 : 0;
    ctx.save();
    ctx.translate(g.x, g.y);
    const [c, s] = [Math.cos(g.angle), Math.sin(g.angle)];
    if (isDark()) {
      const beam = ctx.createRadialGradient(c * 6, s * 5, 1, c * 24, s * 20, 24);
      beam.addColorStop(0, 'rgba(255,238,170,.6)');
      beam.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.beginPath();
      ctx.moveTo(c * 6, s * 5);
      ctx.arc(0, 0, 42, g.angle - 0.36, g.angle + 0.36);
      ctx.closePath();
      ctx.fillStyle = beam;
      ctx.fill();
    }
    ctx.save();
    ctx.rotate(g.angle);
    ellipse(0, 0, 10 - air * 0.12, 6 - air * 0.1, `rgba(25,18,10,${0.34 - air * 0.012})`);
    ctx.restore();
    ctx.translate(0, -air);
    // Wheels first. Then body, load and canvas roof, from the bottom up.
    const wheels = [[-5.4, -4.4], [-5.4, 3.1], [3.6, -4.4], [3.6, 3.1]].sort((a, b) => a[0] * s + a[1] * c - (b[0] * s + b[1] * c));
    for (const [x, y] of wheels) solid([x, y, x + 2.9, y + 1.4, 0, 3], '#3b423c', '#1e241f', '#2a312b');
    solid([-8, -3.7, 8, 3.7, 1.8, 4.6], '#57804f', '#3d5d39', '#476b45');
    solid([2.6, -3.3, 8, 3.3, 4.6, 6.1], '#6b9761', '#476b45', '#547b4e'); // bonnet
    for (const y of [-2.7, 1.5]) solid([7.9, y, 8.3, y + 1.2, 3.2, 4.4], '#fff3bd', '#ffe28a', '#ffe9a6');
    solid([8, -1.2, 8.15, 1.2, 2.5, 4.3], '#dfe3d8', '#222a24', '#353f37'); // grille
    solid([-8.9, -1.5, -8, 1.5, 3, 6], '#39413b', '#1e241f', '#2a312b'); // spare wheel
    solid([-7.6, -3.5, 1.6, 3.5, 4.6, 6.2], '#57804f', '#3d5d39', '#476b45');
    solid([-0.2, -3.2, 2.1, 3.2, 6.2, 8.8], '#d9f0f5', '#86bfce', '#a9d7e2'); // windscreen
    solid([-7.3, -3.2, -0.2, 3.2, 6.2, 8.8], '#c9b27e', '#a68f5f', '#b9a06d'); // canvas sides
    solid([-7.9, -3.7, 2.1, 3.7, 8.8, 9.8], '#e8d6a8', '#c2ab77', '#d3bd8a'); // canvas roof
    for (const x of [-6.4, -4, -1.6, 0.8]) solid([x, -3.7, x + 0.4, 3.7, 9.8, 9.95], '#b69b64', '#b69b64', '#b69b64');
    // Sacks tied on the roof, one for each on board.
    for (let i = 0; i < g.load; i += 1) {
      const x = -6.6 + (i % 3) * 2.9;
      const z = 9.95 + Math.floor(i / 3) * 2.3;
      solid([x, -1.7, x + 2.5, 1.7, z, z + 2.2], '#dcb479', '#a67c45', '#c1955b');
      solid([x + 0.8, -0.5, x + 1.8, 0.5, z + 2.2, z + 2.8], '#f19a42', '#c6550e', '#e8731c');
    }
    ctx.restore();
  }
  function drawSack(o) {
    const bob = Math.sin(game.clock * 4 + o.x) * 1.2;
    const grow = Math.min(1, (game.clock - o.born) * 4 + 0.15);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(grow, grow);
    ellipse(0, 1, 8 - bob * 0.4, 3.4, 'rgba(30,20,10,.28)');
    ellipse(0, -5, 12, 12, 'rgba(255,196,94,.24)');
    ctx.translate(0, -5 - bob);
    ctx.beginPath();
    ctx.moveTo(-5.6, 5);
    ctx.quadraticCurveTo(-8, -3, -3.8, -5.6);
    ctx.lineTo(3.8, -5.6);
    ctx.quadraticCurveTo(8, -3, 5.6, 5);
    ctx.quadraticCurveTo(0, 7.4, -5.6, 5);
    ctx.fillStyle = '#cfa56a';
    ctx.fill();
    ctx.strokeStyle = '#7f5a2e';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, 4.600);
    ctx.quadraticCurveTo(-4.6, -1, -2, -4.600);
    ctx.moveTo(2, 5);
    ctx.quadraticCurveTo(3.4, 0, 1.6, -4.600);
    ctx.strokeStyle = 'rgba(120,82,40,.45)';
    ctx.stroke();
    [[-2.6, -6], [2.2, -6.4], [0, -8], [-0.4, -5.4]].forEach(([x, y], i) => {
      ellipse(x, y, 1.9, 1.9, i % 2 ? '#c6550e' : '#e8731c');
      ellipse(x - 0.6, y - 0.6, 0.5, 0.5, '#ffd3a1');
    });
    ctx.restore();
  }
  function drawPit(o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.globalAlpha = o.done ? 0.4 : 1;
    ellipse(0, 0, 8.6, 5.6, '#a08d79');
    ellipse(0.3, 0.5, 7, 4.2, '#5b4838');
    ellipse(0.6, 1.1, 5.4, 2.8, '#2f241b');
    ellipse(-1, 1.5, 2.6, 0.9, 'rgba(160,205,210,.6)');
    [[-9, -2], [8.6, 3], [5, -5.6], [-6, 5]].forEach(([x, y]) => ellipse(x, y, 1.3, 0.9, '#8b7765'));
    // A warning board, so potholes are easy to see in time.
    ctx.fillStyle = '#6b4a30';
    ctx.fillRect(9, -15, 1, 13);
    ctx.beginPath();
    ctx.moveTo(9.5, -24);
    ctx.lineTo(15, -14.5);
    ctx.lineTo(4, -14.5);
    ctx.closePath();
    ctx.fillStyle = '#ffd34d';
    ctx.fill();
    ctx.strokeStyle = '#c9302e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(9, -20.6, 1, 3.4);
    ctx.fillRect(9, -16.6, 1, 1);
    ctx.restore();
  }
  function drawDrop() {
    const { x, y } = game.order;
    const pulse = (game.clock * 0.9) % 1;
    ctx.save();
    ctx.translate(x, y);
    const ready = game.load > 0;
    for (const k of [pulse, (pulse + 0.5) % 1]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 10 + k * 16, 6.5 + k * 10, 0, 0, Math.PI * 2);
      ctx.strokeStyle = ready ? `rgba(31,107,92,${1 - k})` : `rgba(168,72,15,${(1 - k) * 0.55})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ellipse(0, 0, 10, 6.5, ready ? 'rgba(46,160,130,.5)' : 'rgba(242,154,92,.35)');
    ctx.restore();
  }
  function drawArrow() {
    const g = game;
    if (g.arrow === null) return;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.arrow);
    ctx.translate(24 + Math.sin(g.clock * 7) * 1.8, 0);
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-4, -7);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-4, 7);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = g.target === g.order ? '#1f6b5c' : '#e8731c';
    ctx.fill();
    ctx.restore();
  }
  function draw(now) {
    const { tx, ty, scale, width, height } = getView();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    // The canvas sits inside the moving map, so cancel the map's transform to keep it sharp.
    canvas.style.transform = `translate(${-tx / scale}px, ${-ty / scale}px) scale(${1 / scale})`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const jolt = game.shake ? Math.sin(now / 18) * game.shake * 7 : 0;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, (tx + jolt) * dpr, ty * dpr);
    drawDrop();
    game.pits.forEach(drawPit);
    for (const d of game.dust) ellipse(d.x, d.y - d.t * 6, 1.5 + d.t * 6, 1 + d.t * 4, `rgba(190,150,105,${0.5 - d.t * 0.8})`);
    const things = [...game.sacks.map((o) => [o.y, () => drawSack(o)]), [game.y, () => drawJeep(now)]].sort((a, b) => a[0] - b[0]);
    for (const [, paint] of things) paint();
    if (phase === 'play' || phase === 'count') drawArrow();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const o of game.pops) {
      ctx.globalAlpha = Math.min(1, (1.2 - o.t) * 2.5);
      ctx.font = `800 ${(17 / scale).toFixed(2)}px "Bricolage Grotesque", "Noto Sans Kannada", sans-serif`;
      ctx.lineWidth = 5 / scale;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(o.text, o.x, o.y - o.t * 20);
      ctx.fillStyle = { good: '#1f6b5c', bad: '#b3261e', info: '#8a4508' }[o.kind];
      ctx.fillText(o.text, o.x, o.y - o.t * 20);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Score bar and panels ---------- */
  function updateHud() {
    const g = game;
    const mult = clamp(1 + Math.floor((g.streak - 1) / 3), 1, 5);
    const key = [Math.ceil(g.time), g.score, mult, g.load, g.order.place.id, getLang(), g.hopWait > 0 || g.hop > 0].join('|');
    ui.bar.style.transform = `scaleX(${clamp(g.time / ROUND, 0, 1).toFixed(3)})`;
    if (key === lastHud) return;
    lastHud = key;
    ui.time.textContent = `${Math.max(0, Math.ceil(g.time))}`;
    ui.score.textContent = String(g.score);
    ui.mult.textContent = mult > 1 ? `×${mult}` : '';
    ui.hud.classList.toggle('is-low', g.time <= 10);
    ui.order.innerHTML = `<i></i><b>${esc(t('order')(labelOf(g.order.place)))}</b><span>${ICONS.sack}${g.load}/${HOLD}</span>`;
    ui.hop.classList.toggle('is-ready', g.hop <= 0 && g.hopWait <= 0);
  }
  function openPanel(html) {
    ui.panel.innerHTML = html;
    ui.panel.hidden = false;
    ui.panel.classList.add('is-open');
    ui.panel.querySelector('[data-game="start"]').focus({ preventScroll: true });
  }
  const panelHead = (title, sub) => `<div class="sheet-head"><span class="rush-icon">${JEEP_ICON}</span><div><p class="sheet-kicker">${esc(sub)}</p><h2 class="sheet-title">${esc(title)}</h2></div></div>`;
  const panelButtons = (label) => `<div class="sheet-actions"><button type="button" class="sheet-btn sheet-btn--primary" data-game="start">${esc(t(label))}</button><button type="button" class="sheet-btn" data-game="exit">${esc(t('close'))}</button></div>`;
  function showIntro() {
    openPanel(`${panelHead(t('name'), t('tag'))}<div class="sheet-body"><p class="sheet-tagline">${esc(t('goal'))}</p>
      <ul class="rush-rules">${t('rules').map(([icon, text, value]) => `<li class="${icon === 'hit' ? 'is-risk' : ''}">${ICONS[icon]}<span>${esc(text)}</span><b>${esc(value)}</b></li>`).join('')}</ul>
      <p class="sheet-tagline">${esc(t(pointerMode === 'touch' ? 'touch' : 'mouse'))}</p></div>${panelButtons('start')}`);
  }
  function showResult(record) {
    const g = game;
    openPanel(`${panelHead(record ? t('record') : t('over'), `${t('best')} ${best}`)}<div class="sheet-body"><p class="rush-score" aria-label="${esc(t('score'))}">${g.score}</p>
      <div class="rush-stats"><span><b>${g.picked}</b>${esc(t('sacks'))}</span><span><b>${g.drops}</b>${esc(t('drops'))}</span><span><b>${g.bestStreak}</b>${esc(t('streak'))}</span></div></div>${panelButtons('again')}`);
  }

  function begin() {
    ui.panel.hidden = true;
    ui.panel.classList.remove('is-open');
    reset();
    keys.clear();
    if (steer?.touch) steer = null;
    phase = 'count';
    countdown = 2.4;
    lastTick = 0;
    ui.root.classList.add('is-playing');
    follow(0, true);
    document.activeElement?.blur();
    trackEvent('map_game_start', { page: 'map' });
  }
  function finish() {
    phase = 'over';
    game.time = 0;
    keys.clear();
    steer = null;
    ui.root.classList.remove('is-playing');
    ui.big.textContent = '';
    lastResult = game.score > best;
    if (lastResult) {
      best = game.score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch {
        // The score still shows for this visit.
      }
    }
    setBuyer(null);
    play('over');
    updateHud();
    draw(performance.now());
    showResult(lastResult);
    refreshButton();
    trackEvent('map_game_end', { score: game.score });
  }

  function start() {
    if (phase !== 'off') return;
    pointerMode = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    onStart();
    canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    ctx = canvas.getContext('2d');
    layerEl.append(canvas);
    const root = document.createElement('div');
    root.className = `rush is-${pointerMode}`;
    root.innerHTML = `
      <div class="rush-top"><div class="rush-hud"><b data-ui="time"></b><div class="rush-bar"><i data-ui="bar"></i></div><b data-ui="score"></b><em data-ui="mult"></em></div>
        <button type="button" class="pill-btn rush-exit" data-game="exit" data-ui="exit">✕ ${esc(t('exit'))}</button></div>
      <div class="rush-order" data-ui="order"></div><div class="rush-big" data-ui="big" aria-live="polite"></div>
      <button type="button" class="rush-boost" data-ui="hop">${esc(t('hop'))}</button>
      <aside class="place-sheet rush-panel" data-ui="panel" role="dialog" aria-label="${esc(t('name'))}" hidden></aside>`;
    document.body.append(root);
    document.body.classList.add('is-driving');
    ui = { root, hud: root.querySelector('.rush-hud') };
    for (const el of root.querySelectorAll('[data-ui]')) ui[el.dataset.ui] = el;
    root.addEventListener('click', (e) => {
      const act = e.target.closest('[data-game]')?.dataset.game;
      if (act === 'exit') stop();
      else if (act === 'start') begin();
    });
    // pointerdown, not click, so Hop works while a thumb is steering.
    ui.hop.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hop();
    });
    reset();
    phase = 'intro';
    follow(0, true);
    showIntro();
    play('pop');
  }
  function stop() {
    if (phase === 'off') return;
    phase = 'off';
    keys.clear();
    steer = null;
    setBuyer(null);
    canvas.remove();
    ui.root.remove();
    [canvas, ctx, ui] = [null, null, null];
    document.body.classList.remove('is-driving');
    play('close');
    onStop();
    toggleBtn.focus({ preventScroll: true });
  }

  /* ---------- Input ---------- */
  const playing = () => phase === 'play' || phase === 'count';
  viewport.addEventListener('pointerdown', (e) => {
    if (!playing()) return;
    if (e.pointerType === 'mouse') {
      steer = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: false };
      hop();
    } else if (steer?.touch && steer.id !== e.pointerId) hop();
    else steer = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, touch: true };
  });
  window.addEventListener('pointermove', (e) => {
    if (!playing()) return;
    if (e.pointerType === 'mouse') {
      if (e.movementX || e.movementY || !steer) {
        keys.clear(); // the mouse takes over from the keys
        steer = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: false };
      }
      return;
    }
    if (steer?.id !== e.pointerId) return;
    steer.x = e.clientX;
    steer.y = e.clientY;
    // Let the centre drift after the thumb, so it's quick to turn the other way.
    const d = Math.hypot(steer.x - steer.ox, steer.y - steer.oy);
    if (d > 56) {
      steer.ox += ((steer.x - steer.ox) * (d - 56)) / d;
      steer.oy += ((steer.y - steer.oy) * (d - 56)) / d;
    }
  });
  const release = (e) => {
    if (steer?.touch && steer.id === e.pointerId) steer = null;
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('keydown', (e) => {
    if (phase === 'off') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stop();
      return;
    }
    if (!playing()) return;
    if (KEYS[keyName(e)]) {
      if (!steer?.touch) steer = null; // the keys take over until the mouse moves
      keys.add(keyName(e));
      e.preventDefault();
    } else if (e.key === ' ' && !e.target.closest?.('button')) {
      e.preventDefault();
      if (!e.repeat) hop();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    keys.clear();
    steer = null;
  });

  function refreshButton() {
    toggleBtn.innerHTML = `<span class="game-fab-icon">${JEEP_ICON}</span><span class="game-fab-text"><b>${esc(t('name'))}</b><small>${esc(best ? `${t('best')} ${best}` : t('tag'))}</small></span>`;
    toggleBtn.setAttribute('aria-label', t('play'));
  }
  toggleBtn.addEventListener('click', start);
  refreshButton();

  return {
    start,
    stop,
    frame,
    refreshText() {
      refreshButton();
      if (phase === 'off') return;
      ui.hop.textContent = t('hop');
      ui.exit.textContent = `✕ ${t('exit')}`;
      lastHud = '';
      if (phase === 'intro') showIntro();
      else if (phase === 'over') showResult(lastResult);
    },
    /** Used by the automated checks. */
    state: () => {
      if (phase === 'off') return { phase, best, buyers: buyers.map((b) => b.p.id) };
      const { x, y, time, score: points, picked, drops, load, streak, v, angle, hop: air, hopWait, next, order, pits, bonus, edge } = game;
      return { phase, best, x, y, time, score: points, picked, drops, load, streak, v, angle, air, hopWait, next, bonus, order: { id: order.place.id, x: order.x, y: order.y }, pits: pits.filter((o) => !o.done).map((o) => ({ x: o.x, y: o.y })), onRoad: Boolean(roadBetween(edge.a, edge.b)) };
    },
  };
}
