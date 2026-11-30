// Road-network shortest-path router for the map tour car and moving traffic.
// Builds an undirected graph directly from the baked OpenStreetMap road polylines
// in data/map_geo.json and solves smooth street-following routes via Dijkstra.

function parseSvgPath(d) {
  const pts = [];
  const re = /[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
  let match;
  while ((match = re.exec(d)) !== null) {
    pts.push({ x: parseFloat(match[1]), y: parseFloat(match[2]) });
  }
  return pts;
}

export function buildRoadGraph(geoData) {
  const nodes = [];
  const adj = [];
  const grid = new Map();
  const cellSize = 10;
  const snapTol = 9;

  function getOrCreateNode(x, y) {
    const cx = Math.floor(x / cellSize);
    const cy = Math.floor(y / cellSize);
    let bestIdx = -1;
    let bestDist = snapTol;

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const bucket = grid.get(`${cx + dx},${cy + dy}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const idx = bucket[i];
          const n = nodes[idx];
          const dist = Math.hypot(n.x - x, n.y - y);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        }
      }
    }

    if (bestIdx !== -1) return bestIdx;

    const idx = nodes.length;
    nodes.push({ x, y });
    adj.push([]);
    const key = `${cx},${cy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(idx);
    return idx;
  }

  const tierWeights = [
    ['major', 0.85],
    ['secondary', 1.0],
    ['local', 1.35],
  ];

  const roads = geoData.roads || {};
  for (const [tier, weight] of tierWeights) {
    const paths = roads[tier] || [];
    for (let p = 0; p < paths.length; p += 1) {
      const pts = parseSvgPath(paths[p]);
      let prev = -1;
      for (let i = 0; i < pts.length; i += 1) {
        const nid = getOrCreateNode(pts[i].x, pts[i].y);
        if (prev !== -1 && prev !== nid) {
          const dist = Math.hypot(nodes[nid].x - nodes[prev].x, nodes[nid].y - nodes[prev].y);
          const cost = dist * weight;
          adj[prev].push({ to: nid, cost, tier });
          adj[nid].push({ to: prev, cost, tier });
        }
        prev = nid;
      }
    }
  }

  // Label connected road groups. Routes only start and end on the largest one, because
  // the nearest point can be on an isolated lane with no way to reach the destination.
  const group = new Int32Array(nodes.length).fill(-1);
  let mainGroup = 0;
  let mainSize = 0;
  for (let start = 0, id = 0; start < nodes.length; start += 1) {
    if (group[start] !== -1) continue;
    const stack = [start];
    let size = 0;
    group[start] = id;
    while (stack.length) {
      const u = stack.pop();
      size += 1;
      for (const { to } of adj[u]) {
        if (group[to] === -1) {
          group[to] = id;
          stack.push(to);
        }
      }
    }
    if (size > mainSize) {
      mainSize = size;
      mainGroup = id;
    }
    id += 1;
  }

  function nearestNode(pt) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i += 1) {
      if (group[i] !== mainGroup) continue;
      const dx = nodes[i].x - pt.x;
      const dy = nodes[i].y - pt.y;
      const d = dx * dx + dy * dy; // Squared: same winner, no Math.hypot per node
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function shortestPath(startPt, endPt, edgeMultiplier = null) {
    if (!nodes.length) return [startPt, endPt];
    const startIdx = nearestNode(startPt);
    const endIdx = nearestNode(endPt);

    // Both places use the same junction. Drive a short way in along the road, never across open land.
    if (startIdx === endIdx) return approachPath(endPt, 60);

    const n = nodes.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const visited = new Uint8Array(n);

    // Simple binary min-heap for fast Dijkstra
    const heap = [];
    function push(node, d) {
      heap.push({ node, d });
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].d <= heap[i].d) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    }
    function pop() {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        const len = heap.length;
        while (true) {
          let s = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < len && heap[l].d < heap[s].d) s = l;
          if (r < len && heap[r].d < heap[s].d) s = r;
          if (s === i) break;
          const tmp = heap[i];
          heap[i] = heap[s];
          heap[s] = tmp;
          i = s;
        }
      }
      return top;
    }

    dist[startIdx] = 0;
    push(startIdx, 0);

    while (heap.length) {
      const { node: u } = pop();
      if (visited[u]) continue;
      visited[u] = 1;
      if (u === endIdx) break;

      const edges = adj[u];
      for (let i = 0; i < edges.length; i += 1) {
        const { to, cost } = edges[i];
        if (visited[to]) continue;
        const mult = edgeMultiplier ? edgeMultiplier(nodes[u], nodes[to]) : 1;
        const nd = dist[u] + cost * mult;
        if (nd < dist[to]) {
          dist[to] = nd;
          prev[to] = u;
          push(to, nd);
        }
      }
    }

    // Can't happen while both ends are in the main group, but never fall back to a straight line.
    if (prev[endIdx] === -1) return approachPath(endPt, 60);

    const raw = [];
    let cur = endIdx;
    while (cur !== -1) {
      raw.push(nodes[cur]);
      cur = prev[cur];
    }
    raw.reverse();
    return smoothPolyline(raw);
  }

  // Find a short ~130px approach along a real road into the first stop
  function approachPath(targetPt, desiredLen = 135) {
    if (!nodes.length) {
      return [{ x: targetPt.x - 100, y: targetPt.y }, targetPt];
    }
    const endIdx = nearestNode(targetPt);
    const visited = new Set([endIdx]);
    const path = [nodes[endIdx]];
    let cur = endIdx;
    let acc = 0;

    while (acc < desiredLen) {
      const edges = adj[cur].filter((e) => !visited.has(e.to));
      if (!edges.length) break;
      // Prefer lower cost (major/secondary roads)
      edges.sort((a, b) => a.cost - b.cost);
      const next = edges[0].to;
      visited.add(next);
      acc += Math.hypot(nodes[next].x - nodes[cur].x, nodes[next].y - nodes[cur].y);
      path.push(nodes[next]);
      cur = next;
    }

    path.reverse();
    return path.length >= 2 ? smoothPolyline(path) : [{ x: targetPt.x - 90, y: targetPt.y }, targetPt];
  }

  function snapToRoad(pt) {
    if (!nodes.length) return pt;
    return nodes[nearestNode(pt)];
  }

  return { shortestPath, approachPath, snapToRoad, nodes, adj, inMainGroup: (i) => group[i] === mainGroup };
}

// One pass of Chaikin corner-cutting so the car turns smoothly around street corners
function smoothPolyline(pts) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 8) {
      if (i > 0) out.push(a);
      continue;
    }
    if (i > 0) {
      out.push({ x: a.x * 0.78 + b.x * 0.22, y: a.y * 0.78 + b.y * 0.22 });
    }
    if (i < pts.length - 2) {
      out.push({ x: a.x * 0.22 + b.x * 0.78, y: a.y * 0.22 + b.y * 0.78 });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function buildRouteSampler(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(cum[i - 1] + d);
  }
  const totalLen = cum[cum.length - 1] || 1;

  function sampleAt(t) {
    const clamped = Math.max(0, Math.min(1, t));
    const target = clamped * totalLen;

    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= target) lo = mid;
      else hi = mid;
    }

    const segLen = cum[hi] - cum[lo] || 1;
    const localT = (target - cum[lo]) / segLen;
    const a = pts[lo];
    const b = pts[hi];
    const x = a.x + (b.x - a.x) * localT;
    const y = a.y + (b.y - a.y) * localT;

    // Look slightly ahead for a steady heading angle
    const lookTarget = Math.min(totalLen, target + 14);
    let lLo = lo;
    while (lLo < cum.length - 2 && cum[lLo + 1] < lookTarget) lLo += 1;
    const lSeg = cum[lLo + 1] - cum[lLo] || 1;
    const lT = (lookTarget - cum[lLo]) / lSeg;
    const lx = pts[lLo].x + (pts[lLo + 1].x - pts[lLo].x) * lT;
    const ly = pts[lLo].y + (pts[lLo + 1].y - pts[lLo].y) * lT;

    let dx = lx - x;
    let dy = ly - y;
    if (Math.hypot(dx, dy) < 0.5) {
      dx = b.x - a.x;
      dy = b.y - a.y;
    }
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return { x, y, angle };
  }

  const svgD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join('');

  return { pts, totalLen, svgD, sampleAt };
}
