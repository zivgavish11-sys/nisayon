/* TERRA-HEX · game.js — state, run loop, heat, patrols, storms, rival, extraction, outposts, season */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const U = TH.U, W = TH.W, A = TH.Audio;
  const G = {};
  const SAVE_KEY = 'terrahex.hulata.v1';
  const DAY = 86400000;

  // ---------------- tuning ----------------
  G.CFG = {
    bagCap: 12,
    sight: 70,            // reveal radius (m)
    walk: 1.4, run: 3.2,  // m/s in simulation
    collectEvery: 2.2,    // s between auto-collect ticks inside a resource hex
    regenMin: 6,          // minutes per stock unit regrowth
    extractTime: 60, safehouseTime: 30, extractRadius: 38,
    seasonDays: 14,
    heat: { common: 3, rare: 14 },
    rareMult: 5, // a rare item is worth 5× its resource's value
  };
  G.OUTPOSTS = [
    null,
    { name: 'טירה', cost: { wood: 4, food: 2 }, prod: 6, pts: 5, desc: 'מייצרת 6 יחידות ביום אל הכספת.' },
    { name: 'מגדל תצפית', cost: { wood: 6, iron: 3 }, prod: 10, pts: 9, desc: 'מייצר 10 ביום וחושף שומרים ברדיוס 160 מ׳, גם בערפל.' },
    { name: 'בסיס', cost: { iron: 6, wood: 4, food: 4 }, prod: 16, pts: 15, desc: 'מייצר 16 ביום ומשמש נקודת הפקדה פרטית של 30 שניות בלבד.' },
  ];
  G.TOOLS = {
    radar: { name: 'מכ״ם סריקה', cost: { iron: 2 }, desc: 'חושף את כל השומרים והגנב ל־45 שניות.' },
    decoy: { name: 'פיתיון', cost: { wood: 2, food: 1 }, desc: 'משדר מטען מזויף ל־60 שניות. שומרים וגנבים נמשכים אליו.' },
  };
  const RIVAL_NAMES = [
    { name: 'השועל מהדגה', color: 'rivalA' }, { name: 'אחים כנעני', color: 'rivalB' },
    { name: 'נווה החורש', color: 'rivalC' }, { name: 'ציפורי הביצה', color: 'rivalD' }, { name: 'הקבלן מהמגדל', color: 'rivalE' },
  ];

  // ---------------- state ----------------
  function freshState(prev) {
    const seasonNo = prev ? (prev.seasonNo || 1) + 1 : 1;
    const sp = W.nearestNode(W.start[0], W.start[1], 300) || { x: W.start[0], y: W.start[1] };
    return {
      v: 1,
      seasonNo,
      seasonStart: Date.now(),
      seasonSeed: (U.hash('hulata' + Date.now()) % 100000) + '',
      dayOffset: 0, // debug time travel (days)
      player: { x: sp.x, y: sp.y, heading: -Math.PI / 2 },
      bag: [],
      vault: { wood: 3, food: 3, iron: 1, rare: 0 },
      banked: 0, // total value extracted this season
      explored: {},
      cells: {},
      outposts: {},
      privateCells: prev ? prev.privateCells || {} : {},
      rivalPosts: {},
      stats: { runs: 0, extracted: 0, caught: 0, dist: 0, robbed: 0, bestRun: 0 },
      lastTick: Date.now(),
      log: [],
      history: prev ? (prev.history || []).concat([{ season: prev.seasonNo, score: G.score(prev), rank: G.rank(prev) }]).slice(-6) : [],
      settings: prev ? prev.settings : { sound: true, haptics: true, night: 'auto', northUp: true, mode: 'sim' },
      introSeen: prev ? true : false,
    };
  }

  G.init = function () {
    let s = U.load(SAVE_KEY, null);
    if (!s || s.v !== 1) s = freshState(null);
    G.S = s;
    // saves from before archaeological finds were removed
    s.bag = s.bag.filter((it) => it.q !== 'relic');
    delete s.vault.relic;
    for (const h in s.cells) if (s.cells[h].t === 'cache' || s.cells[h].t === 'dug') delete s.cells[h];
    // runtime (not saved)
    G.R = {
      t: 0, target: null, running: false, patrols: [], storm: null, rival: null, decoy: null,
      radarUntil: 0, extract: null, lastCell: null, collectT: 0, floaters: [], spottedCooldown: 0,
      heatSpike: 0, nextStormCheck: 120, nextPatrolCheck: 0, warnT: {}, gps: null, gpsWatch: null,
      footprints: [], immune: 0, highHeatT: 0, lowHeatT: 0, ev: [],
    };
    seedRivalPosts();
    catchUp();
    reveal(true);
  };

  G.save = function () { U.save(SAVE_KEY, G.S); };
  G.now = () => Date.now() + (G.S.dayOffset || 0) * DAY;
  G.day = () => Math.floor((G.now() - G.S.seasonStart) / DAY) + 1;
  G.seasonLeftMs = () => G.S.seasonStart + G.CFG.seasonDays * DAY - G.now();

  function emit(type, data) { G.R.ev.push({ type, data }); }
  G.drain = function () { const e = G.R.ev; G.R.ev = []; return e; };
  function log(text, kind) { G.S.log.unshift({ t: G.now(), text, kind: kind || 'info' }); G.S.log.length = Math.min(G.S.log.length, 40); }

  // ---------------- items & heat ----------------
  G.itemValue = (it) => W.RES_TYPES[it.r].value * (it.q === 'rare' ? G.CFG.rareMult : 1);
  G.itemHeat = (it) => G.CFG.heat[it.q];
  G.itemName = function (it) {
    const r = W.RES_TYPES[it.r];
    return it.q === 'rare' ? r.rareHe : r.he;
  };
  G.bagValue = () => G.S.bag.reduce((s, it) => s + G.itemValue(it), 0);
  G.heat = function () {
    const base = G.S.bag.reduce((s, it) => s + G.itemHeat(it), 0);
    const run = G.R.running ? 6 : 0;
    return U.clamp(base + G.R.heatSpike + run, 0, 100);
  };

  // ---------------- season / time ----------------
  function seedRivalPosts() {
    if (Object.keys(G.S.rivalPosts).length) return;
    const r = U.rng(U.hash('rivals' + G.S.seasonSeed));
    const cells = [...W.cells.values()].filter((c) => !W.marketSet.has(c.h) && U.dist2(c.x, c.y, 0, 0) > W.radius * 0.45);
    for (let i = 0; i < 9 && cells.length; i++) {
      const c = cells.splice(Math.floor(r() * cells.length), 1)[0];
      G.S.rivalPosts[c.h] = { who: i % RIVAL_NAMES.length, tier: 1 + Math.floor(r() * 2) };
    }
  }
  // rivals' simulated scores — grow with season time, deterministic per season
  G.rivals = function (state) {
    const s = state || G.S;
    const days = U.clamp((G.now() - s.seasonStart) / DAY, 0, G.CFG.seasonDays);
    return RIVAL_NAMES.map((rv, i) => {
      const r = U.rng(U.hash(s.seasonSeed + rv.name));
      const pace = 14 + r() * 26, burst = r() * 20;
      const posts = Object.values(s.rivalPosts || {}).filter((p) => p.who === i);
      const tiers = posts.reduce((a, p) => a + p.tier, 0);
      const score = Math.round(days * pace * (0.55 + 0.15 * Math.min(3, tiers)) + Math.sqrt(days) * burst + (i === 0 ? 6 : 0));
      return { name: rv.name, color: rv.color, score, outposts: posts.length };
    });
  };
  G.score = function (state) {
    const s = state || G.S;
    const posts = Object.values(s.outposts || {}).reduce((a, o) => a + (o.pts || 0), 0);
    return Math.round((s.banked || 0) + posts + Object.keys(s.explored || {}).length / 8);
  };
  G.rank = function (state) {
    const me = G.score(state);
    return 1 + G.rivals(state).filter((r) => r.score > me).length;
  };
  G.board = function () {
    const rows = G.rivals().map((r) => ({ ...r, me: false }));
    rows.push({ name: 'אתה', score: G.score(), outposts: Object.keys(G.S.outposts).length, me: true, color: 'player' });
    return rows.sort((a, b) => b.score - a.score);
  };

  // offline catch-up: outpost production, fuel burn, decay, stock regen
  function catchUp() {
    const S = G.S, now = G.now();
    let dt = (now - (S.lastTick || now)) / 1000;
    if (dt < 0) dt = 0;
    S.lastTick = now;
    for (const h in S.outposts) {
      const o = S.outposts[h];
      const hours = dt / 3600;
      const fuelHours = Math.min(hours, o.fuel);
      o.fuel = Math.max(0, o.fuel - hours);
      // production while fueled
      o.acc = (o.acc || 0) + (fuelHours / 24) * G.OUTPOSTS[o.tier].prod;
      while (o.acc >= 1) {
        o.acc -= 1;
        const rt = o.res || 'wood';
        S.vault[rt] = (S.vault[rt] || 0) + 1;
        o.produced = (o.produced || 0) + 1;
      }
      // points accrue per fueled day
      o.pts = (o.pts || 0) + (fuelHours / 24) * G.OUTPOSTS[o.tier].pts;
      if (o.fuel <= 0) {
        o.dark = (o.dark || 0) + (hours - fuelHours);
        if (o.dark >= 24) {
          log('המאחז ' + (o.label || '') + ' קרס אחרי יממה בלי תחזוקה.', 'bad');
          delete S.outposts[h];
          emit('collapse', { h });
        }
      } else o.dark = 0;
    }
    // stock regrowth for discovered hexes
    for (const h in S.cells) {
      const c = S.cells[h];
      if (!c.max || c.stock >= c.max) continue;
      c.regen = (c.regen || 0) + dt / (G.CFG.regenMin * 60);
      const add = Math.floor(c.regen);
      if (add > 0) { c.stock = Math.min(c.max, c.stock + add); c.regen -= add; }
    }
    if (G.seasonLeftMs() <= 0) emit('seasonEnd', {});
  }

  G.newSeason = function () {
    const prev = G.S;
    G.S = freshState(prev);
    G.R.patrols = []; G.R.storm = null; G.R.rival = null; G.R.extract = null; G.R.decoy = null;
    seedRivalPosts();
    reveal(true);
    log('עונה ' + G.S.seasonNo + ' נפתחה. המפה נמחקה ושורטטה מחדש.', 'good');
    G.save();
  };
  G.timeTravel = function (days) { G.S.dayOffset = (G.S.dayOffset || 0) + days; catchUp(); G.save(); };
  G.resetAll = function () { U.remove(SAVE_KEY); G.S = freshState(null); G.S.introSeen = true; G.R.patrols = []; G.R.extract = null; seedRivalPosts(); reveal(true); G.save(); };

  // ---------------- discovery (lazy generation) ----------------
  function reveal(silent) {
    const P = G.S.player, S = G.S;
    const sight = G.CFG.sight * (G.inStorm(P.x, P.y) ? 0.6 : 1);
    const here = W.cellAt(P.x, P.y);
    let fresh = 0;
    const disk = h3.gridDisk(here, 3);
    for (const h of disk) {
      const c = W.cells.get(h);
      if (!c || S.explored[h]) continue;
      if (U.dist2(c.x, c.y, P.x, P.y) > sight) continue;
      S.explored[h] = 1;
      if (!S.cells[h]) {
        const rec = W.generate(h, S.seasonSeed); // generated now, saved forever (this season)
        if (rec && rec.t) S.cells[h] = rec;
      }
      fresh++;
    }
    if (fresh && !silent) { emit('reveal', { n: fresh }); ordersOnReveal(fresh); }
  }

  // ---------------- movement ----------------
  G.setTarget = function (x, y) {
    if (G.S.settings.mode !== 'sim') return;
    if (U.dist2(x, y, 0, 0) > W.radius + 60) { emit('toast', { text: 'מחוץ לגבולות הלוח — המשחק מתרחש בחולתה וסביבתה.' }); return; }
    G.R.target = [x, y];
  };
  G.stop = function () { G.R.target = null; };
  G.toggleRun = function () { G.R.running = !G.R.running; return G.R.running; };

  G.startGPS = function () {
    if (!navigator.geolocation) { emit('toast', { text: 'הדפדפן לא מאפשר מיקום. נשארים בסימולציה.' }); return false; }
    try {
      G.R.gpsWatch = navigator.geolocation.watchPosition((pos) => {
        const [x, y] = U.toXY(pos.coords.latitude, pos.coords.longitude);
        if (U.dist2(x, y, 0, 0) > W.radius + 300) {
          emit('toast', { text: 'אתה במרחק ' + U.fmtDist(U.dist2(x, y, 0, 0)) + ' מחולתה. חוזרים לסימולציה.' });
          G.stopGPS(); return;
        }
        G.R.gps = { x, y, acc: pos.coords.accuracy, heading: pos.coords.heading };
      }, (err) => {
        emit('toast', { text: 'אין הרשאת מיקום (' + (err.code === 1 ? 'נדחתה' : 'לא זמין') + '). נשארים בסימולציה.' });
        G.stopGPS();
      }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 });
      G.S.settings.mode = 'gps';
      return true;
    } catch (e) { return false; }
  };
  G.stopGPS = function () {
    if (G.R.gpsWatch != null) try { navigator.geolocation.clearWatch(G.R.gpsWatch); } catch (e) { /* */ }
    G.R.gpsWatch = null; G.R.gps = null; G.S.settings.mode = 'sim';
  };

  function movePlayer(dt) {
    const P = G.S.player, R = G.R;
    let moved = 0;
    if (G.S.settings.mode === 'gps' && R.gps) {
      const d = U.dist2(P.x, P.y, R.gps.x, R.gps.y);
      if (d > 0.5) {
        P.heading = Math.atan2(R.gps.y - P.y, R.gps.x - P.x);
        const k = Math.min(1, dt * 2);
        P.x += (R.gps.x - P.x) * k; P.y += (R.gps.y - P.y) * k; moved = d * k;
      }
    } else if (R.target) {
      const dx = R.target[0] - P.x, dy = R.target[1] - P.y, d = Math.hypot(dx, dy);
      const sp = (R.running ? G.CFG.run : G.CFG.walk) * (G.inStorm(P.x, P.y) ? 0.75 : 1);
      if (d < 0.6) { R.target = null; }
      else {
        const step = Math.min(d, sp * dt);
        P.x += (dx / d) * step; P.y += (dy / d) * step; moved = step;
        P.heading = Math.atan2(dy, dx);
      }
    }
    if (moved > 0) {
      G.S.stats.dist += moved;
      R.stepAcc = (R.stepAcc || 0) + moved;
      if (R.stepAcc > 2.2) {
        R.stepAcc = 0; R.footSide = !R.footSide;
        R.footprints.push({ x: P.x, y: P.y, a: P.heading, s: R.footSide ? 1 : -1, t: R.t });
        if (R.footprints.length > 60) R.footprints.shift();
      }
    }
    return moved;
  }

  // ---------------- helpers ----------------
  G.cellHere = () => W.cellAt(G.S.player.x, G.S.player.y);
  G.isPrivate = (h) => !!G.S.privateCells[h];
  G.inStorm = function (x, y) { const s = G.R.storm; return !!(s && U.dist2(x, y, s.x, s.y) < s.r); };
  G.nearestMarket = function () {
    const P = G.S.player;
    let best = null, bd = Infinity;
    const list = W.markets.slice();
    for (const h in G.S.outposts) if (G.S.outposts[h].tier === 3) { const c = W.cells.get(h); list.push({ h, x: c.x, y: c.y, name: 'הבסיס שלך', safe: true }); }
    for (const m of list) { const d = U.dist2(P.x, P.y, m.x, m.y); if (d < bd) { bd = d; best = m; } }
    return best ? { m: best, d: bd } : null;
  };
  G.marketAtPlayer = function () {
    const nm = G.nearestMarket();
    return nm && nm.d <= G.CFG.extractRadius - 6 ? nm.m : null;
  };
  G.canAfford = function (cost) { for (const k in cost) if ((G.S.vault[k] || 0) < cost[k]) return false; return true; };
  function pay(cost) { for (const k in cost) G.S.vault[k] -= cost[k]; }
  G.costText = function (cost) { return Object.keys(cost).map((k) => cost[k] + ' ' + W.RES_TYPES[k].he).join(' · '); };

  // ---------------- collection ----------------
  function collect(dt) {
    const S = G.S, R = G.R, h = G.cellHere();
    const rec = S.cells[h];
    if (h !== R.lastCell) { R.lastCell = h; R.collectT = G.CFG.collectEvery * 0.6; emit('enterCell', { h }); }
    if (!rec || G.isPrivate(h)) return;
    if (G.inStorm(S.player.x, S.player.y)) return;
    if (rec.t === 'wood' || rec.t === 'food' || rec.t === 'iron') {
      if (rec.stock <= 0 || S.bag.length >= G.CFG.bagCap) return;
      R.collectT += dt;
      if (R.collectT >= G.CFG.collectEvery) {
        R.collectT = 0;
        rec.stock--;
        const it = { r: rec.t, q: 'common' };
        S.bag.push(it);
        emit('collect', { it, x: S.player.x, y: S.player.y });
      }
    }
  }
  G.rareHere = function () {
    const rec = G.S.cells[G.cellHere()];
    return rec && rec.rare > 0 && !G.isPrivate(G.cellHere()) ? rec : null;
  };
  G.takeRare = function () {
    const S = G.S, rec = G.rareHere();
    if (!rec) return false;
    if (S.bag.length >= G.CFG.bagCap) { emit('toast', { text: 'התרמיל מלא. זרוק משהו כדי לפנות מקום.' }); return false; }
    rec.rare = 0;
    const it = { r: rec.t, q: 'rare' };
    S.bag.push(it);
    emit('collectRare', { it, x: S.player.x, y: S.player.y });
    G.save();
    return true;
  };
  G.drop = function (idx) {
    const it = G.S.bag.splice(idx, 1)[0];
    if (it) emit('drop', { it });
    G.save();
  };

  // ---------------- extraction ----------------
  G.startExtract = function () {
    const m = G.marketAtPlayer();
    if (!m || G.R.extract) return false;
    if (!G.S.bag.length) { emit('toast', { text: 'התרמיל ריק — אין מה להפקיד. צא לאסוף.' }); return false; }
    const dur = m.safe ? G.CFG.safehouseTime : G.CFG.extractTime;
    G.R.extract = { m, t: 0, dur, out: 0, dispatched: false, lastSec: dur };
    G.S.stats.runs++;
    emit('extractStart', { m, dur });
    return true;
  };
  G.cancelExtract = function (reason) {
    if (!G.R.extract) return;
    const m = G.R.extract.m;
    G.R.extract = null;
    emit('extractFail', { m, reason: reason || 'בוטל' });
  };
  function stepExtract(dt) {
    const X = G.R.extract;
    if (!X) return;
    const P = G.S.player;
    const d = U.dist2(P.x, P.y, X.m.x, X.m.y);
    if (d > G.CFG.extractRadius) {
      X.out += dt;
      if (X.out > 6) { G.cancelExtract('יצאת מהטווח'); return; }
    } else X.out = 0;
    X.t += dt * (X.out > 0 ? 0 : 1);
    const left = X.dur - X.t;
    const sec = Math.ceil(left);
    if (sec !== X.lastSec) { X.lastSec = sec; emit('extractTick', { left: sec }); }
    // the noise draws attention: dispatch a patrol at ~25% in (not for safehouses)
    if (!X.m.safe && !X.dispatched && X.t > X.dur * 0.25) {
      X.dispatched = true;
      const p = spawnPatrol(X.m.x, X.m.y, 170, 260);
      if (p) { setPatrolGoal(p, X.m.x, X.m.y); p.state = 'investigate'; emit('dispatch', {}); }
    }
    if (left <= 0) finishExtract();
  }
  function finishExtract() {
    const S = G.S, X = G.R.extract;
    G.R.extract = null;
    let val = 0, n = S.bag.length;
    const items = S.bag.slice();
    for (const it of S.bag) {
      val += G.itemValue(it);
      if (it.q === 'common') S.vault[it.r] = (S.vault[it.r] || 0) + 1;
      else { S.vault[it.r] = (S.vault[it.r] || 0) + 3; S.vault.rare = (S.vault.rare || 0) + 1; }
    }
    S.bag = [];
    S.banked += val;
    S.stats.extracted++;
    S.stats.bestRun = Math.max(S.stats.bestRun, val);
    G.R.heatSpike = 0;
    log('הוברחו ' + n + ' פריטים דרך ' + X.m.name + ' (+' + val + ' נקודות).', 'good');
    emit('extractDone', { m: X.m, val, n });
    ordersOnExtract(items, X.m, val);
    S.runSpotted = false;
    G.save();
  }

  // ---------------- black-market orders (daily goals) ----------------
  function genOrders(day) {
    const r = U.rng(U.hash(G.S.seasonSeed + ':orders:' + day));
    const types = ['wood', 'food', 'iron'];
    const pool = [];
    const t1 = types[Math.floor(r() * 3)], n1 = 4 + Math.floor(r() * 4);
    pool.push({ k: 'haul', res: t1, n: n1, text: 'הבא ' + n1 + ' ' + W.RES_TYPES[t1].he + ' בהפקדה אחת', rep: 5 + n1, gift: { [t1]: 3 } });
    const mi = Math.floor(r() * W.markets.length), m = W.markets[mi];
    pool.push({ k: 'via', m: m.h, text: 'הפקד משהו דרך ' + m.code + ' · ' + m.name, rep: 8, gift: { iron: 2 } });
    pool.push({ k: 'quiet', text: 'הפקדה שלמה בלי שאף שומר יבחין בך בדרך', rep: 10, gift: { food: 3 } });
    pool.push({ k: 'rare', text: 'הברח פריט נדיר', rep: 12, gift: { wood: 3, iron: 2 } });
    const nm = 14 + Math.floor(r() * 12);
    pool.push({ k: 'map', n: nm, text: 'מפה ' + nm + ' משושים חדשים היום', rep: 6, gift: { wood: 2 } });
    const big = 6 + Math.floor(r() * 4);
    pool.push({ k: 'value', n: big * 2, text: 'הפקדה אחת בשווי ' + big * 2 + ' לפחות', rep: 9, gift: { food: 2, iron: 2 } });
    const list = [];
    while (list.length < 3 && pool.length) list.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    list.forEach((o, i) => { o.id = day + '-' + i; o.done = false; o.prog = 0; });
    return { day, list };
  }
  G.orders = function () {
    const day = U.clamp(G.day(), 1, G.CFG.seasonDays);
    if (!G.S.orders || G.S.orders.day !== day) G.S.orders = genOrders(day);
    return G.S.orders.list;
  };
  function completeOrder(o) {
    o.done = true;
    G.S.banked += o.rep;
    for (const k in o.gift) G.S.vault[k] = (G.S.vault[k] || 0) + o.gift[k];
    log('משימה הושלמה: ' + o.text + ' (+' + o.rep + ' נקודות).', 'good');
    emit('orderDone', { o });
  }
  function ordersOnExtract(items, m, val) {
    for (const o of G.orders()) {
      if (o.done) continue;
      if (o.k === 'haul' && items.filter((i) => i.r === o.res).length >= o.n) completeOrder(o);
      else if (o.k === 'via' && m.h === o.m) completeOrder(o);
      else if (o.k === 'quiet' && !G.S.runSpotted) completeOrder(o);
      else if (o.k === 'rare' && items.some((i) => i.q !== 'common')) completeOrder(o);
      else if (o.k === 'value' && val >= o.n) completeOrder(o);
    }
  }
  function ordersOnReveal(n) {
    for (const o of G.orders()) if (!o.done && o.k === 'map') { o.prog = (o.prog || 0) + n; if (o.prog >= o.n) completeOrder(o); }
  }

  // ---------------- outposts ----------------
  G.outpostOption = function () {
    const h = G.cellHere(), S = G.S;
    if (!W.cells.get(h) || !S.explored[h]) return null;
    if (W.marketSet.has(h)) return { h, blocked: 'אי אפשר לבנות על נקודת הפקדה.' };
    if (G.isPrivate(h)) return { h, blocked: 'זה אזור פרטי — אסור לבנות כאן.' };
    if (S.rivalPosts[h]) return { h, blocked: 'המשושה בשליטת ' + RIVAL_NAMES[S.rivalPosts[h].who].name + '.' };
    const o = S.outposts[h];
    const tier = o ? o.tier + 1 : 1;
    if (tier > 3) return { h, own: o, max: true };
    return { h, own: o, tier, def: G.OUTPOSTS[tier], afford: G.canAfford(G.OUTPOSTS[tier].cost) };
  };
  G.build = function () {
    const opt = G.outpostOption();
    if (!opt || opt.blocked || opt.max) return false;
    if (!opt.afford) { emit('toast', { text: 'חסרים משאבים בכספת: ' + G.costText(opt.def.cost) + '.' }); return false; }
    pay(opt.def.cost);
    const rec = G.S.cells[opt.h];
    const resType = rec && W.RES_TYPES[rec.t] ? rec.t : ['wood', 'food', 'iron'][U.hash(opt.h) % 3];
    const prev = G.S.outposts[opt.h];
    const label = G.placeName(G.S.player.x, G.S.player.y);
    G.S.outposts[opt.h] = { tier: opt.tier, fuel: prev ? Math.max(prev.fuel, 48) : 48, res: resType, built: G.now(), pts: prev ? prev.pts : 0, label, produced: prev ? prev.produced || 0 : 0 };
    log((prev ? 'שודרג' : 'הוקם') + ' ' + opt.def.name + ' ' + label + '.', 'good');
    emit('built', { h: opt.h, tier: opt.tier });
    G.save();
    return true;
  };
  G.refuel = function (h) {
    const o = G.S.outposts[h];
    if (!o) return false;
    if (o.fuel > 48) { emit('toast', { text: 'יש אנרגיה. אפשר למלא עד 72 שעות.' }); }
    if ((G.S.vault.food || 0) < 1) { emit('toast', { text: 'אין כסף בכספת. אנרגיה למאחז עולה כסף.' }); return false; }
    G.S.vault.food -= 1;
    o.fuel = Math.min(72, o.fuel + 24);
    o.dark = 0;
    emit('refuel', { h });
    G.save();
    return true;
  };
  // human place name: street if named, else nearest extraction point, else the village
  G.placeName = function (x, y) {
    const st = G.nearestStreet(x, y);
    if (st) return 'ברחוב ' + st;
    let best = null, bd = 260;
    for (const m of W.markets) { const d = U.dist2(x, y, m.x, m.y); if (d < bd) { bd = d; best = m; } }
    if (best) return bd < 40 ? 'ליד ' + best.name : U.fmtDist(bd) + ' מ' + best.name;
    return y < W.start[1] - 350 ? 'ביסוד המעלה' : 'בחולתה';
  };
  G.nearestStreet = function (x, y) {
    let best = null, bd = 45;
    for (const r of W.roads) {
      if (!r.name) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const d = U.segDist(x, y, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
        if (d < bd) { bd = d; best = r.name; }
      }
    }
    return best;
  };

  // ---------------- sabotage of rival outposts ----------------
  G.rivalHere = function () { const h = G.cellHere(); return G.S.rivalPosts[h] ? { h, post: G.S.rivalPosts[h] } : null; };
  G.startRaid = function () {
    const rh = G.rivalHere();
    if (!rh || G.R.raid || G.R.extract) return false;
    G.R.raid = { h: rh.h, t: 0, dur: 30, lastSec: 30, out: 0 };
    // the owner hears about it and comes for you
    const who = G.RIVAL_NAMES[rh.post.who];
    if (!G.R.rival) {
      const P = G.S.player, a = Math.random() * Math.PI * 2;
      G.R.rival = { x: P.x + Math.cos(a) * 240, y: P.y + Math.sin(a) * 240, goal: [P.x, P.y], ping: null, pingT: 0, name: who.name, color: who.color, cool: 0 };
    }
    emit('raidStart', { name: who.name });
    return true;
  };
  function stepRaid(dt) {
    const X = G.R.raid;
    if (!X) return;
    if (G.cellHere() !== X.h) { X.out += dt; if (X.out > 4) { G.R.raid = null; emit('raidFail', { reason: 'יצאת מהמשושה' }); return; } }
    else { X.out = 0; X.t += dt; }
    const sec = Math.ceil(X.dur - X.t);
    if (sec !== X.lastSec) { X.lastSec = sec; emit('extractTick', { left: sec }); }
    if (X.t >= X.dur) {
      const post = G.S.rivalPosts[X.h];
      G.R.raid = null;
      if (!post) return;
      delete G.S.rivalPosts[X.h];
      const rep = 8 + post.tier * 6;
      G.S.banked += rep;
      G.S.vault.wood = (G.S.vault.wood || 0) + 2 * post.tier;
      G.S.stats.raids = (G.S.stats.raids || 0) + 1;
      const name = G.RIVAL_NAMES[post.who].name;
      log('המאחז של ' + name + ' ' + G.placeName(W.cells.get(X.h).x, W.cells.get(X.h).y) + ' נכבש (+' + rep + ').', 'good');
      emit('raidDone', { name, rep, wood: 2 * post.tier });
      G.save();
    }
  }

  // ---------------- privacy ----------------
  G.togglePrivate = function (h) {
    const S = G.S;
    if (S.privateCells[h]) { delete S.privateCells[h]; G.save(); return true; }
    if (Object.keys(S.privateCells).length >= 3) { emit('toast', { text: 'אפשר לסמן עד 3 משושים פרטיים (בית, עבודה ועוד אחד).' }); return false; }
    if (W.marketSet.has(h) || S.outposts[h]) { emit('toast', { text: 'אי אפשר לסמן נקודת הפקדה או מאחז כאזור פרטי.' }); return false; }
    S.privateCells[h] = 1;
    G.save();
    return true;
  };

  // ---------------- tools (info warfare) ----------------
  G.useTool = function (k) {
    const T = G.TOOLS[k];
    if (!G.canAfford(T.cost)) { emit('toast', { text: 'חסר בכספת: ' + G.costText(T.cost) + '.' }); return false; }
    pay(T.cost);
    if (k === 'radar') { G.R.radarUntil = G.R.t + 45; emit('radar', {}); }
    if (k === 'decoy') {
      const P = G.S.player;
      G.R.decoy = { x: P.x, y: P.y, until: G.R.t + 60, born: G.R.t };
      for (const p of G.R.patrols) if (U.dist2(p.x, p.y, P.x, P.y) < 320) { setPatrolGoal(p, P.x + (Math.random() - 0.5) * 10, P.y + (Math.random() - 0.5) * 10); p.state = 'investigate'; }
      if (G.R.rival) G.R.rival.goal = [P.x, P.y];
      emit('decoy', {});
    }
    G.save();
    return true;
  };

  // ---------------- patrols (PvE) ----------------
  let pid = 0;
  function spawnPatrol(cx, cy, rMin, rMax) {
    const P = G.S.player;
    for (let tries = 0; tries < 20; tries++) {
      const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      const n = W.nearestNode(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 200);
      if (!n || U.dist2(n.x, n.y, P.x, P.y) < 110 || U.dist2(n.x, n.y, 0, 0) > W.radius) continue;
      const p = { id: ++pid, x: n.x, y: n.y, heading: a + Math.PI, path: [], state: 'patrol', alert: 0, sweep: Math.random() * 6, speed: 1.05 + Math.random() * 0.25, lostT: 0 };
      G.R.patrols.push(p);
      newPatrolRoute(p);
      return p;
    }
    return null;
  }
  function setPatrolGoal(p, x, y) {
    const a = W.nearestNode(p.x, p.y), b = W.nearestNode(x, y);
    p.path = W.route(a, b);
    p.path.push([x, y]);
    p.goal = [x, y];
  }
  function newPatrolRoute(p) {
    const P = G.S.player;
    // patrols wander toward the player's general area (keeps them relevant)
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 220;
    const tx = U.clamp(P.x + Math.cos(a) * r, -W.radius, W.radius), ty = U.clamp(P.y + Math.sin(a) * r, -W.radius, W.radius);
    setPatrolGoal(p, tx, ty);
    p.state = 'patrol';
  }
  G.coneRange = function (p) {
    const h = G.heat();
    let r = 30 + h * 0.28;
    if (G.inStorm(p.x, p.y)) r *= 0.5;
    if (G.isNight()) r *= 0.85;
    return r;
  };
  G.CONE_HALF = (34 * Math.PI) / 180;
  G.coneDir = (p) => p.heading + Math.sin(p.sweep) * 0.5;

  function stepPatrols(dt) {
    const R = G.R, P = G.S.player, heat = G.heat();
    // population scales with heat
    R.nextPatrolCheck -= dt;
    const want = Math.min(6, 2 + Math.floor(heat / 22) + (R.extract ? 1 : 0));
    if (R.nextPatrolCheck <= 0) {
      R.nextPatrolCheck = 4;
      if (R.patrols.length < want) spawnPatrol(P.x, P.y, 180, 330);
      // retire far-away patrols
      R.patrols = R.patrols.filter((p) => U.dist2(p.x, p.y, P.x, P.y) < 520 || p.state !== 'patrol');
      while (R.patrols.length > want + 1) R.patrols.shift();
    }
    const priv = G.isPrivate(G.cellHere());
    let closest = Infinity;
    for (const p of R.patrols) {
      p.sweep += dt * (p.state === 'patrol' ? 0.9 : 1.8);
      // movement
      const sp = p.speed * (p.state === 'chase' ? 1.55 : p.state === 'investigate' ? 1.25 : 1);
      if (p.path.length) {
        const tgt = p.path[0];
        const dx = tgt[0] - p.x, dy = tgt[1] - p.y, d = Math.hypot(dx, dy);
        if (d < 0.8) p.path.shift();
        else {
          const st = Math.min(d, sp * dt);
          p.x += (dx / d) * st; p.y += (dy / d) * st;
          const want = Math.atan2(dy, dx);
          p.heading += U.angleDiff(p.heading, want) * Math.min(1, dt * 4);
        }
      } else {
        // arrived: look around then pick a new route
        p.idle = (p.idle || 0) + dt;
        p.heading += dt * 0.6;
        if (p.idle > 3.5) { p.idle = 0; if (p.state === 'chase') p.state = 'investigate'; newPatrolRoute(p); }
      }
      // detection
      const d = U.dist2(p.x, p.y, P.x, P.y);
      closest = Math.min(closest, d);
      const range = G.coneRange(p);
      let seen = false;
      if (!priv && R.immune <= 0 && d < range) {
        const ang = Math.atan2(P.y - p.y, P.x - p.x);
        const inCone = Math.abs(U.angleDiff(G.coneDir(p), ang)) < G.CONE_HALF || d < 6;
        if (inCone && !W.losBlocked(p.x, p.y, P.x, P.y)) seen = true;
      }
      // patrols hear running nearby
      if (!seen && R.running && d < 22 && !priv && R.immune <= 0 && p.state === 'patrol') { p.state = 'investigate'; setPatrolGoal(p, P.x, P.y); }
      p.seen = seen;
      if (seen) {
        const alertTime = Math.max(0.9, 2.2 - heat * 0.011) * (d < 12 ? 0.6 : 1);
        p.alert = Math.min(1, p.alert + dt / alertTime);
        if (p.alert > 0.35 && p.state !== 'chase') { p.state = 'chase'; G.S.runSpotted = true; emit('spotted', { p }); }
        if (p.state === 'chase') { p.goal = [P.x, P.y]; p.path = [[P.x, P.y]]; }
        if (p.alert >= 1) caught(p);
      } else {
        p.alert = Math.max(0, p.alert - dt * 0.35);
        if (p.state === 'chase' && p.alert <= 0.05) { p.state = 'investigate'; p.lostT = 0; emit('lost', {}); }
      }
    }
    if (closest < 70 && !priv) maybeWarn('patrol', 12, { d: closest });
    R.closestPatrol = closest;
  }
  function caught(p) {
    const S = G.S, R = G.R;
    p.alert = 0; p.state = 'patrol'; newPatrolRoute(p);
    R.immune = 20; // grace period
    if (R.extract) G.cancelExtract('נתפסת בזמן ההפקדה');
    if (R.raid) { R.raid = null; emit('raidFail', { reason: 'נתפסת באמצע' }); }
    // confiscate: all rare + half of commons
    const lost = [];
    const keep = [];
    let commons = S.bag.filter((i) => i.q === 'common').length;
    let toTake = Math.ceil(commons / 2);
    for (const it of S.bag) {
      if (it.q !== 'common') lost.push(it);
      else if (toTake > 0) { lost.push(it); toTake--; }
      else keep.push(it);
    }
    S.bag = keep;
    S.stats.caught++;
    S.runSpotted = false;
    R.heatSpike = 0;
    log('נתפסת על ידי שומר. הוחרמו ' + lost.length + ' פריטים.', 'bad');
    emit('caught', { lost });
    G.save();
  }

  // ---------------- storm ----------------
  function stepStorm(dt) {
    const R = G.R, P = G.S.player;
    R.nextStormCheck -= dt;
    if (!R.storm && R.nextStormCheck <= 0) {
      R.nextStormCheck = 240 + Math.random() * 240;
      if (Math.random() < 0.55) {
        const a = Math.random() * Math.PI * 2;
        R.storm = { x: P.x + Math.cos(a) * 520, y: P.y + Math.sin(a) * 520, r: 150 + Math.random() * 60, vx: -Math.cos(a) * 1.9, vy: -Math.sin(a) * 1.9, life: 0, seed: Math.random() * 1000 };
        const dirs = ['מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב', 'צפון', 'צפון־מזרח'];
        const idx = Math.round((((a * 180) / Math.PI + 360) % 360) / 45) % 8;
        emit('stormWarn', { from: dirs[idx] });
      }
    }
    if (R.storm) {
      const s = R.storm;
      s.x += s.vx * dt; s.y += s.vy * dt; s.life += dt;
      const wasIn = s.playerIn;
      s.playerIn = G.inStorm(P.x, P.y);
      if (s.playerIn && !wasIn) emit('stormIn', {});
      if (s.life > 600) R.storm = null;
    }
  }

  // ---------------- rival smuggler (bot standing in for PvP) ----------------
  function stepRival(dt) {
    const R = G.R, P = G.S.player, heat = G.heat();
    if (heat >= 50) R.highHeatT += dt; else R.highHeatT = 0;
    if (heat < 25) R.lowHeatT += dt; else R.lowHeatT = 0;
    if (!R.rival && R.highHeatT > 35 && !R.raid && !G.isPrivate(G.cellHere())) {
      const a = Math.random() * Math.PI * 2;
      const who = RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)];
      R.rival = { x: P.x + Math.cos(a) * 320, y: P.y + Math.sin(a) * 320, goal: [P.x, P.y], ping: null, pingT: 0, name: who.name, color: who.color, cool: 0 };
      emit('rivalPing', { name: who.name, first: true });
    }
    const rv = R.rival;
    if (!rv) return;
    rv.pingT -= dt;
    if (rv.pingT <= 0) {
      rv.pingT = 12;
      rv.goal = R.decoy && R.decoy.until > R.t ? [R.decoy.x, R.decoy.y] : [P.x + (Math.random() - 0.5) * 30, P.y + (Math.random() - 0.5) * 30];
      rv.ping = { x: rv.x + (Math.random() - 0.5) * 50, y: rv.y + (Math.random() - 0.5) * 50, t: R.t };
    }
    const dx = rv.goal[0] - rv.x, dy = rv.goal[1] - rv.y, d = Math.hypot(dx, dy);
    if (d > 1) { const st = Math.min(d, 1.5 * dt); rv.x += (dx / d) * st; rv.y += (dy / d) * st; }
    rv.cool -= dt;
    const dp = U.dist2(rv.x, rv.y, P.x, P.y);
    if (dp < 80) maybeWarn('rival', 20, { d: dp });
    if (dp < 12 && rv.cool <= 0 && !G.isPrivate(G.cellHere())) ambush(rv);
    if (!R.raid && (R.lowHeatT > 30 || dp > 700)) { R.rival = null; emit('rivalGone', {}); }
  }
  function ambush(rv) {
    const S = G.S;
    rv.cool = 90;
    const stolen = [];
    const rares = S.bag.filter((i) => i.q !== 'common');
    const take = rares.length ? rares.slice(0, 2) : S.bag.slice(0, 3);
    for (const it of take) { const i = S.bag.indexOf(it); if (i >= 0) stolen.push(S.bag.splice(i, 1)[0]); }
    S.stats.robbed++;
    if (stolen.length) log('גנב לקח ' + stolen.length + ' פריטים מהתרמיל.', 'bad');
    emit('ambush', { name: rv.name, stolen });
    G.R.rival = null;
    G.save();
  }

  function maybeWarn(kind, every, data) {
    const R = G.R;
    if ((R.warnT[kind] || -99) + every > R.t) return;
    R.warnT[kind] = R.t;
    emit('warn', { kind, ...data });
  }

  G.isNight = function () {
    const m = G.S.settings.night;
    if (m === 'on') return true;
    if (m === 'off') return false;
    const h = new Date().getHours();
    return h >= 19 || h < 6;
  };

  // ---------------- main tick ----------------
  let saveT = 0, minuteT = 0;
  G.tick = function (dt) {
    const R = G.R;
    dt = Math.min(dt, 0.1);
    R.t += dt;
    R.immune = Math.max(0, R.immune - dt);
    R.heatSpike = Math.max(0, R.heatSpike - dt * 0.5);
    const moved = movePlayer(dt);
    if (moved > 0 || R.t < 0.2) reveal(false);
    collect(dt);
    stepExtract(dt);
    stepRaid(dt);
    stepPatrols(dt);
    stepStorm(dt);
    stepRival(dt);
    if (R.decoy && R.decoy.until < R.t) R.decoy = null;
    for (const f of R.floaters) f.age += dt;
    R.floaters = R.floaters.filter((f) => f.age < 1.6);
    saveT += dt; minuteT += dt;
    if (minuteT > 20) { minuteT = 0; catchUp(); }
    if (saveT > 5) { saveT = 0; G.S.lastTick = G.now(); G.save(); }
  };

  G.RIVAL_NAMES = RIVAL_NAMES;
  TH.G = G;
})(window.TH);
