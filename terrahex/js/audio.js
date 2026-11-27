/* TERRA-HEX · audio.js — synthesized analog sounds + haptic language */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const A = { ctx: null, master: null, enabled: true, haptics: true };

  A.unlock = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      A.ctx = new C();
      A.master = A.ctx.createGain();
      A.master.gain.value = 0.55;
      A.master.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; }
  };

  function now() { return A.ctx.currentTime; }
  function ready() { return A.enabled && A.ctx && A.ctx.state === 'running'; }

  function tone(freq, dur, type, vol, delay, slideTo) {
    const t0 = now() + (delay || 0);
    const o = A.ctx.createOscillator();
    const g = A.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(A.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  let noiseBuf = null;
  function noise(dur, vol, filterFreq, q, delay, type) {
    const t0 = now() + (delay || 0);
    if (!noiseBuf) {
      noiseBuf = A.ctx.createBuffer(1, A.ctx.sampleRate * 1.5, A.ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = A.ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = A.ctx.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = filterFreq || 2000;
    f.Q.value = q || 1;
    const g = A.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(A.master);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
  }

  const S = {
    // quill scratching paper as map reveals
    scratch() { for (let i = 0; i < 3; i++) noise(0.05 + Math.random() * 0.04, 0.05, 3500 + Math.random() * 2500, 2, i * 0.06); },
    // coins / token clink
    coin() { tone(1850, 0.18, 'triangle', 0.18); tone(2480, 0.22, 'triangle', 0.12, 0.05); },
    rare() { tone(988, 0.25, 'triangle', 0.2); tone(1318, 0.3, 'triangle', 0.18, 0.09); tone(1976, 0.5, 'sine', 0.12, 0.18); },
    tick() { noise(0.02, 0.18, 4200, 6); tone(2600, 0.02, 'square', 0.03); },
    tock() { noise(0.025, 0.16, 2600, 6); },
    // rubber stamp thump
    stamp() { tone(120, 0.25, 'sine', 0.5, 0, 50); noise(0.12, 0.35, 900, 0.7, 0, 'lowpass'); },
    // wooden piece placed on board
    wood() { tone(420, 0.09, 'triangle', 0.25, 0, 260); noise(0.05, 0.18, 1600, 3); tone(380, 0.07, 'triangle', 0.15, 0.09, 240); },
    // patrol horn warning
    alert() { tone(220, 0.35, 'sawtooth', 0.09); tone(196, 0.45, 'sawtooth', 0.09, 0.38); },
    whistle() { tone(2200, 0.5, 'sine', 0.12, 0, 2600); tone(2600, 0.35, 'sine', 0.12, 0.55, 2100); },
    caught() { tone(330, 0.2, 'square', 0.08); tone(247, 0.25, 'square', 0.08, 0.2); tone(196, 0.5, 'square', 0.08, 0.45); },
    success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.16, i * 0.11)); },
    paper() { noise(0.25, 0.08, 1200, 0.5, 0, 'highpass'); },
    click() { noise(0.015, 0.1, 3000, 4); },
    radar() { tone(880, 0.6, 'sine', 0.12, 0, 440); tone(880, 0.6, 'sine', 0.06, 0.7, 440); },
    thunder() { noise(1.4, 0.25, 180, 0.5, 0, 'lowpass'); },
  };
  A.play = function (name) {
    if (!ready() || !S[name]) return;
    try { S[name](); } catch (e) { /* ignore */ }
  };

  // ---- Haptic language (see design doc) ----
  const H = {
    collect: [25],
    rareNear: [30, 80, 30],
    patrolNear: [400],
    rival: [40, 90, 220, 90, 40],
    success: [30, 40, 30, 40, 30, 40, 30, 40, 120],
    tick10: [15],
    danger: [80, 50, 80, 50, 300],
    caught: [500, 100, 500],
    stamp: [60],
  };
  A.buzz = function (name) {
    if (!A.haptics || !navigator.vibrate) return;
    try { navigator.vibrate(H[name] || [20]); } catch (e) { /* ignore */ }
  };

  TH.Audio = A;
})(window.TH);
