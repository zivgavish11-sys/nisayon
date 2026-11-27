/* TERRA-HEX · world.js — real-map ingestion, H3 grid, road graph, lazy hex generation */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const U = TH.U;
  const W = {};
  W.RES = 11; // H3 resolution: ~25 m edge, ~50 m across — about one street block

  // Resource catalogue — three resources + market (extraction)
  W.RES_TYPES = {
    wood: { he: 'עץ', rareHe: 'אלון עתיק', color: 'olive' },
    food: { he: 'מזון', rareHe: 'אמנון החולה', color: 'mustard' },
    iron: { he: 'ברזל', rareHe: 'נחושת', color: 'brick' },
  };
  W.RELIC_HE = 'ממצא ארכיאולוגי';

  const AREA_CLASS = {
    farmland: 'food', farmyard: 'food', meadow: 'food', allotments: 'food', greenhouse_horticulture: 'food',
    aquaculture: 'food', basin: 'food', reservoir: 'food', fishpond: 'food', water: 'food', wetland: 'food',
    orchard: 'wood', vineyard: 'wood', forest: 'wood', wood: 'wood', park: 'wood', garden: 'wood', scrub: 'wood',
    grass: 'wood', village_green: 'wood', recreation_ground: 'wood', plant_nursery: 'wood',
    industrial: 'iron', railway: 'iron', construction: 'iron', quarry: 'iron', garages: 'iron', depot: 'iron',
  };
  const MARKET_POI = /dining|community|townhall|shop|supermarket|marketplace|cafe|restaurant|post_office|library|place_of_worship|school|swimming|sports_centre|clinic|bank|bar|pub|fountain|square|social|kindergarten|museum|attraction|information/;
  // bus stops named after a community place become extraction points (Hulata's are mostly unmapped)
  const STOP_MARKET = /מזכירות|מרפאה|בית כנסת עתיק|בריכת שחייה|מועצה מקומית/;
  const STOP_MARKET_NAME = { 'מזכירות': 'המזכירות', 'מרפאה': 'המרפאה', 'בית כנסת עתיק': 'בית הכנסת העתיק', 'בריכת שחייה': 'הבריכה', 'מועצה מקומית': 'המועצה' };
  const MINE_POI = /power|fuel|water_tower|tower|works|industrial|bus_stop|recycling|car|charging|parking|silo|storage|mast/;

  // ------------------------------------------------------------------
  W.init = function (data) {
    W.data = data;
    U.setOrigin(data.center[0], data.center[1]);
    W.radius = data.radius || 900;
    W.start = data.start ? U.toXY(data.start[0], data.start[1]) : [0, 0];

    const unflat = (f) => { const out = []; for (let i = 0; i < f.length; i += 2) out.push([f[i], f[i + 1]]); return out; };
    W.roads = data.roads.map((r) => ({ cls: r[0], name: r[1] || '', pts: unflat(r[2]) }));
    W.buildings = data.buildings.map((b) => { const pts = unflat(b); return { pts, bb: U.bbox(pts) }; });
    W.areas = data.areas.map((a) => { const pts = unflat(a[1]); return { kind: a[0], pts, bb: U.bbox(pts), area: U.polyArea(pts) }; })
      .sort((a, b) => a.area - b.area);
    W.waterways = (data.water || []).map((w) => ({ kind: w[0], pts: unflat(w[1]) }));
    W.pois = (data.pois || []).map((p) => ({ kind: p[0], sub: p[1], name: p[2], x: p[3], y: p[4] }));
    W.trees = unflat(data.trees || []);

    buildIndexes();
    buildGraph();
    buildCells();
    buildMarkets();
    buildDrawPaths();
    buildLabels();
  };

  // ---- spatial grid ------------------------------------------------
  function Grid(size) { this.size = size; this.m = new Map(); }
  Grid.prototype.key = function (ix, iy) { return ix * 73856093 ^ iy * 19349663; };
  Grid.prototype.addBox = function (bb, item) {
    const s = this.size;
    for (let ix = Math.floor(bb[0] / s); ix <= Math.floor(bb[2] / s); ix++)
      for (let iy = Math.floor(bb[1] / s); iy <= Math.floor(bb[3] / s); iy++) {
        const k = this.key(ix, iy);
        let a = this.m.get(k);
        if (!a) this.m.set(k, (a = []));
        a.push(item);
      }
  };
  Grid.prototype.query = function (x0, y0, x1, y1) {
    const s = this.size, out = new Set();
    for (let ix = Math.floor(Math.min(x0, x1) / s); ix <= Math.floor(Math.max(x0, x1) / s); ix++)
      for (let iy = Math.floor(Math.min(y0, y1) / s); iy <= Math.floor(Math.max(y0, y1) / s); iy++) {
        const a = this.m.get(this.key(ix, iy));
        if (a) for (const it of a) out.add(it);
      }
    return out;
  };

  function buildIndexes() {
    W.bGrid = new Grid(40);
    for (const b of W.buildings) W.bGrid.addBox(b.bb, b);
    W.aGrid = new Grid(80);
    for (const a of W.areas) W.aGrid.addBox(a.bb, a);
  }

  W.areaAt = function (x, y) {
    let best = null;
    for (const a of W.aGrid.query(x, y, x, y)) {
      if (x < a.bb[0] || x > a.bb[2] || y < a.bb[1] || y > a.bb[3]) continue;
      if (U.pointInPoly(x, y, a.pts) && (!best || a.area < best.area)) best = a;
    }
    return best;
  };
  W.insideBuilding = function (x, y) {
    for (const b of W.bGrid.query(x, y, x, y)) {
      if (x < b.bb[0] || x > b.bb[2] || y < b.bb[1] || y > b.bb[3]) continue;
      if (U.pointInPoly(x, y, b.pts)) return true;
    }
    return false;
  };
  // line of sight blocked by any building wall?
  W.losBlocked = function (ax, ay, bx, by) {
    for (const b of W.bGrid.query(ax, ay, bx, by)) {
      const bb = b.bb;
      if (Math.max(ax, bx) < bb[0] || Math.min(ax, bx) > bb[2] || Math.max(ay, by) < bb[1] || Math.min(ay, by) > bb[3]) continue;
      const p = b.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (U.segIntersect(ax, ay, bx, by, p[j][0], p[j][1], p[i][0], p[i][1])) return true;
    }
    return false;
  };

  // ---- road graph (patrol routing) -----------------------------------
  function buildGraph() {
    const nodes = new Map();
    W.nodes = [];
    const nodeOf = (p) => {
      const k = Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2);
      let n = nodes.get(k);
      if (!n) { n = { id: W.nodes.length, x: p[0], y: p[1], adj: [], major: false }; nodes.set(k, n); W.nodes.push(n); }
      return n;
    };
    const walk = /primary|secondary|tertiary|residential|unclassified|service|living_street|track|footway|path|pedestrian|cycleway|steps|road/;
    for (const r of W.roads) {
      if (!walk.test(r.cls)) continue;
      const major = /primary|secondary|tertiary|residential|unclassified/.test(r.cls);
      let prev = null;
      for (const p of r.pts) {
        const n = nodeOf(p);
        if (major) n.major = true;
        if (prev && prev !== n) {
          const d = U.dist2(prev.x, prev.y, n.x, n.y);
          if (!prev.adj.some((e) => e.n === n.id)) { prev.adj.push({ n: n.id, d }); n.adj.push({ n: prev.id, d }); }
        }
        prev = n;
      }
    }
    // keep largest connected component for routing
    const comp = new Int32Array(W.nodes.length).fill(-1);
    let best = -1, bestSize = 0, c = 0;
    for (const n of W.nodes) {
      if (comp[n.id] >= 0) continue;
      const stack = [n.id]; comp[n.id] = c; let size = 0;
      while (stack.length) { const id = stack.pop(); size++; for (const e of W.nodes[id].adj) if (comp[e.n] < 0) { comp[e.n] = c; stack.push(e.n); } }
      if (size > bestSize) { bestSize = size; best = c; }
      c++;
    }
    W.routable = W.nodes.filter((n) => comp[n.id] === best);
    W.nGrid = new Grid(40);
    for (const n of W.routable) W.nGrid.addBox([n.x, n.y, n.x, n.y], n);
    W.junctions = W.nodes.filter((n) => n.adj.length >= 3);
  }

  W.nearestNode = function (x, y, maxR) {
    let r = 40, best = null, bd = Infinity;
    while (!best && r <= (maxR || 1200)) {
      for (const n of W.nGrid.query(x - r, y - r, x + r, y + r)) {
        const d = U.dist2(x, y, n.x, n.y);
        if (d < bd) { bd = d; best = n; }
      }
      r *= 2;
    }
    return best;
  };

  // A* shortest path on road graph — returns array of [x,y]
  W.route = function (fromNode, toNode) {
    if (!fromNode || !toNode) return [];
    const N = W.nodes, g = new Map(), prev = new Map(), open = [[0, fromNode.id]];
    g.set(fromNode.id, 0);
    const h = (id) => U.dist2(N[id].x, N[id].y, toNode.x, toNode.y);
    const closed = new Set();
    let guard = 0;
    while (open.length && guard++ < 20000) {
      // tiny binary heap pop
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, id] = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (id === toNode.id) break;
      if (closed.has(id)) continue;
      closed.add(id);
      for (const e of N[id].adj) {
        const ng = g.get(id) + e.d;
        if (ng < (g.has(e.n) ? g.get(e.n) : Infinity)) {
          g.set(e.n, ng); prev.set(e.n, id); open.push([ng + h(e.n), e.n]);
        }
      }
    }
    if (!prev.has(toNode.id) && fromNode !== toNode) return [[fromNode.x, fromNode.y]];
    const path = [];
    let cur = toNode.id;
    while (cur !== undefined) { path.push([N[cur].x, N[cur].y]); cur = prev.get(cur); }
    return path.reverse();
  };

  // ---- H3 cells -------------------------------------------------------
  function buildCells() {
    const ring = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ring.push(U.toLL(Math.cos(a) * W.radius, Math.sin(a) * W.radius));
    }
    const ids = h3.polygonToCells([ring], W.RES);
    W.cells = new Map();
    for (const h of ids) {
      const c = h3.cellToLatLng(h);
      const [x, y] = U.toXY(c[0], c[1]);
      const poly = h3.cellToBoundary(h).map((ll) => U.toXY(ll[0], ll[1]));
      W.cells.set(h, { h, x, y, poly, f: { area: null, junctions: 0, major: false, trees: 0, buildings: 0, mine: null, market: null } });
    }
    const cellAt = (x, y) => { const ll = U.toLL(x, y); return W.cells.get(h3.latLngToCell(ll[0], ll[1], W.RES)); };
    W.cellAt = (x, y) => { const ll = U.toLL(x, y); return h3.latLngToCell(ll[0], ll[1], W.RES); };
    W.cellObj = cellAt;
    for (const c of W.cells.values()) {
      const a = W.areaAt(c.x, c.y);
      c.f.area = a ? a.kind : null;
      c.f.inBuilding = W.insideBuilding(c.x, c.y);
    }
    for (const n of W.junctions) { const c = cellAt(n.x, n.y); if (c) { c.f.junctions++; if (n.major) c.f.major = true; } }
    for (const t of W.trees) { const c = cellAt(t[0], t[1]); if (c) c.f.trees++; }
    for (const b of W.buildings) { const ct = U.centroid(b.pts); const c = cellAt(ct[0], ct[1]); if (c) c.f.buildings++; }
    for (const p of W.pois) {
      const c = cellAt(p.x, p.y);
      if (!c) continue;
      const tag = p.kind + ':' + p.sub;
      const stopPlace = p.sub === 'bus_stop' && STOP_MARKET.exec(p.name || '');
      if (stopPlace && !c.f.market) c.f.market = { kind: 'stop', sub: 'stop', name: STOP_MARKET_NAME[stopPlace[0]] };
      else if (MARKET_POI.test(tag) && !c.f.market) c.f.market = p;
      else if (MINE_POI.test(tag) && !c.f.mine) c.f.mine = p;
    }
  }

  // Extraction points: real community places, spaced apart
  const MARKET_NAMES = { dining: 'חדר האוכל', community_centre: 'מועדון החברים', swimming_pool: 'הבריכה', school: 'בית הספר', place_of_worship: 'בית הכנסת', shop: 'הכלבו', supermarket: 'הכלבו', cafe: 'בית הקפה', library: 'הספרייה', post_office: 'הדואר', kindergarten: 'הגן', sports_centre: 'אולם הספורט', clinic: 'המרפאה', townhall: 'המזכירות', social_facility: 'בית הסיעוד', museum: 'המוזיאון', attraction: 'האטרקציה', information: 'שלט ההסבר', fountain: 'המזרקה', pub: 'הפאב', bar: 'הבר', restaurant: 'המסעדה', marketplace: 'השוק' };
  function buildMarkets() {
    const cands = [];
    for (const c of W.cells.values()) if (c.f.market) cands.push(c);
    const sx = W.start[0], sy = W.start[1];
    const pr = (c) => (/dining|community|townhall|shop|supermarket|swimming|stop/.test(c.f.market.sub) ? 0 : 1) + U.dist2(c.x, c.y, sx, sy) / 2000;
    cands.sort((a, b) => pr(a) - pr(b));
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= 6) break;
      if (chosen.every((o) => U.dist2(o.x, o.y, c.x, c.y) > 170)) chosen.push(c);
    }
    // fallback — major junction cells far from existing points
    const js = [...W.cells.values()].filter((c) => c.f.junctions && c.f.major).sort((a, b) => U.dist2(a.x, a.y, W.start[0], W.start[1]) - U.dist2(b.x, b.y, W.start[0], W.start[1]));
    for (const c of js) {
      if (chosen.length >= 4) break;
      if (U.dist2(c.x, c.y, 0, 0) > W.radius * 0.8) continue;
      if (U.dist2(c.x, c.y, W.start[0], W.start[1]) > 700) continue;
      if (chosen.every((o) => U.dist2(o.x, o.y, c.x, c.y) > 220)) { c.f.market = { kind: 'junction', sub: 'crossroads', name: '' }; chosen.push(c); }
    }
    W.markets = chosen.map((c, i) => {
      const m = c.f.market;
      const sub = (m.sub || '').split(';')[0];
      const nm = m.name || MARKET_NAMES[sub] || (m.kind === 'junction' ? 'הצומת' : 'נקודת מסירה');
      return { h: c.h, x: c.x, y: c.y, name: nm, code: String.fromCharCode(0x05d0 + i) }; // א, ב, ג...
    });
    // same name twice (two pools…) → add the village by side of the board
    for (const m of W.markets) if (W.markets.filter((o) => o.name === m.name).length > 1) m.name += m.y < W.start[1] - 350 ? ' של יסוד המעלה' : ' של חולתה';
    W.marketSet = new Set(W.markets.map((m) => m.h));
  }

  // Classify a hex from real-world features (deterministic, before randomness)
  W.classify = function (c) {
    const f = c.f;
    if (W.marketSet.has(c.h)) return { t: 'market', p: 1 };
    if (f.mine) return { t: 'iron', p: 0.75 };
    const ak = f.area ? AREA_CLASS[f.area] : null;
    if (ak === 'wood') return { t: 'wood', p: f.area === 'grass' ? 0.32 : 0.55 };
    if (ak === 'food') return { t: 'food', p: /aquaculture|basin|fishpond|reservoir|water/.test(f.area) ? 0.45 : 0.2 };
    if (ak === 'iron') return { t: 'iron', p: 0.55 };
    if (f.trees >= 2) return { t: 'wood', p: 0.6 };
    if (f.junctions >= 1 && f.major) return { t: 'iron', p: 0.3 };
    // kibbutz lawns, fruit trees and kitchen gardens between the houses (mostly unmapped in OSM)
    if (f.buildings >= 2) return { t: U.hash(c.h) % 2 ? 'food' : 'wood', p: 0.22 };
    if (f.junctions >= 1) return { t: 'iron', p: 0.1 };
    if (f.trees === 1) return { t: 'wood', p: 0.25 };
    return { t: null, p: 0 };
  };

  // Lazy generation: called only the first time a hex is discovered.
  W.generate = function (h, seasonSeed) {
    const c = W.cells.get(h);
    if (!c) return null;
    const r = U.rng(U.hash(h + ':' + seasonSeed));
    const cls = W.classify(c);
    const rec = { t: null, stock: 0, max: 0, rare: 0, regen: 0, born: Date.now() };
    if (cls.t === 'market') { rec.t = 'market'; return rec; }
    if (cls.t && r() < cls.p) {
      rec.t = cls.t;
      rec.max = cls.t === 'iron' ? 2 + Math.floor(r() * 4) : 3 + Math.floor(r() * 4);
      rec.stock = rec.max;
      rec.rare = r() < (cls.t === 'iron' ? 0.2 : 0.14) ? 1 : 0;
    } else if (!cls.t && c.f.buildings > 0 && r() < 0.035) {
      rec.t = 'cache'; rec.rare = 1; // hidden archaeology cache — Hula valley digs
    }
    return rec;
  };

  // ---- drawing paths (hand-drawn wobble, precomputed in meters) -------
  function wobbleLine(pts, amp, seed) {
    const r = U.rng(seed), out = [];
    const ph1 = r() * 10, ph2 = r() * 10;
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const L = U.dist(a, b), n = Math.max(1, Math.round(L / 7));
      const nx = -(b[1] - a[1]) / (L || 1), ny = (b[0] - a[0]) / (L || 1);
      for (let k = 0; k < n; k++) {
        const t = k / n, ss = s + t * L;
        const o = (i === 0 && k === 0) ? 0 : amp * (Math.sin(ss * 0.09 + ph1) * 0.6 + Math.sin(ss * 0.23 + ph2) * 0.4);
        out.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]);
      }
      s += L;
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function pathOf(lines, closed) {
    const p = new Path2D();
    for (const l of lines) {
      if (l.length < 2) continue;
      p.moveTo(l[0][0], l[0][1]);
      for (let i = 1; i < l.length; i++) p.lineTo(l[i][0], l[i][1]);
      if (closed) p.closePath();
    }
    return p;
  }
  const ROAD_W = { primary: 10, secondary: 9, tertiary: 7.5, residential: 6, unclassified: 6, living_street: 5, road: 5, service: 4, track: 3.2, footway: 1.6, path: 1.6, pedestrian: 3, cycleway: 1.8, steps: 1.6 };
  W.ROAD_W = ROAD_W;
  function buildDrawPaths() {
    const groups = {};
    W.roads.forEach((r, i) => {
      const cls = ROAD_W[r.cls] ? r.cls : 'service';
      const g = cls === 'footway' || cls === 'path' || cls === 'steps' || cls === 'cycleway' ? 'foot' : cls === 'track' ? 'track' : (ROAD_W[cls] >= 7.5 ? 'major' : (ROAD_W[cls] >= 5 ? 'minor' : 'service'));
      (groups[g] = groups[g] || []).push(wobbleLine(r.pts, g === 'foot' ? 0.5 : 0.9, i * 7 + 3));
    });
    W.paths = {};
    for (const g in groups) W.paths[g] = pathOf(groups[g], false);
    W.roadWidth = { major: 9, minor: 6, service: 4, track: 3, foot: 1.5 };

    W.paths.buildings = pathOf(W.buildings.map((b, i) => wobbleLine(b.pts.concat([b.pts[0]]), 0.25, i + 99)), true);
    const ak = {};
    for (const a of W.areas) {
      let k = a.kind;
      if (/farmland|meadow|farmyard|allotments/.test(k)) k = 'field';
      else if (/orchard|vineyard|plant_nursery/.test(k)) k = 'orchard';
      else if (/forest|wood|scrub/.test(k)) k = 'forest';
      else if (/park|garden|grass|village_green|recreation_ground|pitch/.test(k)) k = 'green';
      else if (/water|basin|reservoir|aquaculture|fishpond|wetland|swimming_pool/.test(k)) k = 'water';
      else if (/residential/.test(k)) k = 'residential';
      else if (/industrial|garages|construction|depot|railway|farmyard/.test(k)) k = 'industrial';
      else if (/cemetery|grave_yard/.test(k)) k = 'cemetery';
      else continue;
      (ak[k] = ak[k] || []).push(a.pts.concat([a.pts[0]]));
    }
    W.areaPaths = {};
    for (const k in ak) W.areaPaths[k] = pathOf(ak[k], true);
    W.paths.water = pathOf(W.waterways.map((w, i) => wobbleLine(w.pts, 0.8, i + 555)), false);
    W.hexPathCache = new Map();
  }

  W.hexPath = function (h, inset) {
    const key = h + '|' + (inset || 0);
    let p = W.hexPathCache.get(key);
    if (p) return p;
    const c = W.cells.get(h);
    if (!c) return null;
    p = new Path2D();
    const k = 1 - (inset || 0);
    c.poly.forEach((v, i) => {
      const x = c.x + (v[0] - c.x) * k, y = c.y + (v[1] - c.y) * k;
      if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
    });
    p.closePath();
    W.hexPathCache.set(key, p);
    return p;
  };

  // labels: named streets (longest segment) + named POIs
  function buildLabels() {
    W.labels = [];
    const seen = new Set();
    const byName = {};
    for (const r of W.roads) {
      if (!r.name || /footway|path|service|track/.test(r.cls)) continue;
      let L = 0;
      for (let i = 0; i < r.pts.length - 1; i++) L += U.dist(r.pts[i], r.pts[i + 1]);
      if (L < 60) continue;
      if (!byName[r.name] || byName[r.name].L < L) byName[r.name] = { r, L };
    }
    for (const nm in byName) {
      const { r, L } = byName[nm];
      let acc = 0;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const d = U.dist(r.pts[i], r.pts[i + 1]);
        if (acc + d >= L / 2) {
          const t = (L / 2 - acc) / (d || 1), a = r.pts[i], b = r.pts[i + 1];
          let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
          W.labels.push({ kind: 'street', text: nm, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang });
          break;
        }
        acc += d;
      }
    }
    for (const p of W.pois) {
      if (!p.name || seen.has(p.name)) continue;
      seen.add(p.name);
      W.labels.push({ kind: 'poi', text: p.name, x: p.x, y: p.y, ang: 0 });
    }
  }

  TH.W = W;
})(window.TH);
