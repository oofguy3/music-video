// "Prime All Might" for the allmight-vs short: OUR OWN original cartoon design in a bold comic/anime cel
// style (never traced or copied from official art). He evokes the character through his signature
// features: an enormous heroic build (giant V torso, boulder shoulders, huge arms, narrow waist, long
// legs, a small head), bright blond slicked-back hair whose two tall tufts sweep up into a big "V",
// eyes sunk in a deep navy shadow with small glowing blue pupils, a huge toothy grin, a square jaw,
// and our version of a hero suit (blue, red-and-white stripe panels, gold belt and cuffs, white gloves,
// red boots with white tops). Thick ink outlines, flat colours with one hard cel shadow and a thin rim
// light, thinner ink lines for muscle definition.
//
//   import { AM, POSES, lerpPose, drawAllMight, drawAllMightHead } from './lib/allmight.mjs';
//   const a = drawAllMight(ctx, POSES.hero, { x: 540, y: 1600, scale: 1.3, expression: 'grin', t, boil: Math.floor(t * 10) });
//   // a.fistR, a.mouth, a.eyes ... attach effects there (canvas coordinates)
//   drawAllMightHead(ctx, 540, 700, 320, { expression: 'grit', glowEyes: 1, turn: 0.3 });
//
// Figure frame: the body is built in "figure units" (px at scale 1, ~1000 px from the boots to the tuft
// tips standing), pelvis (hip-joint line) at the origin, +x = the way he faces, +y = down; scale and
// facing are applied by the canvas transform. Everything is a pure function of the arguments (wobble
// comes from a seeded hash of `boil`; no Math.random, Date or state between calls).
//
// POSE keys (all numbers unless noted; lerpPose blends numbers and switches the rest at u = 0.5):
//   rot   whole-body rotation about the pelvis (rad, + = clockwise on screen when facing right)
//   air   0 = grounded (the lowest boot/knee/fist rests on the anchor), 1 = airborne (pelvis at the
//         standing height above the anchor + lift); lift = extra height in figure px
//   turn  hip turn: 0 = facing the viewer, 1 = profile toward +x;  twist = chest turn minus hip turn
//   lean  torso tilt at the hips, bend = extra chest tilt, neck, head = head tilt (rad, + = forward/clockwise)
//   headTurn  head yaw (-1..1, 1 = three-quarter toward +x); lookX, lookY = pupil offset (-1..1)
//   sR/sL shoulder, eR/eL elbow, wR/wL wrist (rad, + = counter-clockwise = forward swing of a hanging arm)
//   hR/hL hip (+ = forward swing), kR/kL knee (+ = shin folds back), aR/aL ankle (+ = toes down)
//   usR/fsR/usL/fsL upper-arm/forearm length scale (foreshortening), pumpR/pumpL biceps pump 0..1
//   ftR/ftL foot yaw (-1..1: 0 = toes at the viewer, +1 = toes toward +x in profile)
//   zR/zL draw order of the arms (number, or [upper, fore, hand]); torso = 0, head = 0.5; zlR/zlL legs
//   handR/handL 'fist' | 'fistBack' | 'fistFront' | 'open' | 'thumb' | 'cup' (strings); hfR/hfL ±1 mirror the hand

import { createCanvas, Path2D } from '../../engine/canvas.mjs';

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, u) => a + (b - a) * u;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The palette (hero primaries from the style bible plus skin, hair, eyes and mouth). */
export const AM = {
  ink: '#0B0B12',
  blue: '#1F5BD8', blueShade: '#123A9A', blueRim: '#7FB4FF',
  red: '#E3262B', redShade: '#9E1220',
  white: '#FFFFFF', whiteShade: '#BAC8E6',
  gold: '#FFC928', goldShade: '#E08A00', goldHi: '#FFF0A0',
  skin: '#F7C9A0', skinShade: '#D48A66', skinDeep: '#B5654A',
  hair: '#FFE14A', hairShade: '#F2B21B', hairHi: '#FFF7C2',
  eyeShadow: '#131A3C', eyeGlow: '#9FE3FF', eyeCore: '#FFFFFF',
  teeth: '#FFFFFF', teethShade: '#D3DBEC', mouth: '#3B0A16', tongue: '#D9475E',
  glove: '#FFFFFF', gloveShade: '#BAC8E6',
  boot: '#E3262B', bootShade: '#9E1220', sole: '#5E0A14',
  rim: '#FFFDF0',
};

// ------------------------------------------------------------------------------------------ helpers

function hash01(a, b, c) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x632be5ab, 0x85ebca77) ^ Math.imul((c | 0) + 0x1b873593, 0xc2b2ae3d)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const isHex = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
function mixHex(a, b, t) {
  if (!isHex(a) || !isHex(b)) return t < 0.5 ? a : b;
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((A >> s) & 255) + (((B >> s) & 255) - ((A >> s) & 255)) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** Closed Catmull-Rom spline through P into path (p[2] truthy = sharp corner). */
function crClosed(path, P, k = 1) {
  const n = P.length;
  path.moveTo(P[0][0], P[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const s1 = p1[2] ? 0 : k / 6, s2 = p2[2] ? 0 : k / 6;
    path.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * s1, p1[1] + (p2[1] - p0[1]) * s1,
      p2[0] - (p3[0] - p1[0]) * s2, p2[1] - (p3[1] - p1[1]) * s2, p2[0], p2[1]);
  }
  path.closePath();
}

/** Dense samples of an open Catmull-Rom spline through P. */
function crSample(P, per = 6) {
  const n = P.length;
  if (n < 3) {
    if (n < 2) return P.slice();
    const out = [];
    for (let j = 0; j <= per; j++) { const t = j / per; out.push([lerp(P[0][0], P[1][0], t), lerp(P[0][1], P[1][1], t)]); }
    return out;
  }
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)];
    const m1x = (p2[0] - p0[0]) / 2, m1y = (p2[1] - p0[1]) / 2, m2x = (p3[0] - p1[0]) / 2, m2y = (p3[1] - p1[1]) / 2;
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      out.push([a * p1[0] + b * m1x + c * p2[0] + d * m2x, a * p1[1] + b * m1y + c * p2[1] + d * m2y]);
    }
  }
  out.push([P[n - 1][0], P[n - 1][1]]);
  return out;
}

/** A tapered ink stroke (brush) along a dense polyline: width w, tapering over the first t0 and last t1. */
function brushInto(path, pts, w, t0 = 0.3, t1 = 0.3, minW = 0) {
  const n = pts.length;
  if (n < 2 || w <= 0) return path;
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[n - 1] || 1;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const u = L[i] / tot;
    let f = 1;
    if (t0 > 0) f = Math.min(f, u / t0);
    if (t1 > 0) f = Math.min(f, (1 - u) / t1);
    const hw = Math.max(minW, w * Math.sqrt(clamp(f, 0, 1))) / 2;
    left.push([pts[i][0] - ty * hw, pts[i][1] + tx * hw]);
    right.push([pts[i][0] + ty * hw, pts[i][1] - tx * hw]);
  }
  path.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) path.lineTo(left[i][0], left[i][1]);
  for (let i = n - 1; i >= 0; i--) path.lineTo(right[i][0], right[i][1]);
  path.closePath();
  return path;
}

const dirA = (A) => [-Math.sin(A), Math.cos(A)];   // a segment at clockwise angle A from "down"
const nrmA = (A) => [Math.cos(A), Math.sin(A)];

/** A local frame (origin o, clockwise angle A): maps (u along, v across) to figure coordinates. */
function frame(o, A, ku = 1, kv = 1) {
  const d = dirA(A), n = nrmA(A);
  return (u, v, sharp) => {
    const p = [o[0] + d[0] * u * ku + n[0] * v * kv, o[1] + d[1] * u * ku + n[1] * v * kv];
    if (sharp) p.push(1);
    return p;
  };
}

// ------------------------------------------------------------------------------------------ poses

const BASE = {
  rot: 0, air: 0, lift: 0, turn: 0.2, twist: 0, lean: 0, bend: 0, neck: 0, head: 0, headTurn: 0.25, lookX: 0, lookY: 0,
  sR: -0.22, eR: 0.35, wR: 0, sL: 0.22, eL: -0.35, wL: 0, usR: 1, fsR: 1, usL: 1, fsL: 1, pumpR: 0.5, pumpL: 0.5,
  hR: -0.1, kR: 0.04, aR: 0, hL: 0.1, kL: 0.04, aL: 0, ftR: -0.3, ftL: 0.3, tsR: 1, ssR: 1, tsL: 1, ssL: 1,
  zR: 1, zL: 1, zlR: -0.5, zlL: -0.55, hfR: 1, hfL: 1, handR: 'fist', handL: 'fist', breathe: 1,
};
const pose = (o) => Object.freeze({ ...BASE, ...o });

/** The named poses (see the header for the keys). */
export const POSES = Object.freeze({
  // fists on hips, chest out, wide stance, chin up
  hero: pose({ turn: 0.22, lean: -0.05, bend: -0.06, sR: -0.8, eR: 1.93, fsR: 0.87, sL: 0.8, eL: -1.93, fsL: 0.87,
    hR: -0.17, kR: 0.03, hL: 0.17, kL: 0.03, ftR: -0.42, ftL: 0.42, head: -0.08, headTurn: 0.25, zL: 0.9 }),
  // front double biceps
  flex: pose({ turn: 0.06, lean: -0.06, bend: -0.04, sR: -1.95, eR: -1.75, sL: 1.95, eL: 1.75, pumpR: 1, pumpL: 1,
    handR: 'fistFront', handL: 'fistFront', hR: -0.2, kR: 0.12, hL: 0.2, kL: 0.12, head: -0.05, headTurn: 0.1 }),
  // right fist thrust to the sky, follow-through, rising on the back toe
  uppercut: pose({ turn: 0.45, twist: -0.1, lean: -0.22, bend: -0.12, sR: 2.96, eR: 0.14, sL: -0.5, eL: 1.7,
    hL: 0.5, kL: 0.55, hR: -0.38, kR: 0.1, aR: 0.7, ftR: 0.6, ftL: 0.8, head: -0.4, headTurn: 0.45, zL: -0.6, zlR: -0.45 }),
  // horizontal flight, right fist forward
  fly: pose({ rot: 1.4, air: 1, turn: 0.92, sR: 2.72, eR: 0.06, sL: -0.3, eL: 0.35, hR: -0.06, kR: 0.1, aR: 1.1,
    hL: 0.1, kL: 0.7, aL: 1.1, ftR: 1, ftL: 1, neck: -0.3, head: -1.1, headTurn: 0.55, zR: 0.45, zL: -1, zlR: 0.3, zlL: -0.8 }),
  // sprinting lean
  run: pose({ turn: 0.88, lean: 0.3, sR: 1.05, eR: 1.7, sL: -0.95, eL: 1.25, hL: 1.0, kL: 0.75, aL: -0.2, hR: -0.55, kR: 1.8,
    aR: 0.6, ftR: 1, ftL: 1, head: -0.28, headTurn: 0.6, zL: -1, zlR: 0.3, zlL: -0.8 }),
  // superhero landing: right knee... far knee down, near foot planted, right fist on the ground
  land: pose({ turn: 0.75, lean: 0.8, bend: 0.3, neck: -0.3, head: -0.7, headTurn: 0.5, sR: 1.1, eR: 0.05, wR: -0.16,
    sL: -1.11, eL: 0.2, handL: 'open', hR: 1.62, kR: 1.78, aR: -0.2, hL: -0.4, kL: 0.97, aL: 0.9, ftR: 1, ftL: 1,
    zL: -0.9, zlR: 0.3, zlL: -0.6 }),
  // torso twisted back, right fist cocked far back, low wide stance
  windup: pose({ turn: 0.82, twist: -0.62, lean: -0.04, bend: -0.12, sR: -1.36, eR: -2.3, pumpR: 1, sL: 1.25, eL: 0.2,
    handL: 'open', hL: 0.95, kL: 1.15, aL: -0.1, hR: -0.8, kR: 0.35, aR: 0.3, ftR: 0.9, ftL: 1, head: 0.08, headTurn: 0.55 }),
  // airborne, body horizontal, both boots driving forward, arms back
  dropkick: pose({ rot: -1.45, air: 1, turn: 0.92, lean: 0.32, sR: 2.75, eR: 0.35, sL: 3.45, eL: 0.4, hR: 0.22, kR: 0.04,
    aR: -0.15, hL: 0.45, kL: 0.22, aL: -0.1, ftR: 1, ftL: 1, neck: 0.25, head: 0.55, headTurn: 0.55, zR: 0.45, zL: -1, zlR: 0.3, zlL: -0.8 }),
  // thumbs up beside the face, left fist on the hip
  thumbsup: pose({ turn: 0.2, lean: -0.04, sR: -1.14, eR: -2.51, usR: 0.8, fsR: 1.08, handR: 'thumb', sL: 0.8, eL: -1.93,
    fsL: 0.87, hR: -0.15, kR: 0.03, hL: 0.15, kL: 0.03, ftR: -0.4, ftL: 0.4, head: -0.1, headTurn: 0.15 }),
  // a flat hand shading the eyes, looking up at the sky
  shade: pose({ turn: 0.3, lean: -0.12, bend: -0.12, sR: -2.37, eR: -2.12, fsR: 1.1, wR: 0.21, handR: 'open', sL: 0.8,
    eL: -1.93, fsL: 0.87, hR: -0.15, kR: 0.03, hL: 0.15, kL: 0.03, head: -0.45, headTurn: 0.35, lookY: -1 }),
  // cracking his knuckles in front of the chest (right fist in the left palm)
  knuckles: pose({ turn: 0.1, lean: 0.04, sR: -0.42, eR: 2.41, usR: 0.81, fsR: 1.09, sL: 0.5, eL: -2.41, usL: 0.81, fsL: 1.09,
    handL: 'cup', pumpR: 0.9, pumpL: 0.9, zL: 1.1, head: 0.12, headTurn: 0.15 }),
  // arms crossed over the chest
  crossed: pose({ turn: 0.15, lean: -0.03, sR: 0.14, eR: 1.64, usR: 0.78, fsR: 1.2, sL: -0.2, eL: -1.59, usL: 0.78, fsL: 1.18,
    zR: [1.15, 1.2, 1.05], zL: [1.1, 1.0, 1.0], pumpR: 0.8, pumpL: 0.8, head: -0.06, headTurn: 0.2 }),
});

const ANGLES = new Set(['rot', 'lean', 'bend', 'neck', 'head', 'sR', 'eR', 'wR', 'sL', 'eL', 'wL', 'hR', 'kR', 'aR', 'hL', 'kL', 'aL']);
const wrapPi = (x) => { let y = (x + Math.PI) % (2 * Math.PI); if (y < 0) y += 2 * Math.PI; return y - Math.PI; };

/** Blend two poses: numbers linearly (joint angles the short way round), same-length number arrays
 *  element-wise, everything else (hand shapes) switches at u = 0.5. */
export function lerpPose(a, b, u) {
  const A = { ...BASE, ...a }, B = { ...BASE, ...b };
  const o = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[k], y = B[k];
    if (typeof x === 'number' && typeof y === 'number') o[k] = x + (ANGLES.has(k) ? wrapPi(y - x) : y - x) * u;
    else if (Array.isArray(x) || Array.isArray(y)) {
      const xa = Array.isArray(x) ? x : [x, x, x], ya = Array.isArray(y) ? y : [y, y, y];
      o[k] = xa.map((v, i) => (typeof v === 'number' && typeof ya[i] === 'number' ? v + (ya[i] - v) * u : (u < 0.5 ? v : ya[i])));
    } else o[k] = u < 0.5 ? (x ?? y) : (y ?? x);
  }
  return o;
}

// ------------------------------------------------------------------------------------------ renderer
// A figure is a list of groups (sorted by z). Each group is drawn as one ink silhouette (every part's
// path stroked at twice the outline width) and then its parts are filled in order, each with flat
// colour, a hard cel shadow (the part minus a copy shifted toward the light) and a thin rim light
// (the part minus a copy shifted away from the light), then its inner ink details.

function makeR(ctx, o) {
  const col = { ...AM, ...(o.colors || {}) };
  const L = Math.hypot(0.6, -0.8);
  const R = {
    ctx, col, sil: o.silhouette || null, ow: o.ow, iw: o.ow * 0.44, fw: o.ow * 0.22, boil: o.boil | 0, amp: o.amp ?? 1.1,
    light: [0.6 / L, -0.8 / L], groups: [], k: 1, bb: [Infinity, Infinity, -Infinity, -Infinity], t: o.t || 0,
  };
  R.wob = (pts) => {
    const k = R.k++;
    if (!R.amp) return pts;
    return pts.map((p, i) => {
      const q = [p[0] + (hash01(R.boil, k, 2 * i) - 0.5) * 2 * R.amp, p[1] + (hash01(R.boil, k, 2 * i + 1) - 0.5) * 2 * R.amp];
      if (p[2]) q.push(1);
      return q;
    });
  };
  R.track = (pts) => {
    const b = R.bb;
    for (const p of pts) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
  };
  // tapered ink strokes through control points (figure coordinates); consecutive strokes of one colour
  // are merged into one fill, flushed before anything else is drawn so the layering is unchanged
  R.batch = null; R.batchColor = null;
  R.flush = () => {
    if (R.batch) { R.ctx.fillStyle = R.batchColor; R.ctx.fill(R.batch); R.batch = null; }
  };
  R.ink = (pts, w, t0 = 0.3, t1 = 0.3, color = null, per = 5) => {
    if (pts.length < 2 || w <= 0) return;
    const col = color || R.col.ink;
    if (R.batch && R.batchColor !== col) R.flush();
    if (!R.batch) { R.batch = new Path2D(); R.batchColor = col; }
    brushInto(R.batch, crSample(R.wob(pts), per), w, t0, t1);
  };
  // a filled smooth shape (no outline) through control points
  R.blob = (pts, color, k = 1) => {
    if (pts.length < 3) return null;
    R.flush();
    const p = new Path2D();
    crClosed(p, R.wob(pts), k);
    R.ctx.fillStyle = color;
    R.ctx.fill(p);
    return p;
  };
  return R;
}

function group(R, z, name = '') {
  const g = { z, name, parts: [], after: null };
  R.groups.push(g);
  return g;
}

const area2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; };

// pts is one outline, or a list of outlines that are unioned into one shape (one shading volume)
function part(R, g, pts, o) {
  const multi = Array.isArray(pts[0][0]);
  const polys = (multi ? pts : [pts]).map((q) => R.wob(q)).map((q) => (area2(q) < 0 ? q.slice().reverse() : q));
  const path = new Path2D();
  for (const q of polys) crClosed(path, q, o.k ?? 1);
  const subs = polys.length > 1 ? polys.map((q) => { const sp = new Path2D(); crClosed(sp, q, o.k ?? 1); return sp; }) : null;
  const P = polys.flat();
  if (!o.noTrack) R.track(P);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of P) { if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; }
  const prt = { path, subs, polys, pts: P, box: [x0, y0, x1, y1], ...o };
  g.parts.push(prt);
  return prt;
}

// The outline pulled inward by s on the side facing away from the light and by r on the side facing
// it (control points moved along their normals; the same spline runs through them).
function inset(poly, L, s, r) {
  const n = poly.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], q = poly[i];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = ty, ny = -tx;                         // outward (outlines are normalised to area2 > 0)
    const k = nx * L[0] + ny * L[1];
    const d = s * sstep(0.05, 0.75, -k) + r * sstep(0.05, 0.6, k);
    out[i] = q[2] ? [q[0] - nx * d, q[1] - ny * d, 1] : [q[0] - nx * d, q[1] - ny * d];
  }
  return out;
}

// Dense samples of a closed Catmull-Rom outline (same curve as crClosed) with outward unit normals.
function sampleClosed(P, k, per = 5) {
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const s1 = p1[2] ? 0 : k / 6, s2 = p2[2] ? 0 : k / 6;
    const c1x = p1[0] + (p2[0] - p0[0]) * s1, c1y = p1[1] + (p2[1] - p0[1]) * s1;
    const c2x = p2[0] - (p3[0] - p1[0]) * s2, c2y = p2[1] - (p3[1] - p1[1]) * s2;
    for (let j = 0; j < per; j++) {
      const t = j / per, u = 1 - t;
      const x = u * u * u * p1[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * p2[0];
      const y = u * u * u * p1[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * p2[1];
      let dx = 3 * u * u * (c1x - p1[0]) + 6 * u * t * (c2x - c1x) + 3 * t * t * (p2[0] - c2x);
      let dy = 3 * u * u * (c1y - p1[1]) + 6 * u * t * (c2y - c1y) + 3 * t * t * (p2[1] - c2y);
      if (Math.abs(dx) + Math.abs(dy) < 1e-6) { dx = p2[0] - p1[0]; dy = p2[1] - p1[1]; }
      const l = Math.hypot(dx, dy) || 1;
      out.push([x, y, dy / l, -dx / l]);
    }
  }
  return out;
}

// thin polygons along the outline where f(normal) > 0, depth w * f: the cel shadow (side away from the
// light) or the rim light (side facing it), without clipping
function edgeBand(path, S, L, w, sign, lo, hi) {
  const n = S.length;
  const f = (q) => sstep(lo, hi, sign * (q[2] * L[0] + q[3] * L[1]));
  let start = -1;
  for (let i = 0; i < n; i++) if (f(S[i]) <= 0) { start = i; break; }
  if (start < 0) {                                   // the whole outline: a ring
    for (let i = 0; i < n; i++) (i ? path.lineTo(S[i][0], S[i][1]) : path.moveTo(S[i][0], S[i][1]));
    path.closePath();
    for (let i = n - 1; i >= 0; i--) { const q = S[i], d = w * f(q); (i === n - 1 ? path.moveTo(q[0] - q[2] * d, q[1] - q[3] * d) : path.lineTo(q[0] - q[2] * d, q[1] - q[3] * d)); }
    path.closePath();
    return;
  }
  let run = [];
  const emit = () => {
    if (run.length > 2) {
      path.moveTo(run[0][0], run[0][1]);
      for (let j = 1; j < run.length; j++) path.lineTo(run[j][0], run[j][1]);
      for (let j = run.length - 1; j >= 0; j--) { const q = run[j], d = w * f(q); path.lineTo(q[0] - q[2] * d, q[1] - q[3] * d); }
      path.closePath();
    }
    run = [];
  };
  for (let c = 0; c <= n; c++) {
    const q = S[(start + c) % n];
    if (f(q) > 0) { if (!run.length) run.push(S[(start + c - 1 + n) % n]); run.push(q); } else if (run.length) { run.push(q); emit(); }
  }
  emit();
}

// a band between outlines A and B (B inside A), filled even-odd
function band(ctx, A, B, k) {
  const path = new Path2D();
  for (const q of A) crClosed(path, q, k);
  for (const q of B) crClosed(path, q, k);
  ctx.fill(path, 'evenodd');
}

function paintPart(R, P) {
  const ctx = R.ctx;
  const s = P.sh || 0, rw = P.rimW || 0, k = P.k ?? 1;
  const shaded = s > 0 && P.shade !== null;
  const multi = P.polys.length > 1 || P.paint;
  const A = shaded && multi ? P.polys.map((q) => inset(q, R.light, s, 0)) : null;   // the lit region (with its rim)
  const B = shaded && multi && rw > 0 ? P.polys.map((q) => inset(q, R.light, s, rw)) : null;
  if (!P.paint) {
    const rimA = P.rimA ?? 0.85;
    if (!shaded) { ctx.fillStyle = P.fill; ctx.fill(P.path); return; }
    if (P.polys.length === 1) {                     // one lit fill plus thin edge bands
      ctx.fillStyle = P.fill; ctx.fill(P.path);
      const S = sampleClosed(P.polys[0], k);
      const sp = new Path2D();
      edgeBand(sp, S, R.light, s, -1, 0.05, 0.75);
      ctx.fillStyle = P.shade; ctx.fill(sp);
      if (rw > 0) {
        const rp = new Path2D();
        edgeBand(rp, S, R.light, rw, 1, 0.05, 0.6);
        ctx.fillStyle = P.rim || R.col.rim; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * rimA; ctx.fill(rp); ctx.globalAlpha = ga;
      }
      return;
    }
    const fillAll = (L) => { const path = new Path2D(); for (const q of L) crClosed(path, q, k); ctx.fill(path); };
    ctx.fillStyle = P.shade; ctx.fill(P.path);      // unioned outlines: layered fills
    if (B) { ctx.fillStyle = P.rim || R.col.rim; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * rimA; fillAll(A); ctx.globalAlpha = ga; ctx.fillStyle = P.fill; fillAll(B); }
    else { ctx.fillStyle = P.fill; fillAll(A); }
    return;
  }
  // custom paint (the torso's suit panels): lit everywhere, then the shade colours inside the shadow band
  ctx.save();
  ctx.clip(P.path);
  P.paint(R, 'lit', P);
  if (shaded) {
    ctx.save();
    const path = new Path2D();
    crClosed(path, [[-1e5, -1e5, 1], [1e5, -1e5, 1], [1e5, 1e5, 1], [-1e5, 1e5, 1]]);
    for (const q of A) crClosed(path, q, k);
    ctx.clip(path, 'evenodd');
    P.paint(R, 'shade', P);
    ctx.restore();
    if (B) {
      ctx.fillStyle = P.rim || R.col.rim;
      ctx.globalAlpha *= P.rimA ?? 0.85;
      band(ctx, A, B, k);
    }
  }
  ctx.restore();
}

function drawGroups(R) {
  const ctx = R.ctx;
  const gs = R.groups.map((g, i) => [g, i]).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).map((x) => x[0]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const g of gs) {
    if (!g.parts.length) continue;
    ctx.strokeStyle = R.sil || R.col.ink;
    ctx.lineWidth = 2 * R.ow;
    const gp = new Path2D();
    for (const P of g.parts) if (!P.noOutline) gp.addPath(P.path);
    ctx.stroke(gp);
    if (R.sil) {
      ctx.fillStyle = R.sil;
      ctx.fill(gp);
      continue;
    }
    for (const P of g.parts) {
      paintPart(R, P);
      if (P.edge) { ctx.strokeStyle = R.col.ink; ctx.lineWidth = P.edge; ctx.stroke(P.path); }
      if (P.details) { ctx.save(); P.details(R, P); R.flush(); ctx.restore(); }
    }
    if (g.after) { ctx.save(); g.after(R); R.flush(); ctx.restore(); }
  }
}

// ------------------------------------------------------------------------------------------ skeleton
// Lengths in figure px. The torso is a loft: sections (h = height above the hip-joint line along the
// spine; w = half width seen from the front; df / db = depth in front of / behind the spine) that turn
// with the hips (bottom) and the chest (top), so one table gives the front, three-quarter and profile
// silhouettes. Surface curves (muscle lines, suit panels) are given as (h, phi) and projected.

const SK = { SH: 228, SX: 186, SZ: -10, NECK_H: 312, NECK_LEN: 40, HEAD_R: 58, HX: 62, HZ: 6, UA: 190, FA: 172, TH: 222, SN: 212, STAND: 476 };
const PITCH = 0.1;   // a slightly-from-above view: front surface points sit a little lower (belts dip)

const T_ROWS = [   // h, w, df, db
  [-26, 30, 22, 34], [-10, 86, 46, 64], [8, 100, 54, 70], [36, 94, 56, 58], [66, 86, 56, 50], [96, 98, 60, 52],
  [130, 136, 74, 64], [165, 186, 98, 80], [200, 212, 118, 94], [228, 214, 112, 98], [254, 198, 94, 100],
  [280, 154, 66, 90], [300, 110, 50, 68], [314, 76, 44, 54],
];

function rowsAt(rows, h) {
  if (h <= rows[0][0]) return rows[0];
  for (let i = 1; i < rows.length; i++) {
    if (h <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], u = (h - a[0]) / (b[0] - a[0]);
      return [h, lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)];
    }
  }
  return rows[rows.length - 1];
}

function torsoModel(p, t) {
  const lam0 = p.rot + p.lean, lam1 = lam0 + p.bend;
  const th0 = clamp(p.turn, 0, 1) * Math.PI / 2, th1 = clamp(p.turn + p.twist, 0, 1) * Math.PI / 2;
  const J = 110;
  const u0 = [Math.sin(lam0), -Math.cos(lam0)], u1 = [Math.sin(lam1), -Math.cos(lam1)];
  const breath = 1 + 0.012 * Math.sin(t * TAU * 0.32) * (p.breathe ?? 1);
  const M = {
    lam0, lam1, th0, th1,
    spine(h) {
      const lam = lerp(lam0, lam1, sstep(70, 170, h));
      let x, y;
      if (h <= J) { x = u0[0] * h; y = u0[1] * h; } else { x = u0[0] * J + u1[0] * (h - J); y = u0[1] * J + u1[1] * (h - J); }
      return { x, y, lx: Math.cos(lam), ly: Math.sin(lam), th: lerp(th0, th1, sstep(40, 215, h)) };
    },
    sec(h) {
      const r = rowsAt(T_ROWS, h), k = lerp(1, breath, sstep(120, 200, h));
      return { w: r[1] * k, df: r[2] * k, db: r[3] };
    },
    ext(h) {
      const s = M.sec(h), th = M.spine(h).th, c = Math.cos(th), sn = Math.sin(th);
      return { xr: Math.hypot(s.w * c, s.df * sn), xl: -Math.hypot(s.w * c, s.db * sn) };
    },
    at(h, x) { const s = M.spine(h); return [s.x + s.lx * x, s.y + s.ly * x]; },
    vrange(h) {
      const s = M.sec(h), th = M.spine(h).th, c = Math.cos(th), sn = Math.sin(th);
      return [(-Math.PI / 2 - Math.atan2(sn / s.w, c / s.db)) / D2R, (Math.PI / 2 - Math.atan2(sn / s.w, c / s.df)) / D2R];
    },
    // surface point (h, phi degrees: 0 = front centre, +90 = his left side, -90 = his right side)
    surf(h, phiDeg, rel = 0, clampVis = false) {
      if (clampVis) { const [a, b] = M.vrange(h); phiDeg = clamp(phiDeg, a + 0.5, b - 0.5); }
      const s = M.sec(h), th = M.spine(h).th;
      const ph = phiDeg * D2R, c = Math.cos(ph), sn = Math.sin(ph);
      const d = c >= 0 ? s.df : s.db;
      const xb = s.w * sn, zb = d * c + (c > 0 ? rel * c : 0);
      const x = xb * Math.cos(th) + zb * Math.sin(th);
      const vis = ((c / d) * Math.cos(th) - (sn / s.w) * Math.sin(th)) / Math.hypot(sn / s.w, c / d);
      const sp = M.spine(h - PITCH * zb);
      return { p: [sp.x + sp.lx * x, sp.y + sp.ly * x], vis };
    },
  };
  return M;
}

const add = (a, d, l) => [a[0] + d[0] * l, a[1] + d[1] * l];

/** Joint positions in the figure frame (pelvis at the origin, +x forward, y down). */
function solve(p, t) {
  const M = torsoModel(p, t);
  const J = { M, arm: {}, leg: {} };
  const thc = M.th1, lamC = M.lam1;
  for (const [side, sg] of [['R', -1], ['L', 1]]) {
    const s = p['s' + side];
    const raise = clamp(0.3 - Math.cos(s), 0, 1.3);           // 0 hanging .. 1.3 overhead
    const xb = sg * (SK.SX - 12 * raise), zb = SK.SZ;
    const x = xb * Math.cos(thc) + zb * Math.sin(thc);
    const depth = -xb * Math.sin(thc) + zb * Math.cos(thc);
    const sp = M.spine(SK.SH + 16 * raise);
    const S = [sp.x + sp.lx * x, sp.y + sp.ly * x];
    const Au = lamC - s;
    const E = add(S, dirA(Au), SK.UA * p['us' + side]);
    const Af = Au - p['e' + side];
    const W = add(E, dirA(Af), SK.FA * p['fs' + side]);
    const Ah = Af - p['w' + side];
    J.arm[side] = { side, sg, S, E, W, Au, Af, Ah, depth, raise };
  }
  const thh = M.th0, sp0 = M.spine(0);
  for (const [side, sg] of [['R', -1], ['L', 1]]) {
    const xb = sg * SK.HX, zb = SK.HZ;
    const x = xb * Math.cos(thh) + zb * Math.sin(thh);
    const H = [sp0.x + sp0.lx * x, sp0.y + sp0.ly * x];
    const At = p.rot - p['h' + side];
    const K = add(H, dirA(At), SK.TH * p['ts' + side]);
    const As = At + p['k' + side];
    const A = add(K, dirA(As), SK.SN * p['ss' + side]);
    const Aft = As + p['a' + side];
    J.leg[side] = { side, sg, H, K, A, At, As, Aft };
  }
  const nb = M.spine(SK.NECK_H);
  const nx = -6 * Math.sin(thc);
  J.N0 = [nb.x + nb.lx * nx, nb.y + nb.ly * nx];
  J.An = lamC + p.neck;
  J.N1 = add(J.N0, [Math.sin(J.An), -Math.cos(J.An)], SK.NECK_LEN);
  J.Ahd = J.An + p.head;
  J.psi = clamp(p.headTurn, -1, 1) * 0.75;
  const r = SK.HEAD_R;
  const up = [Math.sin(J.Ahd), -Math.cos(J.Ahd)], rt = [Math.cos(J.Ahd), Math.sin(J.Ahd)];
  J.HC = [J.N1[0] + up[0] * 0.95 * r + rt[0] * 0.1 * r * Math.sin(J.psi), J.N1[1] + up[1] * 0.95 * r + rt[1] * 0.1 * r * Math.sin(J.psi)];
  return J;
}

// ------------------------------------------------------------------------------------------ torso

function surfLine(M, hp, rel = 0) {      // the visible runs of a surface polyline [[h, phi], ...]
  const runs = [];
  let cur = [];
  for (const [h, ph] of hp) {
    const q = M.surf(h, ph, rel);
    if (q.vis > 0.02) cur.push(q.p);
    else { if (cur.length > 1) runs.push(cur); cur = []; }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function surfRegion(M, edgeA, edgeB, rel = 0) {   // a panel between two (h, phi) edges, clamped to the visible side
  const pts = [];
  for (const [h, ph] of edgeA) pts.push(M.surf(h, ph, rel, true).p);
  for (let i = edgeB.length - 1; i >= 0; i--) pts.push(M.surf(edgeB[i][0], edgeB[i][1], rel, true).p);
  return pts;
}

const mirrorHP = (l) => l.map(([h, ph]) => [h, -ph]);
const along = (hs, ph) => hs.map((h) => [h, ph]);

function buildTorso(R, J, p) {
  const M = J.M, C = R.col;
  const g = group(R, 0, 'torso');
  const right = [], left = [];
  for (const row of T_ROWS) { const h = row[0], e = M.ext(h); right.push(M.at(h, e.xr)); left.push(M.at(h, e.xl)); }
  const e0 = M.ext(-26), eT = M.ext(314);
  const pts = [M.at(-36, (e0.xr + e0.xl) / 2), ...right, M.at(322, (eT.xr + eT.xl) / 2), ...left.reverse()];

  // suit panels: side stripes (red outside, white inside), the chest chevron, the gold belt and buckle
  const HS = [72, 100, 130, 160, 186, 208];
  const panels = [];
  const P2 = (pts2, into = null) => { const q = into || new Path2D(); crClosed(q, R.wob(pts2)); return q; };
  const redP = new Path2D(), whiteP = new Path2D();
  for (const sg of [-1, 1]) {
    P2(surfRegion(M, along(HS, sg * 70), along(HS, sg * 96)), redP);
    P2(surfRegion(M, along(HS, sg * 58), along(HS, sg * 70)), whiteP);
  }
  const vOut = [[300, -74], [266, -52], [230, -29], [198, -10], [184, 0]], vMid = [[300, -56], [270, -38], [240, -20], [214, -6], [206, 0]],
    vIn = [[300, -44], [272, -29], [248, -15], [228, -4], [222, 0]];
  const half = (l) => [...l, ...mirrorHP(l.slice(0, -1)).reverse()];
  const chevOut = half(vOut), chevMid = half(vMid), chevIn = half(vIn);
  P2(surfRegion(M, chevOut, chevMid, 4), redP);
  P2(surfRegion(M, chevMid, chevIn, 4), whiteP);
  panels.push({ c: 'red', path: redP }, { c: 'white', path: whiteP });
  const [va, vb] = M.vrange(52);
  const belt = [];
  for (let i = 0; i <= 10; i++) belt.push([68, lerp(va + 1, vb - 1, i / 10)]);
  const beltB = belt.map(([, ph]) => [36, ph]);
  panels.push({ c: 'gold', path: P2(surfRegion(M, belt, beltB, 3)), edge: true });
  const bk = [[76, -16], [76, 16], [28, 16], [28, -16]];
  const buckleVis = M.surf(52, 0).vis > 0.15;
  const buckle = buckleVis ? P2(bk.map(([h, ph]) => [...M.surf(h, ph, 7).p, 1])) : null;
  const buckleIn = buckleVis ? P2([[66, -9], [66, 9], [38, 9], [38, -9]].map(([h, ph]) => [...M.surf(h, ph, 8).p, 1])) : null;
  // under-pec form shadows
  const pecShadow = new Path2D();                         // under the pecs, under each row of abs, beside the abs
  for (const sg of [-1, 1]) {
    const a = [[196, sg * 86], [176, sg * 64], [160, sg * 40], [156, sg * 20], [160, sg * 5]];
    const b = [[184, sg * 84], [162, sg * 62], [144, sg * 40], [140, sg * 20], [148, sg * 5]];
    P2(surfRegion(M, a, b, 2), pecShadow);
    for (const h of [134, 110, 87]) {
      P2(surfRegion(M, [[h + 2, sg * 3], [h - 1, sg * 14], [h + 3, sg * 27]], [[h - 6, sg * 3], [h - 9, sg * 14], [h - 7, sg * 27]], 2), pecShadow);
    }
    P2(surfRegion(M, [[150, sg * 31], [126, sg * 30], [100, sg * 28], [78, sg * 24]], [[150, sg * 38], [126, sg * 37], [100, sg * 34], [78, sg * 29]], 2), pecShadow);
  }

  const paint = (R2, mode) => {
    const ctx = R2.ctx, lit = mode === 'lit';
    ctx.fillStyle = lit ? C.blue : C.blueShade;
    ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
    if (lit) { ctx.fillStyle = C.blueShade; ctx.fill(pecShadow); }
    for (const pn of panels) {
      ctx.fillStyle = pn.c === 'red' ? (lit ? C.red : C.redShade) : pn.c === 'white' ? (lit ? C.white : C.whiteShade) : (lit ? C.gold : C.goldShade);
      ctx.fill(pn.path);
    }
    if (buckle) {
      ctx.fillStyle = lit ? C.goldHi : C.gold; ctx.fill(buckle);
      ctx.fillStyle = lit ? C.gold : C.goldShade; ctx.fill(buckleIn);
    }
  };
  const details = (R2) => {
    const ctx = R2.ctx, iw = R2.iw, fw = R2.fw;
    R2.flush();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = fw * 1.4;
    for (const pn of panels) ctx.stroke(pn.path);
    if (buckle) { ctx.lineWidth = fw * 1.6; ctx.stroke(buckle); ctx.lineWidth = fw; ctx.stroke(buckleIn); }
    const L = (hp, w, t0 = 0.35, t1 = 0.35, rel = 2) => { for (const run of surfLine(M, hp, rel)) R2.ink(run, w, t0, t1); };
    for (const sg of [-1, 1]) {
      L([[200, sg * 90], [178, sg * 66], [161, sg * 42], [156, sg * 22], [160, sg * 6]], iw * 1.35, 0.2, 0.2);   // lower pec
      L([[150, sg * 31], [128, sg * 30], [104, sg * 28], [80, sg * 24]], iw * 0.8);                                  // outer abs edge
      for (const h of [134, 110, 87]) L([[h + 2, sg * 3], [h - 1, sg * 14], [h + 3, sg * 27]], iw * 0.75, 0.2, 0.45); // ab rows
      for (const [h0, a0] of [[182, 60], [166, 58], [150, 56]]) L([[h0, sg * a0], [h0 - 9, sg * (a0 + 12)]], iw * 0.7, 0.3, 0.5);
      L([[100, sg * 40], [82, sg * 33], [70, sg * 26]], iw * 0.7);                                                   // obliques
      L([[214, sg * 94], [186, sg * 90], [156, sg * 84]], iw * 0.8);                                                 // lat edge
    }
    L([[160, 0], [172, 0], [182, 0]], iw * 0.75, 0.3, 0.6);                                                          // sternum
    L([[146, 0], [118, 0], [92, 0], [72, 0]], iw * 0.7);                                                             // linea alba
  };
  part(R, g, pts, { fill: C.blue, shade: C.blueShade, sh: 46, rimW: 7, rim: C.blueRim, paint, details });
}

function buildNeck(R, J, p, z = -0.1) {
  const C = R.col, M = J.M;
  const g = group(R, z, 'neck');
  const th = M.th1;
  const A = J.An, d = dirA(A + Math.PI), n = nrmA(A);
  const wB = 74 - 6 * Math.sin(th), wT = 58;
  const F = (u, v) => [J.N0[0] + d[0] * u + n[0] * v, J.N0[1] + d[1] * u + n[1] * v];
  const top = SK.NECK_LEN + 26;
  const pts = [F(-14, -wB), F(top * 0.45, -wT - 2), F(top, -wT), F(top + 10, 0), F(top, wT), F(top * 0.45, wT + 2), F(-14, wB), F(-22, 0)];
  part(R, g, pts, {
    fill: C.skin, shade: C.skinShade, sh: 18, rimW: 4,
    details: (R2) => {
      // the jaw's shadow on the neck and the two neck cords
      R2.blob([F(top + 12, -wT - 6), F(top + 12, wT + 6), F(top - 22, wT + 4), F(top - 32, 0), F(top - 22, -wT - 4)], C.skinShade);
      const c = 0.5 * Math.cos(th);
      R2.ink([F(top - 26, -wT * (0.7 + 0.2 * Math.sin(th))), F(top * 0.35, -wT * 0.45 * c - 6), F(-6, -10 * c)], R2.iw * 0.7, 0.4, 0.4);
      if (th < 1.2) R2.ink([F(top - 26, wT * 0.7 * c + 6), F(top * 0.35, wT * 0.45 * c), F(-6, 10 * c)], R2.iw * 0.7, 0.4, 0.4);
    },
  });
}

// ------------------------------------------------------------------------------------------ arms

// upper arm with the deltoid cap in one silhouette (index 4 = biceps peak); +v = the flexor (biceps) side
const UA_PTS = [[-46, 0], [-36, 44], [-10, 68], [34, 68], [92, 64], [134, 56], [166, 44], [190, 38],
  [205, 20], [211, 0], [205, -20], [190, -40], [156, -50], [112, -60], [78, -60], [36, -70], [-10, -70], [-36, -46]];
const FA_PTS = [[-24, -14], [-14, 32], [18, 54], [50, 57], [96, 44], [138, 33], [170, 29],
  [182, 15], [186, 0], [182, -15], [170, -29], [138, -32], [98, -40], [48, -50], [10, -48], [-14, -34]];
const CUFF_PTS = [[133, 42, 1], [126, 0], [133, -42, 1], [176, -35, 1], [181, 0], [176, 35, 1]];

// hands, in the hand frame: u from the wrist along the hand, v across (+v = thumb side)
const HANDS = {
  fist: {
    pts: [[-8, -26], [12, -31], [34, -34], [52, -34], [62, -30], [68, -22], [71, -10], [72, 4], [70, 16], [64, 26], [52, 32], [38, 35], [22, 35], [8, 32], [-8, 27]],
    lines: [[[58, -31], [65, -20], [68, -7]], [[68, 12], [60, 20], [50, 23]], [[48, -33], [53, -26]], [[36, -34], [40, -27]]],
    thumb: [[6, 31], [22, 31], [38, 25], [52, 15], [60, 7], [59, -1], [52, -3], [40, 3], [26, 11], [12, 17], [2, 19]],
    nail: [[[50, 1], [55, -1], [57, 4]]],
  },
  fistBack: {
    pts: [[-8, -27], [22, -34], [52, -34], [68, -24], [74, -6], [74, 10], [68, 26], [52, 34], [22, 34], [-8, 27]],
    lines: [[[60, -26], [70, -18]], [[62, -9], [73, -6]], [[62, 8], [73, 10]], [[60, 24], [69, 22]], [[20, -12], [46, -15]], [[20, 10], [46, 8]]],
  },
  fistFront: {
    pts: [[-8, -28], [20, -34], [50, -36], [64, -30], [70, -14], [71, 4], [68, 22], [56, 34], [30, 37], [6, 33], [-8, 28]],
    lines: [[[30, -18], [52, -20], [66, -16]], [[30, 0], [52, -1], [69, 0]], [[30, 16], [52, 17], [66, 18]]],
    thumb: [[22, 34], [26, 14], [30, -6], [36, -16], [44, -14], [42, 0], [38, 18], [34, 34]],
  },
  open: {
    pts: [[-8, -27], [28, -32], [62, -30], [92, -27], [104, -20], [107, -8], [102, 4], [70, 10], [56, 18], [46, 34], [36, 44], [26, 40], [16, 28], [-8, 26]],
    lines: [[[64, -18], [88, -17], [100, -15]], [[64, -6], [90, -5], [103, -4]], [[56, 18], [62, 10]]],
  },
  thumb: {
    pts: [[-8, -27], [10, -33], [36, -36], [56, -34], [64, -22], [67, -6], [70, 2], [96, 4], [110, 8], [114, 18], [108, 27], [80, 30], [64, 34], [46, 40], [22, 40], [4, 34], [-8, 27]],
    lines: [[[14, 38], [16, 18]], [[30, 40], [32, 16]], [[46, 40], [48, 16]], [[64, 32], [68, 10]], [[100, 9], [106, 16], [104, 25]]],
  },
  cup: {
    pts: [[-8, -28], [30, -36], [64, -36], [86, -30], [96, -16], [94, 4], [84, 18], [70, 24], [56, 30], [40, 40], [28, 38], [16, 30], [-8, 27]],
    lines: [[[62, -32], [82, -24], [90, -12]], [[60, -18], [80, -10], [88, 2]], [[58, -4], [76, 6], [82, 14]], [[40, 40], [44, 26]]],
  },
};

function buildHand(R, g, W, A, kind, hf, C) {
  const H = HANDS[kind] || HANDS.fist;
  const F = frame(W, A, 1.2, 1.2 * hf);
  const pts = H.pts.map(([u, v]) => F(u, v));
  part(R, g, pts, {
    fill: C.glove, shade: C.gloveShade, sh: 14, rimW: 0,
    details: (R2) => {
      if (H.thumb) {
        const th = new Path2D();
        crClosed(th, R2.wob(H.thumb.map(([u, v]) => F(u, v))));
        R2.ctx.fillStyle = C.glove; R2.ctx.fill(th);
        R2.ctx.save(); R2.ctx.clip(th); R2.ctx.fillStyle = C.gloveShade;
        R2.ctx.translate(-R2.light[0] * 6, -R2.light[1] * 6); R2.ctx.fill(th); R2.ctx.restore();
        R2.ctx.fillStyle = C.glove; R2.ctx.save(); R2.ctx.clip(th); R2.ctx.translate(R2.light[0] * 3, R2.light[1] * 3); R2.ctx.fill(th); R2.ctx.restore();
        R2.ctx.strokeStyle = C.ink; R2.ctx.lineWidth = R2.iw * 0.9; R2.ctx.stroke(th);
      }
      for (const ln of H.lines) R2.ink(ln.map(([u, v]) => F(u, v)), R2.iw * 0.8, 0.35, 0.35);
      if (H.nail) for (const ln of H.nail) R2.ink(ln.map(([u, v]) => F(u, v)), R2.iw * 0.6, 0.3, 0.3);
    },
  });
  return F(34, 0);
}

function buildArm(R, J, p, side) {
  const C = R.col, a = J.arm[side];
  const zs = p['z' + side];
  const [zu, zf, zh] = Array.isArray(zs) ? zs : [zs, zs, zs];
  const gU = group(R, zu, 'arm' + side);
  const gF = zf === zu ? gU : group(R, zf, 'fore' + side);
  const gH = zh === zf ? gF : zh === zu ? gU : group(R, zh, 'hand' + side);
  const e = p['e' + side];
  const f = e >= 0 ? 1 : -1;
  const pk = clamp(p['pump' + side], 0, 1.5) * (0.4 + 0.6 * sstep(0.2, 2.2, Math.abs(e)));
  const FU = frame(a.S, a.Au, p['us' + side], f);
  const ku = p['us' + side];
  const ua = UA_PTS.map(([u, v], i) => FU(u < 0 ? u / ku : u, v + (i === 4 ? 18 * pk : i === 5 ? 8 * pk : i === 3 ? 4 * pk : 0) * Math.sign(v)));
  const FD = frame(a.S, a.Au, 1, f);
  part(R, gU, ua, {
    fill: C.blue, shade: C.blueShade, sh: 26, rimW: 5, rim: C.blueRim,
    details: (R2) => {
      R2.ink([FD(40, 66), FD(78, 46), FD(104, 10)], R2.iw * 0.85, 0.2, 0.55);             // deltoid / biceps
      R2.ink([FD(84, -34), FD(56, -60)], R2.iw * 0.65, 0.4, 0.5);                          // deltoid / triceps
      R2.ink([FU(128, 54 + 6 * pk), FU(160, 40), FU(178, 18)], R2.iw * 0.85, 0.3, 0.5);   // biceps
      R2.ink([FU(100, -54), FU(140, -42), FU(172, -28)], R2.iw * 0.7, 0.4, 0.4);          // triceps
      R2.ink([FD(-30, 30), FD(0, 46), FD(30, 42)], R2.iw * 0.6, 0.5, 0.5, mixHex(C.blue, C.blueRim, 0.6));
    },
  });
  const FF = frame(a.E, a.Af, p['fs' + side], f);
  part(R, gF, FA_PTS.map(([u, v]) => FF(u, v)), {
    fill: C.blue, shade: C.blueShade, sh: 20, rimW: 5, rim: C.blueRim,
    details: (R2) => { R2.ink([FF(8, 40), FF(50, 30), FF(100, 18)], R2.iw * 0.75, 0.3, 0.5); },
  });
  const hand = buildHand(R, gH, a.W, a.Ah, p['hand' + side], p['hf' + side] || 1, C);
  part(R, gH === gF ? gF : gF, CUFF_PTS.map(([u, v, s]) => FF(u, v, s)), {
    fill: C.gold, shade: C.goldShade, sh: 9, rimW: 3, rim: C.goldHi, edge: R.fw * 1.6, k: 0.8,
    details: (R2) => { R2.ink([FF(141, 36), FF(138, 0), FF(141, -36)], R2.fw * 1.5, 0.2, 0.2); },
  });
  return hand;
}

// ------------------------------------------------------------------------------------------ legs

const TH_FRONT_IN = [[0, 52], [40, 60], [100, 54], [150, 50], [190, 43], [222, 31]];
const TH_FRONT_OUT = [[0, 74], [45, 86], [100, 80], [150, 62], [190, 46], [222, 35]];
const TH_SIDE_FRONT = [[0, 60], [45, 70], [105, 66], [160, 52], [200, 40], [222, 33]];
const TH_SIDE_BACK = [[0, 74], [45, 70], [110, 60], [165, 50], [200, 42], [222, 36]];
const SN_FRONT_IN = [[0, 34], [36, 46], [72, 47], [120, 36], [170, 29], [212, 26]];
const SN_FRONT_OUT = [[0, 36], [32, 50], [66, 53], [120, 37], [170, 30], [212, 27]];
const SN_SIDE_FRONT = [[0, 36], [40, 36], [80, 34], [130, 30], [180, 28], [212, 27]];
const SN_SIDE_BACK = [[0, 38], [36, 58], [74, 58], [125, 40], [175, 31], [212, 29]];
const FOOT_SIDE = [[-6, -30], [16, -36], [38, -36], [47, -22], [48, 10], [47, 50], [42, 76], [30, 88], [16, 84], [6, 58], [-4, 34]];
const FOOT_FRONT = [[-6, -28], [12, -33], [30, -39], [42, -38], [48, -26], [49, 0], [48, 26], [42, 38], [30, 39], [12, 33], [-6, 28]];

function profile(frontA, frontB, sideA, sideB, lv) {
  const A = frontA.map((q, i) => [lerp(q[0], sideA[i][0], lv), lerp(q[1], sideA[i][1], lv)]);
  const B = frontB.map((q, i) => [lerp(q[0], sideB[i][0], lv), lerp(q[1], sideB[i][1], lv)]);
  return { A, B };
}

function legShape(F, A, B, capA, capB, grow = 0) {
  const pts = [];
  pts.push(F(capA[0], capA[1]));
  for (const [u, v] of A) pts.push(F(u, v + grow));
  pts.push(F(capB[0], capB[1]));
  for (let i = B.length - 1; i >= 0; i--) pts.push(F(B[i][0], -B[i][1] - grow));
  return pts;
}

function buildLeg(R, J, p, side) {
  const C = R.col, L = J.leg[side];
  const g = group(R, p['zl' + side], 'leg' + side);
  const lv = clamp(p['lv' + side] ?? p.turn * 1.15, 0, 1);
  const inner = side === 'R';                          // front view: +v is the inner side of the right leg
  const tp = profile(inner ? TH_FRONT_IN : TH_FRONT_OUT, inner ? TH_FRONT_OUT : TH_FRONT_IN, TH_SIDE_FRONT, TH_SIDE_BACK, lv);
  const FT = frame(L.H, L.At, p['ts' + side]);
  const thigh = [FT(-30, 0), ...tp.A.map(([u, v]) => FT(u, v)), FT(232, 4 * lv), ...tp.B.slice().reverse().map(([u, v]) => FT(u, -v))];
  const sp = profile(inner ? SN_FRONT_IN : SN_FRONT_OUT, inner ? SN_FRONT_OUT : SN_FRONT_IN, SN_SIDE_FRONT, SN_SIDE_BACK, lv);
  const FS = frame(L.K, L.As, p['ss' + side]);
  const shin = [FS(-12, 0), ...sp.A.map(([u, v]) => FS(u, v)), FS(222, 0), ...sp.B.slice().reverse().map(([u, v]) => FS(u, -v))];
  const kb = p['k' + side];
  part(R, g, [thigh, shin], {
    fill: C.blue, shade: C.blueShade, sh: 28, rimW: 5, rim: C.blueRim,
    details: (R2) => {
      if (lv < 0.6) R2.ink([FS(2, -14), FS(10, 0), FS(2, 14)], R2.iw * 0.7, 0.3, 0.3);    // knee
      else R2.ink([FS(36, -36), FS(70, -20), FS(96, -24)], R2.iw * 0.75, 0.4, 0.4);       // calf
      if (kb > 0.5) R2.ink([FT(196, -40), FT(214, -30), FS(14, -34)], R2.iw * 0.8, 0.3, 0.3);   // the crease behind a bent knee
      const iw = R2.iw;
      if (lv < 0.6) {
        const s = inner ? 1 : -1;
        R2.ink([FT(150, 30 * s), FT(184, 26 * s), FT(204, 10 * s)], iw * 0.9, 0.3, 0.4);     // teardrop
        R2.ink([FT(56, -46 * s), FT(130, -40 * s), FT(196, -22 * s)], iw * 0.8, 0.4, 0.4);    // outer sweep
        R2.ink([FT(30, 6 * s), FT(110, 2 * s), FT(170, 12 * s)], iw * 0.55, 0.5, 0.5);
      } else {
        R2.ink([FT(40, -20), FT(130, -18), FT(200, -6)], iw * 0.8, 0.4, 0.4);
        R2.ink([FT(120, 40), FT(180, 34), FT(214, 22)], iw * 0.7, 0.4, 0.4);
      }
    },
  });
  // the boot: shaft + foot (one red silhouette), then the white cuff
  const bootA = sp.A.filter(([u]) => u >= 160), bootB = sp.B.filter(([u]) => u >= 160);
  const boot = [FS(132, 0), FS(132, sp.A[3][1] + 7), ...bootA.map(([u, v]) => FS(u, v + 6)), FS(226, 0),
    ...bootB.slice().reverse().map(([u, v]) => FS(u, -v - 6)), FS(132, -(sp.B[3][1] + 7))];
  const ft = clamp(p['ft' + side], -1, 1), sv = Math.abs(ft), fsg = ft < 0 ? -1 : 1;
  const FF = frame(L.A, L.Aft, 1, fsg);
  const foot = FOOT_SIDE.map((q, i) => FF(lerp(FOOT_FRONT[i][0], q[0], sv), lerp(FOOT_FRONT[i][1], q[1], sv)));
  let P2path = null;
  const fpart = part(R, g, [boot, foot], {
    fill: C.boot, shade: C.bootShade, sh: 16, rimW: 4, rim: '#FF8A7E',
    details: (R2) => {
      const sole = new Path2D();
      crClosed(sole, R2.wob([FF(lerp(43, 41, sv), lerp(-38, -36, sv)), FF(lerp(44, 43, sv), 0), FF(lerp(43, 42, sv), lerp(38, 62, sv)),
        FF(lerp(40, 36, sv), lerp(40, 84, sv)), FF(52, lerp(40, 70, sv)), FF(53, 0), FF(52, lerp(-40, -38, sv))]));
      R2.ctx.save(); R2.ctx.clip(P2path); R2.ctx.fillStyle = C.sole; R2.ctx.fill(sole); R2.ctx.restore();
      R2.ink([FF(lerp(42, 44, sv), lerp(-34, -30, sv)), FF(lerp(44, 45, sv), lerp(0, 20, sv)), FF(lerp(42, 44, sv), lerp(34, 60, sv)), FF(lerp(38, 38, sv), lerp(38, 80, sv))], R2.iw * 0.8, 0.1, 0.25);
      R2.ink([FF(lerp(38, 46, sv), lerp(-30, 48, sv)), FF(lerp(28, 32, sv), lerp(0, 58, sv)), FF(lerp(38, 18, sv), lerp(30, 66, sv))], R2.iw * 0.6, 0.35, 0.35);
    },
  });
  P2path = fpart.path;
  // the white boot top: a flared band with a V notch at the front
  const wA = sp.A[3][1] + 10, wB = sp.B[3][1] + 10;
  const notch = lerp(0, wA * 0.8, lv);
  const cuff = [FS(115, -wB - 2, 1), FS(127, notch, 1), FS(115, wA + 2, 1), FS(142, wA - 1, 1), FS(144, 0), FS(142, -wB + 1, 1)];
  part(R, g, cuff, { fill: C.white, shade: C.whiteShade, sh: 12, rimW: 0, edge: R.fw * 1.6 });
  return FF(44, lerp(0, 22, sv));
}

// ------------------------------------------------------------------------------------------ head
// Head-local units: r = 1, origin at the centre of the skull, y down. The head is a loft too (rows of
// y, half width, front depth, back depth) turned by the yaw; face features are surface points
// (alpha degrees around the head: 0 = the middle of the face, +90 = his left side) with a relief.

const H_ROWS = [
  [-1.06, 0.18, 0.18, 0.18], [-0.95, 0.52, 0.48, 0.56], [-0.78, 0.76, 0.70, 0.84], [-0.52, 0.88, 0.82, 0.95],
  [-0.24, 0.93, 0.88, 0.98], [0.04, 0.96, 0.92, 0.96], [0.28, 0.99, 0.94, 0.86], [0.50, 0.97, 0.95, 0.70],
  [0.72, 0.95, 0.95, 0.52], [0.88, 0.90, 0.94, 0.40], [1.02, 0.78, 0.92, 0.30], [1.13, 0.62, 0.88, 0.22],
  [1.22, 0.48, 0.83, 0.15], [1.29, 0.26, 0.77, 0.08],
];
const HAIRLINE = [[-86, -0.06], [-70, -0.28], [-52, -0.43], [-30, -0.54], [-12, -0.6], [0, -0.62], [12, -0.6], [30, -0.54], [52, -0.43], [70, -0.28], [86, -0.06]];

function interpA(list, a) {
  if (a <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    if (a <= list[i][0]) { const p = list[i - 1], q = list[i]; return lerp(p[1], q[1], (a - p[0]) / (q[0] - p[0])); }
  }
  return list[list.length - 1][1];
}
const sym = (half) => [...half, ...half.slice(0, -1).reverse().map(([a, y]) => [-a, y])];   // half from -a..0

// expressions: the eye band (top = brow line, bottom = cheek line) and the mouth (U = upper lip,
// B = bite line, L = lower lip, tu / tl = tooth divisions), smile-line shape
const EXPR = {
  grin: {
    top: sym([[-72, -0.10], [-62, -0.22], [-46, -0.31], [-30, -0.33], [-14, -0.28], [-4, -0.2], [0, -0.17]]),
    bot: sym([[-72, -0.10], [-62, 0.0], [-50, 0.1], [-38, 0.16], [-26, 0.17], [-14, 0.12], [-5, 0.05], [0, 0.04]]),
    U: sym([[-54, 0.565], [-46, 0.62], [-32, 0.655], [-16, 0.67], [0, 0.675]]),
    B: sym([[-50, 0.62], [-42, 0.72], [-28, 0.80], [-14, 0.835], [0, 0.845]]),
    L: sym([[-54, 0.565], [-48, 0.68], [-38, 0.82], [-24, 0.94], [-10, 1.0], [0, 1.01]]),
    tu: [-44, -36, -27, -18, -9, 0, 9, 18, 27, 36, 44], tl: [-40, -31, -21, -11, 0, 11, 21, 31, 40], ue: 49, le: 45,
    smile: [[-17, 0.42], [-34, 0.47], [-52, 0.52], [-62, 0.62], [-64, 0.78], [-58, 0.92]], crease: 57,
  },
  grit: {
    top: sym([[-72, -0.2], [-62, -0.3], [-46, -0.32], [-30, -0.27], [-14, -0.17], [-4, -0.09], [0, -0.07]]),
    bot: sym([[-72, -0.2], [-62, -0.04], [-50, 0.07], [-38, 0.13], [-26, 0.14], [-14, 0.1], [-5, 0.05], [0, 0.04]]),
    U: sym([[-56, 0.655], [-44, 0.648], [-24, 0.643], [0, 0.64]]),
    B: sym([[-52, 0.72], [-40, 0.748], [-20, 0.758], [0, 0.76]]),
    L: sym([[-56, 0.655], [-48, 0.75], [-34, 0.83], [-16, 0.87], [0, 0.875]]),
    tu: [-46, -37, -28, -19, -10, 0, 10, 19, 28, 37, 46], tl: [-42, -33, -23, -12, 0, 12, 23, 33, 42], ue: 51, le: 48,
    smile: [[-17, 0.41], [-36, 0.48], [-54, 0.56], [-62, 0.68], [-62, 0.82], [-56, 0.94]], strain: true,
  },
  shout: {
    top: sym([[-72, -0.16], [-62, -0.3], [-46, -0.36], [-30, -0.33], [-14, -0.21], [-4, -0.11], [0, -0.09]]),
    bot: sym([[-72, -0.16], [-62, -0.02], [-50, 0.08], [-38, 0.14], [-26, 0.15], [-14, 0.11], [-5, 0.05], [0, 0.04]]),
    U: sym([[-42, 0.66], [-32, 0.60], [-16, 0.565], [0, 0.555]]),
    L: sym([[-42, 0.66], [-36, 0.86], [-24, 1.04], [-10, 1.13], [0, 1.15]]),
    tu: [-30, -21, -11, 0, 11, 21, 30], tl: [-22, -11, 0, 11, 22], ue: 35, le: 28, open: true,
    smile: [[-17, 0.42], [-34, 0.5], [-48, 0.66], [-52, 0.86], [-48, 1.0]], strain: true,
  },
  smug: {
    top: [[-72, -0.10], [-62, -0.23], [-46, -0.33], [-30, -0.36], [-14, -0.30], [-4, -0.21], [0, -0.18], [4, -0.2], [14, -0.25], [30, -0.27], [46, -0.24], [62, -0.16], [72, -0.06]],
    bot: [[-72, -0.10], [-62, 0.0], [-50, 0.1], [-38, 0.16], [-26, 0.17], [-14, 0.12], [-5, 0.05], [0, 0.04], [5, 0.04], [14, 0.07], [26, 0.08], [38, 0.07], [50, 0.03], [62, -0.02], [72, -0.06]],
    U: [[-52, 0.60], [-42, 0.645], [-26, 0.665], [-8, 0.672], [10, 0.665], [28, 0.64], [42, 0.6], [54, 0.52]],
    B: [[-48, 0.655], [-38, 0.74], [-22, 0.81], [-6, 0.835], [12, 0.825], [28, 0.78], [42, 0.68], [50, 0.58]],
    L: [[-52, 0.60], [-44, 0.71], [-32, 0.85], [-16, 0.95], [0, 0.98], [16, 0.95], [32, 0.85], [44, 0.70], [54, 0.52]],
    tu: [-42, -34, -25, -16, -7, 2, 11, 20, 29, 38, 46], tl: [-38, -29, -19, -9, 1, 11, 21, 31, 40], ue: 48, le: 43,
    smile: [[-17, 0.42], [-34, 0.47], [-52, 0.52], [-62, 0.62], [-64, 0.78], [-58, 0.92]], crease: 55, wink: 1,
  },
};

const SPIKES = [[-0.78, 124, 0.42, -0.5], [-0.46, 118, 0.56, -0.22], [-0.12, 126, 0.6, 0.0], [0.22, 136, 0.54, 0.18], [0.5, 150, 0.42, 0.4], [-0.98, 160, 0.36, -0.6], [0.62, 172, 0.38, 0.5]];

function buildHead(R, H) {
  const C = R.col, r = H.r;
  const ca = Math.cos(H.ang), sa = Math.sin(H.ang);
  const T = (x, y) => [H.cx + (x * ca - y * sa) * r, H.cy + (x * sa + y * ca) * r];
  const psi = H.yaw, cp = Math.cos(psi), sp = Math.sin(psi);
  const ns = psi >= 0 ? -1 : 1, farS = -ns;
  const sec = (y) => { const q = rowsAt(H_ROWS, y); return { w: q[1], df: q[2], db: q[3] }; };
  const ext = (y) => { const s = sec(y); return { xr: Math.hypot(s.w * cp, (sp >= 0 ? s.df : s.db) * sp), xl: -Math.hypot(s.w * cp, (sp >= 0 ? s.db : s.df) * sp) }; };
  const surf = (y, aDeg, rel = 0) => {
    const s = sec(y), a = aDeg * D2R, c = Math.cos(a), sn = Math.sin(a);
    const d = c >= 0 ? s.df : s.db;
    const xb = s.w * sn, zb = d * c + rel;
    return { x: xb * cp + zb * sp, y, vis: ((c / d) * cp - (sn / s.w) * sp) / Math.hypot(sn / s.w, c / d) };
  };
  const clampA = (y, a) => { let b = a; for (let i = 0; i < 60 && surf(y, b).vis <= 0.02; i++) b -= Math.sign(b || 1) * 3; return b; };
  const S = (y, a, rel = 0, cl = true, sharp = false) => { const q = surf(y, cl ? clampA(y, a) : a, rel); const p = T(q.x, q.y); if (sharp) p.push(1); return p; };
  const hiw = clamp(0.05 * r, 0.8, R.ow * 0.5), hfw = clamp(0.021 * r, 0.5, R.ow * 0.3);
  const E = EXPR[H.expr] || EXPR.grin;
  const glow = clamp(H.glow || 0, 0, 1);
  const z = H.z;
  const out = { center: [H.cx, H.cy] };
  // runs of visible points of a surface polyline [[alpha, y, rel?], ...]
  const runs = (list, relD = 0.02) => {
    const rs = [];
    let cur = [];
    for (const q of list) {
      const s = surf(q[1], q[0], q[2] ?? relD);
      if (s.vis > 0.04) cur.push(T(s.x, s.y));
      else { if (cur.length > 1) rs.push(cur); cur = []; }
    }
    if (cur.length > 1) rs.push(cur);
    return rs;
  };
  const line = (R2, list, w, t0 = 0.3, t1 = 0.3, color = null, relD = 0.02) => { for (const run of runs(list, relD)) R2.ink(run, w, t0, t1, color); };

  // --- behind the head: the spiky back hair and the far ear
  const gBack = group(R, z - 0.7, 'hairBack');
  const spikes = [];
  for (const sd of [-1, 1]) {
    for (const [y, a0, len, dy] of SPIKES) {
      const a = sd * a0 * D2R, s = sec(y);
      const bx = s.w * Math.sin(a), bz = (Math.cos(a) >= 0 ? s.df : s.db) * Math.cos(a);
      const tx = bx + Math.sin(a) * len, tz = bz + Math.cos(a) * len, ty = y + dy * len;
      const B2 = [bx * cp + bz * sp, y], T2 = [tx * cp + tz * sp, ty];
      const dx = T2[0] - B2[0], dyy = T2[1] - B2[1], dl = Math.hypot(dx, dyy) || 1;
      const px = -dyy / dl, py = dx / dl;
      const wv = 0.2;
      const pts = [
        T(B2[0] + px * wv, B2[1] + py * wv), T(B2[0] + dx * 0.55 + px * wv * 0.55 + px * 0.05, B2[1] + dyy * 0.55 + py * wv * 0.55 + py * 0.05),
        [...T(T2[0], T2[1]), 1], T(B2[0] + dx * 0.5 - px * wv * 0.45, B2[1] + dyy * 0.5 - py * wv * 0.45),
        T(B2[0] - px * wv, B2[1] - py * wv), T(B2[0] - dx * 0.35, B2[1] - dyy * 0.35),
      ];
      spikes.push(pts);
    }
  }
  part(R, gBack, spikes, { fill: C.hair, shade: C.hairShade, sh: 0.12 * r, rimW: 0 });
  const earPts = (side) => {
    const xr0 = side * 0.97 * cp + 0.06 * sp, xr1 = side * 1.13 * cp - 0.16 * sp;
    const m = (k) => lerp(xr0, xr1, k);
    return [T(m(0.1), -0.12), T(m(0.75), -0.1), T(m(1.0), 0.06), T(m(0.95), 0.28), T(m(0.55), 0.46), T(m(0.1), 0.42), T(m(-0.05), 0.15)];
  };
  const earDetails = (side) => (R2) => {
    const xr0 = side * 0.97 * cp + 0.06 * sp, xr1 = side * 1.13 * cp - 0.16 * sp, m = (k) => lerp(xr0, xr1, k);
    R2.ink([T(m(0.55), -0.04), T(m(0.8), 0.06), T(m(0.78), 0.26), T(m(0.5), 0.38)], hiw * 0.8, 0.3, 0.3);
    R2.ink([T(m(0.35), 0.1), T(m(0.45), 0.2), T(m(0.35), 0.28)], hiw * 0.6, 0.3, 0.3);
  };
  if (Math.abs(psi) < 0.16) {
    part(R, group(R, z - 0.65, 'earFar'), earPts(farS), { fill: C.skin, shade: C.skinShade, sh: 0.05 * r, rimW: 0, details: earDetails(farS) });
  }

  // --- the face
  const gFace = group(R, z, 'face');
  const right = [], left = [];
  for (const row of H_ROWS) { const y = row[0], e = ext(y); right.push(T(e.xr, y)); left.push(T(e.xl, y)); }
  const eB = ext(1.29), eTop = ext(-1.06);
  const facePts = [T((eTop.xr + eTop.xl) / 2, -1.1), ...right, T((eB.xr + eB.xl) / 2, 1.335), ...left.reverse()];
  const pupils = [];
  const faceDetails = (R2, P) => {
    const ctx = R2.ctx;
    ctx.save();
    ctx.clip(P.path);
    // the hair's shadow on the forehead
    const hlA = [-84, -66, -48, -30, -12, 0, 12, 30, 48, 66, 84];
    R2.blob([...hlA.map((a) => S(interpA(HAIRLINE, a) - 0.03, a, 0.02)), ...hlA.slice().reverse().map((a) => S(interpA(HAIRLINE, a) + 0.1 + 0.05 * Math.cos(a * D2R), a, 0.02))], C.skinShade);
    // cheek and jaw form shadows on the shadow side
    R2.blob([S(0.36, -70, 0.0), S(0.52, -58, 0.0), S(0.80, -60, 0), S(1.0, -52, 0), S(1.06, -76, 0), S(0.7, -84, 0)], C.skinShade);
    // the deep eye sockets: one navy band under the brow
    const band = [...E.top.map(([a, y], i) => S(y, a, 0.03, true, i === 0 || i === E.top.length - 1)), ...E.bot.slice(1, -1).reverse().map(([a, y]) => S(y, a, 0.03))];
    R2.blob(band, C.eyeShadow);
    // brows: the heavy ink top edge of the band
    const brow = (from, to) => E.top.filter(([a]) => a >= from && a <= to).map(([a, y]) => S(y - 0.02, a, 0.04));
    R2.ink(brow(-66, -4), 0.075 * r * (H.expr === 'grin' || H.expr === 'smug' ? 0.85 : 1), 0.15, 0.35);
    R2.ink(brow(4, 66), 0.075 * r * (H.expr === 'grin' || H.expr === 'smug' ? 0.85 : 1), 0.35, 0.15);
    if (E.strain) {
      line(R2, [[-6, -0.2], [-4, -0.32], [-6, -0.42]], hiw * 0.7, 0.3, 0.3);
      line(R2, [[6, -0.2], [4, -0.32], [6, -0.42]], hiw * 0.7, 0.3, 0.3);
    }
    // eyes: small glowing pupils (or the wink)
    for (const sgE of [-1, 1]) {
      const a0 = sgE * 26 + (H.lookX || 0) * 9, y0 = 0.025 + (H.lookY || 0) * 0.07;
      const q = surf(y0, a0, 0.02);
      if (q.vis <= 0.05) continue;
      const c = T(q.x, q.y);
      pupils.push(c);
      if (E.wink === sgE) {
        line(R2, [[a0 - 12, y0 + 0.035], [a0 - 5, y0 - 0.025], [a0 + 5, y0 - 0.03], [a0 + 12, y0 + 0.02]], 0.05 * r, 0.25, 0.25, C.eyeGlow);
        continue;
      }
      R2.flush();
      const fore = clamp(Math.cos(a0 * D2R + psi), 0.35, 1);
      const pr = 0.07 * r * (1 + 0.6 * glow);
      const halo = pr * (1.9 + 2.4 * glow);
      const gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], halo);
      gr.addColorStop(0, mixHex(C.eyeGlow, '#FFFFFF', 0.4));
      gr.addColorStop(0.3, C.eyeGlow);
      gr.addColorStop(1, 'rgba(159,227,255,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha *= 0.3 + 0.6 * glow;
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], halo * fore, halo, H.ang, 0, TAU); ctx.fill();
      ctx.restore();
      if (glow > 0.2) {
        ctx.save();
        ctx.globalAlpha *= clamp((glow - 0.2) * 1.4, 0, 1);
        ctx.fillStyle = C.eyeGlow;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], pr * (2.5 + 6 * glow), pr * 0.2, H.ang, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = C.eyeGlow;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], pr * fore, pr, H.ang, 0, TAU); ctx.fill();
      ctx.fillStyle = C.eyeCore;
      ctx.beginPath(); ctx.ellipse(c[0] - pr * 0.22 * fore, c[1] - pr * 0.22, pr * 0.46 * fore, pr * 0.46, H.ang, 0, TAU); ctx.fill();
    }
    // nose: a shadow wedge on the side away from the light, the bridge and the tip
    R2.blob([S(0.10, -2, 0.12), S(0.30, -3, 0.24), S(0.45, 0, 0.30), S(0.475, -9, 0.17), S(0.44, -16, 0.08), S(0.28, -11, 0.06)], C.skinShade);
    R2.ink([S(0.14, -4, 0.14), S(0.29, -5, 0.24), S(0.40, -4, 0.29)], hfw * 1.3, 0.4, 0.2);
    R2.ink([S(0.415, -16, 0.08), S(0.468, -8, 0.17), S(0.488, 0, 0.29), S(0.468, 8, 0.17), S(0.42, 15, 0.08)], hiw * 0.85, 0.25, 0.25);
    if (Math.abs(psi) > 0.15) line(R2, [[farS * 3, 0.1, 0.12], [farS * 4, 0.28, 0.24], [farS * 2, 0.43, 0.31]], hfw * 1.3, 0.4, 0.3);
    // mouth
    const rel = (a) => 0.07 * Math.cos(clamp(a * 1.6, -89, 89) * D2R);
    const aMin = E.U[0][0], aMax = E.U[E.U.length - 1][0];
    const N = 14;
    const curve = (list, a0, a1, dy = 0) => Array.from({ length: N + 1 }, (_, i) => { const a = lerp(a0, a1, i / N); return S(interpA(list, a) + dy, a, rel(a)); });
    const upper = curve(E.U, aMin, aMax), lower = curve(E.L, aMax, aMin);
    upper[0].push(1); upper[N].push(1);
    const mouth = R2.blob([...upper, ...lower.slice(1, -1)], C.mouth);
    out.mouthPts = upper;
    ctx.save();
    ctx.clip(mouth);
    const tooth = (topL, botL, a0, a1, dyT, dyB, col) => {
      R2.blob([...curve(topL, a0, a1, dyT).map((p) => [...p]), ...curve(botL, a1, a0, dyB)], col);
    };
    if (E.open) {
      // shout: upper teeth under the lip, lower teeth on the lip, a tongue
      const Ut = E.U.map(([a, y]) => [a, y + 0.09]), Lt = E.L.map(([a, y]) => [a, y - 0.075]);
      tooth(E.U, Ut, -E.ue, E.ue, -0.03, 0, C.teeth);
      tooth(Lt, E.L, -E.le, E.le, 0, 0.03, C.teethShade);
      R2.blob([S(interpA(E.L, -24) - 0.02, -24, 0.04), S(0.95, -12, 0.06), S(0.935, 0, 0.07), S(0.95, 12, 0.06), S(interpA(E.L, 24) - 0.02, 24, 0.04), S(1.2, 0, 0.05)], C.tongue);
      ctx.strokeStyle = C.ink; ctx.lineWidth = hfw;
      for (const a of E.tu) R2.ink([S(interpA(E.U, a), a, rel(a)), S(interpA(E.U, a) + 0.09, a, rel(a))], hfw, 0.1, 0.3);
      for (const a of E.tl) R2.ink([S(interpA(E.L, a) - 0.075, a, rel(a)), S(interpA(E.L, a), a, rel(a))], hfw, 0.3, 0.1);
      R2.ink(curve(Ut, -E.ue, E.ue), hfw * 1.2, 0.1, 0.1);
      R2.ink(curve(Lt, -E.le, E.le), hfw * 1.2, 0.1, 0.1);
    } else {
      tooth(E.U, E.B, -E.ue, E.ue, -0.04, 0, C.teeth);
      tooth(E.B, E.L, -E.le, E.le, 0, 0.04, C.teeth);
      R2.blob([...curve(E.L, -E.le, E.le, -0.055), ...curve(E.L, E.le, -E.le, 0.04)], C.teethShade);
      for (const a of E.tu) R2.ink([S(interpA(E.U, a), a, rel(a)), S(interpA(E.B, a), a, rel(a))], hfw, 0.15, 0.3);
      for (const a of E.tl) R2.ink([S(interpA(E.B, a), a, rel(a)), S(interpA(E.L, a), a, rel(a))], hfw, 0.3, 0.15);
      R2.ink(curve(E.B, -E.ue + 2, E.ue - 2), hfw * 1.3, 0.12, 0.12);
    }
    R2.flush();
    ctx.restore();
    R2.ink(upper, hiw * 1.05, 0.12, 0.12);
    R2.ink(lower, hiw * 0.9, 0.18, 0.18);
    line(R2, [[-15, interpA(E.L, -15) + 0.075], [0, interpA(E.L, 0) + 0.085], [15, interpA(E.L, 15) + 0.075]], hiw * 0.65, 0.4, 0.4);
    // smile lines, mouth-corner creases, cheek lines, chin
    for (const sd of [-1, 1]) {
      const sm = E.smile.map(([a, y]) => [-sd * a, y + (E.wink === sd ? -0.06 : 0)]);
      line(R2, sm, hiw * 1.1, 0.3, 0.25);
      if (E.crease) {
        const ac = sd * E.crease, yc = interpA(E.U, ac);
        line(R2, [[ac - sd * 1, yc - 0.06], [ac + sd * 3, yc + 0.01], [ac + sd * 1, yc + 0.08]], hiw * 0.75, 0.3, 0.3);
      }
      line(R2, [[sd * 34, 0.27], [sd * 48, 0.3], [sd * 62, 0.25]], hiw * 0.6, 0.4, 0.4);
      line(R2, [[sd * 68, 0.2], [sd * 71, 0.36], [sd * 69, 0.5]], hiw * 0.7, 0.4, 0.4);
      if (E.strain) line(R2, [[sd * 50, 0.62], [sd * 54, 0.74], [sd * 52, 0.84]], hiw * 0.6, 0.4, 0.4);
    }
    line(R2, [[-16, 1.11], [0, 1.155], [16, 1.11]], hiw * 0.75, 0.35, 0.35);
    line(R2, [[0, 1.17], [0, 1.235]], hiw * 0.6, 0.3, 0.3);
    if (Math.abs(psi) > 0.12) line(R2, [[ns * 92, 0.46], [ns * 86, 0.8], [ns * 72, 1.02], [ns * 50, 1.18], [ns * 28, 1.27]], hiw * 0.9, 0.3, 0.6, null, 0);
    R2.flush();
    ctx.restore();
  };
  const face = part(R, gFace, facePts, { fill: C.skin, shade: C.skinShade, sh: 0.22 * r, rimW: 0.05 * r, rim: '#FFF0DA', details: faceDetails });
  void face;

  // --- the slicked-back hair cap
  const gCap = group(R, z + 0.01, 'hair');
  const cap = [];
  const showFar = Math.abs(psi) < 0.3;
  if (showFar) for (const [a, y] of [[112, 0.36], [100, 0.12]]) cap.push(S(y, farS * a, 0.05));
  const hl = farS > 0 ? HAIRLINE.slice().reverse() : HAIRLINE;
  for (const [a, y] of hl) cap.push(S(y, a, 0.04));
  for (const [a, y] of [[100, 0.12], [110, 0.36], [118, 0.54]]) cap.push(S(y, ns * a, 0.05));
  const nearX = (y) => (ns < 0 ? ext(y).xl : ext(y).xr), farX = (y) => (ns < 0 ? ext(y).xr : ext(y).xl);
  const vol = (y) => 1.05 + 0.05 * sstep(-0.2, -0.8, y);
  for (const y of [0.42, 0.2, -0.05, -0.3, -0.55, -0.78, -0.94]) cap.push(T(nearX(y) * vol(y), y * 1.04));
  cap.push(T((ext(-1.06).xr + ext(-1.06).xl) / 2, -1.19));
  for (const y of (showFar ? [-0.94, -0.78, -0.55, -0.3, -0.05, 0.2] : [-0.94, -0.78, -0.55, -0.32])) cap.push(T(farX(y) * vol(y), y * 1.04));
  part(R, gCap, cap, {
    fill: C.hair, shade: C.hairShade, sh: 0.2 * r, rimW: 0.045 * r, rim: C.hairHi,
    details: (R2, P) => {
      R2.ctx.save();
      R2.ctx.clip(P.path);
      R2.blob([S(-0.84, -44, 0.08), S(-0.94, -16, 0.08), S(-0.94, 16, 0.08), S(-0.85, 44, 0.08), S(-0.79, 30, 0.08), S(-0.86, 0, 0.08), S(-0.79, -30, 0.08)], C.hairHi);
      for (const a of [-64, -42, -22, 22, 42, 64]) {
        const y0 = interpA(HAIRLINE, a);
        line(R2, [[a, y0 - 0.05, 0.06], [a * 1.12, y0 - 0.3, 0.07], [a * 1.22, -0.95, 0.07]], hfw * 1.2, 0.2, 0.5);
      }
      R2.flush();
      R2.ctx.restore();
    },
  });

  // --- the near ear (over the hair at the side)
  part(R, group(R, z + 0.02, 'earNear'), earPts(ns), { fill: C.skin, shade: C.skinShade, sh: 0.05 * r, rimW: 0, details: earDetails(ns) });

  // --- the two tall tufts rising from the forehead into a V (far one first): wide swept locks, each
  // with a darker inner half, a highlight and two strand lines
  const TIN = [[0.02, -0.58], [0.08, -0.98], [0.22, -1.46], [0.44, -1.96], [0.74, -2.42]];
  const TOUT = [[0.94, -2.22], [0.88, -1.76], [0.80, -1.30], [0.68, -0.88], [0.56, -0.54]];
  const TTIP = [0.98, -2.66], TBASE = [0.3, -0.46];
  const tz = (y) => lerp(0.86, 0.36, clamp((-y - 0.5) / 2.1, 0, 1));
  const tips = [];
  for (const sd of [farS, ns]) {
    const g = group(R, z + (sd === ns ? 0.04 : 0.03), 'tuft');
    const P = ([x, y]) => T(sd * x * cp + tz(y) * sp, y);
    const mix = (k, from = 0, to = 4) => TIN.slice(from, to + 1).map((q, j) => {
      const i = from + j, o = TOUT[TOUT.length - 1 - i];
      return P([lerp(q[0], o[0], k), lerp(q[1], o[1], k)]);
    });
    const inner = TIN.map(P), outer = TOUT.map(P);
    tips.push(P(TTIP));
    const pts = [P(TBASE), ...inner, [...P(TTIP), 1], ...outer];
    const shadeEdge = [...inner, P(TTIP), ...mix(0.42).reverse()];
    part(R, g, pts, {
      fill: C.hair, shade: C.hairShade, sh: 0.1 * r, rimW: 0.035 * r, rim: C.hairHi,
      details: (R2) => {
        R2.ctx.fillStyle = C.hairShade; const q = new Path2D(); crClosed(q, shadeEdge); R2.ctx.fill(q);
        R2.ink([...mix(0.56, 0, 4), P(TTIP)], hfw * 1.4, 0.25, 0.35);
        R2.ink(mix(0.3, 1, 4), hfw * 1.1, 0.3, 0.4);
        R2.ink(mix(0.8, 1, 3), hiw * 0.7, 0.3, 0.5, C.hairHi);
      },
    });
  }
  out.tips = tips;
  out.top = Math.min(tips[0][1], tips[1][1]);
  out.pupils = pupils;
  out.eyes = (() => { const a = surf(0.025, -26), b = surf(0.025, 26); const p = T(a.x, a.y), q = T(b.x, b.y); return { R: p, L: q, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }; })();
  out.mouth = (() => { const m = surf(0.78, 0, 0.07); return T(m.x, m.y); })();
  return out;
}

function buildHeadNeck(R, H, bust) {
  const C = R.col, r = H.r;
  const ca = Math.cos(H.ang), sa = Math.sin(H.ang);
  const T = (x, y) => [H.cx + (x * ca - y * sa) * r, H.cy + (x * sa + y * ca) * r];
  const sp = Math.sin(H.yaw);
  const ox = -0.14 * sp;
  const g = group(R, H.z - 0.5, 'neck');
  part(R, g, [T(ox - 0.72, 0.6), T(ox - 0.78, 1.4), T(ox - 0.92, 2.0), T(ox, 2.08), T(ox + 0.92, 2.0), T(ox + 0.78, 1.4), T(ox + 0.72, 0.6)], {
    fill: C.skin, shade: C.skinShade, sh: 0.18 * r, rimW: 0.04 * r,
    details: (R2) => {
      R2.blob([T(ox - 0.66, 0.6), T(ox + 0.66, 0.6), T(ox + 0.6, 1.2), T(ox, 1.42), T(ox - 0.6, 1.2)], C.skinShade);
      R2.ink([T(ox - 0.5, 1.0), T(ox - 0.3, 1.5), T(ox - 0.08, 1.92)], clamp(0.04 * r, 0.8, R.ow * 0.45), 0.4, 0.4);
      R2.ink([T(ox + 0.5, 1.0), T(ox + 0.3, 1.5), T(ox + 0.08, 1.92)], clamp(0.04 * r, 0.8, R.ow * 0.45), 0.4, 0.4);
    },
  });
  if (!bust) return;
  const gb = group(R, H.z - 0.55, 'bust');
  const pts = [T(ox - 0.7, 1.72), T(ox - 1.7, 1.98), T(ox - 2.75, 2.42), T(ox - 3.3, 3.3), T(ox - 3.4, 6.5), T(ox + 3.4, 6.5), T(ox + 3.3, 3.3), T(ox + 2.75, 2.42), T(ox + 1.7, 1.98), T(ox + 0.7, 1.72)];
  part(R, gb, pts, {
    fill: C.blue, shade: C.blueShade, sh: 0.35 * r, rimW: 0.05 * r, rim: C.blueRim,
    details: (R2) => {
      R2.blob([T(ox - 2.3, 2.3), T(ox - 1.3, 2.45), T(ox, 3.5), T(ox + 1.3, 2.45), T(ox + 2.3, 2.3), T(ox + 1.6, 2.95), T(ox, 4.3), T(ox - 1.6, 2.95)], C.red);
      R2.blob([T(ox - 1.55, 2.62), T(ox - 1.05, 2.66), T(ox, 3.75), T(ox + 1.05, 2.66), T(ox + 1.55, 2.62), T(ox + 1.2, 2.95), T(ox, 4.0), T(ox - 1.2, 2.95)], C.white);
      R2.ink([T(ox - 0.75, 1.75), T(ox, 1.98), T(ox + 0.75, 1.75)], clamp(0.05 * r, 1, R.ow * 0.5), 0.2, 0.2);
    },
  });
}

// ------------------------------------------------------------------------------------------ public API

let layerCache = null;      // a reusable offscreen buffer for alpha < 1 (fully cleared before each use)

function render(ctx, R, px, py, sx, sy, alpha, margin) {
  if (alpha >= 1) {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(sx, sy);
    drawGroups(R);
    ctx.restore();
    return;
  }
  const m = ctx.getTransform();
  const b = R.bb, mg = margin;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [fx, fy] of [[b[0] - mg, b[1] - mg], [b[2] + mg, b[1] - mg], [b[0] - mg, b[3] + mg], [b[2] + mg, b[3] + mg]]) {
    const cx = px + sx * fx, cy = py + sy * fy;
    const dx = m.a * cx + m.c * cy + m.e, dy = m.b * cx + m.d * cy + m.f;
    x0 = Math.min(x0, dx); y0 = Math.min(y0, dy); x1 = Math.max(x1, dx); y1 = Math.max(y1, dy);
  }
  const cw = ctx.canvas?.width ?? 1e5, ch = ctx.canvas?.height ?? 1e5;
  const bx = Math.max(0, Math.floor(x0)), by = Math.max(0, Math.floor(y0));
  const w = Math.min(cw, Math.ceil(x1)) - bx, h = Math.min(ch, Math.ceil(y1)) - by;
  if (w <= 0 || h <= 0) return;
  // one buffer the size of the target canvas, so its size never depends on earlier calls
  const lw = Math.max(w, Math.min(cw, 4096)), lh = Math.max(h, Math.min(ch, 4096));
  if (!layerCache || layerCache.width !== lw || layerCache.height !== lh) layerCache = createCanvas(lw, lh);
  const lctx = layerCache.getContext('2d');
  lctx.save();                                  // every use starts from the default drawing state
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalAlpha = 1;
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, layerCache.width, layerCache.height);
  lctx.setTransform(m.a, m.b, m.c, m.d, m.e - bx, m.f - by);
  lctx.translate(px, py);
  lctx.scale(sx, sy);
  const keep = R.ctx;
  R.ctx = lctx;
  drawGroups(R);
  R.ctx = keep;
  lctx.restore();
  lctx.getImageData(0, 0, 1, 1);                // flush the pending draws before using it as a source
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;            // a 1:1 copy: no filtering at the clipped edges
  ctx.drawImage(layerCache, 0, 0, w, h, bx, by, w, h);
  ctx.restore();
}

/**
 * Draw the full figure. opts: { x, y, scale = 1, facing = 1 (1 = faces +x, -1 mirrored), anchor = 'feet'
 * | 'pelvis', expression = 'grin' | 'grit' | 'shout' | 'smug', t = 0 (breathing), boil = 0 (integer: line
 * wobble seed, e.g. floor(t * 10)), glowEyes = 0..1, alpha = 1, silhouette = null (a colour: the whole
 * figure as one flat shape, outline included), colors = null (palette overrides), lineW = null (outline
 * width in canvas px; default 8 * scale) }.
 * anchor 'feet': (x, y) is the ground point between the boots; the lowest boot, knee or fist touches y.
 * For airborne poses (air = 1: fly, dropkick) it is where his feet would be if he stood up straight
 * (the pelvis is 476 * scale above y, plus lift). anchor 'pelvis': (x, y) is the pelvis.
 * Returns anchors in canvas coordinates: { head, headR, chest, pelvis, fistR, fistL, footR, footL, eyes,
 * eyeR, eyeL, mouth, tips: [tuft tip, tuft tip], top, bottom, bbox: [x0, y0, x1, y1] }.
 */
export function drawAllMight(ctx, pose, opts = {}) {
  const p = { ...BASE, ...(pose || {}) };
  const { x = 0, y = 0, scale = 1, facing = 1, anchor = 'feet', expression = 'grin', t = 0, boil = 0, glowEyes = 0,
    alpha = 1, silhouette = null, colors = null, lineW = null } = opts;
  if (!(alpha > 0) || !(scale > 0)) return null;
  const fc = facing < 0 ? -1 : 1;
  const ow = lineW != null ? lineW / scale : 8;
  const R = makeR(ctx, { colors, silhouette, ow, boil, t, amp: 1.1 });
  const J = solve(p, t);
  const footL = buildLeg(R, J, p, 'L');
  const footR = buildLeg(R, J, p, 'R');
  buildNeck(R, J, p);
  buildTorso(R, J, p);
  const hd = buildHead(R, { cx: J.HC[0], cy: J.HC[1], r: SK.HEAD_R, ang: J.Ahd, yaw: J.psi, expr: expression, glow: glowEyes,
    lookX: p.lookX, lookY: p.lookY, z: 0.5, t });
  const fistR = buildArm(R, J, p, 'R');
  const fistL = buildArm(R, J, p, 'L');
  let low = -Infinity;
  for (const g of R.groups) if (/^(leg|arm|fore|hand)/.test(g.name)) for (const P of g.parts) low = Math.max(low, P.box[3]);
  const air = clamp(p.air, 0, 1);
  let px, py;
  if (anchor === 'pelvis') { px = x; py = y; } else {
    px = x - fc * scale * lerp((footR[0] + footL[0]) / 2, 0, air);
    py = y - scale * (lerp(low + ow, SK.STAND, air) + p.lift);
  }
  render(ctx, R, px, py, fc * scale, scale, alpha, ow * 2 + 60);
  const C = (q) => [px + fc * scale * q[0], py + scale * q[1]];
  const b = R.bb;
  const bx0 = px + fc * scale * (fc > 0 ? b[0] - ow : b[2] + ow), bx1 = px + fc * scale * (fc > 0 ? b[2] + ow : b[0] - ow);
  return {
    head: C(J.HC), headR: SK.HEAD_R * scale, chest: C(J.M.surf(205, 0).p), pelvis: [px, py],
    fistR: C(fistR), fistL: C(fistL), footR: C(footR), footL: C(footL),
    eyes: C(hd.eyes.mid), eyeR: C(hd.eyes.R), eyeL: C(hd.eyes.L), mouth: C(hd.mouth), tips: hd.tips.map(C),
    top: py + scale * (b[1] - ow), bottom: py + scale * (b[3] + ow), bbox: [bx0, py + scale * (b[1] - ow), bx1, py + scale * (b[3] + ow)],
  };
}

/**
 * The head alone, for close-ups (holds up at r = 350+). r = head radius (the skull; the chin is ~1.3 r
 * below the centre, the tuft tips ~2.5 r above). opts: { expression, glowEyes, facing, look = [0, 0]
 * (pupil offset -1..1), boil, colors, silhouette, alpha, turn = 0 (-1..1 three-quarter turn), tilt = 0
 * (rad, clockwise), t, lineW (default min(0.14 r, 6 + 0.02 r)), neck = true (a neck stub; 'bust' adds
 * suited shoulders running far below the frame; false = none) }.
 * Returns { eyeL, eyeR, eyes, mouth, top, tips } in canvas coordinates (eyeL = his left eye).
 */
export function drawAllMightHead(ctx, x, y, r, opts = {}) {
  const { expression = 'grin', glowEyes = 0, facing = 1, look = [0, 0], boil = 0, colors = null, silhouette = null,
    alpha = 1, turn = 0, tilt = 0, t = 0, lineW = null, neck = true } = opts;
  if (!(alpha > 0) || !(r > 0)) return null;
  const fc = facing < 0 ? -1 : 1;
  const ow = lineW ?? Math.min(0.14 * r, 6 + 0.02 * r);
  const R = makeR(ctx, { colors, silhouette, ow, boil, t, amp: 0.004 * r });
  const H = { cx: 0, cy: 0, r, ang: tilt, yaw: clamp(turn, -1, 1) * 0.75, expr: expression, glow: glowEyes,
    lookX: look[0] || 0, lookY: look[1] || 0, z: 0.5, t };
  if (neck) buildHeadNeck(R, H, neck === 'bust');
  const hd = buildHead(R, H);
  render(ctx, R, x, y, fc, 1, alpha, ow * 2 + r * 0.6);
  const C = (q) => [x + fc * q[0], y + q[1]];
  return { eyeL: C(hd.eyes.L), eyeR: C(hd.eyes.R), eyes: C(hd.eyes.mid), mouth: C(hd.mouth), top: y + hd.top - ow, tips: hd.tips.map(C) };
}

const wrapA = (x) => { let y = (x + Math.PI) % TAU; if (y < 0) y += TAU; return y - Math.PI; };

/**
 * Joint positions of a pose in figure px at scale 1 (pelvis at the origin, +x = the way he faces, y down):
 * { shoulderR, elbowR, wristR, shoulderL, elbowL, wristL, hipR, kneeR, ankleR, hipL, kneeL, ankleL, neck, head, headR }.
 * Canvas position = pelvis + [facing * scale * x, scale * y] (the pelvis is returned by drawAllMight).
 */
export function solveAllMight(pose, t = 0) {
  const J = solve({ ...BASE, ...(pose || {}) }, t);
  const o = { neck: J.N0, head: J.HC, headR: SK.HEAD_R };
  for (const sd of ['R', 'L']) {
    const a = J.arm[sd], l = J.leg[sd];
    Object.assign(o, { ['shoulder' + sd]: a.S, ['elbow' + sd]: a.E, ['wrist' + sd]: a.W, ['hip' + sd]: l.H, ['knee' + sd]: l.K, ['ankle' + sd]: l.A });
  }
  return o;
}

/**
 * A copy of `pose` with one arm ('R' | 'L') re-aimed by two-bone IK so its wrist reaches `target`
 * (figure px, as in solveAllMight); bend = +1 / -1 picks the side the elbow bows to. handAngle (optional,
 * clockwise from "down", like the bones) sets the wrist so the hand points that way.
 */
export function reachPose(pose, side, target, bend = 1, handAngle = null) {
  let p = { ...BASE, ...(pose || {}) };
  for (let it = 0; it < 3; it++) {
    const J = solve(p, 0);
    const S = J.arm[side].S;
    const a = SK.UA * p['us' + side], b = SK.FA * p['fs' + side];
    const dx = target[0] - S[0], dy = target[1] - S[1];
    const dist = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const base = Math.atan2(-dx, dy);
    const A = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
    const Au = base + bend * A;
    const E = add(S, dirA(Au), a);
    const Af = Math.atan2(-(target[0] - E[0]), target[1] - E[1]);
    p = { ...p, ['s' + side]: wrapA(J.M.lam1 - Au), ['e' + side]: wrapA(Au - Af) };
    if (handAngle != null) p['w' + side] = wrapA(Af - handAngle);
  }
  return p;
}
