/* TERRA-HEX · util.js — projection, randomness, geometry helpers */
window.TH = window.TH || {};
(function (TH) {
  'use strict';
  const U = {};

  // ---- Local equirectangular projection (meters, +x east, +y south) ----
  U.proj = { lat0: 0, lng0: 0, kx: 111320, ky: 110574 };
  U.setOrigin = function (lat, lng) {
    U.proj.lat0 = lat;
    U.proj.lng0 = lng;
    U.proj.kx = 111320 * Math.cos((lat * Math.PI) / 180);
  };
  U.toXY = (lat, lng) => [(lng - U.proj.lng0) * U.proj.kx, -(lat - U.proj.lat0) * U.proj.ky];
  U.toLL = (x, y) => [U.proj.lat0 - y / U.proj.ky, U.proj.lng0 + x / U.proj.kx];

  // ---- Math ----
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  U.dist2 = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  U.angleDiff = function (a, b) {
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  };
  U.smooth = (t) => t * t * (3 - 2 * t);

  // ---- Deterministic randomness ----
  U.hash = function (str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  U.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.rand01 = (key) => U.rng(U.hash(key))();
  U.pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];

  // ---- Geometry ----
  U.pointInPoly = function (x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) inside = !inside;
    }
    return inside;
  };
  U.segIntersect = function (ax, ay, bx, by, cx, cy, dx, dy) {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (Math.abs(d) < 1e-9) return false;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
    const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return t > 0 && t < 1 && u > 0 && u < 1;
  };
  U.bbox = function (pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      if (p[0] < x0) x0 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0];
      if (p[1] > y1) y1 = p[1];
    }
    return [x0, y0, x1, y1];
  };
  U.polyArea = function (poly) {
    let a = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
    return Math.abs(a / 2);
  };
  U.centroid = function (poly) {
    let x = 0, y = 0;
    for (const p of poly) { x += p[0]; y += p[1]; }
    return [x / poly.length, y / poly.length];
  };
  // distance from point to segment
  U.segDist = function (px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const l2 = vx * vx + vy * vy || 1e-9;
    let t = ((px - ax) * vx + (py - ay) * vy) / l2;
    t = U.clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  };

  // ---- Formatting (Hebrew) ----
  U.fmtDist = function (m) {
    if (m < 1000) return Math.round(m / 5) * 5 + ' מ׳';
    return (m / 1000).toFixed(1) + ' ק״מ';
  };
  U.fmtClock = function (s) {
    s = Math.max(0, Math.ceil(s));
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };
  U.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- Storage (safe) ----
  U.load = function (key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  };
  U.save = function (key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  };
  U.remove = function (key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  };

  TH.U = U;
})(window.TH);
