// Effects for the anime fight "Deku & Bakugo vs Levi, Mikasa & Naoya" (treatments/fight-vs.md).
//
// Every effect is a pure function of its arguments and of the time since its trigger (t - t0): no state,
// no Math.random or clock. Randomness comes from seeded hashes, and the hand-drawn "boil" (shapes re-rolled
// every 2 frames at 30 fps) from boil(t). Coordinates are in the current transform (logical 1920x1080, or a
// view camera from city.mjs). Washes (stunFlash, impactFlash) cover the whole frame under any transform; the
// screen-space backgrounds (speedBackground, filmStrip, embers) cover 0..1920 x 0..1080 and are meant to be
// drawn without a camera. Effects that wrap around a character take part: 'back' | 'front' | 'all' so the
// shot can draw the far half, then the character, then the near half.
//
//   import * as FX from './lib/anime/fx.mjs';
//   FX.explosion(ctx, 960, 600, 180, { t, t0: 2.1, seed: 4, size: 'big' });
//   FX.blackwhip(ctx, [[600, 640], [900, 560], [1300, 600]], { t, t0: 1.0, seed: 2, wrap: { x: 1240, y: 420, w: 120, h: 300 } });

import { hash01, INK, shockRing, debris as rockDebris, twinkle, speedStreaks, dustCloud, withAlpha } from '../amkit.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const easeOut = (u) => 1 - (1 - clamp(u)) ** 3;
const easeOut2 = (u) => 1 - (1 - clamp(u)) ** 2;
const fract = (x) => x - Math.floor(x);
const H = hash01;
const S = (a, b, c) => hash01(a, b, c) * 2 - 1;
const xy = (p) => (Array.isArray(p) ? p : [p.x, p.y]);
const seedOf = (seed, salt) => ((seed | 0) * 7919 + salt) | 0;

/** The boil index: effects re-drawn "on twos" (rate 15 per second = every 2 frames at 30 fps). */
export const boil = (t, rate = 15) => Math.floor(t * rate + 1e-4);

/** The fighters' effect colours (style bible). */
export const COLORS = {
  cowl: '#5CFF8A', cowlCore: '#B8FFD0', whip: '#050807',
  fire: ['#FFB13B', '#FF6A00', '#FFF1B0'], smoke: ['#241E22', '#3E3539', '#6A544E'],
  steel: '#E8F0F8', gas: '#FFFFFF', film: '#CFF6FF', wire: '#18181E',
};

// ------------------------------------------------------------------------------------------- colour

const RGB = new Map();
function rgbOf(hex) {
  let v = RGB.get(hex);
  if (!v) { const n = parseInt(hex.slice(1, 7), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; RGB.set(hex, v); }
  return v;
}
const a3 = (a) => Math.round(clamp(a) * 1000) / 1000;
/** '#rrggbb' at alpha a as a css string. */
export function rgba(hex, a = 1) { const c = rgbOf(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a3(a)})`; }
function rampRgb(stops, u) {
  if (u <= stops[0][0]) return rgbOf(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (u <= stops[i][0]) {
      const A = rgbOf(stops[i - 1][1]), B = rgbOf(stops[i][1]), k = (u - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return [lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)];
    }
  }
  return rgbOf(stops[stops.length - 1][1]);
}
const ramp = (stops, u, a = 1) => { const c = rampRgb(stops, u); return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a3(a)})`; };

// ------------------------------------------------------------------------------------------ shapes

function circ(ctx, x, y, r) { if (r > 0.05) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } }
function wash(ctx, style) { ctx.fillStyle = style; ctx.fillRect(-8000, -8000, 17920, 17080); }
function glowDisc(ctx, x, y, r, hex, a, mid = 0.3) {
  if (a <= 0.003 || r <= 0.5) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, a)); g.addColorStop(mid, rgba(hex, a * 0.42)); g.addColorStop(1, rgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
/** A spiky star burst path (n spikes between radii r0 and r1, the tips jagged by `jag`). */
function starPath(ctx, x, y, n, r0, r1, rot, seed, jag = 0.35) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU + (i % 2 ? 0 : S(seed, i, 5) * 0.12);
    const rr = i % 2 === 0 ? r1 * (1 - jag + jag * H(seed, i, 3)) : r0;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
/** A jagged polyline from (x0, y0) to (x1, y1) in n segments with sideways jitter amp; returns the vertices. */
function zigzag(ctx, x0, y0, x1, y1, n, amp, seed) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const out = [[x0, y0]];
  ctx.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const u = i / n, o = S(seed, i, 41) * amp;
    const p = [x0 + dx * u + nx * o, y0 + dy * u + ny * o];
    ctx.lineTo(p[0], p[1]); out.push(p);
  }
  ctx.lineTo(x1, y1); out.push([x1, y1]);
  return out;
}
/** Flame tongues around a ball: n curved spikes from radius R out by ~len, rising with `rise`. */
function tongues(ctx, x, y, R, n, len, seed, bo, rise, wA = 0.17) {
  if (len <= 0.5) return;
  for (let j = 0; j < n; j++) {
    const b = ((j + 0.4 * S(seed, j, 7)) / n) * TAU;
    const L = len * (0.45 + 0.75 * H(seed, j, 50 + bo));
    const tipx = x + Math.cos(b) * (R + L) + S(seed, j, 90 + bo) * L * 0.25;
    const tipy = y + Math.sin(b) * (R + L) - L * 0.35 * rise;
    const b1 = b - wA, b2 = b + wA;
    ctx.moveTo(x + Math.cos(b1) * R, y + Math.sin(b1) * R);
    ctx.quadraticCurveTo(x + Math.cos(b1) * (R + L * 0.55), y + Math.sin(b1) * (R + L * 0.55), tipx, tipy);
    ctx.quadraticCurveTo(x + Math.cos(b2) * (R + L * 0.5), y + Math.sin(b2) * (R + L * 0.5), x + Math.cos(b2) * R, y + Math.sin(b2) * R);
    ctx.closePath();
  }
}
/**
 * Add to the path the ribbon along the ellipse (cx, cy, rx, ry, tilt) from angle a0 to a1 with radial half-width
 * hw(s) (s = 0 at a0 .. 1 at a1). side +1 keeps the near half (sin >= 0), -1 the far half, 0 all.
 * mode 'edge' adds only the outer edge polyline (for rims).
 */
function ellipseRibbon(ctx, cx, cy, rx, ry, tilt, a0, a1, hw, side = 0, mode = 'fill', m = 40) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), q = ry / Math.max(1e-3, rx);
  const P = (a, k) => { const ex = Math.cos(a) * (rx + k), ey = Math.sin(a) * (ry + k * q); return [cx + ex * ct - ey * st, cy + ex * st + ey * ct]; };
  let run = [];
  const flush = () => {
    if (run.length >= 2) {
      let p = P(run[0][0], run[0][1]); ctx.moveTo(p[0], p[1]);
      for (let i = 1; i < run.length; i++) { p = P(run[i][0], run[i][1]); ctx.lineTo(p[0], p[1]); }
      if (mode === 'fill') {
        for (let i = run.length - 1; i >= 0; i--) { p = P(run[i][0], -run[i][1]); ctx.lineTo(p[0], p[1]); }
        ctx.closePath();
      }
    }
    run = [];
  };
  let prevOk = false, prev = null;
  for (let i = 0; i <= m; i++) {
    const s = i / m, a = a0 + (a1 - a0) * s;
    const ok = side === 0 || (side > 0 ? Math.sin(a) >= 0 : Math.sin(a) < 0);
    if (ok) { if (!prevOk && prev) run.push(prev); run.push([a, hw(s)]); } else if (prevOk) { run.push([a, hw(s)]); flush(); }
    prevOk = ok; prev = [a, hw(s)];
  }
  flush();
}

// ---------------------------------------------------------------------------------------- explosion

const EXPLOSION = {
  pop: { dur: 0.5, puffs: 9, tongues: 7, sparks: 8, embers: 5, smoke: 5, flash: 0.07, ring: 1.6, debris: 0 },
  blast: { dur: 1.0, puffs: 15, tongues: 11, sparks: 16, embers: 12, smoke: 9, flash: 0.1, ring: 2.3, debris: 0 },
  big: { dur: 1.5, puffs: 22, tongues: 14, sparks: 26, embers: 20, smoke: 14, flash: 0.12, ring: 2.8, debris: 7 },
  huge: { dur: 2.2, puffs: 32, tongues: 20, sparks: 38, embers: 32, smoke: 22, flash: 0.16, ring: 3.4, debris: 12 },
};
/** Seconds each explosion size stays on screen (smoke included). */
export const EXPLOSION_LIFE = Object.fromEntries(Object.entries(EXPLOSION).map(([k, v]) => [k, v.dur * 1.6]));

const FIRE_OUT = [[0, '#FFB13B'], [0.05, '#FF6A00'], [0.2, '#E2481A'], [0.32, '#7A2E24'], [0.44, '#2E2629']];
const FIRE_MID = [[0, '#FFF1B0'], [0.07, '#FFB13B'], [0.26, '#FF7A1A'], [0.4, '#8A4028'], [0.54, '#463B3F']];
const FIRE_IN = [[0, '#FFFFFF'], [0.1, '#FFF1B0'], [0.28, '#FFC34A'], [0.44, '#F0722A'], [0.6, '#6E5852']];
const SPARK = [[0, '#FFFFFF'], [0.25, '#FFF1B0'], [0.55, '#FFB13B'], [1, '#FF6A00']];
const SMOKE = ['#241E22', '#3E3539', '#6A544E'];

/**
 * Bakugo's explosion at (x, y), fireball radius r, triggered at t0: a white-hot star flash, a fireball of
 * cel-shaded puffs (white core, #FFF1B0 / #FFB13B / #FF6A00 shells) with flame tongues, billowing grey-brown
 * smoke that rises and thins, sparks, embers, a shock ring and (big, huge) flying rubble.
 * size 'pop' (0.5 s) | 'blast' (1.0 s) | 'big' (1.5 s) | 'huge' (2.2 s); the smoke lingers to 1.6x that.
 * flat (0..1) squashes the underside for ground blasts; rise scales how fast the smoke climbs; ground (a y)
 * lets the rubble land. debris: null (by size) | true | false | a count.
 */
export function explosion(ctx, x, y, r, { t = 0, t0 = 0, seed = 1, size = 'blast', alpha = 1, rise = 1, flat = 0,
  glow = true, ring = true, sparks = true, embers = true, smoke = true, debris = null, ground = null } = {}) {
  const K = EXPLOSION[size] || EXPLOSION.blast;
  const D = K.dur, dt = t - t0;
  if (dt < 0 || dt > D * 1.6 || alpha <= 0.002 || r <= 0) return;
  const u = dt / D;
  const sd = seedOf(seed, 101), bo = boil(t);
  const E = easeOut(dt / (D * 0.2)) * (1 + 0.28 * clamp(u));        // fireball expansion
  const smokeU = smooth((u - 0.18) / 0.42);                           // fire -> smoke
  const fade = smooth((u - 0.8) / 0.8);                               // smoke thinning out
  const lift = rise * r * (0.2 * u + 0.85 * u * u);
  const cx = x, cy = y - lift * 0.8;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;

  if (glow) {
    const gI = dt < K.flash ? 1 : 0.85 * (1 - smooth(u / 0.7));
    if (gI > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const R = r * (1.9 + 0.7 * u);
      const g = ctx.createRadialGradient(x, cy, 0, x, cy, R);
      g.addColorStop(0, rgba('#FFD98A', 0.75 * gI)); g.addColorStop(0.28, rgba('#FF8A2A', 0.4 * gI)); g.addColorStop(1, rgba('#FF5A00', 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, cy, R, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  if (ring) {
    const ur = dt / (D * 0.3);
    if (ur < 1) shockRing(ctx, x, y, r * (0.6 + K.ring * easeOut(ur)), { width: r * 0.22 * (1 - ur) + 3, color: '#FFF4D8',
      alpha: 0.85 * (1 - ur) ** 1.5, squash: 1 - 0.65 * flat, outline: null, halo: 0.5 });
  }
  // billowing smoke behind the fireball
  if (smoke && u > 0.06) {
    ctx.globalAlpha = A0 * (1 - fade);
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let j = 0; j < K.smoke; j++) {
        const a = u - (0.06 + 0.16 * H(sd, j, 21));
        if (a <= 0) continue;
        const g = easeOut(a / 0.55);
        const ang = -Math.PI / 2 + S(sd, j, 22) * 2.1;
        const d = r * E * (0.7 + 0.6 * g) * (0.75 + 0.35 * H(sd, j, 23));
        const px = x + Math.cos(ang) * d * 1.1;
        const py = y + Math.sin(ang) * d * (1 - 0.5 * flat) - lift * (1.05 + 0.2 * H(sd, j, 25));
        const pr = r * (0.3 + 0.24 * H(sd, j, 24)) * (0.3 + 0.7 * g) * (1 + 0.55 * smooth(u)) * (1 - 0.6 * fade);
        if (pass === 0) circ(ctx, px + pr * 0.1, py + pr * 0.12, pr);
        else if (pass === 1) circ(ctx, px, py, pr * 0.9);
        else if (Math.sin(ang) < -0.25) circ(ctx, px - pr * 0.28, py - pr * 0.3, pr * 0.55);
      }
      ctx.fillStyle = SMOKE[pass];
      ctx.fill();
    }
  }
  // the fireball: every puff in three shells, each shell one flat colour (cel look), hotter inside
  const P = [];
  for (let i = 0; i < K.puffs; i++) {
    const a = H(sd, i, 1) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const d = 0.15 + 0.85 * Math.sqrt(H(sd, i, 2));
    const s = 0.36 + 0.26 * H(sd, i, 3);
    const top = 0.5 - 0.5 * sa * d;
    const wob = r * 0.045 * (1 - smokeU);
    const px = x + ca * d * r * E + S(sd, i, 400 + bo) * wob;
    const py = y + sa * d * r * E * (sa > 0 ? 0.85 * (1 - 0.75 * flat) : 0.85) + S(sd, i, 900 + bo) * wob - lift * (0.7 + 0.6 * top);
    const pr = s * r * (0.5 + 0.5 * E) * (1 + 0.45 * smokeU) * (1 - 0.65 * fade);
    P.push([px, py, pr, d, top]);
  }
  ctx.globalAlpha = A0 * (1 - fade);
  const SH = [[FIRE_OUT, 1, 0], [FIRE_MID, lerp(0.82, 0.86, smokeU), 0.26], [FIRE_IN, lerp(0.68, 0.56, smokeU), 0.5]];
  for (let si = 0; si < 3; si++) {
    const [stops, k, off] = SH[si];
    ctx.beginPath();
    for (const [px, py, pr, d, top] of P) {
      const kk = lerp(si === 2 ? k * (1.25 - 0.5 * d) : k, si === 2 ? k * clamp((top - 0.3) * 2.2) : k, smokeU);
      const ox = lerp((cx - px) * off, -pr * 0.15 * si, smokeU), oy = lerp((cy - py) * off, -pr * 0.17 * si, smokeU);
      circ(ctx, px + ox, py + oy, pr * kk);
    }
    if (si < 2 && u < 0.42) {
      const tl = (1 - smooth(u / 0.42)) * (0.5 + 0.5 * E);
      tongues(ctx, cx, cy, r * E * (si === 0 ? 0.78 : 0.6), K.tongues, r * (si === 0 ? 0.6 : 0.34) * tl, sd + si, bo, rise);
    }
    ctx.fillStyle = ramp(stops, u);
    ctx.fill();
  }
  if (u < 0.32) {
    const cu = (1 - u / 0.32) ** 0.7;
    ctx.beginPath();
    circ(ctx, cx, cy, r * E * 0.42 * cu);
    for (const [px, py, pr, d] of P) if (d < 0.5) circ(ctx, lerp(px, cx, 0.55), lerp(py, cy, 0.55), pr * 0.62 * cu);
    ctx.fillStyle = u < 0.1 ? '#FFFFFF' : '#FFF8DC';
    ctx.fill();
  }
  ctx.globalAlpha = A0;
  if (dt < K.flash) {
    const fu = dt / K.flash;
    ctx.globalAlpha = A0 * (1 - 0.4 * fu);
    ctx.fillStyle = '#FFFFFF';
    starPath(ctx, x, y, 8 + (sd & 3), r * (0.5 + 0.35 * fu), r * (1.3 + 0.7 * fu), H(sd, bo, 9) * TAU, sd + bo, 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFBE8';
    ctx.beginPath(); ctx.arc(x, y, r * (0.7 + 0.25 * fu), 0, TAU); ctx.fill();
    ctx.globalAlpha = A0;
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  if (sparks) {
    for (let k = 0; k < K.sparks; k++) {
      const tau = dt - 0.04 * H(sd, k, 61);
      const life = D * (0.25 + 0.4 * H(sd, k, 62));
      if (tau <= 0 || tau > life) continue;
      const ang = -Math.PI / 2 + S(sd, k, 63) * Math.PI * 0.95;
      const v = r * (5 + 8 * H(sd, k, 64)), kd = 2.5, g = r * 5;
      const ca = Math.cos(ang) * v / kd, sa = Math.sin(ang) * v / kd;
      const t1 = Math.max(0, tau - 0.045), e0 = 1 - Math.exp(-kd * t1), e1 = 1 - Math.exp(-kd * tau);
      const lu = tau / life;
      ctx.strokeStyle = ramp(SPARK, lu, 1 - lu * 0.6);
      ctx.lineWidth = Math.max(1.2, r * 0.03 * (1 - lu) + 1);
      ctx.beginPath();
      ctx.moveTo(x + ca * e0, y + sa * e0 + 0.5 * g * t1 * t1);
      ctx.lineTo(x + ca * e1, y + sa * e1 + 0.5 * g * tau * tau);
      ctx.stroke();
    }
  }
  if (embers) {
    for (let k = 0; k < K.embers; k++) {
      const a = u - (0.12 + 0.3 * H(sd, k, 71)), lifeU = 0.6 + 0.6 * H(sd, k, 72);
      if (a <= 0 || a > lifeU) continue;
      const ang = H(sd, k, 73) * TAU, d0 = r * 0.6 * Math.sqrt(H(sd, k, 74)), tt = a * D;
      const px = x + Math.cos(ang) * (d0 + r * 0.9 * tt) + Math.sin(tt * 5 + k) * r * 0.06;
      const py = y + Math.sin(ang) * d0 * 0.8 - r * (0.5 * tt + 0.6 * tt * tt) * rise;
      const al = (1 - a / lifeU) * (0.6 + 0.4 * Math.sin(t * 23 + k * 1.7));
      const er = Math.max(1.5, r * 0.018) * (0.7 + 0.6 * H(sd, k, 75));
      ctx.fillStyle = rgba('#FF8A2A', 0.3 * al); ctx.beginPath(); ctx.arc(px, py, er * 3, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#FFE08A', al); ctx.beginPath(); ctx.arc(px, py, er, 0, TAU); ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  const nd = debris === null ? K.debris : debris === true ? Math.max(6, K.debris) : debris === false ? 0 : debris | 0;
  if (nd > 0) rockDebris(ctx, { seed: sd, t, t0: t0 + K.flash * 0.8, x, y, n: nd, speed: r * 6.5, spread: 2.6, angle: -Math.PI / 2, gravity: r * 9,
    size: r * 0.09, colors: ['#3B3236', '#5A4C4C'], spin: 9, ground, alpha: 1 - fade, lineW: Math.max(1.5, r * 0.012) });
  ctx.restore();
}

// ------------------------------------------------------------------------------------------ AP shot

/**
 * Bakugo's AP SHOT: a focused beam from the palm (x0, y0) to (x1, y1), fired at t0. A charge (sparks
 * converging, a growing glow) plays for `charge` s before t0; the beam extends in 0.08 s, holds `hold` s
 * flickering (#FF6A00 body, #FFB13B, #FFF1B0 and white core, a twisting helix, pressure rings and a muzzle
 * flash), narrows out over `fade` s and leaves a smoky wisp for 0.7 s.
 */
export function apBeam(ctx, x0, y0, x1, y1, { t = 0, t0 = 0, width = 70, charge = 0.35, hold = 0.6, fade = 0.3, seed = 3, alpha = 1 } = {}) {
  const dt = t - t0;
  if (dt < -charge || dt > hold + fade + 0.7 || alpha <= 0.002) return;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const sd = seedOf(seed, 211), bo = boil(t);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  ctx.translate(x0, y0); ctx.rotate(Math.atan2(dy, dx));
  ctx.lineCap = 'round';
  if (dt < 0) {
    const cu = 1 + dt / charge;
    ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, 0, 0, width * (0.8 + 1.6 * cu), '#FF8A2A', 0.6 * cu);
    for (let k = 0; k < 12; k++) {
      const ph = fract(cu * 1.6 + H(sd, k, 31)), a = H(sd, k, 32) * TAU;
      const R0 = width * (2.6 - 2.2 * ph), R1 = R0 + width * 0.5 * (1 - ph);
      ctx.strokeStyle = rgba('#FFD27A', 0.9 * ph * cu); ctx.lineWidth = 2 + 2 * cu;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * R1, Math.sin(a) * R1); ctx.lineTo(Math.cos(a) * R0, Math.sin(a) * R0); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FFF1B0';
    starPath(ctx, 0, 0, 6, width * 0.15 * cu, width * (0.3 + 0.25 * H(sd, bo, 33)) * cu, H(sd, bo, 34) * TAU, sd + bo, 0.4);
    ctx.fill();
    ctx.restore();
    return;
  }
  const len = L * easeOut(dt / 0.08);
  const off = smooth((dt - hold) / fade);
  if (off < 1) {
    const w = width * (1 - off) * (1 + 0.08 * S(sd, bo, 1));
    const m = Math.max(8, Math.ceil(len / 22));
    const E = [];
    for (let k = 0; k <= m; k++) {
      const xx = (k / m) * len;
      const prof = Math.min(1, 0.55 + (0.45 * xx) / (width * 1.5));
      E.push([xx, (w / 2) * prof * (1 + 0.1 * Math.sin(xx * 0.045 - dt * 55) + 0.06 * S(sd, k, 100 + bo))]);
    }
    const body = (sc) => {
      ctx.beginPath();
      ctx.moveTo(0, -E[0][1] * sc);
      for (let k = 1; k <= m; k++) ctx.lineTo(E[k][0], -E[k][1] * sc);
      ctx.arc(len, 0, E[m][1] * sc, -Math.PI / 2, Math.PI / 2);
      for (let k = m; k >= 0; k--) ctx.lineTo(E[k][0], E[k][1] * sc);
      ctx.closePath();
    };
    ctx.globalCompositeOperation = 'lighter';
    body(2.5); ctx.fillStyle = rgba('#FF6A00', 0.22); ctx.fill();
    body(1.6); ctx.fillStyle = rgba('#FFB13B', 0.24); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    body(1); ctx.fillStyle = '#FF6A00'; ctx.fill();
    body(0.68); ctx.fillStyle = '#FFB13B'; ctx.fill();
    body(0.38); ctx.fillStyle = '#FFF1B0'; ctx.fill();
    body(0.15); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.lineWidth = Math.max(1.5, w * 0.06); ctx.strokeStyle = rgba('#FFF6D0', 0.85);
    for (const ph of [0, Math.PI]) {
      ctx.beginPath();
      for (let xx = 0; xx <= len; xx += 10) {
        const yy = Math.sin(xx * 0.035 - dt * 40 + ph) * w * 0.4 * Math.min(1, 0.55 + (0.45 * xx) / (width * 1.5));
        if (xx === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const ph = fract(dt * 2.6 + k / 3), a = (1 - ph) * (1 - off);
      ctx.strokeStyle = rgba('#FFFFFF', 0.75 * a); ctx.lineWidth = 3 + 3 * (1 - ph);
      ctx.beginPath(); ctx.ellipse(ph * Math.min(len, width * 6), 0, w * 0.2 + 4, w * (0.75 + 0.6 * ph), 0, 0, TAU); ctx.stroke();
    }
    const mf = 1 - smooth(dt / 0.3);
    ctx.fillStyle = '#FFF1B0';
    starPath(ctx, 0, 0, 7, w * 0.5, w * (0.8 + 0.4 * H(sd, bo, 35)) * (0.7 + 0.5 * mf), H(sd, bo, 36) * TAU, sd + bo * 3, 0.45);
    ctx.fill();
    ctx.fillStyle = '#FFF8E0';
    starPath(ctx, len, 0, 8, w * 0.45, w * (0.8 + 0.3 * H(sd, bo, 37)), H(sd, bo, 38) * TAU, sd + bo * 5, 0.5);
    ctx.fill();
  }
  const sm = dt - hold;
  if (sm > 0) {
    const a = 1 - smooth(sm / (fade + 0.7)), n = Math.max(6, Math.round(L / (width * 0.5))), pts = [];
    for (let k = 0; k <= n; k++) pts.push([(k / n) * L, Math.sin(k * 0.9 + sm * 2.5) * width * 0.16 - sm * (30 + 26 * H(sd, k, 121))]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [colr, lw, dy] of [['#4E4246', 0.62, 0], ['#7E655E', 0.26, -0.15]]) {
      ctx.beginPath();
      pts.forEach(([xx, yy], k) => (k ? ctx.lineTo(xx, yy + dy * width) : ctx.moveTo(xx, yy + dy * width)));
      ctx.strokeStyle = colr; ctx.lineWidth = width * lw * (0.6 + 0.6 * smooth(sm / 0.6)); ctx.globalAlpha = A0 * a * 0.8; ctx.stroke();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------- howitzer

/**
 * HOWITZER IMPACT around (cx, cy): a spinning tornado of flame. Ribbons of fire (#FF6A00 / #FFB13B / #FFF1B0 with
 * flame tongues licking up their top edges) spiral up a funnel of radius ~r and height h (default 2.4 r), dark
 * smoke bands wrap in between them and billow off the rim, small blasts pop along it. It builds and spins faster
 * from t0 to t0 + detT (default 2.0 s), then flings outward and detonates as a 'huge' explosion (radius 1.35 r).
 * part 'back' | 'front' | 'all': the half behind or in front of Bakugo (pops and the detonation come with
 * 'front' and 'all').
 */
export function howitzer(ctx, cx, cy, r, { t = 0, t0 = 0, seed = 5, detT = 2.0, part = 'all', alpha = 1, h = null, turns = 1.3, ribbons = 4 } = {}) {
  const dt = t - t0;
  if (dt < 0 || alpha <= 0.002) return;
  const sd = seedOf(seed, 307), bo = boil(t), det = dt - detT;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  if (det < 0.35) {
    const build = 0.3 + 0.7 * smooth(dt / (detT * 0.8));
    const col = det > 0 ? easeOut(det / 0.35) : 0, vanish = det > 0 ? 1 - smooth(det / 0.35) : 1;
    const hh = ((h ?? r * 2.4) / 2) * (0.55 + 0.45 * build);
    const spinAt = (tt) => TAU * (1.0 * tt + 0.55 * tt * tt);
    const spin = spinAt(dt);
    const Rf = (s) => r * (0.3 + 0.7 * (1 - s) ** 0.85) * (0.5 + 0.5 * build) * (1 + 1.5 * col);
    const M = 56, sq = 0.3;
    const band = (th0, wk, rk, spinK, sp = spin) => {
      const P = [];
      for (let i = 0; i <= M; i++) {
        const s = i / M, th = th0 + sp * spinK + turns * TAU * s, R = Rf(s) * rk;
        const w = r * wk * Math.sin(Math.PI * clamp(0.04 + s * 0.94)) ** 0.6 * (0.55 + 0.45 * build) * (1 - 0.5 * col);
        P.push([cx + R * Math.cos(th), cy - hh + 2 * hh * s + R * sq * Math.sin(th), w, Math.sin(th)]);
      }
      return P;
    };
    const fireB = [], smokeB = [];
    for (let k = 0; k < ribbons; k++) {
      fireB.push(band((k / ribbons) * TAU + H(sd, k, 1) * 0.4, 0.17, 1, 1));
      smokeB.push(band(((k + 0.5) / ribbons) * TAU + H(sd, k, 2) * 0.4, 0.2, 1.1, 0.93));
    }
    const addRuns = (P, front, k, dy = 0) => {
      const emit = (a, e) => {
        if (e - a < 1) return;
        ctx.moveTo(P[a][0], P[a][1] - P[a][2] * k + dy * P[a][2]);
        for (let i = a + 1; i <= e; i++) ctx.lineTo(P[i][0], P[i][1] - P[i][2] * k + dy * P[i][2]);
        for (let i = e; i >= a; i--) ctx.lineTo(P[i][0], P[i][1] + P[i][2] * k + dy * P[i][2]);
        ctx.closePath();
      };
      let start = -1;
      for (let i = 0; i < P.length; i++) {
        const ok = (P[i][3] >= 0) === front;
        if (ok && start < 0) start = Math.max(0, i - 1);
        if (!ok && start >= 0) { emit(start, i); start = -1; }
      }
      if (start >= 0) emit(start, P.length - 1);
    };
    const addTongues = (P, front, kb, kLen) => {
      for (let i = 3; i < P.length - 3; i += 3) {
        if ((P[i][3] >= 0) !== front) continue;
        const [x, y, w] = P[i], L = r * kLen * (0.35 + 0.8 * H(sd + kb, i, 600 + bo)) * (0.5 + 0.5 * build), lx = S(sd + kb, i, 700 + bo) * w * 0.8;
        ctx.moveTo(x - w * 0.7, y - w * 0.5);
        ctx.quadraticCurveTo(x - w * 0.3, y - w - L * 0.55, x + lx, y - w - L);
        ctx.quadraticCurveTo(x + w * 0.25, y - w - L * 0.35, x + w * 0.7, y - w * 0.5);
        ctx.closePath();
      }
    };
    const passes = part === 'all' ? [false, true] : [part === 'front'];
    for (const front of passes) {
      ctx.globalAlpha = A0 * vanish;
      if (!front) {
        ctx.beginPath();
        for (let i = 0; i <= 20; i++) ctx.lineTo(cx - Rf(i / 20) * 1.05, cy - hh + (2 * hh * i) / 20);
        for (let i = 20; i >= 0; i--) ctx.lineTo(cx + Rf(i / 20) * 1.05, cy - hh + (2 * hh * i) / 20);
        ctx.closePath(); ctx.fillStyle = rgba('#3A2A2C', 0.5 * build); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        glowDisc(ctx, cx, cy, r * (1.3 + 0.9 * build), '#FF8A2A', 0.55 * build);
        ctx.globalCompositeOperation = 'source-over';
      }
      // smoke billowing off the funnel's rim
      const puffs = [];
      for (let j = 0; j < 12; j++) {
        const s = 0.02 + 0.3 * H(sd, j, 40), ph = H(sd, j, 41) * TAU + spin * 0.6, R = Rf(s) * 1.25;
        if ((Math.sin(ph) >= 0) !== front) continue;
        puffs.push([cx + R * Math.cos(ph), cy - hh + 2 * hh * s + R * sq * Math.sin(ph) - r * 0.12 * build, r * (0.16 + 0.14 * H(sd, j, 42)) * build * (1 + col)]);
      }
      for (const [colr, k, ox, oy] of [['#241E22', 1, 0.08, 0.1], ['#3E3539', 0.9, -0.03, -0.04], ['#6A544E', 0.45, -0.3, -0.32]]) {
        ctx.beginPath(); for (const [x, y, pr] of puffs) circ(ctx, x + ox * pr, y + oy * pr, pr * k); ctx.fillStyle = colr; ctx.fill();
      }
      ctx.beginPath(); for (const P of smokeB) addRuns(P, front, 1); ctx.fillStyle = front ? '#3A3135' : '#2A2326'; ctx.fill();
      ctx.beginPath(); for (const P of smokeB) addRuns(P, front, 0.42, -0.45); ctx.fillStyle = front ? '#5E4C4A' : '#3E3436'; ctx.fill();
      ctx.beginPath(); fireB.forEach((P, k) => { addRuns(P, front, 1); addTongues(P, front, k, 0.34); }); ctx.fillStyle = front ? '#FF6A00' : '#C8481C'; ctx.fill();
      ctx.beginPath(); fireB.forEach((P, k) => { addRuns(P, front, 0.6, -0.2); addTongues(P, front, k + 7, 0.16); }); ctx.fillStyle = front ? '#FFB13B' : '#E8782A'; ctx.fill();
      if (front) { ctx.beginPath(); for (const P of fireB) addRuns(P, true, 0.24, -0.3); ctx.fillStyle = '#FFF1B0'; ctx.fill(); }
      ctx.beginPath();
      for (let j = 0; j < 6; j++) {
        const s = (j + 0.5) / 6, th = spin * 1.15 + j * 1.1 + turns * TAU * s, R = Rf(s) * 1.2;
        ellipseRibbon(ctx, cx, cy - hh + 2 * hh * s, R, R * sq, 0, th - 1.7, th, (q) => r * 0.022 * Math.sin(Math.PI * q), front ? 1 : -1);
      }
      ctx.fillStyle = rgba('#FFF3C8', 0.85 * build); ctx.fill();
      ctx.globalAlpha = A0;
      if (front) {
        for (let j = 0; j < 8; j++) {
          const tp = 0.12 + j * 0.23;
          if (tp >= detT || dt < tp || dt > tp + 0.5) continue;
          const P = band((j % ribbons / ribbons) * TAU, 0.13, 1, 1, spinAt(tp))[Math.round(M * (0.15 + 0.7 * H(sd, j, 9)))];
          explosion(ctx, P[0], P[1], r * 0.24, { t, t0: t0 + tp, size: 'pop', seed: sd + j, ring: false, debris: false, smoke: false });
        }
      }
    }
  }
  if (det >= 0 && part !== 'back') explosion(ctx, cx, cy, r * 1.35, { t, t0: t0 + detT, seed: sd + 11, size: 'huge' });
  ctx.restore();
}

// --------------------------------------------------------------------------------------- stun flash

/**
 * STUN GRENADE at (x, y), fired at t0: a pre-glow for 0.15 s, then a blinding white wash over the whole frame
 * (full for 0.25 s) that fades out by `dur` (1.4 s), under a hot core, an anamorphic blue-white lens streak,
 * star spikes, lens ghosts and ringing rings.
 */
export function stunFlash(ctx, x, y, { t = 0, t0 = 0, alpha = 1, size = 1, dur = 1.4 } = {}) {
  const dt = t - t0;
  if (dt < -0.15 || dt > dur || alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  if (dt < 0) {
    const u = 1 + dt / 0.15;
    ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, x, y, 160 * size * u, '#E8F6FF', 0.85 * u);
    twinkle(ctx, x, y, 70 * size * u, { rot: u, color: '#FFFFFF', glow: '#BFE8FF', alpha: u });
    ctx.restore();
    return;
  }
  const W = dt < 0.05 ? dt / 0.05 : dt < 0.25 ? 1 : 1 - smooth((dt - 0.25) / (dur - 0.35));
  ctx.globalAlpha = A0 * Math.min(1, W * 1.02);
  wash(ctx, '#F6FAFF');
  ctx.globalAlpha = A0;
  const k = 1 - smooth((dt - 0.15) / (dur * 0.85));
  ctx.globalCompositeOperation = 'lighter';
  glowDisc(ctx, x, y, 900 * size, '#DDF2FF', 0.8 * k);
  glowDisc(ctx, x, y, 260 * size, '#FFFFFF', 0.9 * k);
  for (const [hw, hh, colr, a] of [[1900, 34, '#7FC8FF', 0.45], [1500, 12, '#CFEFFF', 0.8], [900, 4, '#FFFFFF', 1]]) {
    const g = ctx.createLinearGradient(x - hw * size, 0, x + hw * size, 0);
    g.addColorStop(0, rgba(colr, 0)); g.addColorStop(0.5, rgba(colr, a * k)); g.addColorStop(1, rgba(colr, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, hw * size, hh * size, 0, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = rgba('#FFFFFF', 0.85 * k);
  for (const ang of [Math.PI / 2, 0.42, -0.42]) {
    const L = (ang === Math.PI / 2 ? 520 : 380) * size, wv = 7 * size;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(0, -wv); ctx.lineTo(L, 0); ctx.lineTo(0, wv); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const gx = 960 - x, gy = 540 - y;
  for (const [f, rr, colr] of [[0.55, 46, '#7FE0FF'], [0.9, 90, '#B48CFF'], [1.35, 34, '#9FFFD8'], [1.7, 130, '#7FB8FF']]) {
    const px = x + gx * 2 * f, py = y + gy * 2 * f;
    ctx.fillStyle = rgba(colr, 0.22 * k);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; if (i) ctx.lineTo(px + Math.cos(a) * rr * size, py + Math.sin(a) * rr * size); else ctx.moveTo(px + Math.cos(a) * rr * size, py + Math.sin(a) * rr * size); }
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const ru = (dt - i * 0.12) / 0.7;
    if (ru <= 0 || ru >= 1) continue;
    ctx.strokeStyle = rgba('#CFEFFF', 0.5 * (1 - ru)); ctx.lineWidth = (10 - 7 * ru) * size;
    ctx.beginPath(); ctx.arc(x, y, (80 + 900 * easeOut(ru)) * size, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------- Deku: Full Cowl

/**
 * Deku's Full Cowl: green lightning (#5CFF8A glow, #B8FFD0 / white core) crackling over a body region,
 * given as a bbox {x, y, w, h} or a list of points (rig joints, [x, y] or {x, y}). level 0.45 is normal,
 * 1.0 the finale (more, longer, brighter arcs plus an aura). Arcs re-roll every 2 frames; ~30% leap off the
 * body with a spark at the end.
 */
export function cowlLightning(ctx, region, { t = 0, seed = 1, level = 0.45, alpha = 1, color = '#5CFF8A', core = '#E9FFF1', glow = true, width = 1 } = {}) {
  if (alpha <= 0.002 || level <= 0) return;
  let pts = null, bx, by, bw, bh;
  if (Array.isArray(region)) {
    pts = region.map(xy);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of pts) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
    bx = x0; by = y0; bw = Math.max(30, x1 - x0); bh = Math.max(30, y1 - y0);
  } else ({ x: bx, y: by, w: bw, h: bh } = region);
  const size = Math.sqrt(bw * bh), mx = bx + bw / 2, my = by + bh / 2;
  const sc = clamp(size / 380, 0.3, 2.5) * width;
  const bo = boil(t), sd = seedOf(seed, 401);
  const n = Math.round(3 + 18 * level);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (glow && level > 0.6) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(mx, my); ctx.scale(1, bh / Math.max(1, bw));
    glowDisc(ctx, 0, 0, bw * 0.75, color, 0.28 * (level - 0.5) * (0.85 + 0.15 * S(sd, bo, 2)));
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.beginPath();
  const tips = [];
  for (let k = 0; k < n; k++) {
    const hk = (sd + bo * 7919 + k * 131) | 0;
    if (H(hk, 1, 3) > 0.84) continue;
    let sx, sy;
    if (pts) {
      const j = Math.min(pts.length - 1, Math.floor(H(hk, 2, 3) * pts.length));
      sx = pts[j][0] + S(hk, 3, 3) * size * 0.08; sy = pts[j][1] + S(hk, 4, 3) * size * 0.08;
    } else {
      const a = H(hk, 2, 3) * TAU, rr = Math.sqrt(H(hk, 3, 3));
      sx = mx + Math.cos(a) * rr * bw * 0.5; sy = my + Math.sin(a) * rr * bh * 0.5;
    }
    const out = H(hk, 5, 3) < 0.3;
    const len = size * (out ? 0.22 + 0.25 * H(hk, 6, 3) : 0.1 + 0.2 * H(hk, 6, 3)) * (0.75 + 0.5 * level);
    let dir;
    if (out) dir = Math.atan2(sy - my, sx - mx) + S(hk, 7, 3) * 0.8;
    else if (pts && pts.length > 1) {
      const j = Math.min(pts.length - 1, Math.floor(H(hk, 2, 3) * pts.length)), j2 = j + (H(hk, 9, 4) < 0.5 && j > 0 ? -1 : j < pts.length - 1 ? 1 : -1);
      dir = Math.atan2(pts[j2][1] - sy, pts[j2][0] - sx) + S(hk, 7, 3) * 0.5;
    } else dir = H(hk, 7, 3) * TAU;
    const m = 3 + Math.floor(H(hk, 8, 3) * 3);
    const ex = sx + Math.cos(dir) * len, ey = sy + Math.sin(dir) * len;
    const v = zigzag(ctx, sx, sy, ex, ey, m, len * 0.3, hk);
    if (H(hk, 9, 3) < 0.45) {
      const q = v[Math.floor(v.length / 2)], fd = dir + S(hk, 10, 3) * 1.2, fl = len * 0.45;
      zigzag(ctx, q[0], q[1], q[0] + Math.cos(fd) * fl, q[1] + Math.sin(fd) * fl, 3, fl * 0.3, hk + 5);
    }
    if (out) tips.push([ex, ey]);
  }
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(color, 0.26 + 0.2 * level); ctx.lineWidth = 13 * sc; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.strokeStyle = color; ctx.lineWidth = 4.4 * sc; ctx.stroke();
  ctx.strokeStyle = core; ctx.lineWidth = 1.9 * sc; ctx.stroke();
  ctx.fillStyle = core;
  ctx.beginPath();
  for (const [px, py] of tips) circ(ctx, px, py, 2.6 * sc);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------------------------- Blackwhip

function resample(pts, step) {
  const P = pts.map(xy);
  const xs = [], ys = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < m; j++) {
      const u = j / m, u2 = u * u, u3 = u2 * u;
      xs.push(0.5 * (2 * p1[0] + (p2[0] - p0[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * u3));
      ys.push(0.5 * (2 * p1[1] + (p2[1] - p0[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * u3));
    }
  }
  xs.push(P[P.length - 1][0]); ys.push(P[P.length - 1][1]);
  const s = [0];
  for (let i = 1; i < xs.length; i++) s.push(s[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  return { xs, ys, s, len: s[s.length - 1] };
}

/**
 * Deku's BLACKWHIP along the polyline pts (from his forearm outward): several black, slightly translucent
 * tendrils braided around the path, tapering to grasping tips, with a green (#5CFF8A) edge glow and crackle.
 * extend 0..1 is how far it has lashed out (default: from t0, out in 0.22 s with a whip wave that settles
 * by 0.7 s). wrap {x, y, w, h, coils = 3, u} coils it around a target (u 0..1 tightens; default from t0,
 * 0.2-0.55 s). part 'back' draws the far half of the coils, 'front' the tendril and the near half, 'all'
 * both. Returns {tip: [x, y], length}.
 */
export function blackwhip(ctx, pts, { t = 0, t0 = 0, extend = null, seed = 1, width = 40, wrap = null, strands = 4,
  alpha = 0.92, part = 'all', crackle = 1, lash = 1, glow = true } = {}) {
  const dt = t - t0;
  const ext = clamp(extend ?? easeOut(dt / 0.22));
  if (ext <= 0.001 || alpha <= 0.002 || !pts || pts.length < 2) return null;
  const sd = seedOf(seed, 503), bo = boil(t);
  const G = '#5CFF8A';
  const R = resample(pts, 8);
  const vis = Math.max(1, R.len * ext);
  const xs = [], ys = [], ss = [];
  for (let i = 0; i < R.xs.length; i++) {
    if (R.s[i] >= vis) {
      const k = i > 0 ? (vis - R.s[i - 1]) / Math.max(1e-6, R.s[i] - R.s[i - 1]) : 0;
      xs.push(i > 0 ? lerp(R.xs[i - 1], R.xs[i], k) : R.xs[0]); ys.push(i > 0 ? lerp(R.ys[i - 1], R.ys[i], k) : R.ys[0]); ss.push(vis);
      break;
    }
    xs.push(R.xs[i]); ys.push(R.ys[i]); ss.push(R.s[i]);
  }
  const N = xs.length;
  const settle = extend === null ? smooth(dt / 0.7) : ext;
  const nx = [], ny = [], cx = [], cy = [];
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
    let tx = xs[b] - xs[a], ty = ys[b] - ys[a];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    nx.push(-ty); ny.push(tx);
    const f = ss[i] / vis;
    const wave = lash * width * 1.5 * Math.sin(ss[i] * 0.022 - dt * 22) * f * f * (1 - settle);
    cx.push(xs[i] - ty * wave); cy.push(ys[i] + tx * wave);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const crack = (px, py, len, hk) => {
    const a = H(hk, 1, 7) * TAU;
    zigzag(ctx, px, py, px + Math.cos(a) * len, py + Math.sin(a) * len, 4, len * 0.3, hk);
  };
  const strokeCrackles = (sc) => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(G, 0.35); ctx.lineWidth = 6 * sc; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = G; ctx.lineWidth = 2.2 * sc; ctx.stroke();
    ctx.strokeStyle = '#E9FFF1'; ctx.lineWidth = 0.9 * sc; ctx.stroke();
  };
  const sc = clamp(width / 34, 0.4, 3);

  const coils = (side) => {
    if (!wrap) return;
    const wu = wrap.u ?? (extend === null ? clamp((dt - 0.2) / 0.35) : ext >= 1 ? 1 : 0);
    if (wu <= 0) return;
    const nC = wrap.coils ?? 3, tight = lerp(1.55, 1.04, easeOut(wu));
    const wcx = wrap.x + wrap.w / 2;
    const hw = (s) => width * 0.42 * Math.min(1, s / 0.06 + 0.3, (1 - s) / 0.08 + 0.2);
    const geo = [];
    for (let c = 0; c < nC; c++) {
      const yc = wrap.y + (wrap.h * (c + 0.5)) / nC + S(sd, c, 60) * wrap.h * 0.04;
      const rx = wrap.w * 0.5 * tight, ry = rx * 0.32, tilt = S(sd, c, 61) * 0.22;
      const a0 = -Math.PI * 0.5 + c * 1.3 + S(sd, c, 62);
      geo.push([yc, rx, ry, tilt, a0, a0 + wu * TAU * 1.08]);
    }
    if (glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      for (const [yc, rx, ry, tilt, a0, a1] of geo) ellipseRibbon(ctx, wcx, yc, rx, ry, tilt, a0, a1, (s) => hw(s) * 2.2, side);
      ctx.fillStyle = rgba(G, 0.14); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.beginPath();
    for (const [yc, rx, ry, tilt, a0, a1] of geo) ellipseRibbon(ctx, wcx, yc, rx, ry, tilt, a0, a1, hw, side);
    ctx.fillStyle = side < 0 ? '#0E1A13' : '#040605';
    ctx.globalAlpha = A0 * (side < 0 ? 0.88 : 1);
    ctx.fill();
    ctx.globalAlpha = A0;
    ctx.beginPath();
    for (const [yc, rx, ry, tilt, a0, a1] of geo) ellipseRibbon(ctx, wcx, yc, rx, ry, tilt, a0, a1, hw, side, 'edge');
    ctx.strokeStyle = G; ctx.lineWidth = Math.max(1.2, width * 0.075); ctx.globalAlpha = A0 * (side < 0 ? 0.5 : 0.9); ctx.stroke();
    ctx.globalAlpha = A0;
    if (side > 0 && wu >= 1 && crackle > 0) {
      ctx.beginPath();
      for (let k = 0; k < Math.round(5 * crackle); k++) {
        const hk = (sd + bo * 977 + k * 53) | 0;
        if (H(hk, 2, 9) > 0.7) continue;
        const [yc, rx, ry] = geo[k % geo.length], a = H(hk, 3, 9) * Math.PI;
        crack(wcx + Math.cos(a) * rx, yc + Math.sin(a) * ry, width * (0.8 + 0.8 * H(hk, 4, 9)), hk);
      }
      strokeCrackles(sc);
    }
  };

  if (part !== 'front') coils(-1);
  if (part !== 'back') {
    if (glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.moveTo(cx[0], cy[0]); for (let i = 1; i < N; i++) ctx.lineTo(cx[i], cy[i]);
      ctx.strokeStyle = 'rgba(4,8,6,0.3)'; ctx.lineWidth = width * 1.5; ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      for (const [lw, a] of [[2.8, 0.12], [1.5, 0.2]]) {
        ctx.beginPath(); ctx.moveTo(cx[0], cy[0]);
        for (let i = 1; i < N; i++) ctx.lineTo(cx[i], cy[i]);
        ctx.strokeStyle = rgba(G, a); ctx.lineWidth = width * lw; ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    const back = [], front = [], rims = [];
    for (let j = 0; j < strands; j++) {
      const ph = (j / strands) * TAU + S(sd, j, 1) * 0.5, pitch = width * (4.2 + 1.2 * H(sd, j, 2));
      let run = [], runFront = null;
      const close = () => {
        if (run.length >= 2) {
          (runFront ? front : back).push(run);
          if (runFront) rims.push(run);
        }
      };
      for (let i = 0; i < N; i++) {
        const f = ss[i] / vis;
        const th = (ss[i] / pitch) * TAU + ph - dt * 5;
        const off = Math.sin(th) * width * 0.36 * (1 + 1.6 * f * f);
        const tip = clamp((1 - f) / 0.12);
        const wj = width * 0.42 * (1 - 0.5 * f) * Math.sqrt(tip) + 0.4;
        const isF = Math.cos(th) >= 0;
        const s0 = [cx[i] + nx[i] * (off + wj / 2), cy[i] + ny[i] * (off + wj / 2), cx[i] + nx[i] * (off - wj / 2), cy[i] + ny[i] * (off - wj / 2)];
        if (runFront !== null && isF !== runFront) { const last = run[run.length - 1]; run.push(s0); close(); run = [last, s0]; }
        else run.push(s0);
        runFront = isF;
      }
      close();
    }
    const fillRuns = (runs) => {
      ctx.beginPath();
      for (const rn of runs) {
        ctx.moveTo(rn[0][0], rn[0][1]);
        for (let i = 1; i < rn.length; i++) ctx.lineTo(rn[i][0], rn[i][1]);
        for (let i = rn.length - 1; i >= 0; i--) ctx.lineTo(rn[i][2], rn[i][3]);
        ctx.closePath();
      }
    };
    fillRuns(back); ctx.fillStyle = '#0E1A13'; ctx.globalAlpha = A0 * 0.85; ctx.fill();
    fillRuns(front); ctx.fillStyle = '#040605'; ctx.globalAlpha = A0; ctx.fill();
    ctx.beginPath();
    for (const rn of rims) { ctx.moveTo(rn[0][0], rn[0][1]); for (let i = 1; i < rn.length; i++) ctx.lineTo(rn[i][0], rn[i][1]); }
    ctx.strokeStyle = G; ctx.lineWidth = Math.max(1.2, width * 0.075); ctx.globalAlpha = A0 * 0.85; ctx.stroke();
    ctx.globalAlpha = A0;
    if (crackle > 0) {
      ctx.beginPath();
      const nk = Math.round((vis / 110) * crackle) + 1;
      for (let k = 0; k < nk; k++) {
        const hk = (sd + bo * 613 + k * 71) | 0;
        if (H(hk, 1, 8) > 0.65) continue;
        const i = Math.floor(H(hk, 2, 8) * N);
        crack(cx[i] + nx[i] * S(hk, 3, 8) * width * 0.5, cy[i] + ny[i] * S(hk, 3, 8) * width * 0.5, width * (0.7 + 0.9 * H(hk, 4, 8)), hk);
      }
      strokeCrackles(sc);
    }
  }
  if (part !== 'back') coils(1);
  ctx.restore();
  return { tip: [cx[N - 1], cy[N - 1]], length: vis };
}

// -------------------------------------------------------------------------------------- smokescreen

/**
 * Deku's SMOKESCREEN: thick dark smoke erupting from src (default the bottom middle of the box) at t0 and
 * filling the box centred on (cx, cy), w x h, in ~1 s; then it rolls (puffs drift, breathe and turn their
 * lit side) for as long as it is drawn. density 0..1 thins it; alpha fades it as one flat image.
 */
export function smokescreen(ctx, { t = 0, t0 = 0, cx = 960, cy = 640, w = 1700, h = 760, seed = 1, density = 1, alpha = 1, src = null,
  colors = ['#141217', '#29242D', '#3A3340', '#5A4E5C'] } = {}) {
  const dt = t - t0;
  if (dt < 0 || alpha <= 0.002 || density <= 0) return;
  const sd = seedOf(seed, 601);
  const [sx, sy] = src ? xy(src) : [cx, cy + h * 0.38];
  const N = Math.round(22 + 46 * density), minD = Math.min(w, h);
  const items = [];
  for (let i = 0; i < N; i++) {
    const a = dt - 0.32 * H(sd, i, 1) ** 1.5;
    if (a <= 0) continue;
    const k = easeOut(a / 0.75);
    const tx = cx + S(sd, i, 2) * w * 0.46, ty = cy + S(sd, i, 3) * h * 0.44, roll = t * 0.5;
    const px = lerp(sx, tx, k) + Math.sin(roll + i * 1.3) * minD * 0.02;
    const py = lerp(sy, ty, k) + Math.cos(roll * 0.8 + i * 2.1) * minD * 0.015;
    const pr = minD * (0.13 + 0.11 * H(sd, i, 4)) * (0.25 + 0.75 * k) * (1 + 0.05 * Math.sin(t * 1.2 + i));
    const la = -2.3 + 0.5 * Math.sin(t * 0.7 + i);
    items.push([px, py, pr, i, Math.cos(la), Math.sin(la), clamp(1.25 - (py - (cy - h * 0.5)) / (h * 0.7))]);
  }
  items.sort((p, q) => p[1] - q[1]);
  const draw = (c) => {
    const fu = smooth((dt - 0.15) / 0.8) * Math.min(1, density * 1.2);
    if (fu > 0) { c.fillStyle = colors[1]; c.beginPath(); c.ellipse(cx, cy, w * 0.46 * fu, h * 0.42 * fu, 0, 0, TAU); c.fill(); }
    const shell = (col, k, o, minLit) => {
      c.beginPath();
      for (const [px, py, pr, , lx, ly, lit] of items) if (lit >= minLit) circ(c, px + lx * pr * o, py + ly * pr * o, pr * k);
      c.fillStyle = col; c.fill();
    };
    // rims: a shadow shell away from the light, a lit shell towards it (warmer on the upper puffs), then the
    // body on top, so only the outer edges keep their light and shade
    shell(colors[0], 1, -0.12, -1);
    shell(colors[2], 0.97, 0.13, -1);
    shell(colors[3], 0.97, 0.13, 0.35);
    shell(colors[1], 0.94, 0, -1);
    c.strokeStyle = colors[0]; c.lineCap = 'round';
    for (const [px, py, pr, i, lx, ly] of items) {
      if (H(sd, i, 9) < 0.55) continue;
      const a = Math.atan2(-ly, -lx);
      c.lineWidth = Math.max(2, pr * 0.035);
      c.beginPath(); c.arc(px + lx * pr * 0.05, py + ly * pr * 0.05, pr * 0.84, a - 0.7, a + 0.6); c.stroke();
    }
    if (dt < 0.5) dustCloud(c, sx, sy, minD * 0.18 * (0.4 + 1.2 * easeOut(dt / 0.4)), { seed: sd, t, fill: colors[2], shade: colors[0], outline: null, alpha: 1 - smooth(dt / 0.5), grow: easeOut(dt / 0.3) });
  };
  if (alpha < 0.998) withAlpha(ctx, alpha, draw); else draw(ctx);
}

// ------------------------------------------------------------------------------------ Danger Sense

/**
 * Deku's Danger Sense around a head at (x, y), radius r: jagged white zigzag lines with an ink edge popping out
 * around the top and sides at t0 (in 0.08 s), re-drawn every 2 frames, fading out by dur (0.9 s).
 */
export function dangerSense(ctx, x, y, r, { t = 0, t0 = 0, dur = 0.9, alpha = 1, color = '#FFFFFF', ink = INK, n = 8, seed = 1 } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > dur || alpha <= 0.002) return;
  const pop = easeOut(dt / 0.08), sd = seedOf(seed, 701), bo = boil(t);
  ctx.save();
  ctx.globalAlpha *= alpha * (1 - smooth((dt - dur * 0.6) / (dur * 0.4)));
  ctx.lineJoin = 'miter'; ctx.miterLimit = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI - 0.45 + ((i + 0.5 + 0.35 * S(sd, i, bo)) / n) * (Math.PI + 0.9);
    const r0 = r * (1.08 + 0.12 * H(sd, i, bo + 7)) * lerp(0.75, 1, pop);
    const len = r * (0.6 + 0.45 * H(sd, i, bo + 13)) * pop;
    const ca = Math.cos(a), sa = Math.sin(a), j = r * 0.15 * (H(sd, i, 3) < 0.5 ? 1 : -1);
    ctx.moveTo(x + ca * r0, y + sa * r0);
    ctx.lineTo(x + ca * (r0 + len * 0.42) - sa * j, y + sa * (r0 + len * 0.42) + ca * j);
    ctx.lineTo(x + ca * (r0 + len * 0.58) + sa * j, y + sa * (r0 + len * 0.58) - ca * j);
    ctx.lineTo(x + ca * (r0 + len), y + sa * (r0 + len));
  }
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(6, r * 0.15); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(3, r * 0.075); ctx.stroke();
  if (dt < 0.18) {
    const ru = dt / 0.18;
    ctx.strokeStyle = rgba('#FFFFFF', 0.8 * (1 - ru)); ctx.lineWidth = Math.max(2, r * 0.05);
    ctx.beginPath(); ctx.arc(x, y, r * (1.1 + 1.2 * easeOut(ru)), 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------------- Float

/** Deku's FLOAT: soft air ripples spreading and sinking under a hovering figure's feet at (x, y), looping with t. */
export function floatRipple(ctx, x, y, { t = 0, r = 150, alpha = 1, rate = 1.5, rings = 4, color = '#EAFBFF', glow = '#9FE8FF' } = {}) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.save(); ctx.translate(x, y + r * 0.15); ctx.scale(1, 0.3);
  glowDisc(ctx, 0, 0, r * 1.3, glow, 0.3);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < rings; k++) {
    const p = fract(t * rate + k / rings);
    const rr = r * (0.3 + p), a = (1 - p) ** 1.3 * 0.95 * smooth(p / 0.12);
    ctx.strokeStyle = rgba(color, a); ctx.lineWidth = Math.max(2, r * 0.07 * (1 - p) + 1.5);
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.55 * p, rr, rr * 0.26, 0, 0, TAU); ctx.stroke();
  }
  ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const p = fract(t * rate * 1.3 + H(31, k, 1)), xo = S(31, k, 2) * r * 0.7;
    ctx.strokeStyle = rgba(color, 0.55 * (1 - p)); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + xo, y + r * (0.1 + 0.9 * p)); ctx.lineTo(x + xo * 1.1, y + r * (0.35 + 0.9 * p)); ctx.stroke();
  }
  ctx.restore();
}

// -------------------------------------------------------------------------------------- ODM gear

function hookShape(ctx, x, y, ang, bit, s) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#3A3F46'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-14, -3.5); ctx.lineTo(2, -4); ctx.lineTo(8, 0); ctx.lineTo(2, 4); ctx.lineTo(-14, 3.5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#C9D2DC'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(1, -2.5); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (const sg of [-1, 1]) {
    if (bit) { ctx.moveTo(4, sg * 2); ctx.quadraticCurveTo(10, sg * 9, 15, sg * 5); }
    else { ctx.moveTo(2, sg * 3); ctx.lineTo(-4, sg * 7); }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * An ODM wire from (x0, y0) to the anchor (x1, y1), fired at t0: the hook flies out (~5200 px/s, 0.08-0.32 s)
 * trailing a wavy wire; on arrival its claws bite into the wall with a grey dust puff and chips, the wire
 * twangs taut and stays a thin dark line with a steel glint. slack (0..1) sags it. Returns {hook: [x, y], bit}.
 */
export function odmWire(ctx, x0, y0, x1, y1, { t = 0, t0 = 0, slack = 0, speed = 5200, seed = 1, alpha = 1, width = 2.6, color = '#18181E', hook = true, dust = true } = {}) {
  const dt = t - t0;
  if (dt < 0 || alpha <= 0.002) return null;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const flight = clamp(L / speed, 0.08, 0.32), u = clamp(dt / flight), k = easeOut2(u);
  const hx = x0 + dx * k, hy = y0 + dy * k, after = dt - flight;
  const sd = seedOf(seed, 801);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const amp = after < 0 ? 22 * (1 - u) + 5 : 12 * Math.exp(-after * 14) * Math.cos(after * 70);
  const sag = slack * L * 0.22;
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const s = i / 28, env = Math.sin(Math.PI * s);
    const wave = after < 0 ? amp * env * Math.sin(s * 9 - dt * 40) : amp * env;
    const px = x0 + (hx - x0) * s + nx * wave, py = y0 + (hy - y0) * s + ny * wave + sag * 4 * s * (1 - s);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  ctx.strokeStyle = 'rgba(220,230,244,0.85)'; ctx.lineWidth = Math.max(1, width * 0.4); ctx.stroke();
  if (after >= 0 && dust && after < 0.6) {
    const du = after / 0.6;
    dustCloud(ctx, x1, y1, 30 + 38 * easeOut(after / 0.3), { seed: sd, t: after, fill: '#BDB3BC', shade: '#7E7382', alpha: 1 - smooth(du), grow: easeOut(after / 0.22), puffs: 7, lineW: 2 });
    ctx.strokeStyle = '#2A2630'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let c = 0; c < 6; c++) {
      const a = Math.atan2(-dy, -dx) + S(sd, c, 3) * 1.3, v = 260 + 260 * H(sd, c, 4);
      const px = x1 + Math.cos(a) * v * after, py = y1 + Math.sin(a) * v * after + 900 * after * after;
      ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * 5, py + Math.sin(a) * 5);
    }
    ctx.globalAlpha *= 1 - du;
    ctx.stroke();
  }
  ctx.restore();
  if (hook && alpha > 0.002) {
    ctx.save(); ctx.globalAlpha *= alpha;
    hookShape(ctx, hx, hy, Math.atan2(dy, dx), after >= 0, 1.5);
    ctx.restore();
  }
  return { hook: [hx, hy], bit: after >= 0 };
}

/** A white ODM gas burst from the nozzle (x, y) along dir (radians), fired at t0: a jet of puffs that slows, swells and fades by dur (0.8 s). */
export function gasPuff(ctx, x, y, { t = 0, t0 = 0, dir = 0, seed = 1, size = 1, alpha = 1, dur = 0.8, n = 12 } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > dur || alpha <= 0.002) return;
  const sd = seedOf(seed, 901);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  if (dt < 0.16) {
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a = dir + S(sd, k, 9) * 0.2, d0 = 20 * size + 900 * size * dt, l = 70 * size * (1 - dt / 0.16);
      ctx.strokeStyle = rgba('#FFFFFF', 0.8 * (1 - dt / 0.16)); ctx.lineWidth = 2.5 * size;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0); ctx.lineTo(x + Math.cos(a) * (d0 + l), y + Math.sin(a) * (d0 + l)); ctx.stroke();
    }
  }
  const P = [];
  for (let i = 0; i < n; i++) {
    const a = dt - 0.09 * H(sd, i, 1);
    if (a <= 0) continue;
    const ang = dir + S(sd, i, 2) * 0.38, v = 1500 * size * (0.35 + 0.65 * H(sd, i, 5)) * (0.5 + 0.5 * H(sd, i, 3)), kd = 6;
    const d = (v * (1 - Math.exp(-kd * a))) / kd;
    P.push([x + Math.cos(ang) * d, y + Math.sin(ang) * d - 40 * a * a, size * (8 + 30 * easeOut(a / 0.35)) * (0.6 + 0.6 * H(sd, i, 4)), (1 - smooth((a - 0.1) / (dur - 0.2))) * 0.8]);
  }
  for (const [px, py, pr, al] of P) {
    ctx.globalAlpha = A0 * al * 0.9;
    ctx.fillStyle = '#C4CFDD'; ctx.beginPath(); ctx.arc(px + pr * 0.12, py + pr * 0.14, pr, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(px - pr * 0.05, py - pr * 0.06, pr * 0.88, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------- blades

/**
 * A crescent blade-trail smear on the circle (cx, cy, r) from angle a0 to a1 (the sweep direction), cut at t0:
 * the leading edge sweeps in `sweep` s (0.07), the tail catches up and the crescent thins out over `life` s
 * (0.32). White with a pale cyan inner edge and glow, plus trailing speed lines.
 */
export function slashArc(ctx, cx, cy, r, a0, a1, { t = 0, t0 = 0, width = 40, color = '#FFFFFF', edge = '#9FE8FF', sweep = 0.07, life = 0.32, alpha = 1, glow = true } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > sweep + life || alpha <= 0.002) return;
  const span = a1 - a0;
  const head = a0 + span * easeOut(dt / sweep);
  const tail = a0 + span * 0.92 * smooth((dt - sweep * 0.4) / life);
  const wk = 1 - smooth((dt - sweep) / life);
  if ((head - tail) * Math.sign(span || 1) <= 0.002 || wk <= 0) return;
  const m = 32;
  const prof = (s) => width * wk * Math.pow(s, 1.4) * Math.pow(1 - s, 0.35) * 2.1;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const path = (inset) => {
    ctx.beginPath();
    for (let i = 0; i <= m; i++) { const s = i / m, a = tail + (head - tail) * s; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    for (let i = m; i >= 0; i--) { const s = i / m, a = tail + (head - tail) * s, rr = r - prof(s) * inset; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath();
  };
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = width * 0.9 * wk + 2; ctx.strokeStyle = rgba(edge, 0.3 * wk); ctx.lineJoin = 'round';
    path(1); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  path(1); ctx.fillStyle = edge; ctx.fill();
  path(0.78); ctx.fillStyle = color; ctx.fill();
  ctx.lineCap = 'round';
  for (const [k, a] of [[1.25, 0.7], [1.6, 0.45]]) {
    ctx.strokeStyle = rgba(color, a * wk); ctx.lineWidth = Math.max(1, width * 0.06);
    ctx.beginPath();
    const rr = r - width * k * wk, aEnd = tail + (head - tail) * 0.75;
    ctx.arc(cx, cy, Math.max(1, rr), Math.min(tail, aEnd), Math.max(tail, aEnd));
    ctx.stroke();
  }
  ctx.restore();
}

/** Bright metal sparks from a blade strike at (x, y) at t0: a star flash, then n streaks thrown along dir ± spread/2 that slow, fall and cool from white to orange in `life` s (0.45). */
export function metalSparks(ctx, x, y, { t = 0, t0 = 0, dir = -Math.PI / 2, n = 22, seed = 1, spread = 1.5, speed = 1200, life = 0.45, alpha = 1, size = 1 } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > life * 1.05 + 0.05 || alpha <= 0.002) return;
  const sd = seedOf(seed, 1001);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.globalCompositeOperation = 'lighter';
  if (dt < 0.1) {
    const f = 1 - dt / 0.1;
    glowDisc(ctx, x, y, 120 * size, '#FFF3C0', 0.8 * f);
    twinkle(ctx, x, y, 62 * size * (0.6 + 0.4 * f), { rot: H(sd, 1, 1) * 2, color: '#FFFFFF', glow: '#FFF3B0', alpha: f });
  }
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const lk = life * (0.5 + 0.5 * H(sd, k, 2)), tau = dt - 0.02 * H(sd, k, 3);
    if (tau <= 0 || tau > lk) continue;
    const a = dir + S(sd, k, 4) * spread * 0.5, v = speed * size * (0.4 + 0.6 * H(sd, k, 5)), kd = 4, g = 1600 * size;
    const t1 = Math.max(0, tau - 0.045), e0 = (1 - Math.exp(-kd * t1)) / kd, e1 = (1 - Math.exp(-kd * tau)) / kd;
    const lu = tau / lk;
    ctx.strokeStyle = ramp(SPARK, lu, 1 - lu * 0.5);
    ctx.lineWidth = Math.max(1.2, 4.2 * size * (1 - lu) + 1);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * v * e0, y + Math.sin(a) * v * e0 + 0.5 * g * t1 * t1);
    ctx.lineTo(x + Math.cos(a) * v * e1, y + Math.sin(a) * v * e1 + 0.5 * g * tau * tau);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Levi's SPIN: a whirling cyclone of blade arcs around the axis (cx, cy), radius r, height h: `levels` stacked
 * ellipses, each with two white crescent blade trails chasing round at `speed` turns/s, faint speed-blur
 * rings and white gas spiralling out. part 'back' | 'front' | 'all' (the near half is sin(angle) >= 0).
 * t0 (optional) spins it up over 0.3 s.
 */
export function spinCyclone(ctx, cx, cy, r, h, { t = 0, t0 = null, seed = 1, part = 'all', alpha = 1, speed = 2.6, levels = 7, gas = true } = {}) {
  if (alpha <= 0.002) return;
  const grow = t0 === null ? 1 : easeOut((t - t0) / 0.3);
  if (grow <= 0) return;
  const sd = seedOf(seed, 1101);
  ctx.save();
  ctx.globalAlpha *= alpha * Math.min(1, grow * 1.5);
  const A0 = ctx.globalAlpha;
  const sides = part === 'all' ? [-1, 1] : [part === 'front' ? 1 : -1];
  const lv = [];
  for (let i = 0; i < levels; i++) {
    const s = (i + 0.5) / levels;
    lv.push({ y: cy - h / 2 + h * s, r: r * grow * (0.78 + 0.28 * Math.sin(s * Math.PI)) * (0.92 + 0.16 * H(sd, i, 1)),
      th: t * speed * TAU * (i % 2 ? 1 : 1.08) + H(sd, i, 2) * TAU, tilt: S(sd, i, 3) * 0.12 });
  }
  for (const side of sides) {
    ctx.beginPath();
    for (const L of lv) ellipseRibbon(ctx, cx, L.y, L.r, L.r * 0.3, L.tilt, 0, TAU, () => r * 0.05, side);
    ctx.fillStyle = rgba('#FFFFFF', 0.12); ctx.fill();
    if (gas) {
      for (let k = 0; k < 10; k++) {
        const p = fract(t * 0.9 + H(sd, k, 9)), L = lv[k % levels];
        const a = L.th - 0.8 - p * 2.2, rr = L.r * (1.05 + 0.9 * p);
        if ((Math.sin(a) >= 0) !== side > 0) continue;
        const pr = r * (0.05 + 0.12 * p), px = cx + Math.cos(a) * rr, py = L.y + Math.sin(a) * rr * 0.3 - p * r * 0.2;
        ctx.globalAlpha = A0 * 0.55 * (1 - p);
        ctx.fillStyle = '#C8D2DE'; ctx.beginPath(); ctx.arc(px + pr * 0.12, py + pr * 0.12, pr, 0, TAU); ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(px, py, pr * 0.85, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = A0;
    }
    const hw = (s) => r * 0.11 * Math.pow(s, 1.3) * Math.pow(1 - s, 0.3) * 2;
    for (const [colr, k] of [['#9FE8FF', 1], ['#FFFFFF', 0.72]]) {
      ctx.beginPath();
      for (const L of lv) for (const o of [0, Math.PI]) ellipseRibbon(ctx, cx, L.y, L.r, L.r * 0.3, L.tilt, L.th + o - 2.1, L.th + o, (s) => hw(s) * k, side);
      ctx.fillStyle = colr; ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Mikasa's Thunder Spear from (x0, y0) to the target (x1, y1), fired at t0: it accelerates there in `flight`
 * s (0.28) with a rocket flame and a grey-white smoke trail, sticks in (quivering, a red fuse light blinking),
 * then at blastT (default t0 + flight + 0.45) blows up as a 'big' explosion of radius blastR (160).
 */
export function thunderSpear(ctx, x0, y0, x1, y1, { t = 0, t0 = 0, blastT = null, seed = 1, flight = 0.28, alpha = 1, scale = 1, blastR = 160 } = {}) {
  const dt = t - t0;
  if (dt < 0 || alpha <= 0.002) return;
  const bT = blastT ?? t0 + flight + 0.45;
  const sd = seedOf(seed, 1201);
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
  const u = clamp(dt / flight), k = 0.35 * u * u + 0.65 * u;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  const M = Math.max(10, Math.round(L / 13));
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < M; j++) {
      const f = j / M;
      if (f > k) break;
      const te = t0 + flight * ((-0.65 + Math.sqrt(0.4225 + 1.4 * f)) / 0.7), age = t - te;
      if (age > 1.6 || age < 0) continue;
      const pr = scale * (9 + 22 * easeOut(age / 0.5)) * (0.8 + 0.4 * H(sd, j, 1));
      const px = x0 + dx * f + S(sd, j, 2) * 6 * age * 10, py = y0 + dy * f - 18 * age + S(sd, j, 3) * 4;
      ctx.globalAlpha = A0 * (1 - age / 1.6) ** 1.2;
      ctx.fillStyle = pass === 0 ? '#9A9498' : '#E4DFDB';
      ctx.beginPath(); ctx.arc(pass === 0 ? px + pr * 0.1 : px - pr * 0.08, pass === 0 ? py + pr * 0.12 : py - pr * 0.08, pr * (pass ? 0.86 : 1), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = A0;
  if (t < bT) {
    const stuck = u >= 1;
    const sx = stuck ? x1 - Math.cos(ang) * 8 * scale : x0 + dx * k, sy = stuck ? y1 - Math.sin(ang) * 8 * scale : y0 + dy * k;
    const wob = stuck ? Math.exp(-(dt - flight) * 9) * Math.sin((dt - flight) * 60) * 0.08 : 0;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang + wob); ctx.scale(scale, scale);
    if (!stuck) {
      ctx.globalCompositeOperation = 'lighter';
      glowDisc(ctx, -74, 0, 34, '#FF9A3A', 0.8);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#FFB13B';
      ctx.beginPath(); ctx.moveTo(-70, -6); ctx.lineTo(-104 - 16 * H(sd, boil(t), 5), 0); ctx.lineTo(-70, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF1B0';
      ctx.beginPath(); ctx.moveTo(-70, -3); ctx.lineTo(-88, 0); ctx.lineTo(-70, 3); ctx.closePath(); ctx.fill();
    }
    ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillStyle = '#6B737C';
    ctx.beginPath(); ctx.rect(-70, -4.5, 56, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3C4148';
    ctx.beginPath(); ctx.moveTo(-70, -4.5); ctx.lineTo(-80, -12); ctx.lineTo(-76, -4.5); ctx.moveTo(-70, 4.5); ctx.lineTo(-80, 12); ctx.lineTo(-76, 4.5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(10, 0); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#D9E2EA'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-66, -2.5); ctx.lineTo(-18, -2.5); ctx.stroke();
    if (stuck && Math.floor((t - t0) * 8) % 2 === 0) { ctx.fillStyle = '#FF3030'; ctx.beginPath(); ctx.arc(-40, 0, 2.6, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  if (t >= bT) explosion(ctx, x1, y1, blastR * scale, { t, t0: bT, seed: sd, size: 'big' });
  ctx.restore();
}

// ------------------------------------------------------------------------------ Naoya: film and cels

function celStatic(ctx, x, y, w, h, b, tint, holes = true) {
  ctx.fillStyle = rgba(tint, 0.3); ctx.fillRect(x, y, w, h);
  if (holes) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.17)';
  ctx.beginPath(); ctx.moveTo(x + w * 0.12, y); ctx.lineTo(x + w * 0.34, y); ctx.lineTo(x + w * 0.1, y + h); ctx.lineTo(x - w * 0.12, y + h); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w * 0.4, y); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.21, y + h); ctx.lineTo(x + w * 0.16, y + h); ctx.closePath(); ctx.fill();
  ctx.restore();
  }
  ctx.beginPath(); ctx.rect(x - b, y - b, w + 2 * b, h + 2 * b); ctx.rect(x, y, w, h);
  ctx.fillStyle = '#0B0B10'; ctx.fill('evenodd');
  const l1 = Math.max(3, b * 0.16), l2 = Math.max(2, b * 0.1);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = l1; ctx.strokeRect(x + l1 / 2, y + l1 / 2, w - l1, h - l1);
  ctx.lineWidth = l2; ctx.strokeRect(x - b + l2 / 2, y - b + l2 / 2, w + 2 * b - l2, h + 2 * b - l2);
  if (!holes) return;
  const hw = b * 0.42, hh = b * 0.3, pitch = b * 0.74;
  ctx.fillStyle = '#EAF9FF';
  ctx.beginPath();
  for (let yy = y - b + pitch * 0.45; yy < y + h + b - hh - pitch * 0.2; yy += pitch) {
    roundRectPath(ctx, x - b / 2 - hw / 2, yy, hw, hh, hh * 0.3);
    roundRectPath(ctx, x + w + b / 2 - hw / 2, yy, hw, hh, hh * 0.3);
  }
  circ(ctx, x + w / 2, y - b / 2, b * 0.2);
  roundRectPath(ctx, x + w * 0.25 - b * 0.4, y - b / 2 - b * 0.12, b * 0.8, b * 0.24, b * 0.12);
  roundRectPath(ctx, x + w * 0.75 - b * 0.4, y - b / 2 - b * 0.12, b * 0.8, b * 0.24, b * 0.12);
  ctx.fill();
  ctx.fillStyle = 'rgba(234,249,255,0.7)';
  for (let i = 1; i < 8; i++) ctx.fillRect(x + (w * i) / 8 - 1, y + h + b * 0.3, 2, b * (i % 4 === 0 ? 0.45 : 0.25));
}

/**
 * Naoya's Projection Sorcery freeze around the region {x, y, w, h}: at t0 a thick black-and-white animation-cel
 * border with film sprocket holes and peg holes snaps on (0.1 s, with a white flash) over a pale cyan tint and
 * glass glare, juddering at 24 fps like a projector. At shatterT it bursts into ~24 glass shards (border bits,
 * tint, white edges) that fly from `hit` (default the centre), spin, fall and fade in 0.9 s.
 * Returns {state: 'frozen' | 'shatter' | 'gone' | 'none'}.
 */
export function celFrame(ctx, { x, y, w, h }, { t = 0, t0 = 0, shatterT = null, seed = 1, alpha = 1, tint = '#BFF4FF', hit = null, border = null } = {}) {
  const dt = t - t0;
  if (dt < 0 || alpha <= 0.002) return { state: 'none' };
  const sd = seedOf(seed, 1301);
  const b = border ?? clamp(Math.min(w, h) * 0.1, 22, 60);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  if (shatterT === null || t < shatterT) {
    const sn = easeOut(dt / 0.1), sc = 1 + 0.25 * (1 - sn);
    const st = Math.floor(t * 24);
    const jx = dt > 0.12 ? S(sd, st, 1) * 1.6 : 0, jy = dt > 0.12 ? S(sd, st, 2) * 1.2 : 0;
    ctx.translate(x + w / 2 + jx, y + h / 2 + jy); ctx.scale(sc, sc); ctx.translate(-x - w / 2, -y - h / 2);
    celStatic(ctx, x, y, w, h, b, tint);
    if (dt < 0.14) { ctx.globalAlpha = A0 * (1 - dt / 0.14); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b); }
    ctx.restore();
    return { state: 'frozen' };
  }
  const tau = t - shatterT;
  if (tau > 0.95) { ctx.restore(); return { state: 'gone' }; }
  const [hx, hy] = hit ? xy(hit) : [x + w / 2, y + h / 2];
  const X0 = x - b, Y0 = y - b, Wt = w + 2 * b, Ht = h + 2 * b, cols = 4, rows = 3, tm = Math.max(0, tau - 0.06);
  const V = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || j === 0 || i === cols || j === rows;
    V.push([X0 + (Wt * i) / cols + (edge ? 0 : S(sd, i, j * 3 + 1) * Wt * 0.07), Y0 + (Ht * j) / rows + (edge ? 0 : S(sd, i, j * 3 + 2) * Ht * 0.07)]);
  }
  const tris = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = V[j * (cols + 1) + i], bb = V[j * (cols + 1) + i + 1], c = V[(j + 1) * (cols + 1) + i + 1], d = V[(j + 1) * (cols + 1) + i];
    if (H(sd, i, j + 40) < 0.5) tris.push([a, bb, c], [a, c, d]); else tris.push([a, bb, d], [bb, c, d]);
  }
  const fa = 1 - smooth((tau - 0.45) / 0.5);
  tris.forEach((tr, k) => {
    const gx = (tr[0][0] + tr[1][0] + tr[2][0]) / 3, gy = (tr[0][1] + tr[1][1] + tr[2][1]) / 3;
    let vx = gx - hx, vy = gy - hy;
    const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
    const sp = 380 + 600 * H(sd, k, 51);
    const px = gx + (vx * sp + S(sd, k, 52) * 150) * tm, py = gy + (vy * sp - 250) * tm + 0.5 * 1900 * tm * tm;
    const rot = S(sd, k, 53) * 3.5 * tm;
    ctx.save();
    ctx.globalAlpha = A0 * fa;
    ctx.translate(px, py); ctx.rotate(rot); ctx.translate(-gx, -gy);
    ctx.beginPath(); ctx.moveTo(tr[0][0], tr[0][1]); ctx.lineTo(tr[1][0], tr[1][1]); ctx.lineTo(tr[2][0], tr[2][1]); ctx.closePath();
    if (tau >= 0.06) { ctx.fillStyle = rgba(tint, 0.55); ctx.fill(); }
    ctx.save(); ctx.clip(); celStatic(ctx, x, y, w, h, b, tint, tau < 0.06); ctx.restore();
    ctx.lineJoin = 'miter';
    if (tau < 0.06) { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.stroke(); }
    else {
      let e = 0, best = -1;
      for (let i = 0; i < 3; i++) { const P0 = tr[i], P1 = tr[(i + 1) % 3], l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]); if (l > best) { best = l; e = i; } }
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tr[e][0], tr[e][1]); ctx.lineTo(tr[(e + 1) % 3][0], tr[(e + 1) % 3][1]); ctx.stroke();
    }
    ctx.restore();
  });
  if (tau < 0.18) {
    const fu = tau / 0.18;
    ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, hx, hy, Math.max(w, h) * (0.6 + 0.6 * fu), '#DFF8FF', 0.9 * (1 - fu));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A0 * (1 - fu);
    ctx.fillStyle = '#FFFFFF';
    starPath(ctx, hx, hy, 9, Math.min(w, h) * 0.08, Math.min(w, h) * (0.45 + 0.3 * fu), H(sd, 3, 3) * TAU, sd, 0.5);
    ctx.fill();
  }
  ctx.globalAlpha = A0 * fa;
  for (let k = 0; k < 8; k++) {
    const p = tau / 0.95, a = H(sd, k, 61) * TAU, d = (0.3 + 0.9 * H(sd, k, 62)) * Math.max(w, h) * 0.6 * easeOut(p * 2);
    const tw = 0.5 + 0.5 * Math.sin(t * 40 + k * 2);
    twinkle(ctx, hx + Math.cos(a) * d, hy + Math.sin(a) * d + 300 * p * p, 10 + 10 * H(sd, k, 63), { color: '#FFFFFF', glow: '#BFF4FF', alpha: tw * (1 - p) });
  }
  ctx.restore();
  return { state: 'shatter' };
}

/**
 * A film-strip band racing across the screen (Naoya's 24-fps motif): a black band h px tall centred on y,
 * tilted by angle, with sprocket holes along both edges and pale cyan frames (`frames` per screen width)
 * each holding a stepped running silhouette, scrolling at `speed` px/s (dir +1 right, -1 left) with streaks.
 */
export function filmStrip(ctx, { t = 0, seed = 1, y = 540, speed = 2600, frames = 5, h = 170, angle = 0, alpha = 1, dir = 1, tint = '#CFF6FF', ghost = '#1A1C26' } = {}) {
  if (alpha <= 0.002) return;
  const sd = seedOf(seed, 1401);
  const fw = 1920 / frames, off = fract((t * speed * dir) / fw) * fw, base = Math.floor((t * speed * dir) / fw);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(960, y); ctx.rotate(angle); ctx.translate(-960, 0);
  ctx.fillStyle = '#0B0B10';
  ctx.fillRect(-600, -h / 2, 3120, h);
  const fh = h * 0.6, gap = h * 0.08;
  for (let i = -4; i < frames + 5; i++) {
    const fx = i * fw + off - fw, idx = i - base;
    const g = ctx.createLinearGradient(0, -fh / 2, 0, fh / 2);
    g.addColorStop(0, '#F2FDFF'); g.addColorStop(1, tint);
    ctx.fillStyle = g;
    ctx.beginPath(); roundRectPath(ctx, fx + gap / 2, -fh / 2, fw - gap, fh, 6); ctx.fill();
    const ph = idx * 0.9, cxs = fx + fw * 0.5 + Math.sin(ph) * fw * 0.08, s = fh / 120;
    ctx.save(); ctx.beginPath(); ctx.rect(fx + gap / 2, -fh / 2, fw - gap, fh); ctx.clip();
    ctx.fillStyle = rgba(ghost, 0.28); ctx.strokeStyle = rgba(ghost, 0.28); ctx.lineCap = 'round'; ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.arc(cxs + 6 * s, -36 * s, 9 * s, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cxs + 4 * s, -26 * s); ctx.lineTo(cxs - 2 * s, 4 * s);
    ctx.moveTo(cxs - 2 * s, 4 * s); ctx.lineTo(cxs - 2 * s + Math.sin(ph) * 18 * s, 34 * s);
    ctx.moveTo(cxs - 2 * s, 4 * s); ctx.lineTo(cxs - 2 * s - Math.sin(ph) * 18 * s, 34 * s);
    ctx.moveTo(cxs + 3 * s, -18 * s); ctx.lineTo(cxs + 3 * s + Math.cos(ph) * 20 * s, -4 * s);
    ctx.moveTo(cxs + 3 * s, -18 * s); ctx.lineTo(cxs + 3 * s - Math.cos(ph) * 20 * s, -6 * s);
    ctx.stroke();
    ctx.restore();
  }
  const pitch = h * 0.2, hw = h * 0.11, hh = h * 0.075, hoff = fract((t * speed * dir) / pitch) * pitch;
  ctx.fillStyle = '#E9F8FF';
  ctx.beginPath();
  for (let xx = -600 + hoff - pitch; xx < 2520; xx += pitch) {
    roundRectPath(ctx, xx, -h / 2 + h * 0.055, hw, hh, hh * 0.3);
    roundRectPath(ctx, xx, h / 2 - h * 0.055 - hh, hw, hh, hh * 0.3);
  }
  ctx.fill();
  ctx.lineCap = 'round';
  for (let k = 0; k < 10; k++) {
    const yy = S(sd, k, 1) * h * 0.45, l = 200 + 500 * H(sd, k, 2);
    const xx = fract(H(sd, k, 3) + (t * speed * 1.3 * dir) / 2800) * 2800 - 500;
    ctx.strokeStyle = rgba('#FFFFFF', 0.25 + 0.3 * H(sd, k, 4)); ctx.lineWidth = 1.5 + 2 * H(sd, k, 5);
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + l * dir, yy); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Naoya's 24-fps stepped motion between t0 and t1: the motion parameter u (0..1, eased by `ease`) is quantised
 * to 1/24 s steps (they land unevenly on 30 fps frames, so it visibly stutters), plus the last n steps as
 * ghosts. Returns [{u, alpha, ghost, step, t}] from the oldest ghost to the current pose (alpha 1, ghost
 * false): draw them in order. Ghosts linger n/24 s after t1, then catch up.
 */
export function afterimageSteps(t, t0, t1, n = 4, { fps = 24, ease = (u) => u, alpha = 0.6 } = {}) {
  const span = Math.max(1e-6, t1 - t0);
  if (t < t0) return [{ u: ease(0), alpha: 1, ghost: false, step: 0, t: t0 }];
  const k0 = Math.floor((t - t0) * fps + 1e-6);
  const uOf = (k) => ease(clamp(k / fps / span));
  const cur = uOf(k0), out = [];
  for (let j = n; j >= 1; j--) {
    const k = k0 - j;
    if (k < 0) continue;
    const uk = uOf(k);
    if (Math.abs(uk - cur) < 1e-6) continue;
    out.push({ u: uk, alpha: alpha * (1 - j / (n + 1)), ghost: true, step: k, t: t0 + k / fps });
  }
  out.push({ u: cur, alpha: 1, ghost: false, step: k0, t: t0 + k0 / fps });
  return out;
}

// ------------------------------------------------------------------------------- backgrounds, washes

/**
 * An abstract anime action background over (x, y, w, h) (default the frame): a gradient across the motion
 * direction `angle` (0 = moving right) through `colors`, broad soft bands and bright and dark speed lines
 * streaking along angle at `speed` px/s.
 */
export function speedBackground(ctx, { t = 0, angle = 0, colors = ['#22163E', '#6B2A5C', '#E8743A'], seed = 1, speed = 2600, alpha = 1, lines = 1, x = 0, y = 0, w = 1920, h = 1080 } = {}) {
  if (alpha <= 0.002) return;
  const sd = seedOf(seed, 1501);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2, nx = -Math.sin(angle), ny = Math.cos(angle);
  const g = ctx.createLinearGradient(cx - nx * R, cy - ny * R, cx + nx * R, cy + ny * R);
  colors.forEach((c, i) => g.addColorStop(i / Math.max(1, colors.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  // speedStreaks draws streaks moving towards +angle; they come from behind the motion
  const a = angle + Math.PI;
  speedStreaks(ctx, { angle: a, n: Math.round(14 * lines), color: '#FFFFFF', alpha: 0.1, seed: sd, t, speed: speed * 0.5, w, h, thick: 60, len: [900, 2200] });
  speedStreaks(ctx, { angle: a, n: Math.round(30 * lines), color: '#140C24', alpha: 0.3, seed: sd + 1, t, speed: speed * 0.8, w, h, thick: 7, len: [300, 1200] });
  speedStreaks(ctx, { angle: a, n: Math.round(55 * lines), color: '#FFF0DC', alpha: 0.6, seed: sd + 2, t, speed, w, h, thick: 3, len: [200, 900] });
  ctx.restore();
}

/**
 * Drifting embers and ash over (x, y, w, h) (default the frame): glowing orange specks flickering as they
 * rise and drift with the wind, and grey ash flakes tumbling, all wrapping around the box (closed form in t).
 */
export function embers(ctx, { t = 0, seed = 1, n = 60, w = 1920, h = 1080, x = 0, y = 0, wind = 50, rise = 80, alpha = 1, ash = 0.35, size = 1 } = {}) {
  if (alpha <= 0.002 || n <= 0) return;
  const sd = seedOf(seed, 1601);
  const mod = (a, m) => ((a % m) + m) % m;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const A0 = ctx.globalAlpha;
  ctx.fillStyle = '#8E8490';
  for (let i = 0; i < n; i++) {
    if (H(sd, i, 1) >= ash) continue;
    const vx = wind * (0.5 + 0.8 * H(sd, i, 2)), vy = rise * (0.15 + 0.25 * H(sd, i, 3));
    const px = x + mod(H(sd, i, 4) * w + vx * t + 30 * Math.sin(t * (0.6 + H(sd, i, 5)) + i), w + 40) - 20;
    const py = y + mod(H(sd, i, 6) * h + vy * t + 20 * Math.sin(t * 0.9 + i * 1.3), h + 40) - 20;
    const s = size * (2 + 3 * H(sd, i, 7)), rot = t * (1 + 2 * H(sd, i, 8)) + i;
    ctx.globalAlpha = A0 * 0.55;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8); ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    if (H(sd, i, 1) < ash) continue;
    const vx = wind * (0.4 + 0.9 * H(sd, i, 2)), vy = -rise * (0.5 + H(sd, i, 3));
    const px = x + mod(H(sd, i, 4) * w + vx * t + 26 * Math.sin(t * (0.8 + H(sd, i, 5)) + i), w + 40) - 20;
    const py = y + mod(H(sd, i, 6) * h + vy * t + 16 * Math.sin(t * 1.3 + i * 1.7), h + 40) - 20;
    const fl = 0.55 + 0.45 * Math.sin(t * (6 + 8 * H(sd, i, 9)) + i * 2.3);
    const er = size * (1.4 + 2.2 * H(sd, i, 7));
    ctx.globalAlpha = A0 * fl;
    ctx.fillStyle = 'rgba(255,120,40,0.28)'; ctx.beginPath(); ctx.arc(px, py, er * 3.2, 0, TAU); ctx.fill();
    ctx.fillStyle = H(sd, i, 10) < 0.5 ? '#FFD27A' : '#FFB13B'; ctx.beginPath(); ctx.arc(px, py, er, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** A brief additive flash over the whole frame at t0, fading over dur (0.17 s: about 5 frames). */
export function impactFlash(ctx, { t = 0, t0 = 0, color = '#FFF4DC', dur = 0.17, alpha = 1, blend = 'lighter' } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > dur || alpha <= 0.002) return;
  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.globalAlpha *= alpha * (1 - dt / dur) ** 1.5;
  wash(ctx, color);
  ctx.restore();
}

/** How long each triggered effect lasts after t0 (seconds; default options). */
export const DURATIONS = {
  explosion: EXPLOSION_LIFE, apBeam: 1.6, howitzer: 2.0 + 2.2 * 1.6, stunFlash: 1.4, dangerSense: 0.9, odmWire: 'held',
  gasPuff: 0.8, slashArc: 0.39, metalSparks: 0.52, thunderSpear: 0.73 + 2.4, celFrame: 'held, shards 0.95 after shatterT',
  smokescreen: 'held (fills in ~1 s)', blackwhip: 'held (lashes in 0.22 s, wraps 0.2-0.55 s)', impactFlash: 0.17,
};
