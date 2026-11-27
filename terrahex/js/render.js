/* TERRA-HEX · render.js — vintage board-game cartography on canvas */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const U = TH.U, W = TH.W, G = TH.G;
  const Rn = {};

  // 1950–70 board-game box × smugglers' field map
  const PAL = {
    day: {
      paper: '#E7DAB8', paper2: '#F1E7CC', paperShade: '#D6C59B', ink: '#2B2219', inkSoft: 'rgba(43,34,25,0.55)', pencil: 'rgba(60,48,32,0.16)',
      road: '#F5EDD5', roadEdge: '#5D4C37', roadMajorMark: '#C9962E', track: '#8A7652',
      building: '#C7B183', buildingShadow: 'rgba(60,45,25,0.28)', hatch: 'rgba(80,62,38,0.35)',
      field: '#DCCB8C', fieldLine: 'rgba(150,128,60,0.45)', orchard: '#B7BB82', forest: '#9AA56A', green: '#C1C48E',
      water: '#9DBDB7', waterLine: '#4F7D7C', residential: '#E0CFA8', industrial: '#CDB99B', cemetery: '#BFB892',
      wood: '#5E6B33', food: '#C9962E', iron: '#A3462A', market: '#2F6F73',
      gold: '#D2A12E', silver: '#9BA3A6', diamond: '#5FA7C9',
      red: '#9B2318', player: '#2B4C8C', fog: 'rgba(231,218,184,0.93)', lantern: '255,196,92',
      rivalA: '#3E7D4F', rivalB: '#6B3F74', rivalC: '#2E2E2E', rivalD: '#B4633A', rivalE: '#456B8F', vignette: 'rgba(92,64,28,0.38)',
    },
    night: {
      paper: '#1E2528', paper2: '#2A3236', paperShade: '#141A1C', ink: '#D9C9A0', inkSoft: 'rgba(217,201,160,0.55)', pencil: 'rgba(217,201,160,0.10)',
      road: '#3A4246', roadEdge: '#B9A779', roadMajorMark: '#C9962E', track: '#8E7E58',
      building: '#2F383B', buildingShadow: 'rgba(0,0,0,0.45)', hatch: 'rgba(217,201,160,0.16)',
      field: '#2F352B', fieldLine: 'rgba(201,150,46,0.22)', orchard: '#2E3A2C', forest: '#26332A', green: '#2C3A30',
      water: '#1F3A40', waterLine: '#6FA3A2', residential: '#252D30', industrial: '#30302C', cemetery: '#2A2E29',
      wood: '#9DAE5E', food: '#E0B04A', iron: '#D2694A', market: '#5FB0B3',
      gold: '#E6B848', silver: '#C3CBCE', diamond: '#86C6E3',
      red: '#E0523E', player: '#7FA5E8', fog: 'rgba(22,28,31,0.95)', lantern: '255,190,90',
      rivalA: '#6FB585', rivalB: '#B588C0', rivalC: '#BFBFBF', rivalD: '#E39A6A', rivalE: '#86AEDB', vignette: 'rgba(0,0,0,0.55)',
    },
  };
  Rn.PAL = PAL;
  let P = PAL.day;

  Rn.init = function (canvas) {
    Rn.c = canvas;
    Rn.ctx = canvas.getContext('2d');
    Rn.fog = document.createElement('canvas');
    Rn.fctx = Rn.fog.getContext('2d');
    Rn.cam = { x: G.S.player.x, y: G.S.player.y, scale: 2.4, rot: 0, targetScale: 2.4 };
    Rn.dot = makeDot();
    Rn.patterns = {};
    Rn.resize();
    window.addEventListener('resize', Rn.resize);
  };
  Rn.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Rn.c.clientWidth, h = Rn.c.clientHeight;
    Rn.dpr = dpr; Rn.w = w; Rn.h = h;
    Rn.c.width = Math.round(w * dpr); Rn.c.height = Math.round(h * dpr);
    Rn.fog.width = Math.round(w * dpr / 2); Rn.fog.height = Math.round(h * dpr / 2); // half-res fog is plenty and soft
  };

  function makeDot() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return c;
  }
  function makePattern(kind) {
    const key = kind + (Rn.night ? 'n' : 'd');
    if (Rn.patterns[key]) return Rn.patterns[key];
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    if (kind === 'paper') {
      c.width = c.height = 256;
      x.fillStyle = P.paper; x.fillRect(0, 0, 256, 256);
      const r = U.rng(42);
      for (let i = 0; i < 2600; i++) { // fibres & specks
        x.fillStyle = Rn.night ? `rgba(255,240,200,${r() * 0.035})` : `rgba(90,64,30,${r() * 0.07})`;
        x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1);
      }
      for (let i = 0; i < 26; i++) {
        x.fillStyle = Rn.night ? 'rgba(0,0,0,0.10)' : `rgba(150,110,50,${0.02 + r() * 0.04})`;
        x.beginPath(); x.arc(r() * 256, r() * 256, 6 + r() * 26, 0, 7); x.fill();
      }
    } else if (kind === 'hatch' || kind === 'field' || kind === 'cross') {
      c.width = c.height = 16;
      x.strokeStyle = kind === 'field' ? P.fieldLine : kind === 'cross' ? P.red : P.hatch;
      x.lineWidth = kind === 'cross' ? 1.2 : 1;
      x.beginPath(); x.moveTo(0, 16); x.lineTo(16, 0); x.moveTo(-4, 4); x.lineTo(4, -4); x.moveTo(12, 20); x.lineTo(20, 12);
      if (kind === 'cross') { x.moveTo(0, 0); x.lineTo(16, 16); }
      x.stroke();
    } else if (kind === 'orchard') {
      c.width = c.height = 16;
      x.fillStyle = Rn.night ? 'rgba(157,174,94,0.35)' : 'rgba(80,95,40,0.45)';
      x.beginPath(); x.arc(4, 4, 2, 0, 7); x.arc(12, 12, 2, 0, 7); x.fill();
    } else if (kind === 'water') {
      c.width = 24; c.height = 12;
      x.strokeStyle = Rn.night ? 'rgba(111,163,162,0.35)' : 'rgba(79,125,124,0.45)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(0, 6); x.quadraticCurveTo(6, 2, 12, 6); x.quadraticCurveTo(18, 10, 24, 6); x.stroke();
    }
    const pat = Rn.ctx.createPattern(c, 'repeat');
    Rn.patterns[key] = pat;
    return pat;
  }
  function worldPattern(kind, metersPerTile) {
    const pat = makePattern(kind);
    const tile = kind === 'paper' ? 256 : kind === 'water' ? 24 : 16;
    try { pat.setTransform(new DOMMatrix().scale(metersPerTile / tile)); } catch (e) { /* older browsers */ }
    return pat;
  }

  // ---------- camera ----------
  function setWorld(ctx, dprK) {
    const C = Rn.cam, s = C.scale * dprK, cos = Math.cos(C.rot), sin = Math.sin(C.rot);
    const a = s * cos, b = s * sin, c = -s * sin, d = s * cos;
    const cx = Rn.w * 0.5 * dprK, cy = Rn.h * 0.54 * dprK;
    ctx.setTransform(a, b, c, d, cx - (a * C.x + c * C.y), cy - (b * C.x + d * C.y));
  }
  Rn.w2s = function (x, y) {
    const C = Rn.cam, s = C.scale, cos = Math.cos(C.rot), sin = Math.sin(C.rot);
    const dx = x - C.x, dy = y - C.y;
    return [Rn.w * 0.5 + s * (cos * dx - sin * dy), Rn.h * 0.54 + s * (sin * dx + cos * dy)];
  };
  Rn.s2w = function (sx, sy) {
    const C = Rn.cam, s = C.scale, cos = Math.cos(-C.rot), sin = Math.sin(-C.rot);
    const dx = (sx - Rn.w * 0.5) / s, dy = (sy - Rn.h * 0.54) / s;
    return [C.x + cos * dx - sin * dy, C.y + sin * dx + cos * dy];
  };
  Rn.zoom = function (k) { Rn.cam.targetScale = U.clamp(Rn.cam.targetScale * k, 0.55, 7); };
  Rn.viewRadius = () => Math.hypot(Rn.w, Rn.h) / Rn.cam.scale / 1.6 + 30;

  // ---------- icons (drawn in local units, r = token radius) ----------
  const ICON = {
    wood(x, r, col) { // gold ingot (internal key "wood")
      x.fillStyle = col; x.strokeStyle = P.ink; x.lineWidth = r * 0.08; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(-r * 0.55, r * 0.3); x.lineTo(-r * 0.35, -r * 0.2); x.lineTo(r * 0.35, -r * 0.2); x.lineTo(r * 0.55, r * 0.3); x.closePath(); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(-r * 0.35, -r * 0.2); x.lineTo(-r * 0.22, r * 0.3); x.moveTo(r * 0.35, -r * 0.2); x.lineTo(r * 0.22, r * 0.3); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = r * 0.07;
      x.beginPath(); x.moveTo(-r * 0.2, -r * 0.08); x.lineTo(r * 0.1, -r * 0.08); x.stroke();
    },
    food(x, r, col) { // stack of silver coins (internal key "food")
      x.strokeStyle = P.ink; x.lineWidth = r * 0.07;
      for (let i = 0; i < 3; i++) {
        const y = r * 0.35 - i * r * 0.22;
        x.fillStyle = col;
        x.beginPath(); x.rect(-r * 0.42, y, r * 0.84, r * 0.1); x.fill();
        x.beginPath(); x.moveTo(-r * 0.42, y); x.lineTo(-r * 0.42, y + r * 0.1); x.moveTo(r * 0.42, y); x.lineTo(r * 0.42, y + r * 0.1); x.stroke();
        x.beginPath(); x.ellipse(0, y + r * 0.1, r * 0.42, r * 0.15, 0, 0, Math.PI); x.stroke();
        x.beginPath(); x.ellipse(0, y, r * 0.42, r * 0.15, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      }
      x.strokeStyle = 'rgba(255,255,255,0.65)'; x.beginPath(); x.ellipse(0, r * 0.35 - 2 * r * 0.22, r * 0.22, r * 0.07, 0, 0, Math.PI * 2); x.stroke();
    },
    iron(x, r, col) { // cut diamond (internal key "iron")
      x.fillStyle = col; x.strokeStyle = P.ink; x.lineWidth = r * 0.08; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(-r * 0.3, -r * 0.4); x.lineTo(r * 0.3, -r * 0.4); x.lineTo(r * 0.55, -r * 0.12); x.lineTo(0, r * 0.55); x.lineTo(-r * 0.55, -r * 0.12); x.closePath(); x.fill(); x.stroke();
      x.lineWidth = r * 0.05;
      x.beginPath(); x.moveTo(-r * 0.55, -r * 0.12); x.lineTo(r * 0.55, -r * 0.12);
      x.moveTo(-r * 0.3, -r * 0.4); x.lineTo(-r * 0.15, -r * 0.12); x.lineTo(0, r * 0.55); x.lineTo(r * 0.15, -r * 0.12); x.lineTo(r * 0.3, -r * 0.4);
      x.moveTo(-r * 0.15, -r * 0.12); x.lineTo(0, -r * 0.4); x.lineTo(r * 0.15, -r * 0.12); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.moveTo(-r * 0.27, -r * 0.35); x.lineTo(-r * 0.12, -r * 0.35); x.lineTo(-r * 0.2, -r * 0.17); x.closePath(); x.fill();
    },
    market(x, r, col) { // sealed crate
      x.fillStyle = col; x.strokeStyle = P.ink; x.lineWidth = r * 0.08;
      x.beginPath(); x.rect(-r * 0.48, -r * 0.4, r * 0.96, r * 0.8); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(-r * 0.48, -r * 0.4); x.lineTo(r * 0.48, r * 0.4); x.moveTo(r * 0.48, -r * 0.4); x.lineTo(-r * 0.48, r * 0.4); x.stroke();
      x.fillStyle = P.red; x.beginPath(); x.arc(0, 0, r * 0.2, 0, 7); x.fill(); x.stroke();
    },
  };
  Rn.ICON = ICON;
  // resource colour by internal key: food=silver, wood=gold, iron=diamond
  Rn.resCol = (k, pal) => { const p = pal || P; return p[(W.RES_TYPES[k] || {}).color] || p[k]; };

  // wooden game pieces
  function piece(x, tier, col, s) {
    x.save();
    x.fillStyle = 'rgba(0,0,0,0.25)';
    x.beginPath(); x.ellipse(s * 0.12, s * 0.62, s * 0.62, s * 0.18, 0, 0, 7); x.fill();
    x.fillStyle = col; x.strokeStyle = P.ink; x.lineWidth = s * 0.07; x.lineJoin = 'round';
    x.beginPath();
    if (tier === 1) { // cottage
      x.moveTo(-s * 0.45, s * 0.55); x.lineTo(-s * 0.45, -s * 0.05); x.lineTo(0, -s * 0.5); x.lineTo(s * 0.45, -s * 0.05); x.lineTo(s * 0.45, s * 0.55);
    } else if (tier === 2) { // watchtower
      x.moveTo(-s * 0.3, s * 0.55); x.lineTo(-s * 0.22, -s * 0.45); x.lineTo(-s * 0.4, -s * 0.45); x.lineTo(0, -s * 0.85); x.lineTo(s * 0.4, -s * 0.45); x.lineTo(s * 0.22, -s * 0.45); x.lineTo(s * 0.3, s * 0.55);
    } else { // fortified depot
      x.moveTo(-s * 0.6, s * 0.55); x.lineTo(-s * 0.6, -s * 0.4);
      for (let i = 0; i < 4; i++) { const x0 = -s * 0.6 + i * s * 0.3; x.lineTo(x0, -s * 0.55); x.lineTo(x0 + s * 0.15, -s * 0.55); x.lineTo(x0 + s * 0.15, -s * 0.4); x.lineTo(x0 + s * 0.3, -s * 0.4); }
      x.lineTo(s * 0.6, s * 0.55);
    }
    x.closePath(); x.fill(); x.stroke();
    // wood-grain highlight
    x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = s * 0.05;
    x.beginPath(); x.moveTo(-s * 0.25, s * 0.4); x.lineTo(-s * 0.2, -s * 0.05); x.stroke();
    x.restore();
  }
  Rn.piece = piece;
  function pawn(x, col, s, edge) {
    x.fillStyle = 'rgba(0,0,0,0.28)';
    x.beginPath(); x.ellipse(s * 0.15, s * 0.75, s * 0.55, s * 0.18, 0, 0, 7); x.fill();
    x.fillStyle = col; x.strokeStyle = edge || P.ink; x.lineWidth = s * 0.1;
    x.beginPath(); x.moveTo(-s * 0.5, s * 0.72); x.quadraticCurveTo(-s * 0.45, s * 0.1, -s * 0.15, -s * 0.05); x.lineTo(s * 0.15, -s * 0.05); x.quadraticCurveTo(s * 0.45, s * 0.1, s * 0.5, s * 0.72); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.arc(0, -s * 0.35, s * 0.3, 0, 7); x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.3)'; x.beginPath(); x.arc(-s * 0.1, -s * 0.45, s * 0.09, 0, 7); x.fill();
  }

  // ---------- main draw ----------
  Rn.draw = function () {
    const ctx = Rn.ctx, S = G.S, R = G.R, C = Rn.cam;
    const night = G.isNight();
    if (night !== Rn.night) { Rn.night = night; P = night ? PAL.night : PAL.day; Rn.patterns = {}; Rn.P = P; }
    Rn.P = P;
    // camera follows player smoothly
    const pl = S.player;
    if (!(Rn.freeUntil > performance.now())) { C.x += (pl.x - C.x) * 0.15; C.y += (pl.y - C.y) * 0.15; }
    C.scale += (C.targetScale - C.scale) * 0.18;
    const wantRot = S.settings.northUp ? 0 : -pl.heading - Math.PI / 2;
    C.rot += U.angleDiff(C.rot, wantRot) * 0.08;

    const dpr = Rn.dpr, px = 1 / C.scale; // one CSS pixel in meters
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, Rn.c.width, Rn.c.height);
    setWorld(ctx, dpr);
    const vr = Rn.viewRadius();
    // paper texture anchored to the world
    ctx.fillStyle = worldPattern('paper', 90);
    ctx.fillRect(C.x - vr, C.y - vr, vr * 2, vr * 2);

    // board edge (play area)
    ctx.save();
    ctx.strokeStyle = P.inkSoft; ctx.lineWidth = 2.5 * px; ctx.setLineDash([10 * px, 6 * px]);
    ctx.beginPath(); ctx.arc(0, 0, W.radius, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawAreas(ctx, px);
    drawRoads(ctx, px);
    drawBuildings(ctx, px);

    drawFog(ctx, dpr);
    setWorld(ctx, dpr);

    drawGridSketch(ctx, px, vr);
    drawHexes(ctx, px, vr);
    drawMarkets(ctx, px);
    drawStorm(ctx, px);
    drawDecoy(ctx, px);
    drawFootprints(ctx, px);
    drawPatrols(ctx, px);
    drawRival(ctx, px);
    drawTarget(ctx, px);
    drawPlayer(ctx, px);
    drawFloaters(ctx, px);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLabels(ctx);
    drawVignette(ctx);
  };

  function drawAreas(ctx, px) {
    const A = W.areaPaths;
    const fill = (k, col, pat, m) => {
      if (!A[k]) return;
      ctx.fillStyle = col; ctx.fill(A[k]);
      if (pat) { ctx.fillStyle = worldPattern(pat, m); ctx.fill(A[k]); }
    };
    fill('residential', P.residential);
    fill('industrial', P.industrial, 'hatch', 6);
    fill('cemetery', P.cemetery, 'cross', 5);
    fill('field', P.field, 'field', 7);
    fill('orchard', P.orchard, 'orchard', 6);
    fill('forest', P.forest, 'orchard', 4);
    fill('green', P.green);
    fill('water', P.water, 'water', 10);
    ctx.lineWidth = 1.1 * px; ctx.strokeStyle = P.inkSoft;
    for (const k of ['field', 'orchard', 'forest', 'green', 'industrial']) if (A[k]) ctx.stroke(A[k]);
    if (A.water) { ctx.strokeStyle = P.waterLine; ctx.lineWidth = 1.4 * px; ctx.stroke(A.water); }
    if (W.paths.water) { ctx.strokeStyle = P.waterLine; ctx.lineWidth = Math.max(2.2, 3 * px); ctx.lineCap = 'round'; ctx.stroke(W.paths.water); }
    // trees
    if (W.trees.length && Rn.cam.scale > 1.2) {
      ctx.fillStyle = P.forest; ctx.strokeStyle = P.inkSoft; ctx.lineWidth = 0.8 * px;
      for (const t of W.trees) {
        if (Math.abs(t[0] - Rn.cam.x) > 400 || Math.abs(t[1] - Rn.cam.y) > 400) continue;
        ctx.beginPath(); ctx.arc(t[0], t[1], 2.6, 0, 7); ctx.fill(); ctx.stroke();
      }
    }
  }

  function drawRoads(ctx, px) {
    const Pt = W.paths, RW = W.roadWidth;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const edge = 1.6 * px * 1.4;
    // casings
    ctx.strokeStyle = P.roadEdge;
    for (const g of ['service', 'minor', 'major']) if (Pt[g]) { ctx.lineWidth = RW[g] + edge * 2; ctx.stroke(Pt[g]); }
    ctx.strokeStyle = P.road;
    for (const g of ['service', 'minor', 'major']) if (Pt[g]) { ctx.lineWidth = RW[g]; ctx.stroke(Pt[g]); }
    if (Pt.major) { ctx.strokeStyle = P.roadMajorMark; ctx.lineWidth = Math.max(0.8, 1.6 * px); ctx.setLineDash([6, 5]); ctx.stroke(Pt.major); ctx.setLineDash([]); }
    if (Pt.track) { ctx.strokeStyle = P.track; ctx.lineWidth = Math.max(1.6, 2.2 * px); ctx.setLineDash([5, 3.5]); ctx.stroke(Pt.track); ctx.setLineDash([]); }
    if (Pt.foot) { ctx.strokeStyle = P.inkSoft; ctx.lineWidth = Math.max(0.8, 1.6 * px); ctx.setLineDash([1.2, 2.6]); ctx.stroke(Pt.foot); ctx.setLineDash([]); }
  }

  function drawBuildings(ctx, px) {
    const b = W.paths.buildings;
    ctx.save();
    ctx.translate(1.3, 1.3);
    ctx.fillStyle = P.buildingShadow; ctx.fill(b);
    ctx.restore();
    ctx.fillStyle = P.building; ctx.fill(b);
    if (Rn.cam.scale > 1.4) { ctx.fillStyle = worldPattern('hatch', 3); ctx.fill(b); }
    ctx.strokeStyle = P.ink; ctx.lineWidth = 1.1 * px; ctx.stroke(b);
  }

  function drawFog(ctx, dpr) {
    const f = Rn.fctx, S = G.S;
    const k = 0.5;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, Rn.fog.width, Rn.fog.height);
    f.fillStyle = P.fog; f.fillRect(0, 0, Rn.fog.width, Rn.fog.height);
    setWorld(f, dpr * k);
    f.globalCompositeOperation = 'destination-out';
    const C = Rn.cam, vr = Rn.viewRadius() + 60;
    for (const h in S.explored) {
      const c = W.cells.get(h);
      if (!c || Math.abs(c.x - C.x) > vr || Math.abs(c.y - C.y) > vr) continue;
      f.drawImage(Rn.dot, c.x - 42, c.y - 42, 84, 84);
    }
    const sight = G.CFG.sight * (G.inStorm(S.player.x, S.player.y) ? 0.6 : 1);
    f.drawImage(Rn.dot, S.player.x - sight * 1.2, S.player.y - sight * 1.2, sight * 2.4, sight * 2.4);
    // tower sight
    for (const h in S.outposts) if (S.outposts[h].tier >= 2 && S.outposts[h].fuel > 0) { const c = W.cells.get(h); f.drawImage(Rn.dot, c.x - 90, c.y - 90, 180, 180); }
    f.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(Rn.fog, 0, 0, Rn.c.width, Rn.c.height);
  }

  function visibleCells(vr) {
    const C = Rn.cam, out = [];
    for (const c of W.cells.values()) if (Math.abs(c.x - C.x) < vr && Math.abs(c.y - C.y) < vr) out.push(c);
    return out;
  }

  function drawGridSketch(ctx, px, vr) {
    // faint pencil hex grid across the whole board — the "unprinted" board
    if (Rn.cam.scale < 0.9) return;
    ctx.strokeStyle = P.pencil; ctx.lineWidth = 1 * px;
    const cells = visibleCells(vr);
    Rn._vis = cells;
    for (const c of cells) ctx.stroke(W.hexPath(c.h, 0));
  }

  function tokenR(px) { return Math.max(7, 13 * px); }

  function drawHexes(ctx, px) {
    const S = G.S, R = G.R, here = G.cellHere(), t = R.t;
    const cells = Rn._vis || visibleCells(Rn.viewRadius());
    const tr = tokenR(px);
    for (const c of cells) {
      if (!S.explored[c.h]) continue;
      const rec = S.cells[c.h];
      const own = S.outposts[c.h], rival = S.rivalPosts[c.h], priv = S.privateCells[c.h];
      const isRes = rec && (rec.t === 'wood' || rec.t === 'food' || rec.t === 'iron');
      if (isRes) {
        const col = Rn.resCol(rec.t);
        ctx.globalAlpha = rec.stock > 0 ? 0.24 : 0.1;
        ctx.fillStyle = col; ctx.fill(W.hexPath(c.h, 0.07));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col; ctx.lineWidth = 2.2 * px; ctx.stroke(W.hexPath(c.h, 0.07));
      } else {
        ctx.strokeStyle = P.inkSoft; ctx.lineWidth = 0.8 * px;
        ctx.setLineDash([3 * px, 3 * px]); ctx.stroke(W.hexPath(c.h, 0.03)); ctx.setLineDash([]);
      }
      if (priv) {
        ctx.fillStyle = worldPattern('cross', 4); ctx.globalAlpha = 0.5; ctx.fill(W.hexPath(c.h, 0.04)); ctx.globalAlpha = 1;
        ctx.strokeStyle = P.red; ctx.lineWidth = 2 * px; ctx.stroke(W.hexPath(c.h, 0.04));
      }
      if (own || rival) {
        const col = own ? P.player : P[G.RIVAL_NAMES[rival.who].color];
        ctx.strokeStyle = col; ctx.lineWidth = 4 * px; ctx.stroke(W.hexPath(c.h, 0.12));
      }
      if (c.h === here) { ctx.strokeStyle = P.ink; ctx.lineWidth = 2.4 * px; ctx.stroke(W.hexPath(c.h, 0.0)); }

      // token / piece
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-Rn.cam.rot);
      if (own || rival) {
        const col = own ? P.player : P[G.RIVAL_NAMES[rival.who].color];
        piece(ctx, own ? own.tier : rival.tier, col, tr * 1.15);
        if (own) { // candle (maintenance) bar under the piece
          const f = U.clamp(own.fuel / 72, 0, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-tr * 0.9, tr * 1.0, tr * 1.8, tr * 0.22);
          ctx.fillStyle = own.fuel <= 0 ? P.red : f < 0.25 ? P.food : P.wood; ctx.fillRect(-tr * 0.9, tr * 1.0, tr * 1.8 * Math.max(f, 0.04), tr * 0.22);
          if (own.fuel > 0) { // flame
            const fl = 0.8 + Math.sin(t * 9 + c.x) * 0.15;
            ctx.fillStyle = '#E8A23A'; ctx.beginPath(); ctx.ellipse(-tr * 0.9 + tr * 1.8 * Math.max(f, 0.04), tr * 0.92, tr * 0.1, tr * 0.2 * fl, 0, 0, 7); ctx.fill();
          }
        }
      } else if (rec && rec.t && rec.t !== 'market') {
        const kind = rec.t;
        const dim = isRes && rec.stock <= 0;
        ctx.globalAlpha = dim ? 0.45 : 1;
        // cardboard token
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(tr * 0.1, tr * 0.14, tr, 0, 7); ctx.fill();
        ctx.fillStyle = P.paper2; ctx.strokeStyle = P.ink; ctx.lineWidth = tr * 0.09;
        ctx.beginPath(); ctx.arc(0, 0, tr, 0, 7); ctx.fill(); ctx.stroke();
        if (rec.rare > 0) { // gold rim + glint
          ctx.strokeStyle = P.food; ctx.lineWidth = tr * 0.2; ctx.beginPath(); ctx.arc(0, 0, tr * 1.12, 0, 7); ctx.stroke();
          const a = t * 1.6;
          ctx.fillStyle = '#FFF4C2'; ctx.beginPath(); ctx.arc(Math.cos(a) * tr * 1.12, Math.sin(a) * tr * 1.12, tr * 0.14, 0, 7); ctx.fill();
        }
        if (ICON[kind]) ICON[kind](ctx, tr * 0.95, Rn.resCol(kind));
        if (isRes && rec.max) { // stock pips
          for (let i = 0; i < rec.max; i++) {
            const a = Math.PI * 0.5 + (i - (rec.max - 1) / 2) * 0.32;
            ctx.fillStyle = i < rec.stock ? P.ink : 'transparent'; ctx.strokeStyle = P.ink; ctx.lineWidth = tr * 0.05;
            ctx.beginPath(); ctx.arc(Math.cos(a) * tr * 0.78, Math.sin(a) * tr * 0.78, tr * 0.08, 0, 7); ctx.fill(); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }

  function drawMarkets(ctx, px) {
    const R = G.R, tr = tokenR(px) * 1.25, t = R.t;
    for (const m of W.markets) {
      ctx.fillStyle = P.market; ctx.globalAlpha = 0.18; ctx.fill(W.hexPath(m.h, 0.04)); ctx.globalAlpha = 1;
      ctx.strokeStyle = P.market; ctx.lineWidth = 3.2 * px; ctx.stroke(W.hexPath(m.h, 0.04));
      // extraction radius
      ctx.strokeStyle = P.market; ctx.lineWidth = 1.4 * px; ctx.setLineDash([5 * px, 4 * px]);
      ctx.beginPath(); ctx.arc(m.x, m.y, G.CFG.extractRadius, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(-Rn.cam.rot);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(tr * 0.1, tr * 0.14, tr, 0, 7); ctx.fill();
      ctx.fillStyle = P.paper2; ctx.strokeStyle = P.market; ctx.lineWidth = tr * 0.14;
      ctx.beginPath(); ctx.arc(0, 0, tr, 0, 7); ctx.fill(); ctx.stroke();
      ICON.market(ctx, tr * 0.85, P.market);
      ctx.restore();
    }
    if (R.raid) { // fuse burning around the rival hex
      const c = W.cells.get(R.raid.h), f = R.raid.t / R.raid.dur;
      ctx.strokeStyle = P.red; ctx.lineWidth = 4 * px; ctx.setLineDash([6 * px, 4 * px]); ctx.lineDashOffset = -t * 20 * px;
      ctx.beginPath(); ctx.arc(c.x, c.y, 26, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    const X = R.extract;
    if (X) { // progress ring in the world
      const f = X.t / X.dur;
      ctx.strokeStyle = P.red; ctx.lineWidth = 5 * px; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(X.m.x, X.m.y, G.CFG.extractRadius, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      const pulse = (t % 1.5) / 1.5;
      ctx.strokeStyle = P.market; ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2 * px;
      ctx.beginPath(); ctx.arc(X.m.x, X.m.y, G.CFG.extractRadius * (0.3 + pulse * 0.9), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function drawStorm(ctx, px) {
    const s = G.R.storm;
    if (!s) return;
    const t = G.R.t;
    ctx.save();
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.clip();
    ctx.fillStyle = Rn.night ? 'rgba(80,100,120,0.22)' : 'rgba(70,90,110,0.16)'; ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    ctx.strokeStyle = Rn.night ? 'rgba(160,190,210,0.4)' : 'rgba(40,60,85,0.38)'; ctx.lineWidth = 1.2 * px;
    const off = (t * 22) % 14;
    ctx.beginPath();
    for (let i = -s.r * 2; i < s.r * 2; i += 7) { ctx.moveTo(s.x + i + off, s.y - s.r); ctx.lineTo(s.x + i + off - s.r * 0.5, s.y + s.r); }
    ctx.stroke();
    ctx.restore();
    // front line (thick wavy edge)
    ctx.strokeStyle = Rn.night ? 'rgba(160,190,210,0.7)' : 'rgba(40,60,85,0.7)'; ctx.lineWidth = 3 * px;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, rr = s.r + Math.sin(a * 9 + t * 0.7 + s.seed) * 4; const x = s.x + Math.cos(a) * rr, y = s.y + Math.sin(a) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }

  function drawDecoy(ctx, px) {
    const d = G.R.decoy;
    if (!d) return;
    const t = G.R.t;
    for (let i = 0; i < 3; i++) {
      const p = ((t - d.born) * 0.6 + i / 3) % 1;
      ctx.strokeStyle = P.red; ctx.globalAlpha = (1 - p) * 0.7; ctx.lineWidth = 2 * px; ctx.setLineDash([4 * px, 3 * px]);
      ctx.beginPath(); ctx.arc(d.x, d.y, 6 + p * 40, 0, 7); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(-Rn.cam.rot);
    ICON.market(ctx, tokenR(px) * 0.8, P.paperShade);
    ctx.fillStyle = P.ink; ctx.font = `bold ${tokenR(px) * 0.9}px "Suez One", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, -tokenR(px) * 1.2);
    ctx.restore();
  }

  function drawFootprints(ctx, px) {
    const R = G.R;
    ctx.fillStyle = P.inkSoft;
    for (const f of R.footprints) {
      const age = R.t - f.t;
      if (age > 40) continue;
      ctx.globalAlpha = Math.max(0, 0.5 - age / 80);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
      ctx.beginPath(); ctx.ellipse(0, f.s * 0.45, 0.5, 0.22, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  G.patrolVisible = function (p) {
    const S = G.S, R = G.R;
    if (R.radarUntil > R.t) return true;
    if (U.dist2(p.x, p.y, S.player.x, S.player.y) < G.CFG.sight * (G.inStorm(S.player.x, S.player.y) ? 0.6 : 1)) return true;
    for (const h in S.outposts) {
      const o = S.outposts[h];
      if (o.tier >= 2 && o.fuel > 0) { const c = W.cells.get(h); if (U.dist2(c.x, c.y, p.x, p.y) < 160) return true; }
    }
    return false;
  };

  function drawPatrols(ctx, px) {
    const R = G.R, tr = tokenR(px);
    for (const p of R.patrols) {
      const vis = G.patrolVisible(p);
      if (!vis) continue;
      const range = G.coneRange(p), dir = G.coneDir(p);
      const hot = p.state === 'chase' || p.seen;
      // lantern cone (watercolour wash)
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, range);
      const col = hot ? '190,40,30' : P.lantern;
      g.addColorStop(0, `rgba(${col},0.55)`); g.addColorStop(0.7, `rgba(${col},0.22)`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, range, dir - G.CONE_HALF, dir + G.CONE_HALF); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = hot ? P.red : `rgba(${P.lantern},0.8)`; ctx.lineWidth = 1.2 * px; ctx.setLineDash([3 * px, 3 * px]);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, range, dir - G.CONE_HALF, dir + G.CONE_HALF); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-Rn.cam.rot);
      pawn(ctx, Rn.night ? '#6E6A55' : '#7C7453', tr * 0.95);
      // lantern
      ctx.fillStyle = `rgba(${P.lantern},1)`; ctx.beginPath(); ctx.arc(tr * 0.55, -tr * 0.1, tr * 0.18, 0, 7); ctx.fill();
      if (p.alert > 0.02) { // alert arc + mark
        ctx.strokeStyle = P.red; ctx.lineWidth = tr * 0.16;
        ctx.beginPath(); ctx.arc(0, -tr * 0.3, tr * 0.85, -Math.PI / 2, -Math.PI / 2 + p.alert * Math.PI * 2); ctx.stroke();
        ctx.fillStyle = P.red; ctx.font = `bold ${tr * 1.1}px "Suez One", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(p.state === 'chase' ? '!' : '?', 0, -tr * 1.35);
      }
      ctx.restore();
    }
  }

  function drawRival(ctx, px) {
    const R = G.R, rv = R.rival;
    if (!rv) return;
    const tr = tokenR(px);
    if (R.radarUntil > R.t || U.dist2(rv.x, rv.y, G.S.player.x, G.S.player.y) < 25) {
      ctx.save(); ctx.translate(rv.x, rv.y); ctx.rotate(-Rn.cam.rot); pawn(ctx, P[rv.color], tr * 0.95); ctx.restore();
      return;
    }
    if (!rv.ping) return;
    const age = R.t - rv.ping.t, a = Math.max(0, 1 - age / 12);
    ctx.globalAlpha = 0.25 + a * 0.6;
    ctx.strokeStyle = P[rv.color]; ctx.lineWidth = 2 * px; ctx.setLineDash([2 * px, 4 * px]);
    ctx.beginPath(); ctx.arc(rv.ping.x, rv.ping.y, 30, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(rv.ping.x, rv.ping.y); ctx.rotate(-Rn.cam.rot);
    ctx.fillStyle = P[rv.color];
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse((i % 2 ? 3 : -3), 10 - i * 6, 1.4, 2.4, 0, 0, 7); ctx.fill(); }
    ctx.font = `bold ${tr * 1.2}px "Suez One", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, -tr * 1.4);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTarget(ctx, px) {
    const t = G.R.target, pl = G.S.player;
    if (!t) return;
    ctx.strokeStyle = P.player; ctx.lineWidth = 2 * px; ctx.setLineDash([2 * px, 5 * px]); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.lineTo(t[0], t[1]); ctx.stroke(); ctx.setLineDash([]);
    const s = 9 * px;
    ctx.lineWidth = 3 * px;
    ctx.beginPath(); ctx.moveTo(t[0] - s, t[1] - s); ctx.lineTo(t[0] + s, t[1] + s); ctx.moveTo(t[0] + s, t[1] - s); ctx.lineTo(t[0] - s, t[1] + s); ctx.stroke();
  }

  function drawPlayer(ctx, px) {
    const S = G.S, R = G.R, pl = S.player, tr = tokenR(px), heat = G.heat();
    // sight ring
    ctx.strokeStyle = P.player; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.2 * px; ctx.setLineDash([6 * px, 6 * px]);
    ctx.beginPath(); ctx.arc(pl.x, pl.y, G.CFG.sight * (G.inStorm(pl.x, pl.y) ? 0.6 : 1), 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    // heat pulse
    if (heat > 30) {
      const ph = (R.t * (0.6 + heat / 80)) % 1;
      ctx.strokeStyle = P.red; ctx.globalAlpha = (1 - ph) * (heat / 110); ctx.lineWidth = 3 * px;
      ctx.beginPath(); ctx.arc(pl.x, pl.y, tr * (1 + ph * 3), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (Rn.night) { // lamp glow
      const g = ctx.createRadialGradient(pl.x, pl.y, 0, pl.x, pl.y, 45);
      g.addColorStop(0, 'rgba(255,200,110,0.22)'); g.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pl.x, pl.y, 45, 0, 7); ctx.fill();
    }
    // heading pointer
    ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(pl.heading);
    ctx.fillStyle = P.player; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(tr * 2.0, 0); ctx.lineTo(tr * 1.2, -tr * 0.5); ctx.lineTo(tr * 1.2, tr * 0.5); ctx.closePath(); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(-Rn.cam.rot);
    if (R.immune > 0) { ctx.strokeStyle = P.food; ctx.lineWidth = tr * 0.12; ctx.setLineDash([tr * 0.3, tr * 0.2]); ctx.beginPath(); ctx.arc(0, 0, tr * 1.5, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    pawn(ctx, P.player, tr * 1.15, Rn.night ? '#0E1A30' : P.ink);
    ctx.restore();
  }

  function drawFloaters(ctx, px) {
    for (const f of G.R.floaters) {
      const s = Rn.w2s(f.x, f.y);
      f.sx = s[0]; f.sy = s[1];
    }
  }

  function drawLabels(ctx) {
    const S = G.S;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (Rn.cam.scale > 1.3) {
      for (const L of W.labels) {
        const h = W.cellAt(L.x, L.y);
        if (!S.explored[h]) continue;
        const [sx, sy] = Rn.w2s(L.x, L.y);
        if (sx < -80 || sy < -40 || sx > Rn.w + 80 || sy > Rn.h + 40) continue;
        ctx.save(); ctx.translate(sx, sy);
        if (L.kind === 'street') {
          let a = L.ang + Rn.cam.rot;
          while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI;
          ctx.rotate(a);
          ctx.font = '700 17px "Amatic SC", "Frank Ruhl Libre", serif';
          ctx.lineWidth = 3.5; ctx.strokeStyle = P.road; ctx.strokeText(L.text, 0, 0);
          ctx.fillStyle = P.ink; ctx.fillText(L.text, 0, 0);
        } else {
          ctx.font = '13px "Frank Ruhl Libre", serif';
          ctx.lineWidth = 3; ctx.strokeStyle = P.paper2; ctx.strokeText(L.text, 0, 20);
          ctx.fillStyle = P.inkSoft; ctx.fillText(L.text, 0, 20);
        }
        ctx.restore();
      }
    }
    // market names always (they are printed on the board)
    for (const m of W.markets) {
      const [sx, sy] = Rn.w2s(m.x, m.y);
      if (sx < -80 || sy < -40 || sx > Rn.w + 80 || sy > Rn.h + 40) continue;
      ctx.font = '15px "Suez One", serif';
      const text = m.code + ' · ' + m.name;
      const w = ctx.measureText(text).width + 14;
      const y = sy + tokenR(1 / Rn.cam.scale) * 1.25 * Rn.cam.scale + 16;
      ctx.fillStyle = P.market; ctx.fillRect(sx - w / 2, y - 11, w, 22);
      ctx.fillStyle = P.paper2; ctx.fillText(text, sx, y + 1);
    }
  }

  function drawVignette(ctx) {
    const w = Rn.w, h = Rn.h, heat = G.heat(), t = G.R.t;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, P.vignette);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (heat > 55) { // scorched paper edges
      const k = (heat - 55) / 45, fl = 0.85 + Math.sin(t * 7) * 0.08 + Math.sin(t * 13) * 0.05;
      const g2 = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * (0.62 - k * 0.22), w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g2.addColorStop(0, 'rgba(0,0,0,0)');
      g2.addColorStop(0.6, `rgba(155,35,24,${0.25 * k * fl})`);
      g2.addColorStop(1, `rgba(40,14,6,${0.75 * k * fl})`);
      ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
    }
  }

  TH.Rn = Rn;
})(window.TH);
