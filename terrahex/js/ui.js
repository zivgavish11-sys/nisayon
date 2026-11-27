/* TERRA-HEX · ui.js — HUD, thumb dock, sheets, the box (base), newspaper, input, main loop */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const U = TH.U, W = TH.W, G = TH.G, Rn = TH.Rn, A = TH.Audio;
  const $ = (id) => document.getElementById(id);
  const UI = {};
  const esc = U.esc;

  const SEAL_ICON = {
    nav: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M20 7 L25 20 L20 17 L15 20Z" fill="currentColor"/><path d="M20 33 L25 20 L20 23 L15 20Z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    extract: '<svg viewBox="0 0 40 40"><rect x="7" y="10" width="26" height="21" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M7 10 L33 31 M33 10 L7 31" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="20.5" r="5" fill="currentColor"/></svg>',
    rare: '<svg viewBox="0 0 40 40"><path d="M20 5 L24 15 L35 16 L26.5 23 L29 34 L20 28 L11 34 L13.5 23 L5 16 L16 15Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>',
    dig: '<svg viewBox="0 0 40 40"><path d="M10 31 L25 16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M22 10 L31 19 L27 23 L18 14Z" fill="currentColor"/><path d="M6 33 h12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    build: '<svg viewBox="0 0 40 40"><path d="M7 33 V18 L20 7 L33 18 V33Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 33 V24 H24 V33" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    fuel: '<svg viewBox="0 0 40 40"><rect x="15" y="17" width="10" height="17" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M20 6 C24 11 24 14 20 15 C16 14 16 11 20 6Z" fill="currentColor"/></svg>',
    cancel: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M14 14 L26 26 M26 14 L14 26" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    raid: '<svg viewBox="0 0 40 40"><path d="M10 30 L24 16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M24 16 C27 12 30 13 31 9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2 2"/><path d="M31 9 L34 5 M31 9 L35 10 M31 9 L29 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="6" y="28" width="9" height="6" fill="currentColor"/></svg>',
    full: '<svg viewBox="0 0 40 40"><path d="M9 14 h22 l-2 19 h-18z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M14 14 c0-6 12-6 12 0" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15 23 h10" stroke="currentColor" stroke-width="2.4"/></svg>',
  };

  // ---------------- boot ----------------
  UI.boot = function () {
    if (!window.h3 || !TH.MAPDATA) {
      document.body.innerHTML = '<p style="padding:24px;font-family:serif">טעינת המשחק נכשלה: ספריית המשושים או נתוני המפה לא נטענו. בדוק חיבור לרשת ורענן.</p>';
      return;
    }
    W.init(TH.MAPDATA);
    G.init();
    A.enabled = G.S.settings.sound; A.haptics = G.S.settings.haptics;
    Rn.init($('map'));
    bindInput();
    bindDock();
    drawBagIcon();
    if (!G.S.introSeen) showIntro(); else $('intro').hidden = true;
    last = performance.now();
    requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { G.S.lastTick = G.now(); G.save(); } else { last = performance.now(); } });
    window.addEventListener('pagehide', () => G.save());
  };

  let last = 0, hudT = 0;
  function loop(ts) {
    const dt = Math.min(0.1, (ts - last) / 1000);
    last = ts;
    keyMove();
    if (!UI.paused) G.tick(dt);
    handleEvents();
    Rn.draw();
    hudT += dt;
    updateFast();
    if (hudT > 0.12) { hudT = 0; updateHUD(); }
    requestAnimationFrame(loop);
  }

  // ---------------- toasts, floaters, stamps ----------------
  function toast(text, kind, ms) {
    const box = $('toasts');
    for (const old of box.children) if (old.textContent === text) old.remove(); // no stacked duplicates
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = text;
    box.prepend(el);
    while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 450); }, ms || 3200);
  }
  UI.toast = toast;
  function floater(x, y, text, rare) {
    const [sx, sy] = Rn.w2s(x, y);
    const el = document.createElement('div');
    el.className = 'floater' + (rare ? ' rare' : '');
    el.textContent = text;
    el.style.left = sx + 'px'; el.style.top = (sy - 26) + 'px';
    $('floaters').appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }
  function stamp(text, small, kind, ms) {
    const box = $('stamp');
    box.innerHTML = '';
    const el = document.createElement('div');
    el.className = 's ' + kind;
    el.textContent = text;
    if (small) { const s = document.createElement('small'); s.textContent = small; el.appendChild(s); }
    box.appendChild(el);
    A.play('stamp'); A.buzz('stamp');
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; }, ms || 1800);
    setTimeout(() => { if (el.parentNode) el.remove(); }, (ms || 1800) + 600);
  }

  // ---------------- game events → senses ----------------
  let scratchT = 0;
  function handleEvents() {
    for (const e of G.drain()) {
      const d = e.data || {};
      switch (e.type) {
        case 'reveal': if (performance.now() - scratchT > 1100) { scratchT = performance.now(); A.play('scratch'); } break;
        case 'collect': floater(d.x, d.y, '+1 ' + G.itemName(d.it)); A.play('coin'); A.buzz('collect'); break;
        case 'collectRare':
          floater(d.x, d.y, '★ ' + G.itemName(d.it), true); A.play('rare'); A.buzz('rareNear');
          toast('נמצא: ' + G.itemName(d.it) + '. שווה ' + G.itemValue(d.it) + ', מעלה חום ב־' + G.itemHeat(d.it) + '.', 'good');
          break;
        case 'enterCell': onEnterCell(d.h); break;
        case 'drop': A.play('paper'); toast('זרקת ' + G.itemName(d.it) + '. החום ירד.'); break;
        case 'extractStart': A.play('stamp'); toast('ההפקדה התחילה. הישאר בתוך העיגול ' + d.dur + ' שניות.', 'good'); break;
        case 'extractTick':
          A.play(d.left % 2 ? 'tick' : 'tock');
          if (d.left % 10 === 0 || d.left <= 5) A.buzz('tick10');
          break;
        case 'dispatch': A.play('alert'); A.buzz('danger'); toast('הרעש משך סיור לנקודה! שים עין על הפנסים.', 'warn', 4200); break;
        case 'extractFail': A.play('caught'); stamp('בוטל', d.reason, 'bad'); break;
        case 'extractDone': A.play('success'); A.buzz('success'); stamp('מאובטח', '+' + d.val + ' מוניטין · ' + d.n + ' פריטים בכספת', 'good', 2400); break;
        case 'spotted': A.play('whistle'); A.buzz('danger'); toast('נחשפת! צא מאור הפנס או הסתתר מאחורי בניין.', 'bad'); break;
        case 'lost': toast('הסיור איבד אותך.', 'good'); break;
        case 'caught': A.play('caught'); A.buzz('caught'); stamp('נתפס', 'הוחרמו ' + d.lost.length + ' פריטים מהתרמיל', 'bad', 2400); break;
        case 'warn':
          if (d.kind === 'patrol') { A.buzz('patrolNear'); toast('סיור במרחק ' + U.fmtDist(d.d) + '.', 'warn'); }
          if (d.kind === 'rival') { A.buzz('rival'); A.play('alert'); toast('צעדים מאחוריך. מישהו קרוב, ' + U.fmtDist(d.d) + '.', 'warn'); }
          break;
        case 'rivalPing': A.buzz('rival'); toast('שמועה בעמק: ' + d.name + ' שמע על המטען שלך ויוצא למארב.', 'warn', 4500); break;
        case 'rivalGone': toast('היריב איבד עניין.', 'good'); break;
        case 'ambush': A.play('caught'); A.buzz('caught'); stamp('מארב!', d.name + ' לקח ' + d.stolen.length + ' פריטים', 'bad', 2400); break;
        case 'stormWarn': A.play('thunder'); toast('סופה מתקרבת מ' + d.from + '. בתוכה אי אפשר לאסוף, אבל גם הפנסים חלשים.', 'warn', 5000); break;
        case 'stormIn': A.play('thunder'); toast('אתה בתוך הסופה. ראות נמוכה, הליכה איטית.', 'warn'); break;
        case 'radar': A.play('radar'); toast('המכ״ם פועל: כל הסיורים גלויים ל־45 שניות.', 'good'); break;
        case 'decoy': A.play('paper'); toast('הפיתיון משדר. הסיורים בדרך אליו.', 'good'); break;
        case 'built': A.play('wood'); A.buzz('stamp'); toast(G.OUTPOSTS[d.tier].name + ' הוצב על הלוח.', 'good'); break;
        case 'refuel': A.play('coin'); toast('הנר מולא ל־24 שעות נוספות.', 'good'); break;
        case 'collapse': toast('מאחז קרס בגלל הזנחה.', 'bad', 4500); break;
        case 'seasonEnd': showSeasonEnd(); break;
        case 'raidStart': A.play('alert'); A.buzz('rival'); toast('החבלה התחילה. הישאר במשושה 30 שניות. ' + d.name + ' כבר בדרך.', 'warn', 4500); break;
        case 'raidFail': A.play('caught'); stamp('נכשל', d.reason, 'bad'); break;
        case 'raidDone': A.play('success'); A.buzz('success'); stamp('פורק', 'המאחז של ' + d.name + ' · +' + d.rep + ' מוניטין', 'good', 2400); break;
        case 'orderDone': setTimeout(() => { A.play('success'); stamp('הזמנה בוצעה', '+' + d.o.rep + ' מוניטין · ' + G.costText(d.o.gift), 'good', 2200); }, 2600); break;
        case 'toast': toast(d.text); break;
      }
    }
  }

  const TYPE_HE = { wood: 'חורשה', food: 'שדה', iron: 'מכרה ברזל', market: 'נקודת הפקדה', cache: 'אתר עתיקות', dug: 'בור חפור' };
  function cellDesc(h) {
    const S = G.S, rec = S.cells[h], c = W.cells.get(h);
    if (!c) return { title: 'מחוץ ללוח', lines: [] };
    if (!S.explored[h]) return { title: 'שטח לא ממופה', lines: ['התקרב כדי לשרטט את המשושה.'] };
    const m = W.markets.find((x) => x.h === h);
    let title = m ? m.code + ' · ' + m.name : rec && rec.t ? TYPE_HE[rec.t] : 'משושה ריק';
    const lines = [];
    if (rec && W.RES_TYPES[rec.t]) lines.push(W.RES_TYPES[rec.t].he + ': ' + rec.stock + ' מתוך ' + rec.max + (rec.rare ? ' · ★ ' + W.RES_TYPES[rec.t].rareHe : ''));
    if (rec && rec.t === 'cache' && rec.rare) lines.push('★ ' + W.RELIC_HE + ' קבור כאן');
    if (S.outposts[h]) lines.push('המאחז שלך: ' + G.OUTPOSTS[S.outposts[h].tier].name);
    if (S.rivalPosts[h]) lines.push('בשליטת ' + G.RIVAL_NAMES[S.rivalPosts[h].who].name);
    if (S.privateCells[h]) lines.push('אזור פרטי: המיקום שלך לא משודר כאן');
    lines.push(G.placeName(c.x, c.y));
    return { title, lines };
  }
  let chipT = null;
  function showChip(h) {
    const d = cellDesc(h);
    const el = $('cellChip');
    if (G.R.extract || G.R.raid) return; // the pocket watch owns that spot
    el.innerHTML = '<b>' + esc(d.title) + '</b>' + (d.lines[0] ? ' · ' + esc(d.lines[0]) : '');
    el.hidden = false; el.style.opacity = '1';
    clearTimeout(chipT);
    chipT = setTimeout(() => { el.style.opacity = '0'; setTimeout(() => (el.hidden = true), 300); }, 2800);
  }
  function onEnterCell(h) {
    const rec = G.S.cells[h];
    if (G.S.explored[h]) showChip(h);
    if (rec && rec.rare > 0 && !G.isPrivate(h)) { A.buzz('rareNear'); A.play('rare'); }
    if (G.isPrivate(h)) toast('נכנסת לאזור פרטי. המיקום שלך לא משודר, ואי אפשר לאסוף כאן.');
  }

  // ---------------- seal (context button) ----------------
  function sealContext() {
    const S = G.S, R = G.R;
    if (R.extract) return { icon: 'cancel', text: 'מפקיד ' + U.fmtClock(R.extract.dur - R.extract.t), act: 'cancel', pulse: false };
    if (R.raid) return { icon: 'raid', text: 'חבלה ' + U.fmtClock(R.raid.dur - R.raid.t), act: 'none', pulse: false };
    const m = G.marketAtPlayer();
    if (m && S.bag.length) return { icon: 'extract', text: m.safe ? 'הפקד (30 ש׳)' : 'הפקד', act: 'extract', pulse: true };
    const rare = G.rareHere();
    if (rare) return { icon: rare.t === 'cache' ? 'dig' : 'rare', text: rare.t === 'cache' ? 'חפור' : 'אסוף נדיר', act: 'rare', pulse: true };
    if (G.rivalHere()) return { icon: 'raid', text: 'חבל במאחז', act: 'raid', pulse: true };
    const own = S.outposts[G.cellHere()];
    if (own && own.fuel < 48 && (S.vault.food || 0) > 0) return { icon: 'fuel', text: 'תחזק', act: 'fuel', pulse: own.fuel < 12 };
    const opt = G.outpostOption();
    if (opt && !opt.blocked && !opt.max && opt.afford && S.cells[opt.h]) return { icon: 'build', text: opt.own ? 'שדרג' : 'בנה מאחז', act: 'build', pulse: false };
    if (S.bag.length >= G.CFG.bagCap) return { icon: 'full', text: 'תרמיל מלא', act: 'nav', pulse: true };
    return { icon: 'nav', text: S.bag.length ? 'להפקדה' : 'נווט', act: 'nav', pulse: false };
  }
  let lastSealKey = '';
  function updateSeal() {
    const c = sealContext();
    UI.sealCtx = c;
    const key = c.icon + '|' + c.text + '|' + c.pulse;
    if (key === lastSealKey) return;
    lastSealKey = key;
    $('sealIcon').innerHTML = SEAL_ICON[c.icon];
    $('sealTxt').textContent = c.text;
    $('seal').classList.toggle('pulse', !!c.pulse);
    $('seal').setAttribute('aria-label', c.text);
  }
  let cancelArm = 0;
  function sealAction() {
    A.unlock();
    const c = UI.sealCtx || sealContext();
    A.play('click');
    if (c.act === 'cancel') {
      if (performance.now() - cancelArm < 2500) { G.cancelExtract('ביטלת בעצמך'); cancelArm = 0; }
      else { cancelArm = performance.now(); toast('לחץ שוב כדי לבטל את ההפקדה.'); }
      return;
    }
    if (c.act === 'none') return;
    if (c.act === 'raid') return G.startRaid();
    if (c.act === 'extract') return G.startExtract();
    if (c.act === 'rare') return G.takeRare();
    if (c.act === 'fuel') return G.refuel(G.cellHere());
    if (c.act === 'build') return openInfo(G.cellHere());
    if (c.act === 'nav') {
      const nm = G.nearestMarket();
      if (!nm) return;
      if (G.S.settings.mode === 'sim') { G.setTarget(nm.m.x, nm.m.y); toast('בדרך אל ' + nm.m.name + ' · ' + U.fmtDist(nm.d) + '.'); }
      else toast('ההפקדה הקרובה: ' + nm.m.name + ', ' + U.fmtDist(nm.d) + '. עקוב אחרי החץ.');
      Rn.freeUntil = 0;
    }
  }

  // ---------------- HUD ----------------
  let lastHeat = -1, lastNight = null;
  function updateHUD() {
    const S = G.S, heat = Math.round(G.heat());
    if (heat !== lastHeat) {
      lastHeat = heat;
      $('tubeFill').style.width = heat + '%';
      $('heatVal').textContent = heat + '%';
      $('bulb').style.background = heat >= 70 ? 'var(--red)' : heat >= 35 ? 'var(--brick)' : 'var(--mustard)';
      $('wanted').classList.toggle('on', heat >= 70);
    }
    const night = G.isNight();
    if (night !== lastNight) {
      lastNight = night;
      document.body.classList.toggle('night', night);
      const m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', night ? '#1E2528' : '#E7DAB8');
    }
    const day = U.clamp(G.day(), 1, G.CFG.seasonDays);
    $('dayNum').textContent = 'יום ' + day;
    $('dayOf').textContent = 'מתוך ' + G.CFG.seasonDays + ' · עונה ' + S.seasonNo;
    const bc = $('bagCount');
    bc.textContent = S.bag.length + '/' + G.CFG.bagCap;
    bc.classList.toggle('full', S.bag.length >= G.CFG.bagCap);
    $('runBadge').hidden = !G.R.running;
    updateSeal();
  }

  function updateFast() {
    // compass follows map rotation
    $('compassSvg').style.transform = 'rotate(' + Rn.cam.rot + 'rad)';
    // edge pointer to nearest extraction point
    const nm = G.nearestMarket(), el = $('edge');
    if (nm) {
      const [sx, sy] = Rn.w2s(nm.m.x, nm.m.y);
      const pad = 46, top = 120, bottom = Rn.h - 170;
      const onScreen = sx > pad && sx < Rn.w - pad && sy > top && sy < bottom;
      if (onScreen) el.hidden = true;
      else {
        el.hidden = false;
        const cx = Rn.w / 2, cy = Rn.h * 0.54, dx = sx - cx, dy = sy - cy;
        const kx = dx > 0 ? (Rn.w - pad - 40 - cx) / dx : (pad + 40 - cx) / dx;
        const ky = dy > 0 ? (bottom - cy) / dy : (top - cy) / dy;
        const k = Math.min(Math.abs(kx), Math.abs(ky));
        el.style.left = (cx + dx * k) + 'px'; el.style.top = (cy + dy * k) + 'px';
        el.querySelector('svg').style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
        const txt = nm.m.code ? nm.m.code + ' · ' + U.fmtDist(nm.d) : 'מחסן · ' + U.fmtDist(nm.d);
        if ($('edgeTxt').textContent !== txt) $('edgeTxt').textContent = txt;
      }
    } else el.hidden = true;
    updateWatch();
  }

  // pocket-watch extraction timer
  let watchBuilt = false;
  function updateWatch() {
    const X = G.R.extract || G.R.raid, el = $('watch');
    if (!X) { if (!el.hidden) el.hidden = true; return; }
    if (!watchBuilt) {
      let ticks = '';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 47 : 43, r2 = 51;
        ticks += `<line x1="${60 + Math.sin(a) * r1}" y1="${74 - Math.cos(a) * r1}" x2="${60 + Math.sin(a) * r2}" y2="${74 - Math.cos(a) * r2}" stroke="currentColor" stroke-width="${i % 5 ? 1 : 2.2}"/>`;
      }
      el.innerHTML = `<svg viewBox="0 0 120 140" style="color:var(--ink)">
        <circle cx="60" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="3"/><rect x="54" y="14" width="12" height="8" rx="2" fill="var(--mustard)" stroke="currentColor" stroke-width="2"/>
        <circle cx="60" cy="74" r="58" fill="var(--mustard)" stroke="currentColor" stroke-width="3"/>
        <circle cx="60" cy="74" r="53" fill="var(--paper2)" stroke="currentColor" stroke-width="1.5"/>
        <path id="wArc" fill="rgba(155,35,24,.22)"/>
        ${ticks}
        <line id="wHand" x1="60" y1="74" x2="60" y2="30" stroke="var(--red)" stroke-width="3" stroke-linecap="round"/>
        <circle cx="60" cy="74" r="4" fill="currentColor"/>
        <text id="wNum" class="num" x="60" y="104" text-anchor="middle">60</text>
        <text id="wSub" class="sub" x="60" y="62" text-anchor="middle">הפקדה</text></svg>`;
      watchBuilt = true;
    }
    el.hidden = false;
    $('cellChip').hidden = true;
    const f = U.clamp(X.t / X.dur, 0, 1), a = f * Math.PI * 2;
    const hx = 60 + Math.sin(a) * 44, hy = 74 - Math.cos(a) * 44;
    const hand = $('wHand'); hand.setAttribute('x2', hx); hand.setAttribute('y2', hy);
    const large = a > Math.PI ? 1 : 0;
    $('wArc').setAttribute('d', f <= 0 ? '' : `M60 74 L60 21 A53 53 0 ${large} 1 ${60 + Math.sin(a) * 53} ${74 - Math.cos(a) * 53} Z`);
    $('wNum').textContent = Math.ceil(X.dur - X.t);
    el.classList.toggle('out', X.out > 0);
    $('wSub').textContent = X.out > 0 ? 'חזור לטווח! ' + Math.ceil((G.R.raid ? 4 : 6) - X.out) : G.R.raid ? 'חבלה' : 'הפקדה';
  }

  // ---------------- icon canvases ----------------
  function iconCanvas(kind, size, rare) {
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = size * dpr;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    x.translate(size / 2, size / 2);
    const P = Rn.PAL[G.isNight() ? 'night' : 'day'];
    if (rare) { x.strokeStyle = P.food; x.lineWidth = size * 0.06; x.beginPath(); x.arc(0, 0, size * 0.46, 0, 7); x.stroke(); }
    const ic = TH.Rn.ICON[kind];
    if (ic) ic(x, size * 0.42, P[kind] || P.relic);
    return c;
  }
  function drawBagIcon() {
    const c = $('bagIcon'), x = c.getContext('2d');
    x.clearRect(0, 0, 72, 72);
    x.strokeStyle = '#2B2219'; x.fillStyle = '#8A5A32'; x.lineWidth = 3.5; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(14, 26); x.quadraticCurveTo(12, 64, 22, 64); x.lineTo(50, 64); x.quadraticCurveTo(60, 64, 58, 26); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#A36F40'; x.beginPath(); x.moveTo(12, 26); x.quadraticCurveTo(36, 14, 60, 26); x.lineTo(56, 42); x.quadraticCurveTo(36, 50, 16, 42); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#C9962E'; x.fillRect(31, 40, 10, 9); x.strokeRect(31, 40, 10, 9);
    x.beginPath(); x.moveTo(24, 22); x.quadraticCurveTo(36, 2, 48, 22); x.stroke();
  }

  // ---------------- sheets ----------------
  function closeSheets() { for (const id of ['bagSheet', 'toolsSheet', 'infoSheet']) $(id).classList.remove('open'); UI.openSheet = null; }
  function openSheet(id, render) {
    A.unlock();
    if (UI.openSheet === id) { closeSheets(); return; }
    closeSheets();
    render();
    $(id).classList.add('open');
    UI.openSheet = id;
    A.play('paper');
  }
  function hdr(title, sub) {
    return `<div class="hdr"><div><h2>${esc(title)}</h2>${sub ? `<div class="muted">${sub}</div>` : ''}</div><button class="closeX" data-close aria-label="סגור">✕</button></div>`;
  }
  function wireClose(root) { root.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeSheets)); }

  let dropArm = -1;
  function renderBag() {
    const S = G.S, root = $('bagSheet');
    const nm = G.nearestMarket();
    root.innerHTML = hdr('התרמיל', `${S.bag.length}/${G.CFG.bagCap} פריטים · ערך ${G.bagValue()} · חום ${Math.round(G.heat())}%`) +
      '<p class="muted" style="margin:0 0 10px">מה שבתרמיל עוד לא שלך. רק הפקדה מכניסה אותו לכספת. לחיצה על פריט ואז עוד לחיצה זורקת אותו ומורידה חום.</p>' +
      '<div class="grid" id="slots"></div>' +
      (nm ? `<div class="row"><div class="t"><b>${esc(nm.m.code ? nm.m.code + ' · ' + nm.m.name : nm.m.name)}</b><span class="muted">נקודת ההפקדה הקרובה · ${U.fmtDist(nm.d)}</span></div><button class="btn primary" id="goMarket">נווט לשם</button></div>` : '');
    const slots = root.querySelector('#slots');
    for (let i = 0; i < G.CFG.bagCap; i++) {
      const it = S.bag[i];
      const b = document.createElement('button');
      b.className = 'slot' + (it ? ' filled' : '') + (it && it.q !== 'common' ? ' rare' : '');
      if (it) {
        b.appendChild(iconCanvas(it.r === 'relic' ? 'relic' : it.r, 48, it.q !== 'common'));
        const n = document.createElement('span'); n.className = 'nm'; n.textContent = dropArm === i ? 'לזרוק?' : G.itemName(it); b.appendChild(n);
        const h = document.createElement('span'); h.className = 'heat'; h.textContent = '+' + G.itemHeat(it); b.appendChild(h);
        b.setAttribute('aria-label', G.itemName(it));
        b.onclick = () => { if (dropArm === i) { dropArm = -1; G.drop(i); } else dropArm = i; renderBag(); };
      } else { b.disabled = true; b.setAttribute('aria-label', 'משבצת ריקה'); }
      slots.appendChild(b);
    }
    const open = G.orders().filter((o) => !o.done);
    if (open.length) root.insertAdjacentHTML('beforeend', '<div class="row"><div class="t"><b>הזמנות פתוחות</b><span class="muted">' + open.map((o) => esc(o.text) + (o.k === 'map' ? ' (' + Math.min(o.prog || 0, o.n) + '/' + o.n + ')' : '')).join(' · ') + '</span></div></div>');
    const gm = root.querySelector('#goMarket');
    if (gm) gm.onclick = () => { if (G.S.settings.mode === 'sim') G.setTarget(nm.m.x, nm.m.y); closeSheets(); Rn.freeUntil = 0; };
    wireClose(root);
  }

  function renderTools() {
    const S = G.S, root = $('toolsSheet');
    const v = S.vault;
    const toolRow = (k) => {
      const T = G.TOOLS[k], ok = G.canAfford(T.cost);
      return `<div class="row"><div class="t"><b>${T.name}</b><span class="muted">${T.desc} עולה ${G.costText(T.cost)} מהכספת.</span></div><button class="btn ${ok ? 'primary' : ''}" data-tool="${k}" ${ok ? '' : 'disabled'}>הפעל</button></div>`;
    };
    root.innerHTML = hdr('כלים', `בכספת: ${v.wood} עץ · ${v.food} מזון · ${v.iron} ברזל`) +
      `<div class="row"><div class="t"><b>קצב תנועה</b><span class="muted">ריצה מהירה פי 2, אבל הסיורים שומעים אותך מ־22 מ׳ והחום עולה.</span></div><div class="toggle"><button class="btn ${G.R.running ? '' : 'on'}" data-run="0">הליכה</button><button class="btn ${G.R.running ? 'on' : ''}" data-run="1">ריצה</button></div></div>` +
      toolRow('radar') + toolRow('decoy') +
      `<div class="row"><div class="t"><b>מיקום</b><span class="muted">${S.settings.mode === 'gps' ? 'עוקב אחרי ה־GPS שלך.' : 'סימולציה: הקש על המפה כדי ללכת לשם.'} מיקום אמיתי עובד רק בתוך חולתה.</span></div><div class="toggle"><button class="btn ${S.settings.mode === 'sim' ? 'on' : ''}" data-mode="sim">סימולציה</button><button class="btn ${S.settings.mode === 'gps' ? 'on' : ''}" data-mode="gps">GPS</button></div></div>` +
      `<div class="row"><div class="t"><b>המפה</b><span class="muted">זום, מרכוז וכיוון.</span></div><div class="toggle"><button class="btn" data-zoom="1.4" aria-label="התקרב">+</button><button class="btn" data-zoom="0.7" aria-label="התרחק">−</button><button class="btn" data-center>מרכז</button></div></div>`;
    root.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => { if (G.useTool(b.dataset.tool)) closeSheets(); else renderTools(); }));
    root.querySelectorAll('[data-run]').forEach((b) => (b.onclick = () => { G.R.running = b.dataset.run === '1'; renderTools(); }));
    root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => {
      if (b.dataset.mode === 'gps') { if (G.startGPS()) toast('מחפש את המיקום שלך…'); } else G.stopGPS();
      G.save(); renderTools();
    }));
    root.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => Rn.zoom(parseFloat(b.dataset.zoom))));
    root.querySelector('[data-center]').onclick = () => { Rn.freeUntil = 0; closeSheets(); };
    wireClose(root);
  }

  function openInfo(h) { UI.infoH = h; openSheet('infoSheet', renderInfo); }
  function renderInfo() {
    const S = G.S, h = UI.infoH, root = $('infoSheet'), c = W.cells.get(h);
    if (!c) { closeSheets(); return; }
    const d = cellDesc(h);
    const here = G.cellHere() === h;
    const dist = U.dist2(c.x, c.y, S.player.x, S.player.y);
    let body = d.lines.map((l) => `<p style="margin:4px 0">${esc(l)}</p>`).join('');
    if (!here) body += `<p class="muted">במרחק ${U.fmtDist(dist)}. כדי לבנות או לסמן כפרטי צריך לעמוד בתוך המשושה.</p>`;
    let actions = '';
    if (here && S.explored[h]) {
      const opt = G.outpostOption();
      if (opt && opt.blocked) actions += `<p class="muted">${esc(opt.blocked)}</p>`;
      else if (opt && opt.max) actions += '<p class="muted">המאחז ברמה המקסימלית.</p>';
      else if (opt) {
        actions += `<div class="row"><div class="t"><b>${opt.own ? 'שדרג ל' : 'בנה '}${opt.def.name}</b><span class="muted">${opt.def.desc} עולה ${G.costText(opt.def.cost)}. צורך מזון אחד ליום.</span></div><button class="btn primary" id="doBuild" ${opt.afford ? '' : 'disabled'}>${opt.afford ? 'בנה' : 'חסר'}</button></div>`;
      }
      if (S.outposts[h]) actions += `<div class="row"><div class="t"><b>תחזוקה</b><span class="muted">בנר נשארו ${Math.floor(S.outposts[h].fuel)} שעות.</span></div><button class="btn" id="doFuel">מלא (1 מזון)</button></div>`;
      if (!W.marketSet.has(h) && !S.outposts[h]) actions += `<div class="row"><div class="t"><b>${S.privateCells[h] ? 'בטל אזור פרטי' : 'סמן כאזור פרטי'}</b><span class="muted">בבית או בעבודה. כאן המיקום שלך לא משודר ולא יופיעו נקודות משחק.</span></div><button class="btn" id="doPriv">${S.privateCells[h] ? 'בטל' : 'סמן'}</button></div>`;
    } else if (G.S.settings.mode === 'sim') {
      actions += `<div class="row"><div class="t"><b>לך לשם</b><span class="muted">${U.fmtDist(dist)} בהליכה</span></div><button class="btn primary" id="doGo">לך</button></div>`;
    }
    root.innerHTML = hdr(d.title) + body + actions;
    const q = (id) => root.querySelector(id);
    if (q('#doBuild')) q('#doBuild').onclick = () => { if (G.build()) closeSheets(); else renderInfo(); };
    if (q('#doFuel')) q('#doFuel').onclick = () => { G.refuel(h); renderInfo(); };
    if (q('#doPriv')) q('#doPriv').onclick = () => { G.togglePrivate(h); renderInfo(); };
    if (q('#doGo')) q('#doGo').onclick = () => { G.setTarget(c.x, c.y); closeSheets(); Rn.freeUntil = 0; };
    wireClose(root);
  }

  function bindDock() {
    $('seal').onclick = sealAction;
    $('bagBtn').onclick = () => { dropArm = -1; openSheet('bagSheet', renderBag); };
    $('toolsBtn').onclick = () => openSheet('toolsSheet', renderTools);
    $('menuBtn').onclick = () => openBase('vault');
    $('baseClose').onclick = closeBase;
    $('compass').onclick = () => {
      A.unlock();
      G.S.settings.northUp = !G.S.settings.northUp; G.save();
      toast(G.S.settings.northUp ? 'צפון למעלה.' : 'המפה מסתובבת לפי כיוון ההליכה.');
    };
    $('tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => openBase(b.dataset.tab)));
  }

  // ---------------- the box (base) ----------------
  function openBase(tab) {
    A.unlock(); A.play('paper');
    closeSheets();
    UI.tab = tab;
    $('base').classList.add('open');
    $('tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    renderBase();
  }
  function closeBase() { $('base').classList.remove('open'); A.play('paper'); }
  UI.renderBase = renderBase;
  function renderBase() {
    const pane = $('pane');
    pane.innerHTML = '';
    ({ vault: paneVault, orders: paneOrders, posts: panePosts, news: paneNews, privacy: panePrivacy, settings: paneSettings })[UI.tab](pane);
  }

  function paneVault(pane) {
    const S = G.S, v = S.vault;
    pane.innerHTML = `<h3>הכספת</h3><p class="muted">מה שהוברח בהצלחה. משאבים נדירים נכנסים כ־3 יחידות רגילות ונספרים גם כאוצר.</p><div class="vault" id="crates"></div>
      <h3>הסיכום שלך</h3><div class="stats">
        <div class="stat"><b>${G.score()}</b><span>מוניטין</span></div>
        <div class="stat"><b>${G.rank()}</b><span>מקום בעמק</span></div>
        <div class="stat"><b>${S.stats.extracted}</b><span>הברחות</span></div>
        <div class="stat"><b>${S.stats.caught}</b><span>נתפסת</span></div>
        <div class="stat"><b>${(S.stats.dist / 1000).toFixed(2)}</b><span>ק״מ הליכה</span></div>
        <div class="stat"><b>${Object.keys(S.explored).length}</b><span>משושים ממופים</span></div>
        <div class="stat"><b>${S.stats.bestRun}</b><span>ההברחה הגדולה</span></div>
        <div class="stat"><b>${S.stats.raids || 0}</b><span>חבלות</span></div>
      </div>
      <h3>מחירון בנייה</h3>
      ${[1, 2, 3].map((t) => `<div class="row"><div class="t"><b>${G.OUTPOSTS[t].name}</b><span class="muted">${G.OUTPOSTS[t].desc}</span></div><span class="cost">${G.costText(G.OUTPOSTS[t].cost)}</span></div>`).join('')}`;
    const crates = pane.querySelector('#crates');
    const add = (kind, n, label, rare) => {
      const d = document.createElement('div'); d.className = 'crate';
      d.appendChild(iconCanvas(kind, 46, rare));
      const t = document.createElement('div'); t.innerHTML = `<b>${n}</b><span class="muted">${esc(label)}</span>`;
      d.appendChild(t); crates.appendChild(d);
    };
    add('wood', v.wood || 0, 'עץ'); add('food', v.food || 0, 'מזון'); add('iron', v.iron || 0, 'ברזל');
    add('iron', v.rare || 0, 'אוצרות נדירים', true); add('relic', v.relic || 0, 'ממצאים ארכיאולוגיים', true);
  }

  function paneOrders(pane) {
    const list = G.orders();
    const left = 86400000 - ((G.now() - G.S.seasonStart) % 86400000);
    pane.innerHTML = `<h3>הזמנות מהשוק השחור</h3><p class="muted">שלוש הזמנות ביום. מתחלפות בעוד ${Math.floor(left / 3600000)} שעות. כל הזמנה מוסיפה מוניטין ומשאבים לכספת.</p><div id="olist"></div>`;
    const box = pane.querySelector('#olist');
    for (const o of list) {
      const r = document.createElement('div'); r.className = 'row';
      const prog = o.k === 'map' && !o.done ? ` · ${Math.min(o.prog || 0, o.n)}/${o.n}` : '';
      r.innerHTML = `<div class="t"><b style="${o.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(o.text)}</b><span class="muted">פרס: ${o.rep} מוניטין · ${G.costText(o.gift)}${prog}</span></div><span class="ostamp ${o.done ? 'done' : ''}">${o.done ? 'בוצע' : 'פתוח'}</span>`;
      box.appendChild(r);
    }
  }

  function panePosts(pane) {
    const S = G.S, list = Object.entries(S.outposts);
    pane.innerHTML = `<h3>המאחזים שלך</h3><p class="muted">כל מאחז מייצר משאבים לכספת כל עוד הנר דולק. מילוי עולה מזון אחד ומוסיף 24 שעות (עד 72). נר שכבה יממה, המאחז קורס.</p><div id="plist"></div>`;
    const box = pane.querySelector('#plist');
    if (!list.length) box.innerHTML = '<div class="row"><div class="t"><b>עוד אין מאחזים</b><span class="muted">עמוד על משושה שמיפית, עם 4 עץ ו־2 מזון בכספת, ולחץ על החותם.</span></div></div>';
    for (const [h, o] of list) {
      const f = U.clamp(o.fuel / 72, 0, 1);
      const r = document.createElement('div'); r.className = 'row';
      r.innerHTML = `<div class="t" style="flex:1"><b>${G.OUTPOSTS[o.tier].name}</b><span class="muted">${esc(o.label)} · מייצר ${G.OUTPOSTS[o.tier].prod} ביום · ${W.RES_TYPES[o.res].he} · ${Math.round(o.pts || 0)} נק׳ · הפיק ${o.produced || 0}</span>
        <div class="candle"><i class="${o.fuel <= 0 ? 'out' : f < 0.25 ? 'low' : ''}" style="width:${Math.max(3, f * 100)}%"></i></div><span class="muted">${o.fuel > 0 ? Math.floor(o.fuel) + ' שעות בנר' : 'הנר כבה. ' + Math.max(0, Math.ceil(24 - (o.dark || 0))) + ' שעות עד קריסה'}</span></div>
        <div class="toggle" style="flex-direction:column"><button class="btn primary" data-fuel="${h}">מלא</button>${G.S.settings.mode === 'sim' ? `<button class="btn" data-go="${h}">לך</button>` : ''}</div>`;
      box.appendChild(r);
    }
    box.querySelectorAll('[data-fuel]').forEach((b) => (b.onclick = () => { G.refuel(b.dataset.fuel); renderBase(); }));
    box.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { const c = W.cells.get(b.dataset.go); G.setTarget(c.x, c.y); closeBase(); Rn.freeUntil = 0; }));
    const rp = Object.values(S.rivalPosts);
    pane.insertAdjacentHTML('beforeend', `<h3>מאחזי היריבים</h3><p class="muted">${rp.length} מאחזים של מבריחים אחרים מפוזרים בשולי הלוח. אי אפשר לבנות עליהם, אבל אפשר לחבל בהם: עמוד 30 שניות במשושה ולחץ על החותם. הבעלים יבוא לחפש אותך.</p>`);
  }

  const ADS = [
    'דרושים: שומרי לילה לסיורי העמק. פנס ומעיל יסופקו.',
    'נמכר: תרמיל עור משומש, כמעט לא נתפס. לפרטים: הכלבו.',
    'אזהרה ממשרד החקלאות: הסופות יגיעו מהמערב השבוע.',
    'מועדון החברים: ערב שירה בציבור ביום חמישי. לא לשאול על הארגזים.',
    'נמצא ליד הבריכה: כד חרס עתיק. הבעלים מתבקש לא לפנות.',
    'הדגה מודיעה: אמנון החולה בעונה. מחירים גבוהים בשוק השחור.',
  ];
  function paneNews(pane) {
    const S = G.S, board = G.board(), rank = G.rank(), leader = board[0];
    const left = Math.max(0, G.seasonLeftMs());
    const dLeft = Math.floor(left / 86400000), hLeft = Math.floor((left % 86400000) / 3600000);
    const headline = leader.me ? 'המבריח האלמוני מוביל את עמק החולה' : esc(leader.name) + ' בראש הטבלה. אתה במקום ' + rank;
    const r = U.rng(U.hash('ads' + G.day()));
    const ads = [U.pick(ADS, r()), U.pick(ADS, r())].filter((a, i, arr) => arr.indexOf(a) === i);
    const news = S.log.slice(0, 6).map((l) => `<p>${esc(l.text)}</p>`).join('') || '<p>שקט בעמק. אף אחד עוד לא הבריח דבר. כנראה.</p>';
    pane.innerHTML = `<article class="paper">
      <div class="mast"><div class="name">כרוניקת העמק</div>
        <div class="meta"><span>עונה ${S.seasonNo} · גיליון יום ${U.clamp(G.day(), 1, 14)}</span><span>נותרו ${dLeft} ימים ו־${hLeft} שעות</span><span>מחיר: 2 ברזל</span></div></div>
      <h2 class="headline">${headline}</h2>
      <table class="board"><thead><tr><th>#</th><th>מבריח</th><th>מאחזים</th><th>מוניטין</th></tr></thead><tbody>
      ${board.map((b, i) => `<tr class="${b.me ? 'me' : ''}"><td>${i + 1}</td><td><span class="dot" style="background:${b.me ? 'var(--blue)' : Rn.PAL.day[b.color]}"></span>${esc(b.name)}</td><td>${b.outposts}</td><td>${b.score}</td></tr>`).join('')}
      </tbody></table>
      <div class="cols">${news}<p><b>מודעות.</b> ${ads.map(esc).join(' ')}</p>
      ${S.history.length ? '<p><b>עונות קודמות.</b> ' + S.history.map((h) => 'עונה ' + h.season + ': מקום ' + h.rank + ' (' + h.score + ')').join(' · ') + '</p>' : ''}
      <p class="muted">היריבים בטבלה הם מבריחים מדומים בגרסת הניסיון.</p></div>
    </article>`;
  }

  function panePrivacy(pane) {
    const S = G.S, list = Object.keys(S.privateCells), here = G.cellHere();
    pane.innerHTML = `<h3>אזורי פרטיות</h3>
      <p class="muted">סמן עד 3 משושים, למשל הבית והעבודה. בתוכם המיקום שלך לא משודר לשחקנים אחרים, לא נוצרות נקודות משחק ואי אפשר לבנות. המחיר: גם אי אפשר לאסוף בהם.</p>
      <div class="row"><div class="t"><b>המשושה הנוכחי</b><span class="muted">${esc(cellDesc(here).title)}</span></div><button class="btn primary" id="privHere">${S.privateCells[here] ? 'בטל סימון' : 'סמן כפרטי'}</button></div>
      <h3>מסומנים (${list.length}/3)</h3><div id="plist"></div>`;
    const box = pane.querySelector('#plist');
    if (!list.length) box.innerHTML = '<p class="muted">אין אזורים פרטיים.</p>';
    for (const h of list) {
      const c = W.cells.get(h);
      const r = document.createElement('div'); r.className = 'row';
      r.innerHTML = `<div class="t"><b>${esc(G.placeName(c.x, c.y))}</b><span class="muted">${U.fmtDist(U.dist2(c.x, c.y, S.player.x, S.player.y))} ממך</span></div><button class="btn" data-h="${h}">הסר</button>`;
      box.appendChild(r);
    }
    pane.querySelector('#privHere').onclick = () => { G.togglePrivate(here); renderBase(); };
    box.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { G.togglePrivate(b.dataset.h); renderBase(); }));
  }

  function paneSettings(pane) {
    const st = G.S.settings;
    const tg = (key, opts) => `<div class="toggle">${opts.map(([v, l]) => `<button class="btn ${st[key] === v ? 'on' : ''}" data-set="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    pane.innerHTML = `<h3>הגדרות</h3>
      <div class="row"><div class="t"><b>צלילים</b><span class="muted">נוצה על נייר, מטבעות, תקתוק שעון וחותמת.</span></div>${tg('sound', [[true, 'פועל'], [false, 'כבוי']])}</div>
      <div class="row"><div class="t"><b>רטט</b><span class="muted">הערוץ הראשי בזמן הליכה. נתמך באנדרואיד.</span></div>${tg('haptics', [[true, 'פועל'], [false, 'כבוי']])}</div>
      <div class="row"><div class="t"><b>מפה לאור מנורה</b><span class="muted">מצב לילה. באוטומטי הוא נדלק מ־19:00 עד 06:00.</span></div>${tg('night', [['auto', 'אוטומטי'], ['on', 'לילה'], ['off', 'יום']])}</div>
      <div class="row"><div class="t"><b>כיוון המפה</b></div>${tg('northUp', [[true, 'צפון למעלה'], [false, 'כיוון הליכה']])}</div>
      <h3>מעבדת ניסיון</h3>
      <div class="row"><div class="t"><b>קפוץ קדימה בזמן</b><span class="muted">כדי לבדוק ייצור, תחזוקה וסוף עונה.</span></div><div class="toggle"><button class="btn" data-tt="0.25">+6 שעות</button><button class="btn" data-tt="1">+יום</button></div></div>
      <div class="row"><div class="t"><b>הסבר המשחק</b><span class="muted">פתח שוב את כרטיס החוקים.</span></div><button class="btn" id="rulesAgain">החוקים</button></div>
      <div class="row"><div class="t"><b>התחל מחדש</b><span class="muted">מוחק את כל ההתקדמות בדפדפן הזה.</span></div><button class="btn danger" id="reset">${UI.resetArm ? 'בטוח? לחץ שוב' : 'איפוס'}</button></div>
      <p class="muted">ההתקדמות נשמרת רק בדפדפן הזה. נתוני מפה © תורמי OpenStreetMap. רשת משושים: Uber H3.</p>`;
    pane.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => {
      let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false;
      st[b.dataset.set] = v;
      A.enabled = st.sound; A.haptics = st.haptics;
      G.save(); renderBase();
    }));
    pane.querySelectorAll('[data-tt]').forEach((b) => (b.onclick = () => { G.timeTravel(parseFloat(b.dataset.tt)); toast('הזמן קפץ קדימה.'); renderBase(); }));
    pane.querySelector('#rulesAgain').onclick = () => { closeBase(); showIntro(true); };
    pane.querySelector('#reset').onclick = () => {
      if (!UI.resetArm) { UI.resetArm = true; renderBase(); return; }
      UI.resetArm = false; G.resetAll(); closeBase(); toast('הלוח נוקה. משחק חדש.');
    };
  }

  function showSeasonEnd() {
    UI.tab = 'news';
    openBase('news');
    const pane = $('pane');
    pane.insertAdjacentHTML('afterbegin', `<div class="paper" style="margin-bottom:14px;text-align:center"><div class="headline">העונה הסתיימה</div><p>סיימת במקום ${G.rank()} עם ${G.score()} מוניטין. המפה תימחק והקרטוגרף יתחיל דף חדש.</p><button class="btn primary" id="newSeason">פתח עונה חדשה</button></div>`);
    pane.querySelector('#newSeason').onclick = () => { G.newSeason(); closeBase(); stamp('עונה ' + G.S.seasonNo, 'הלוח נפרש מחדש', 'good'); };
  }

  // ---------------- intro: the box ----------------
  function showIntro(rulesOnly) {
    const el = $('intro');
    el.hidden = false;
    UI.paused = true;
    const lid = `<div class="box"><div class="secret">סודי</div>
      <div class="band">משחק אסטרטגיה והברחה · מגיל 10 · שחקן אחד ומעלה</div>
      <div class="art"><canvas id="boxArt"></canvas></div>
      <div class="title"><div class="en">TERRA·HEX</div><div class="he">מהדורת חולתה · עמק החולה</div></div>
      <div class="ed"><span>מס׳ 1 בסדרת הלוחות החיים</span><span>תוצרת הארץ</span></div>
      <div class="actions"><button class="btn primary" id="openBox">פתח את הקופסה</button></div></div>`;
    const rules = `<div class="box"><div class="band">חוקי המשחק · כרטיס 1 מתוך 1</div>
      <div class="rules">
        <div class="r"><span class="n">1</span><div><b>לך ואסוף.</b> הלוח הוא קיבוץ חולתה האמיתי. כל משושה שאתה מתקרב אליו משורטט ומקבל משאב: עץ מהחורשות, מזון מהשדות והבריכות, ברזל מהצמתים.</div></div>
        <div class="r"><span class="n">2</span><div><b>התרמיל חם.</b> מה שאספת עוד לא שלך. כל פריט מעלה את מד החום, ונדירים מעלים הרבה. ככל שחם יותר, יש יותר סיורים והפנסים שלהם רחוקים יותר.</div></div>
        <div class="r"><span class="n">3</span><div><b>הברח.</b> הגע לנקודת הפקדה (משושה כחול עם ארגז) ולחץ על החותם. שרוד 60 שניות בתוך העיגול. הרעש מושך סיור.</div></div>
        <div class="r"><span class="n">4</span><div><b>אל תיכנס לאור.</b> סיור שרואה אותך מספיק זמן מחרים חצי מהתרמיל ואת כל הנדירים. בניינים חוסמים את הפנס.</div></div>
        <div class="r"><span class="n">5</span><div><b>בנה.</b> מהכספת בונים מאחזים על משושים. הם מייצרים משאבים, אבל צריך להאכיל אותם במזון כל יום. אחרי 14 יום הלוח נמחק.</div></div>
        <p class="muted" style="margin:0">בגרסת הניסיון הקש על המפה כדי ללכת. בחולתה עצמה אפשר לעבור ל־GPS בתפריט הכלים. רטט וצלילים מספרים לך מה קורה בלי להסתכל.</p>
      </div>
      <div class="actions" style="background:#F1E7CC;padding-top:4px"><button class="btn primary" id="startGame">יוצאים לשטח</button></div></div>`;
    el.innerHTML = rulesOnly ? rules : lid;
    if (!rulesOnly) {
      drawBoxArt($('boxArt'));
      $('openBox').onclick = () => { A.unlock(); A.play('paper'); el.innerHTML = rules; wireStart(); };
    } else wireStart();
    function wireStart() {
      $('startGame').onclick = () => {
        A.unlock(); A.play('stamp'); A.buzz('stamp');
        el.hidden = true; UI.paused = false;
        G.S.introSeen = true; G.save();
        toast('הקש על המפה כדי ללכת. נקודת ההפקדה הקרובה מסומנת בחץ.', 'good', 4500);
      };
    }
  }
  function drawBoxArt(c) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 400, h = c.clientHeight || 170;
    c.width = w * dpr; c.height = h * dpr;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const P = Rn.PAL.day;
    x.fillStyle = P.paper; x.fillRect(0, 0, w, h);
    const R = 26, cols = ['#9AA56A', '#DCCB8C', '#CDB99B', '#B7BB82', '#9DBDB7', '#E0CFA8'];
    const r = U.rng(7);
    for (let row = -1; row < 6; row++) for (let col = -1; col < 14; col++) {
      const cx = col * R * 1.73 + (row % 2 ? R * 0.87 : 0), cy = row * R * 1.5;
      x.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; x.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); }
      x.closePath(); x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fill();
      x.strokeStyle = P.ink; x.lineWidth = 1.6; x.stroke();
    }
    // a road and pieces
    x.strokeStyle = P.roadEdge; x.lineWidth = 9; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-10, h * 0.7); x.bezierCurveTo(w * 0.3, h * 0.4, w * 0.6, h * 0.95, w + 10, h * 0.45); x.stroke();
    x.strokeStyle = P.road; x.lineWidth = 6; x.stroke();
    const tok = (tx, ty, kind) => { x.save(); x.translate(tx, ty); x.fillStyle = P.paper2; x.strokeStyle = P.ink; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 15, 0, 7); x.fill(); x.stroke(); TH.Rn.ICON[kind](x, 14, P[kind]); x.restore(); };
    tok(w * 0.18, h * 0.3, 'wood'); tok(w * 0.42, h * 0.22, 'food'); tok(w * 0.7, h * 0.3, 'iron'); tok(w * 0.86, h * 0.72, 'market');
    x.save(); x.translate(w * 0.52, h * 0.6); TH.Rn.piece(x, 2, P.player, 22); x.restore();
    x.save(); x.translate(w * 0.3, h * 0.75); TH.Rn.piece(x, 1, P.rivalB, 18); x.restore();
    // lantern cone
    const g = x.createRadialGradient(w * 0.66, h * 0.62, 2, w * 0.66, h * 0.62, 70);
    g.addColorStop(0, 'rgba(255,196,92,.7)'); g.addColorStop(1, 'rgba(255,196,92,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.66, h * 0.62); x.arc(w * 0.66, h * 0.62, 70, Math.PI * 0.9, Math.PI * 1.3); x.closePath(); x.fill();
  }

  // ---------------- input ----------------
  const ptrs = new Map();
  let drag = null, pinch = null, pressT = null;
  function bindInput() {
    const cv = $('map');
    cv.addEventListener('pointerdown', (e) => {
      A.unlock();
      cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) {
        drag = { x: e.clientX, y: e.clientY, moved: false, cam: [Rn.cam.x, Rn.cam.y] };
        clearTimeout(pressT);
        pressT = setTimeout(() => { if (drag && !drag.moved) { drag.long = true; const [wx, wy] = Rn.s2w(e.clientX, e.clientY); openInfo(W.cellAt(wx, wy)); A.buzz('collect'); } }, 520);
      } else if (ptrs.size === 2) {
        clearTimeout(pressT);
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: Rn.cam.targetScale };
        if (drag) drag.moved = true;
      }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        Rn.cam.targetScale = U.clamp(pinch.s * (d / pinch.d), 0.55, 7);
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 9) { drag.moved = true; clearTimeout(pressT); }
        if (drag.moved) {
          const s = Rn.cam.scale, cos = Math.cos(-Rn.cam.rot), sin = Math.sin(-Rn.cam.rot);
          Rn.cam.x = drag.cam[0] - (cos * dx - sin * dy) / s;
          Rn.cam.y = drag.cam[1] - (sin * dx + cos * dy) / s;
          Rn.freeUntil = performance.now() + 6000;
        }
      }
    });
    const up = (e) => {
      clearTimeout(pressT);
      const wasDrag = drag;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 0) {
        if (wasDrag && !wasDrag.moved && !wasDrag.long && e.type === 'pointerup') onTap(e.clientX, e.clientY);
        drag = null;
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); Rn.zoom(e.deltaY < 0 ? 1.15 : 0.87); }, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  }
  function onTap(sx, sy) {
    if (UI.openSheet) { closeSheets(); return; }
    const [wx, wy] = Rn.s2w(sx, sy);
    const h = W.cellAt(wx, wy);
    if (G.S.settings.mode === 'sim') {
      G.setTarget(wx, wy);
      Rn.freeUntil = 0;
      A.play('click');
    }
    if (G.S.explored[h]) showChip(h);
  }
  const keys = new Set();
  function onKey(e) {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); return; }
    if (k === ' ' || k === 'enter') { if (document.activeElement === document.body || document.activeElement === $('map')) { e.preventDefault(); sealAction(); } }
    if (k === 'b') $('bagBtn').click();
    if (k === 't') $('toolsBtn').click();
    if (k === 'm') { if ($('base').classList.contains('open')) closeBase(); else openBase('vault'); }
    if (k === 'r') { G.toggleRun(); toast(G.R.running ? 'רץ.' : 'הולך.'); }
    if (k === 'escape') { closeSheets(); closeBase(); }
    if (k === '+' || k === '=') Rn.zoom(1.25);
    if (k === '-') Rn.zoom(0.8);
  }
  function keyMove() {
    if (!keys.size || G.S.settings.mode !== 'sim') return;
    let dx = 0, dy = 0;
    if (keys.has('arrowup') || keys.has('w')) dy -= 1;
    if (keys.has('arrowdown') || keys.has('s')) dy += 1;
    if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
    if (keys.has('arrowright') || keys.has('d')) dx += 1;
    if (!dx && !dy) return;
    // keys move relative to the screen (respects map rotation)
    const r = -Rn.cam.rot, c = Math.cos(r), s = Math.sin(r);
    const wx = c * dx - s * dy, wy = s * dx + c * dy;
    const p = G.S.player;
    G.R.target = [p.x + wx * 6, p.y + wy * 6];
    Rn.freeUntil = 0;
  }

  TH.UI = UI;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', UI.boot);
  else UI.boot();
})(window.TH);
