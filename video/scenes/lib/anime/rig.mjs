// The anime fighter rig: skeleton, FK, two-bone IK, pose blending and a generic TV-anime cel renderer
// (bodies, hands, boots, faces, hair, cloth, props), shared by every fighter design. fighters.mjs is the
// public facade the shots import; this file is the toolkit the design files build on (heroes.mjs: Deku and
// Bakugo; later files add Levi, Mikasa and Naoya). All designs are our own drawings: nothing traced.
//
// UNITS. A figure is built in "rig units": the fighter's standing height (soles to crown) is 1000, the
// pelvis (hip-joint line) is the origin, +x is the way the fighter faces, +y is down. drawFigure scales by
// scale * height / 180 (1000 px = 180 cm at scale 1) and mirrors for facing = -1. R is the fighter's right
// side, which is the side nearer the viewer when facing +x.
//
// POSE KEYS (lerpPose blends numbers, angles the short way round; strings switch at u = 0.5):
//   rot   whole-body rotation about the pelvis (rad, + = clockwise on screen = tipping forward)
//   air   0 = grounded (the lowest sole / knee / hand / body point rests on the anchor), 1 = airborne (the
//         pelvis at standing height above the anchor); lift = extra height in rig units
//   turn  0 = chest to the viewer .. 1 = profile toward +x; twist = chest turn minus hip turn
//   lean  torso tilt at the hips, bend = extra chest tilt, neck / head = tilts (rad, + = forward)
//   headTurn -1..1 (1 = near-profile toward +x); lookX, lookY = gaze (-1..1)
//   sR/sL shoulder (+ = arm swings forward, PI = straight up), eR/eL elbow (+ = forearm folds forward),
//         wR/wL wrist (+ = hand bends back), usR/fsR/usL/fsL upper arm / forearm length (foreshortening)
//   hR/hL hip (+ = thigh forward), kR/kL knee (+ = shin folds back), aR/aL ankle (+ = toes down),
//         tsR/ssR/tsL/ssL thigh / shin length, ftR/ftL foot yaw (0 = toes at the viewer, 1 = toward +x)
//   zR/zL arm draw order (number or [upper, fore, hand]); torso = 0, head = 0.5; zlR/zlL legs
//   handR/handL 'fist' | 'open' | 'grip' | 'palm' | 'point' | 'thumb' | 'flick' | 'claw'; hfR/hfL = ±1
//   windX/windY extra cloth and hair drift (figure coords, -x = streaming behind); expr = default face
//
// DESIGN OBJECT (registerDesign(D)); everything but name/height/colors is optional:
//   name, height (cm), colors {palette}, build {shoulders, chest, waist, hips, arm, leg, hand, head},
//   rows (torso loft), headRows, eye {x, y, w, h, up, lo, iris}, expressions {name: E}, defaults {expression, ...}
//   hair {vol, hairline, bangs, clumps, side}      (see buildHairGeom)
//   torso(K) -> part options for the torso (fill/shade/paint/details; K.M is the torso loft)
//   arm(K, side, A) -> {upper, fore} colours; may add overlay parts (gloves, sleeves) to A.gU / A.gF
//   hand(K, side, kind, F) -> {fill, shade, rim, details}
//   leg(K, side, L) -> {fill, shade, rim, details, boot: {top, fill, shade, sole, details}}
//   cloth(K)              cloth layers behind / in front of the body (use K.sheet, K.part, K.group)
//   props {forearm(K, side, A), hand(K, side, Hd)}   gear always worn (gauntlets, blade handles)
//   headwear(KH, stage)   stage 'pre' (may set KH.hide.{back, cap, clumps, side}) and 'post' (hoods, masks)
//   faceUnder(KH) / faceOver(KH)   face paint below / above the eyes (masks, freckles, scars of dirt)
//   bust(K, KH, B)        costume of the close-up bust; extras(K) anything else; poses {name: pose}
//   poseTweaks {name: overrides}   per-design adjustments of shared poses
//
// PROPS AND CLOTH FOR NEW DESIGNS. A prop is a function (K, side, F, spec) called with a bone frame:
//   forearm: F(u, v) maps u = 0 (elbow) .. A.len (wrist), v across (+ = flexor side) to figure coords;
//            F.z = the forearm's draw order. hand: F(u, v) has its origin at the grip (the middle of the
//            fist), u along the fingers, v across (+ = thumb side); F.z = the hand's draw order.
// Put the prop's parts in K.group(F.z + 0.01, name) to draw over the hand, F.z - 0.01 to sit under the
// fingers (a blade through a fist). Per-call props come from opts.props {handR, handL, forearmR, forearmL}:
// a function, a name registered with registerProp, or {kind: name, ...spec}. Cloth: K.sheet({roots, len,
// ...}) returns a hanging, wind-driven sheet (cape, scarf, sleeve) as an outline plus strands, which the
// design adds with K.part; K.wind and K.t drive it. Extra anchors: a hook may set K.anchors[name] to a
// point (or a list of points) in figure coordinates; drawFigure returns it in canvas coordinates next to
// the built-in anchors (which it never overrides). Everything is a pure function of the arguments.

import { createCanvas, Path2D } from '../../../engine/canvas.mjs';

// ============================================================================================ math
export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, u) => a + (b - a) * u;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = (x) => { let y = (x + Math.PI) % TAU; if (y < 0) y += TAU; return y - Math.PI; };
export const add = (a, d, l = 1) => [a[0] + d[0] * l, a[1] + d[1] * l];
export const mid = (a, b, u = 0.5) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

export function hash01(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x632be5ab, 0x85ebca77) ^ Math.imul((c | 0) + 0x1b873593, 0xc2b2ae3d)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export const hsgn = (a, b = 0, c = 0) => 2 * hash01(a, b, c) - 1;

// ============================================================================================ colour
const HEXRE = /^#[0-9a-fA-F]{6}$/;
export const isHex = (c) => typeof c === 'string' && HEXRE.test(c);
export function mixHex(a, b, t) {
  if (!isHex(a) || !isHex(b)) return t < 0.5 ? a : b;
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), u = clamp(t, 0, 1);
  const ch = (s) => Math.round(((A >> s) & 255) + (((B >> s) & 255) - ((A >> s) & 255)) * u);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
export function lumHex(c) {
  if (!isHex(c)) return 0.5;
  const n = parseInt(c.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
export function rgba(hex, a) {
  if (!isHex(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`;
}
/** A palette mapping for `colors`: every colour by its luminance onto a dark..light ramp. */
export function duotone(dark, light, gamma = 0.8) {
  return (c) => (isHex(c) ? mixHex(dark, light, Math.pow(lumHex(c), gamma)) : c);
}

/** Colours every design inherits (eyes, mouth, ink, the warm dusk rim light). */
export const RIG_COLORS = {
  ink: '#17131D', rim: '#FFB36E', white: '#FFFDF8', scleraShade: '#C6CBE0', pupil: '#0D0C12',
  mouth: '#4C1721', mouthDeep: '#2A0C12', tongue: '#D45468', teeth: '#FFFFFF', teethShade: '#C8CCDC',
  sweat: '#C4ECFF', dirt: '#4E4036', scuff: '#8C8478', blush: '#EE8A7C', glowCore: '#FFFFFF',
  skin: '#F2D0B6', skinShade: '#C79A8E', skinDeep: '#A87672',
  hair: '#3A3A3A', hairShade: '#262626', hairHi: '#6A6A6A', brow: '#1E1E1E',
  eye: '#4A8A6A', eyeDark: '#24503A', eyeLight: '#8FD4AE', eyeLine: '#14241C', eyeGlow: '#B8FFD0',
};

function makePalette(D, colors) {
  const base = { ...RIG_COLORS, ...(D.colors || {}) };
  if (typeof colors === 'function') { const o = {}; for (const k of Object.keys(base)) o[k] = colors(base[k], k); return o; }
  return colors ? { ...base, ...colors } : base;
}

// ============================================================================================ paths
/** Closed Catmull-Rom spline through P into path (p[2] truthy = a sharp corner). */
export function crClosed(path, P, k = 1) {
  const n = P.length;
  if (n < 2) return;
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
export function crSample(P, per = 6) {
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

/** A tapered ink stroke along a dense polyline: width w, tapering over the first t0 and the last t1. */
export function brushInto(path, pts, w, t0 = 0.3, t1 = 0.3, minW = 0) {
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

/** Direction of a bone at clockwise angle A from "down", and its normal (+v side). */
export const dirA = (A) => [-Math.sin(A), Math.cos(A)];
export const nrmA = (A) => [Math.cos(A), Math.sin(A)];
export const angOf = (d) => Math.atan2(-d[0], d[1]);

/** A bone frame: F(u, v) = o + u along the bone (scaled ku) + v across (scaled kv). */
export function frame(o, A, ku = 1, kv = 1) {
  const d = dirA(A), n = nrmA(A);
  const F = (u, v, sharp) => {
    const p = [o[0] + d[0] * u * ku + n[0] * v * kv, o[1] + d[1] * u * ku + n[1] * v * kv];
    if (sharp) p.push(1);
    return p;
  };
  F.o = o; F.A = A; F.d = d; F.n = kv < 0 ? [-n[0], -n[1]] : n; F.ku = ku; F.kv = kv;
  return F;
}

// cubic Bezier point and tangent
const bz = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
const bzd = (a, b, c, d, t) => { const u = 1 - t; return [3 * u * u * (b[0] - a[0]) + 6 * u * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]), 3 * u * u * (b[1] - a[1]) + 6 * u * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1])]; };

/** A tapered lock / tendril polygon along a cubic spine: base width w0 (sharp tip unless tipW > 0). */
export function lockPoly(P0, P1, P2, P3, w0, n = 7, pow = 0.85, tipW = 0) {
  const L = [], Rr = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = bz(P0, P1, P2, P3, t), d = bzd(P0, P1, P2, P3, t);
    const l = Math.hypot(d[0], d[1]) || 1, nx = -d[1] / l, ny = d[0] / l;
    if (i === n && tipW <= 0) { L.push([p[0], p[1], 1]); break; }
    const hw = (w0 / 2) * Math.pow(1 - t, pow) + (tipW / 2) * t;
    L.push([p[0] + nx * hw, p[1] + ny * hw, i === 0 ? 1 : 0]);
    Rr.push([p[0] - nx * hw, p[1] - ny * hw, i === 0 ? 1 : 0]);
  }
  return [...L, ...Rr.reverse()];
}

/** A finger-like capsule from base b at angle ang (rad from +x toward +y), length len, widths w0 -> w1. */
export function capsule(b, ang, len, w0, w1 = w0 * 0.86) {
  const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
  const P = (u, v) => [b[0] + d[0] * u + n[0] * v, b[1] + d[1] * u + n[1] * v];
  const r = w1 / 2;
  return [P(-5, -w0 / 2), P(len * 0.55, -(w0 + w1) / 4 - 0.4), P(len - r, -r), P(len - r * 0.25, -r * 0.62), P(len, 0),
    P(len - r * 0.25, r * 0.62), P(len - r, r), P(len * 0.55, (w0 + w1) / 4 + 0.4), P(-5, w0 / 2)];
}

// ============================================================================================ renderer
// A figure is a list of groups sorted by z. A group is drawn as one ink silhouette (every part's path
// stroked at twice the outline width), then its parts are filled in order: flat colour, one hard cel
// shadow on the side away from the key light and a thin warm rim on the side facing it (insets of the
// outline), then the part's inner ink details. Flat mode skips shading; silhouette mode fills one colour.

function makeR(ctx, o) {
  const R = {
    ctx, C: o.C, sil: o.sil || null, flat: !!o.flat, ow: o.ow, iw: o.ow * 0.46, fw: o.ow * 0.26,
    boil: o.boil | 0, amp: o.amp ?? 0.8, light: o.light, groups: [], k: 1, t: o.t || 0, px: o.px || 1,
    bb: [Infinity, Infinity, -Infinity, -Infinity], batch: null, batchColor: null,
  };
  R.wob = (pts) => {
    const k = R.k++;
    if (!R.amp) return pts;
    return pts.map((p, i) => {
      const q = [p[0] + hsgn(R.boil, k, 2 * i) * R.amp, p[1] + hsgn(R.boil, k, 2 * i + 1) * R.amp];
      if (p[2]) q.push(1);
      return q;
    });
  };
  R.track = (pts) => {
    const b = R.bb;
    for (const p of pts) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
  };
  R.flush = () => { if (R.batch) { R.ctx.fillStyle = R.batchColor; R.ctx.fill(R.batch); R.batch = null; } };
  // a tapered ink stroke through control points; consecutive strokes of one colour share one fill
  R.ink = (pts, w, t0 = 0.3, t1 = 0.3, color = null, per = 5) => {
    if (!pts || pts.length < 2 || !(w > 0)) return;
    const col = color || R.C.ink;
    if (R.batch && R.batchColor !== col) R.flush();
    if (!R.batch) { R.batch = new Path2D(); R.batchColor = col; }
    brushInto(R.batch, crSample(R.wob(pts), per), w, t0, t1);
  };
  // a smooth filled shape without outline
  R.blob = (pts, color, k = 1) => {
    if (!pts || pts.length < 3) return null;
    R.flush();
    const p = new Path2D();
    crClosed(p, R.wob(pts), k);
    R.ctx.fillStyle = color;
    R.ctx.fill(p);
    return p;
  };
  // a straight-edged filled polygon (teeth, sharp tears)
  R.poly = (pts, color) => {
    if (!pts || pts.length < 3) return null;
    R.flush();
    const p = new Path2D();
    const q = R.wob(pts);
    p.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length; i++) p.lineTo(q[i][0], q[i][1]);
    p.closePath();
    R.ctx.fillStyle = color;
    R.ctx.fill(p);
    return p;
  };
  R.pathOf = (pts, k = 1) => { const p = new Path2D(); crClosed(p, pts, k); return p; };
  R.stroke = (path, w, color = null) => { R.flush(); R.ctx.strokeStyle = color || R.C.ink; R.ctx.lineWidth = w; R.ctx.stroke(path); };
  return R;
}

function group(R, z, name = '') {
  const g = { z, name, parts: [], after: null };
  R.groups.push(g);
  return g;
}

const area2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; };

// pts is one outline or a list of outlines unioned into one shape (one ink silhouette, one shading volume)
function part(R, g, pts, o = {}) {
  if (!pts || !pts.length) return null;
  const multi = Array.isArray(pts[0][0]);
  const polys = (multi ? pts : [pts]).filter((q) => q && q.length > 2).map((q) => R.wob(q)).map((q) => (area2(q) < 0 ? q.slice().reverse() : q));
  if (!polys.length) return null;
  const k = o.k ?? 1;
  const path = new Path2D();
  for (const q of polys) crClosed(path, q, k);
  if (!o.noTrack) for (const q of polys) R.track(q);
  const prt = { path, polys, k, ...o };
  g.parts.push(prt);
  return prt;
}

// The outline pulled inward by s on the side facing away from the light and by r on the side facing it.
function inset(poly, L, s, r) {
  const n = poly.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], q = poly[i];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = ty, ny = -tx;
    const k = nx * L[0] + ny * L[1];
    const d = s * sstep(0.02, 0.7, -k) + r * sstep(0.05, 0.55, k);
    out[i] = q[2] ? [q[0] - nx * d, q[1] - ny * d, 1] : [q[0] - nx * d, q[1] - ny * d];
  }
  return out;
}

function rimColor(R, fill) {
  return mixHex(fill, R.C.rim, 0.42 + 0.3 * (1 - lumHex(fill)));
}

function paintPart(R, P) {
  const ctx = R.ctx;
  const k = P.k ?? 1;
  if (R.flat || !P.shade || !(P.sh > 0)) {
    if (P.paint) { ctx.save(); ctx.clip(P.path); P.paint(R, 'lit', P); ctx.restore(); } else { ctx.fillStyle = P.fill; ctx.fill(P.path); }
    return;
  }
  const s = P.sh, rw = P.rimW ?? 0;
  const A = P.polys.map((q) => inset(q, R.light, s, 0));
  const B = rw > 0 ? P.polys.map((q) => inset(q, R.light, s, rw)) : null;
  const rim = P.rim || rimColor(R, P.fill);
  if (!P.paint) {
    ctx.fillStyle = P.shade; ctx.fill(P.path);
    const fillAll = (L, c) => { const p2 = new Path2D(); for (const q of L) crClosed(p2, q, k); ctx.fillStyle = c; ctx.fill(p2); };
    if (B) { fillAll(A, rim); fillAll(B, P.fill); } else fillAll(A, P.fill);
    return;
  }
  ctx.save();
  ctx.clip(P.path);
  P.paint(R, 'lit', P);
  ctx.save();
  const sp = new Path2D();
  crClosed(sp, [[-1e5, -1e5, 1], [1e5, -1e5, 1], [1e5, 1e5, 1], [-1e5, 1e5, 1]]);
  for (const q of A) crClosed(sp, q, k);
  ctx.clip(sp, 'evenodd');
  P.paint(R, 'shade', P);
  ctx.restore();
  if (B) {
    const bp = new Path2D();
    for (const q of A) crClosed(bp, q, k);
    for (const q of B) crClosed(bp, q, k);
    ctx.fillStyle = P.rimPaint || rimColor(R, P.fill);
    ctx.globalAlpha *= 0.8;
    ctx.fill(bp, 'evenodd');
  }
  ctx.restore();
}

function drawGroups(R) {
  const ctx = R.ctx;
  const gs = R.groups.map((g, i) => [g, i]).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).map((x) => x[0]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const g of gs) {
    if (g.parts.length) {
      const gp = new Path2D();
      let any = false;
      for (const P of g.parts) if (!P.noOutline) { gp.addPath(P.path); any = true; }
      if (any) { ctx.strokeStyle = R.sil || R.C.ink; ctx.lineWidth = 2 * R.ow * (g.ow ?? 1); ctx.stroke(gp); }
      if (R.sil) { ctx.fillStyle = R.sil; for (const P of g.parts) ctx.fill(P.path); continue; }
      for (const P of g.parts) {
        if (P.glow) { if (!R.flat) { ctx.save(); P.glow(R, P); R.flush(); ctx.restore(); } continue; }
        paintPart(R, P);
        if (P.edge) { ctx.strokeStyle = R.C.ink; ctx.lineWidth = P.edge; ctx.stroke(P.path); }
        if (P.details) { ctx.save(); P.details(R, P); R.flush(); ctx.restore(); }
      }
    }
    if (g.after && !R.sil) { ctx.save(); g.after(R); R.flush(); ctx.restore(); }
  }
}

// One offscreen buffer per target-canvas size (so its size never depends on earlier calls): every use
// resets its drawing state, clears it, and is composited back 1:1 with smoothing off.
const LAYERS = new Map();
function layerFor(w, h) {
  const key = w + 'x' + h;
  let c = LAYERS.get(key);
  if (!c) { if (LAYERS.size >= 3) LAYERS.clear(); c = createCanvas(w, h); LAYERS.set(key, c); }
  return c;
}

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
  const cw = Math.min(ctx.canvas?.width ?? 4096, 4096), ch = Math.min(ctx.canvas?.height ?? 4096, 4096);
  const bx = Math.max(0, Math.floor(x0)), by = Math.max(0, Math.floor(y0));
  const w = Math.min(cw, Math.ceil(x1)) - bx, h = Math.min(ch, Math.ceil(y1)) - by;
  if (w <= 0 || h <= 0) return;
  const L = layerFor(cw, ch);
  const lctx = L.getContext('2d');
  lctx.save();
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalAlpha = 1;
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, cw, ch);
  lctx.setTransform(m.a, m.b, m.c, m.d, m.e - bx, m.f - by);
  lctx.translate(px, py);
  lctx.scale(sx, sy);
  const keep = R.ctx;
  R.ctx = lctx;
  drawGroups(R);
  R.ctx = keep;
  lctx.restore();
  lctx.getImageData(0, 0, 1, 1);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(L, 0, 0, w, h, bx, by, w, h);
  ctx.restore();
}

// ============================================================================================ skeleton
/** Reference skeleton (rig units: 1000 = soles to crown). */
export const SK = Object.freeze({
  STAND: 515, HX: 56, HZ: 4, TH: 250, SN: 232, ANK: 33,
  SH: 290, SX: 104, SZ: -6, NECK_H: 306, NECK_LEN: 44, HEAD_R: 66, UA: 176, FA: 150,
});

/** The torso loft: h above the hip line along the spine, half width w, depth in front df / behind db. */
export const T_ROWS = [
  [-30, 24, 24, 30], [-12, 78, 48, 58], [12, 90, 54, 62], [46, 78, 50, 50], [84, 80, 52, 48],
  [122, 92, 58, 52], [160, 108, 64, 56], [200, 118, 68, 60], [238, 122, 62, 62],
  [268, 116, 52, 60], [290, 96, 44, 54], [306, 62, 38, 44], [316, 40, 34, 38],
];

/** Scale the torso loft: {shoulders, chest, waist, hips, depth}. */
export function scaleRows(rows, b = {}) {
  return rows.map(([h, w, df, db]) => {
    const kw = h > 220 ? (b.shoulders ?? 1) : h > 130 ? (b.chest ?? 1) : h > 30 ? (b.waist ?? 1) : (b.hips ?? 1);
    const kd = b.depth ?? 1;
    return [h, w * kw, df * kd * (h > 130 && h < 260 ? (b.chest ?? 1) : 1), db * kd];
  });
}

export function rowsAt(rows, h) {
  if (h <= rows[0][0]) return rows[0];
  for (let i = 1; i < rows.length; i++) {
    if (h <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], u = (h - a[0]) / (b[0] - a[0]);
      return a.map((v, j) => (j === 0 ? h : lerp(v, b[j], u)));
    }
  }
  return rows[rows.length - 1];
}

const PITCH = 0.08;

function torsoModel(p, t, rows) {
  const lam0 = p.rot + p.lean, lam1 = lam0 + p.bend;
  const th0 = clamp(p.turn, -0.5, 1) * Math.PI / 2, th1 = clamp(p.turn + p.twist, -0.5, 1) * Math.PI / 2;
  const JH = 118;
  const u0 = [Math.sin(lam0), -Math.cos(lam0)], u1 = [Math.sin(lam1), -Math.cos(lam1)];
  const breath = 1 + 0.012 * Math.sin(t * TAU * 0.3) * (p.breathe ?? 1);
  const M = {
    lam0, lam1, th0, th1, rows,
    spine(h) {
      const lam = lerp(lam0, lam1, sstep(70, 170, h));
      let x, y;
      if (h <= JH) { x = u0[0] * h; y = u0[1] * h; } else { x = u0[0] * JH + u1[0] * (h - JH); y = u0[1] * JH + u1[1] * (h - JH); }
      return { x, y, lx: Math.cos(lam), ly: Math.sin(lam), th: lerp(th0, th1, sstep(40, 215, h)) };
    },
    sec(h) { const r = rowsAt(rows, h), k = lerp(1, breath, sstep(120, 200, h)); return { w: r[1] * k, df: r[2] * k, db: r[3] }; },
    ext(h) {
      const s = M.sec(h), th = M.spine(h).th, c = Math.cos(th), sn = Math.sin(th);
      return sn >= 0 ? { xr: Math.hypot(s.w * c, s.df * sn), xl: -Math.hypot(s.w * c, s.db * sn) }
        : { xr: Math.hypot(s.w * c, s.db * sn), xl: -Math.hypot(s.w * c, s.df * sn) };
    },
    at(h, x) { const s = M.spine(h); return [s.x + s.lx * x, s.y + s.ly * x]; },
    vrange(h) {
      const s = M.sec(h), th = M.spine(h).th, c = Math.cos(th), sn = Math.sin(th);
      return [(-Math.PI / 2 - Math.atan2(sn / s.w, c / s.db)) / D2R, (Math.PI / 2 - Math.atan2(sn / s.w, c / s.df)) / D2R];
    },
    // surface point (h, phi deg: 0 = front centre, +90 = his left side, -90 = his right side, 180 = back)
    surf(h, phiDeg, rel = 0, clampVis = false) {
      if (clampVis) { const [a, b] = M.vrange(h); phiDeg = clamp(phiDeg, a + 0.5, b - 0.5); }
      const s = M.sec(h), th = M.spine(h).th;
      const ph = phiDeg * D2R, c = Math.cos(ph), sn = Math.sin(ph);
      const d = c >= 0 ? s.df : s.db;
      const xb = (s.w + (rel > 0 ? rel * Math.abs(sn) : 0)) * sn, zb = d * c + (c > 0 ? rel * c : 0);
      const x = xb * Math.cos(th) + zb * Math.sin(th);
      const vis = ((c / d) * Math.cos(th) - (sn / s.w) * Math.sin(th)) / Math.hypot(sn / s.w, c / d);
      const sp = M.spine(h - PITCH * zb);
      return { p: [sp.x + sp.lx * x, sp.y + sp.ly * x], vis, depth: -xb * Math.sin(th) + zb * Math.cos(th) };
    },
  };
  return M;
}

/** Joint positions of a pose in rig units (pelvis at the origin, +x forward, y down). */
export function solve(p, D = {}, t = 0) {
  const b = D.build || {};
  const M = torsoModel(p, t, D.rows || T_ROWS);
  const J = { M, arm: {}, leg: {} };
  const thc = M.th1, lamC = M.lam1;
  const SX = SK.SX * (b.shoulders ?? 1), UA = SK.UA * (b.armLen ?? 1), FA = SK.FA * (b.armLen ?? 1);
  for (const [side, sg] of [['R', -1], ['L', 1]]) {
    const s = p['s' + side];
    const raise = clamp(0.3 - Math.cos(s), 0, 1.3);
    const xb = sg * (SX - 10 * raise), zb = SK.SZ;
    const x = xb * Math.cos(thc) + zb * Math.sin(thc);
    const depth = -xb * Math.sin(thc) + zb * Math.cos(thc);
    const sp = M.spine(SK.SH + 12 * raise);
    const S = [sp.x + sp.lx * x, sp.y + sp.ly * x];
    const Au = lamC - s;
    const E = add(S, dirA(Au), UA * p['us' + side]);
    const Af = Au - p['e' + side];
    const W = add(E, dirA(Af), FA * p['fs' + side]);
    const Ah = Af - p['w' + side];
    J.arm[side] = { side, sg, S, E, W, Au, Af, Ah, depth, UA, FA };
  }
  const thh = M.th0, sp0 = M.spine(0);
  for (const [side, sg] of [['R', -1], ['L', 1]]) {
    const xb = sg * SK.HX * (b.hips ?? 1), zb = SK.HZ;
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
  const nx = -5 * Math.sin(thc);
  J.N0 = [nb.x + nb.lx * nx, nb.y + nb.ly * nx];
  J.An = lamC + p.neck;
  J.N1 = add(J.N0, [Math.sin(J.An), -Math.cos(J.An)], SK.NECK_LEN);
  J.Ahd = J.An + p.head;
  J.psi = clamp(p.headTurn, -1, 1) * 1.2;
  const r = SK.HEAD_R * (b.head ?? 1);
  J.headR = r;
  const up = [Math.sin(J.Ahd), -Math.cos(J.Ahd)], rt = [Math.cos(J.Ahd), Math.sin(J.Ahd)];
  const sh = 0.16 * r * Math.sin(J.psi);
  J.HC = [J.N1[0] + up[0] * 0.98 * r + rt[0] * sh, J.N1[1] + up[1] * 0.98 * r + rt[1] * sh];
  return J;
}

// foot outlines (u down from the ankle, v forward), side view and front view, same point count
const FOOT_SIDE = [[-16, -26], [2, -34], [22, -38], [36, -33], [39, 0], [39, 44], [37, 82], [31, 101], [17, 106], [3, 90], [-6, 54], [-14, 18]];
const FOOT_FRONT = [[-16, -24], [2, -30], [22, -33], [37, -30], [41, -12], [42, 6], [41, 24], [35, 32], [21, 34], [5, 30], [-8, 24], [-15, 10]];

function footPts(J, p, sd) {
  const L = J.leg[sd];
  const ft = clamp(p['ft' + sd], -1, 1), sv = Math.abs(ft), fsg = ft < 0 ? -1 : 1;
  const FF = frame(L.A, L.Aft, 1, fsg);
  return { FF, sv, fsg, pts: FOOT_SIDE.map((q, i) => FF(lerp(FOOT_FRONT[i][0], q[0], sv), lerp(FOOT_FRONT[i][1], q[1], sv))) };
}

/** The lowest point a pose rests on (rig units) and the x between the ankles. */
function groundOf(J, p) {
  let low = -Infinity;
  const take = (y) => { if (y > low) low = y; };
  for (const sd of ['R', 'L']) {
    const L = J.leg[sd];
    take(L.K[1] + 31);
    for (const q of footPts(J, p, sd).pts) take(q[1] + 2);
    const a = J.arm[sd];
    const hp = add(a.W, dirA(a.Ah), 34);
    take(hp[1] + 24);
    take(a.E[1] + 26);
    take(a.S[1] + 44);
  }
  take(J.HC[1] + J.headR * 1.02);
  take(44);
  return { low, midX: (J.leg.R.A[0] + J.leg.L.A[0]) / 2 };
}

// ============================================================================================ poses
export const BASE = Object.freeze({
  rot: 0, air: 0, lift: 0, turn: 0.35, twist: 0, lean: 0, bend: 0, neck: 0, head: 0, headTurn: 0.35, lookX: 0, lookY: 0,
  sR: -0.12, eR: 0.3, wR: 0, sL: 0.14, eL: 0.32, wL: 0, usR: 1, fsR: 1, usL: 1, fsL: 1,
  hR: -0.06, kR: 0.06, aR: 0, hL: 0.08, kL: 0.06, aL: 0, tsR: 1, ssR: 1, tsL: 1, ssL: 1, ftR: 0.2, ftL: 0.55,
  zR: 1, zL: -1, zlR: -0.5, zlL: -0.6, handR: 'open', handL: 'open', hfR: 1, hfL: 1,
  windX: 0, windY: 0, breathe: 1,
});

const P = (o) => Object.freeze({ ...o });

/** The shared poses (every fighter). */
export const SHARED_POSES = {
  // relaxed standing, three-quarter view
  idle: P({ turn: 0.35, head: 0.04, headTurn: 0.3, sR: -0.1, eR: 0.28, wR: 0.05, sL: 0.16, eL: 0.34, wL: 0.05,
    hR: -0.07, kR: 0.05, hL: 0.09, kL: 0.08, ftR: 0.15, ftL: 0.55, expr: 'neutral' }),
  // fighting guard: far (left) foot forward, near fist by the chin, lead fist out
  stance: P({ turn: 0.62, twist: -0.06, lean: 0.1, bend: 0.04, head: 0.12, headTurn: 0.55, lookX: 0.4,
    sR: 0.45, eR: 2.3, wR: 0.15, handR: 'fist', sL: 0.95, eL: 1.55, wL: 0.1, handL: 'fist',
    hL: 0.42, kL: 0.5, aL: -0.08, ftL: 0.9, hR: -0.4, kR: 0.42, aR: 0.25, ftR: 0.7, expr: 'determined' }),
  // run cycle (opts.phase); this is phase 0
  run: null,
  sprint: null,
  // rising jump: near knee driven up, arms thrown up
  jump: P({ air: 1, lift: 60, turn: 0.6, lean: 0.12, head: -0.15, headTurn: 0.55, sR: 2.5, eR: 0.5, handR: 'fist', sL: 2.2, eL: 0.6,
    hR: 1.0, kR: 1.5, aR: 0.5, hL: -0.2, kL: 0.6, aL: 0.9, ftR: 0.8, ftL: 0.8, zlR: -0.45, windY: 0.8, expr: 'determined' }),
  // mid-air, balanced, legs tucked
  air: P({ air: 1, lift: 80, turn: 0.55, lean: 0.15, headTurn: 0.55, sR: 1.2, eR: 0.9, handR: 'fist', sL: -0.7, eL: 0.8,
    hR: 0.7, kR: 1.4, aR: 0.4, hL: 0.15, kL: 1.1, aL: 0.6, ftR: 0.8, ftL: 0.8, expr: 'determined' }),
  // falling: tipped back, arms up, legs dangling
  fall: P({ air: 1, lift: 40, rot: -0.35, turn: 0.5, lean: -0.2, head: -0.25, headTurn: 0.5, lookY: 0.5,
    sR: 2.4, eR: 0.6, sL: 2.0, eL: 0.9, hR: 0.5, kR: 0.9, hL: 0.1, kL: 0.5, aR: 0.6, aL: 0.7, ftR: 0.7, ftL: 0.7, windY: -1.3, expr: 'shocked' }),
  // deep three-point landing: near knee down, far foot planted, near fist on the ground, far arm back
  land: P({ turn: 0.72, lean: 0.75, bend: 0.3, neck: -0.35, head: -0.5, headTurn: 0.6, lookY: -0.4,
    hL: 1.55, kL: 2.45, aL: -0.35, ftL: 0.9, hR: 0.9, kR: 2.45, aR: 0, ftR: 0.9,
    sR: 1.05, eR: 0.08, wR: -0.25, handR: 'fist', sL: -1.45, eL: 0.35, handL: 'open', zlR: -0.4, zlL: -0.62, windY: -0.4, expr: 'determined' }),
  // straight punch with the near fist
  punch: P({ turn: 0.72, twist: 0.12, lean: 0.18, bend: 0.05, head: 0.05, headTurn: 0.7, lookX: 0.5,
    sR: 1.85, eR: 0.05, handR: 'fist', sL: 0.35, eL: 2.4, handL: 'fist',
    hL: 0.62, kL: 0.62, aL: -0.15, ftL: 1, hR: -0.6, kR: 0.12, aR: 0.45, ftR: 0.8, windX: -0.6, expr: 'shout' }),
  // wind-up: chest twisted back, near fist cocked at the hip, lead hand aiming
  punchWind: P({ turn: 0.6, twist: -0.35, lean: 0.05, bend: -0.05, headTurn: 0.65, lookX: 0.5,
    sR: -0.6, eR: 2.0, handR: 'fist', sL: 1.35, eL: 0.35, handL: 'open',
    hL: 0.5, kL: 0.55, hR: -0.45, kR: 0.5, aR: 0.3, ftL: 0.9, ftR: 0.6, expr: 'determined' }),
  // high kick with the near leg
  kick: P({ turn: 0.8, lean: -0.35, bend: -0.1, head: 0.2, headTurn: 0.7, lookX: 0.4,
    hR: 1.85, kR: 0.1, aR: 0.6, ftR: 1, hL: -0.12, kL: 0.25, aL: -0.05, ftL: 0.9,
    sR: 0.6, eR: 1.6, handR: 'fist', sL: -0.9, eL: 0.6, handL: 'fist', zlR: 0.6, zlL: -0.6, expr: 'shout' }),
  // airborne flying kick: near leg driving forward, far leg tucked
  flyingKick: P({ air: 1, lift: 40, rot: 0.15, turn: 0.85, lean: -0.2, head: 0.15, headTurn: 0.7,
    hR: 1.45, kR: 0.05, aR: 0.5, ftR: 1, hL: 0.7, kL: 2.1, aL: 0.4, ftL: 1,
    sR: -0.9, eR: 0.8, handR: 'fist', sL: 0.9, eL: 1.6, handL: 'fist', zlR: 0.4, windX: -1.2, expr: 'shout' }),
  // forearms crossed in front of the face
  block: P({ turn: 0.55, lean: 0.2, bend: 0.1, head: 0.3, headTurn: 0.5, lookY: -0.4,
    sR: 1.25, eR: 2.05, wR: 0.1, handR: 'fist', sL: 1.35, eL: 2.15, handL: 'fist', zR: [1, 1.1, 1.1], zL: [-1, 1.05, 1.05],
    hL: 0.35, kL: 0.55, hR: -0.35, kR: 0.45, ftL: 0.8, ftR: 0.6, expr: 'determined' }),
  // lean far back out of the way
  dodge: P({ turn: 0.7, lean: -0.62, bend: -0.25, neck: -0.2, head: -0.2, headTurn: 0.6, lookX: 0.5,
    sR: 1.0, eR: 0.6, handR: 'open', sL: -0.4, eL: 0.8, handL: 'open',
    hR: 0.5, kR: 0.9, hL: -0.2, kL: 0.8, aL: 0.2, ftR: 0.9, ftL: 0.8, expr: 'shocked' }),
  // recoil from a hit: head snapped back, arms flung, a foot off the ground
  hit: P({ turn: 0.6, lean: -0.45, bend: -0.3, neck: -0.2, head: -0.45, headTurn: 0.55, lookY: -0.3,
    sR: 1.2, eR: 0.35, handR: 'open', sL: 0.7, eL: 0.6, handL: 'open',
    hR: 0.7, kR: 0.8, aR: 0.5, hL: -0.1, kL: 0.35, air: 0.4, lift: 20, windX: 0.6, expr: 'hurt' }),
  // blown back through the air
  knockdown: P({ air: 1, lift: 120, rot: -1.25, turn: 0.6, lean: -0.2, bend: -0.15, head: -0.3, headTurn: 0.4,
    sR: 2.0, eR: 0.4, handR: 'open', sL: 1.4, eL: 0.6, handL: 'open', hR: 1.4, kR: 0.7, hL: 1.0, kL: 1.1, aR: 0.4, aL: 0.5,
    ftR: 0.8, ftL: 0.8, windX: 1.2, expr: 'hurt' }),
  // lying on the back, head toward -x
  lying: P({ rot: -1.5, turn: 0.3, head: 0.25, headTurn: 0.3, lookY: -0.3,
    sR: 0.5, eR: 0.6, handR: 'open', sL: -0.25, eL: 0.5, handL: 'open', hR: 0.45, kR: 0.9, aR: -0.3, hL: 0.1, kL: 0.3,
    ftR: 0.6, ftL: 0.5, expr: 'hurt' }),
  // one knee down (near), far foot planted, forearm on the far knee
  kneel: P({ turn: 0.6, lean: 0.08, head: 0.15, headTurn: 0.5,
    hL: 1.52, kL: 1.6, aL: -0.08, ftL: 0.9, hR: 0.1, kR: 1.98, aR: 0, ftR: 0.9,
    sR: 0.45, eR: 0.7, handR: 'open', sL: 0.95, eL: 1.25, handL: 'fist', expr: 'neutral' }),
  // pushing up off the ground on one hand and one knee
  getUp: P({ turn: 0.65, lean: 0.65, bend: 0.15, neck: -0.3, head: -0.45, headTurn: 0.55, lookY: -0.3,
    hL: 1.4, kL: 2.2, aL: -0.3, ftL: 0.9, hR: 0.45, kR: 2.0, aR: 0, ftR: 0.9,
    sR: 0.7, eR: 0.05, wR: -0.6, handR: 'open', sL: 0.6, eL: 1.0, handL: 'fist', expr: 'determined' }),
  // low crouch, heels down, hands ready
  crouch: P({ turn: 0.6, lean: 0.55, bend: 0.2, neck: -0.25, head: -0.35, headTurn: 0.6,
    hR: 1.25, kR: 2.5, aR: -0.5, hL: 1.0, kL: 2.4, aL: -0.45, ftR: 0.8, ftL: 0.9,
    sR: 0.9, eR: 0.6, handR: 'open', sL: 1.2, eL: 0.7, handL: 'fist', expr: 'focused' }),
  // leaning forward yelling, fists clenched back
  shout: P({ turn: 0.5, lean: 0.25, bend: 0.12, neck: -0.1, head: -0.25, headTurn: 0.45,
    sR: -0.35, eR: 1.0, wR: 0.2, handR: 'fist', sL: -0.3, eL: 1.1, handL: 'fist',
    hR: -0.25, kR: 0.2, hL: 0.3, kL: 0.3, ftR: 0.5, ftL: 0.8, expr: 'shout' }),
  // arm out, pointing
  point: P({ turn: 0.55, lean: 0.05, headTurn: 0.6, sR: 1.62, eR: 0.04, handR: 'point', sL: 0.1, eL: 0.5, handL: 'fist',
    hR: -0.12, kR: 0.05, hL: 0.18, kL: 0.1, ftR: 0.4, ftL: 0.8, expr: 'determined' }),
  // facing +x, looking back over the near shoulder (back to back)
  lookBack: P({ turn: 0.75, twist: -0.12, lean: 0.05, head: 0.05, headTurn: -0.55, lookX: -0.8,
    sR: 0.3, eR: 1.3, handR: 'fist', sL: 0.5, eL: 1.5, handL: 'fist', hR: -0.15, kR: 0.15, hL: 0.25, kL: 0.2,
    ftR: 0.7, ftL: 0.9, expr: 'determined' }),
  // stumbling forward off balance: a catching step, arms flung
  stagger: P({ turn: 0.7, lean: 0.5, bend: 0.15, neck: -0.1, head: 0.1, headTurn: 0.6, lookY: 0.3,
    hL: 0.85, kL: 0.9, aL: -0.2, ftL: 0.9, hR: -0.55, kR: 0.5, aR: 0.6, ftR: 0.8,
    sR: 0.9, eR: 0.5, handR: 'open', sL: -0.6, eL: 0.7, handL: 'open', windX: 0.4, expr: 'hurt' }),
  // exhausted, barely standing: slumped, head hanging, arms dangling
  sway: P({ rot: 0.04, turn: 0.4, lean: 0.18, bend: 0.12, neck: 0.15, head: 0.25, headTurn: 0.3, lookY: 0.4,
    sR: 0.08, eR: 0.15, handR: 'open', sL: -0.05, eL: 0.2, handL: 'open', hR: -0.05, kR: 0.25, aR: 0.05, hL: 0.2, kL: 0.35,
    ftR: 0.2, ftL: 0.5, breathe: 2, expr: 'hurt' }),
  // spinning roundhouse: chest wound round, near leg whipping through at head height
  spinKick: P({ turn: 0.95, twist: -0.3, lean: -0.45, bend: -0.15, head: 0.2, headTurn: 0.75, lookX: 0.6,
    hR: 1.65, kR: 0.08, aR: 0.4, ftR: 1, hL: -0.2, kL: 0.35, aL: 0.25, ftL: 0.6,
    sR: -1.4, eR: 0.9, handR: 'fist', sL: 0.4, eL: 1.8, handL: 'fist', zlR: 0.6, windX: -0.8, expr: 'shout' }),
  // reaching out to catch someone's arm and hold them up
  catchArm: P({ turn: 0.6, lean: 0.3, bend: 0.1, head: 0.2, headTurn: 0.55, lookY: 0.4,
    sR: 1.2, eR: 0.15, wR: -0.1, handR: 'grip', sL: 0.6, eL: 1.2, handL: 'open',
    hL: 0.6, kL: 0.65, aL: -0.15, ftL: 0.9, hR: -0.4, kR: 0.3, aR: 0.3, ftR: 0.7, expr: 'smile' }),
  // lying face down, head toward +x, the near arm reaching forward
  faceDown: P({ rot: 1.52, turn: 0.75, neck: -0.45, head: -0.25, headTurn: 0.55, lookY: -0.3,
    sR: 2.85, eR: 0.15, wR: -0.2, handR: 'open', sL: 0.4, eL: 1.6, handL: 'open',
    hR: -0.08, kR: 0.25, aR: 0.9, hL: 0.12, kL: 0.5, aL: 0.8, ftR: 0.9, ftL: 0.9, expr: 'hurt' }),
};

// run cycles: per-leg keyframes [phase, hip, knee, ankle]; the other leg runs half a cycle later
const CYCLE_KEYS = {
  run: [[0, 0.55, 0.25, -0.1], [0.15, 0.1, 0.55, 0.1], [0.32, -0.5, 0.25, 0.7], [0.5, -0.35, 1.7, 0.6], [0.68, 0.35, 2.0, 0.3], [0.85, 0.8, 1.0, 0.0]],
  sprint: [[0, 0.65, 0.3, -0.1], [0.15, 0.12, 0.6, 0.1], [0.32, -0.65, 0.25, 0.8], [0.5, -0.45, 1.95, 0.7], [0.68, 0.55, 2.25, 0.3], [0.85, 1.1, 1.15, 0.0]],
};
const catmull = (a, b, c, d, u) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
function cycKeys(keys, ph) {
  const n = keys.length;
  ph = ((ph % 1) + 1) % 1;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (keys[j][0] <= ph) i = j;
  const k0 = keys[(i + n - 1) % n], k1 = keys[i], k2 = keys[(i + 1) % n], k3 = keys[(i + 2) % n];
  const t1 = i + 1 >= n ? 1 + k2[0] : k2[0];
  const u = (ph - k1[0]) / (t1 - k1[0]);
  return [1, 2, 3].map((c) => catmull(k0[c], k1[c], k2[c], k3[c], u));
}

/** A running pose at phase 0..1 (sprint = true: longer strides, deeper lean, harder arm pump). */
export function runPose(phase = 0, sprint = false) {
  const keys = sprint ? CYCLE_KEYS.sprint : CYCLE_KEYS.run;
  const R = cycKeys(keys, phase), L = cycKeys(keys, phase + 0.5);
  const c = Math.cos(TAU * phase), amp = sprint ? 1.2 : 0.9;
  const bob = Math.cos(TAU * phase * 2);
  return {
    turn: 0.85, lean: sprint ? 0.42 : 0.24, bend: 0.05, neck: -0.05, head: sprint ? -0.22 : -0.1, headTurn: 0.75, lookX: 0.4,
    hR: R[0], kR: R[1], aR: R[2], hL: L[0], kL: L[1], aL: L[2], ftR: 1, ftL: 1,
    sR: 0.15 - amp * c, eR: 1.55 + 0.25 * c, sL: 0.15 + amp * c, eL: 1.55 - 0.25 * c, wR: 0.1, wL: 0.1,
    handR: 'fist', handL: 'fist', zR: 1, zL: -1, zlR: -0.5, zlL: -0.6, twist: 0.05 * c,
    windX: sprint ? -1.5 : -0.9, windY: -0.15 + 0.05 * bob, expr: 'determined',
  };
}

const ANG = new Set(['rot', 'lean', 'bend', 'neck', 'head', 'sR', 'eR', 'wR', 'sL', 'eL', 'wL', 'hR', 'kR', 'aR', 'hL', 'kL', 'aL']);

/** Blend two poses: numbers linearly (joint angles the short way round), number arrays element-wise,
 *  everything else (hand shapes, expression) switches at u = 0.5. */
export function lerpPose(a, b, u) {
  const A = { ...BASE, ...a }, B = { ...BASE, ...b };
  const o = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[k], y = B[k];
    if (typeof x === 'number' && typeof y === 'number') o[k] = x + (ANG.has(k) ? wrapPi(y - x) : y - x) * u;
    else if (Array.isArray(x) || Array.isArray(y)) {
      const xa = Array.isArray(x) ? x : [x, x, x], ya = Array.isArray(y) ? y : [y, y, y];
      o[k] = xa.map((v, i) => (typeof v === 'number' && typeof ya[i] === 'number' ? v + (ya[i] - v) * u : (u < 0.5 ? v : ya[i])));
    } else o[k] = u < 0.5 ? (x ?? y) : (y ?? x);
  }
  return o;
}

// ============================================================================================ registry
/** The fighter designs by name (heroes.mjs registers deku and bakugo). */
export const DESIGNS = {};
/** Every named pose: the shared ones plus each design's specials (filled in by registerDesign). */
export const POSES = {};
for (const [k, v] of Object.entries(SHARED_POSES)) POSES[k] = v || Object.freeze(runPose(0, k === 'sprint'));
const PROPS = {};

export function registerDesign(D) {
  DESIGNS[D.name] = D;
  for (const [k, v] of Object.entries(D.poses || {})) POSES[k] = Object.freeze(typeof v === 'function' ? v() : { ...v });
  return D;
}
/** Register a prop function under a name (usable in opts.props). */
export function registerProp(name, fn) { PROPS[name] = fn; }

/** A full pose: a named pose (or a cycle at `phase`) plus overrides. */
export function namedPose(name, overrides = {}, phase = null) {
  const ph = phase ?? overrides.phase ?? 0;
  let p;
  if (name === 'run' || name === 'sprint') p = runPose(ph, name === 'sprint');
  else p = POSES[name];
  if (!p) throw new Error(`anime rig: unknown pose "${name}"`);
  return { ...BASE, ...p, ...overrides };
}

export function resolvePose(pose, D, phase = 0) {
  if (typeof pose === 'string') {
    const tw = D.poseTweaks?.[pose];
    const p = namedPose(pose, {}, phase);
    return tw ? { ...p, ...tw } : p;
  }
  return { ...BASE, ...(pose || {}) };
}

/**
 * Two-bone IK: a copy of `pose` with one limb re-aimed so that its end reaches `target` (rig units:
 * pelvis origin, +x = facing, y down, 1000 = the fighter's height). side: 'R' | 'L' | 'handR' | 'handL'
 * (the wrist reaches the target, or the palm when o.palm) or 'footR' | 'footL' (the ankle). o.bend ±1
 * flips the elbow / knee; o.handAngle (rad, like the bones) sets the wrist.
 */
export function reachPose(pose, side, target, D = {}, o = {}) {
  let p = { ...BASE, ...(pose || {}) };
  const leg = /^foot|^leg/.test(side);
  const sd = side.slice(-1) === 'L' ? 'L' : 'R';
  const bend = o.bend ?? 1;
  for (let it = 0; it < 4; it++) {
    const J = solve(p, D, 0);
    if (leg) {
      const L = J.leg[sd];
      const a = SK.TH * p['ts' + sd], b = SK.SN * p['ss' + sd];
      const dx = target[0] - L.H[0], dy = target[1] - L.H[1];
      const dist = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1e-3, a + b - 1e-3);
      const base = Math.atan2(-dx, dy);
      const A = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
      const At = base - bend * A;
      const K = add(L.H, dirA(At), a);
      const As = Math.atan2(-(target[0] - K[0]), target[1] - K[1]);
      p = { ...p, ['h' + sd]: wrapPi(p.rot - At), ['k' + sd]: wrapPi(As - At) };
    } else {
      const arm = J.arm[sd];
      const a = arm.UA * p['us' + sd], b = arm.FA * p['fs' + sd];
      let tg = target;
      if (o.palm) { const hd = dirA(arm.Ah); tg = [target[0] - hd[0] * 34, target[1] - hd[1] * 34]; }
      const dx = tg[0] - arm.S[0], dy = tg[1] - arm.S[1];
      const dist = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1e-3, a + b - 1e-3);
      const base = Math.atan2(-dx, dy);
      const A = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
      const Au = base + bend * A;
      const E = add(arm.S, dirA(Au), a);
      const Af = Math.atan2(-(tg[0] - E[0]), tg[1] - E[1]);
      p = { ...p, ['s' + sd]: wrapPi(J.M.lam1 - Au), ['e' + sd]: wrapPi(Au - Af) };
      if (o.handAngle != null) p['w' + sd] = wrapPi(Af - o.handAngle);
    }
  }
  return p;
}

// ============================================================================================ kit
function makeKit(R, J, p, D, opts, extra) {
  const K = {
    R, J, p, D, C: R.C, opts, M: J ? J.M : null, t: extra.t || 0, wind: extra.windF || [0, 0], fc: extra.fc || 1,
    s: extra.s || 1, dirt: clamp(extra.dirt || 0, 0, 1), seed: extra.seed ?? 7, anchors: {},
    group: (z, name) => group(R, z, name), part: (g, pts, o) => part(R, g, pts, o), frame, ink: R.ink, blob: R.blob,
    mix: mixHex, hash: hash01, hsgn, lerp, clamp, sstep, add, mid, dirA, nrmA, capsule, lockPoly,
    sheet: (o) => clothSheet(K, o),
  };
  if (K.M) {
    const M = K.M;
    K.surfRegion = (edgeA, edgeB, rel = 0) => {
      const pts = [];
      for (const [h, ph] of edgeA) pts.push(M.surf(h, ph, rel, true).p);
      for (let i = edgeB.length - 1; i >= 0; i--) pts.push(M.surf(edgeB[i][0], edgeB[i][1], rel, true).p);
      return pts;
    };
    K.surfLine = (hp, rel = 0) => {
      const runs = [];
      let cur = [];
      for (const [h, ph] of hp) { const q = M.surf(h, ph, rel); if (q.vis > 0.02) cur.push(q.p); else { if (cur.length > 1) runs.push(cur); cur = []; } }
      if (cur.length > 1) runs.push(cur);
      return runs;
    };
  }
  K.along = (hs, ph) => hs.map((h) => [h, ph]);
  K.mirror = (l) => l.map(([h, ph]) => [h, -ph]);
  return K;
}

/** Scuffs on a costume (dirt 0..1): smudges and a few scratch marks around point c (call inside a clip). */
export function scuffs(R, c, size, amount, seed, C = R.C) {
  if (!(amount > 0.02)) return;
  const ctx = R.ctx;
  const n = 1 + Math.floor(amount * 3);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const a = hash01(seed, i, 1) * TAU, rr = size * (0.25 + 0.6 * hash01(seed, i, 2));
    const q = [c[0] + Math.cos(a) * size * 0.6 * hash01(seed, i, 3), c[1] + Math.sin(a) * size * 0.6 * hash01(seed, i, 4)];
    const pts = [];
    for (let j = 0; j < 7; j++) { const b = j / 7 * TAU; const k = rr * (0.6 + 0.45 * hash01(seed, i * 9 + j, 5)); pts.push([q[0] + Math.cos(b) * k, q[1] + Math.sin(b) * k * 0.7]); }
    ctx.globalAlpha = 0.28 + 0.3 * amount;
    R.blob(pts, C.dirt);
  }
  ctx.globalAlpha = 0.65 * amount;
  for (let i = 0; i < 1 + Math.floor(amount * 3); i++) {
    const a = hash01(seed, i, 7) * Math.PI;
    const q = [c[0] + hsgn(seed, i, 8) * size * 0.5, c[1] + hsgn(seed, i, 9) * size * 0.5];
    const d = [Math.cos(a) * size * 0.35, Math.sin(a) * size * 0.35];
    R.ink([[q[0] - d[0], q[1] - d[1]], [q[0], q[1] + size * 0.03], [q[0] + d[0], q[1] + d[1]]], R.fw * 1.3, 0.3, 0.4, C.scuff);
  }
  R.flush();
  ctx.restore();
}

// ============================================================================================ torso, neck
function torsoOutline(M) {
  const rows = M.rows, right = [], left = [];
  for (const row of rows) { const h = row[0], e = M.ext(h); right.push(M.at(h, e.xr)); left.push(M.at(h, e.xl)); }
  const h0 = rows[0][0], h1 = rows[rows.length - 1][0];
  const e0 = M.ext(h0), eT = M.ext(h1);
  return [M.at(h0 - 10, (e0.xr + e0.xl) / 2), ...right, M.at(h1 + 6, (eT.xr + eT.xl) / 2), ...left.reverse()];
}

function buildTorso(K) {
  const { R, C, D } = K;
  const g = group(R, 0, 'torso');
  const o = D.torso ? D.torso(K) : {};
  part(R, g, torsoOutline(K.M), { fill: C.suit || C.skin, shade: C.suitShade || C.skinShade, sh: 34, rimW: 6, ...o });
}

function buildNeck(K) {
  const { R, C, J } = K;
  const g = group(R, -0.15, 'neck');
  const A = J.An, d = dirA(A + Math.PI), n = nrmA(A);
  const wB = 30 * (K.D.build?.neck ?? 1), wT = 25 * (K.D.build?.neck ?? 1);
  const F = (u, v) => [J.N0[0] + d[0] * u + n[0] * v, J.N0[1] + d[1] * u + n[1] * v];
  const top = SK.NECK_LEN + 40;
  const pts = [F(-26, -wB - 4), F(18, -wB), F(top * 0.6, -wT - 1), F(top, -wT), F(top + 8, 0), F(top, wT), F(top * 0.6, wT + 1), F(18, wB), F(-26, wB + 4), F(-34, 0)];
  part(R, g, pts, {
    fill: C.skin, shade: C.skinShade, sh: 12, rimW: 4,
    details: (R2) => { R2.blob([F(top + 6, -wT - 4), F(top + 6, wT + 4), F(top - 22, wT + 3), F(top - 34, 0), F(top - 22, -wT - 3)], C.skinShade); },
  });
}

// ============================================================================================ arms, hands
// upper arm (u from the shoulder joint; +v = the flexor side, the way the elbow folds) and forearm
const UA_PTS = [[-40, 0], [-31, 27], [-8, 40], [30, 38], [70, 33], [112, 29], [148, 25], [174, 22], [192, 12], [197, 0],
  [192, -12], [174, -23], [142, -27], [102, -32], [62, -35], [22, -38], [-10, -39], [-32, -26]];
const FA_PTS = [[-22, -13], [-15, 21], [8, 28], [48, 26], [92, 21], [128, 18], [150, 17], [161, 10], [164, 0],
  [161, -10], [150, -17], [124, -19], [84, -24], [40, -29], [6, -27], [-16, -22]];

// hands, in hand units (wrist at the origin, u along the hand, +v = the thumb side / back of the fist)
const PALM = [[-8, -20], [12, -24], [38, -25], [52, -20], [57, -8], [58, 4], [55, 15], [44, 22], [26, 25], [8, 24], [-8, 20]];
const FIST = [[-8, 19], [8, 23], [28, 25], [44, 25], [54, 21], [60, 12], [62, 0], [61, -11], [57, -19], [48, -24], [32, -25], [14, -23], [-8, -19]];
const FIST_THUMB = [[4, -8], [20, -5], [36, -5], [48, -8], [55, -13], [50, -19], [34, -19], [17, -16], [5, -14]];
const FIST_LINES = [[[47, 24], [55, 15], [59, 4]], [[59, 4], [50, 4]], [[44, 14], [56, 12]]];
const fingerSet = (spec) => spec.map(([u, v, a, l, w]) => capsule([u, v], a, l, w));
const HANDS = {
  fist: { polys: [FIST], thumb: FIST_THUMB, lines: FIST_LINES, grip: [32, 0], tip: [62, 0] },
  grip: { polys: [FIST], thumb: FIST_THUMB, lines: [[[42, 24], [52, 16], [56, 6]], [[56, -2], [44, -2]], [[30, 22], [36, 2]]], grip: [32, 0], tip: [60, 0] },
  open: { polys: [PALM, ...fingerSet([[50, -16, -0.1, 29, 9.6], [55, -6, -0.035, 37, 10.6], [57, 4, 0.02, 41, 11], [53, 14, 0.08, 37, 10.6], [20, 22, 0.55, 31, 12.5]])],
    fingers: true, grip: [30, 0], tip: [96, 2] },
  palm: { polys: [PALM, ...fingerSet([[50, -16, -0.5, 30, 9.6], [55, -6, -0.2, 38, 10.6], [57, 4, 0.06, 42, 11], [53, 14, 0.34, 38, 10.6], [22, 22, 1.05, 33, 12.5]])],
    fingers: true, palmLines: true, grip: [28, 0], tip: [96, 4] },
  claw: { polys: [PALM, ...fingerSet([[50, -16, -0.75, 24, 10], [55, -6, -0.35, 30, 11], [57, 4, 0.05, 33, 11.5], [53, 14, 0.45, 30, 11], [22, 22, 1.2, 28, 12.5]])],
    fingers: true, grip: [30, 0], tip: [84, 4] },
  point: { polys: [FIST, capsule([46, 17], 0.03, 46, 10.6)], thumb: FIST_THUMB, lines: [[[56, 12], [60, 2]], [[59, 2], [50, 3]]], fingers: true, grip: [32, 0], tip: [92, 18] },
  thumb: { polys: [FIST, capsule([22, 20], 1.45, 31, 12.5)], lines: [[[47, 24], [55, 15], [59, 4]], [[58, -6], [48, -6]], [[57, -15], [47, -15]]], fingers: true, grip: [32, 0], tip: [24, 52] },
  flick: { polys: [FIST, capsule([46, 16], 0.08, 42, 10.4), capsule([50, 6], -0.04, 45, 11)], thumb: FIST_THUMB, lines: [], fingers: true, grip: [32, 0], tip: [94, 6] },
};
export const HAND_KINDS = Object.keys(HANDS);

function buildHand(K, side, g, W, A, kind, hf) {
  const { R, C, D } = K;
  const H = HANDS[kind] || HANDS.fist;
  const hs = 0.94 * (D.build?.hand ?? 1);
  const F = frame(W, A, hs, hs * hf);
  const polys = H.polys.map((q) => q.map(([u, v]) => F(u, v)));
  const o = D.hand ? D.hand(K, side, kind, F) : {};
  const fill = o.fill || C.skin, shade = o.shade || C.skinShade;
  part(R, g, polys, {
    fill, shade, sh: 9, rimW: 3, rim: o.rim,
    details: (R2) => {
      if (H.fingers) {   // finger separations: each finger's sides (not its base, inside the palm)
        for (let i = 1; i < polys.length; i++) {
          const q = polys[i];
          R2.ink(q.slice(1, q.length - 1), R2.fw * 1.15, 0.5, 0.05, o.line);
        }
      }
      if (H.thumb) {
        const th = H.thumb.map(([u, v]) => F(u, v));
        const tp = R2.blob(th, fill);
        if (tp) { R2.ctx.strokeStyle = o.line || C.ink; R2.ctx.lineWidth = R2.iw * 0.85; R2.ctx.stroke(tp); }
      }
      for (const ln of H.lines || []) R2.ink(ln.map(([u, v]) => F(u, v)), R2.iw * 0.75, 0.3, 0.3, o.line);
      if (H.palmLines) {
        R2.ink([F(14, 15), F(26, 6), F(33, -10)], R2.fw, 0.35, 0.35, o.line);
        R2.ink([F(36, 17), F(45, 8), F(50, -4)], R2.fw * 0.9, 0.35, 0.35, o.line);
      }
      if (o.details) o.details(R2, F, kind);
    },
  });
  const gp = F(H.grip[0], H.grip[1]);
  const GF = frame(gp, A, hs, hs * hf);
  return { F, GF, grip: gp, tip: F(H.tip[0], H.tip[1]), dir: dirA(A), hs };
}

function callProp(K, spec, side, F) {
  if (!spec) return;
  if (typeof spec === 'function') { spec(K, side, F, {}); return; }
  const name = typeof spec === 'string' ? spec : spec.kind;
  const fn = PROPS[name];
  if (fn) fn(K, side, F, typeof spec === 'object' ? spec : {});
}

function buildArm(K, side) {
  const { R, C, J, p, D } = K;
  const a = J.arm[side];
  const zs = p['z' + side];
  const [zu, zf, zh] = Array.isArray(zs) ? zs : [zs, zs, zs];
  const gU = group(R, zu, 'arm' + side);
  const gF = zf === zu ? gU : group(R, zf, 'fore' + side);
  const gH = zh === zf ? gF : zh === zu ? gU : group(R, zh, 'hand' + side);
  const e = p['e' + side];
  const f = e >= 0 ? 1 : -1;
  const us = p['us' + side], fs = p['fs' + side];
  const gw = D.build?.arm ?? 1;
  const kU = a.UA / SK.UA, kF = a.FA / SK.FA;
  const FU = frame(a.S, a.Au, us * kU, f * gw);
  const FF = frame(a.E, a.Af, fs * kF, f * gw);
  const upper = UA_PTS.map(([u, v]) => FU(u < 0 ? u / (us * kU) : u, v));
  const fore = FA_PTS.map(([u, v]) => FF(u, v));
  const A = { side, gU, gF, gH, FU, FF, upper, fore, f, e, z: [zu, zf, zh], len: SK.FA, arm: a };
  const o = D.arm ? D.arm(K, side, A) : {};
  const up = o.upper || { fill: C.skin, shade: C.skinShade }, fo = o.fore || up;
  if (gU === gF && up.fill === fo.fill) {
    part(R, gU, [upper, fore], { sh: 15, rimW: 4.5, ...up, details: (R2, Pt) => { o.details?.(R2, A, Pt); } });
  } else {
    part(R, gU, upper, { sh: 15, rimW: 4.5, ...up, details: (R2, Pt) => { (o.detailsU || o.details)?.(R2, A, Pt); } });
    part(R, gF, fore, { sh: 13, rimW: 4.5, ...fo, details: (R2, Pt) => { if (o.detailsU) o.details?.(R2, A, Pt); } });
  }
  // the forearm prop frame (gauntlets, blade boxes on the arm, sleeves)
  const PF = frame(a.E, a.Af, fs * kF, f);
  PF.z = zf; PF.len = SK.FA;
  if (D.props?.forearm) D.props.forearm(K, side, A, PF);
  callProp(K, K.opts.props?.['forearm' + side], side, PF);
  const hd = buildHand(K, side, gH, a.W, a.Ah, p['hand' + side], p['hf' + side] || 1);
  const HF = hd.GF; HF.z = zh;
  const Hd = { ...hd, side, z: zh, kind: p['hand' + side] };
  if (D.props?.hand) D.props.hand(K, side, Hd, HF);
  callProp(K, K.opts.props?.['hand' + side], side, HF);
  return { hand: hd, elbow: a.E, wrist: a.W, shoulder: a.S };
}

// ============================================================================================ legs, boots
const TH_SIDE_F = [[0, 54], [40, 60], [100, 56], [160, 47], [210, 38], [250, 31]];
const TH_SIDE_B = [[0, 62], [40, 58], [100, 50], [160, 42], [210, 35], [250, 31]];
const TH_FRONT_O = [[0, 60], [40, 63], [100, 55], [160, 45], [210, 36], [250, 31]];
const TH_FRONT_I = [[0, 44], [40, 50], [100, 45], [160, 38], [210, 32], [250, 29]];
const SN_SIDE_F = [[0, 30], [40, 30], [90, 28], [140, 25], [190, 22], [232, 20]];
const SN_SIDE_B = [[0, 32], [40, 44], [90, 41], [140, 31], [190, 24], [232, 20]];
const SN_FRONT_O = [[0, 31], [40, 37], [90, 34], [140, 28], [190, 23], [232, 20]];
const SN_FRONT_I = [[0, 30], [40, 35], [90, 33], [140, 27], [190, 22], [232, 19]];
const blendP = (A, B, u, g = 1) => A.map((q, i) => [q[0], lerp(q[1], B[i][1], u) * g]);

function buildLeg(K, side) {
  const { R, C, J, p, D } = K;
  const L = J.leg[side];
  const g = group(R, p['zl' + side], 'leg' + side);
  const lv = clamp(p['lv' + side] ?? Math.abs(p.turn) * 1.15, 0, 1);
  const inner = side === 'R';
  const gw = D.build?.leg ?? 1;
  const tA = blendP(inner ? TH_FRONT_I : TH_FRONT_O, TH_SIDE_F, lv, gw), tB = blendP(inner ? TH_FRONT_O : TH_FRONT_I, TH_SIDE_B, lv, gw);
  const sA = blendP(inner ? SN_FRONT_I : SN_FRONT_O, SN_SIDE_F, lv, gw), sB = blendP(inner ? SN_FRONT_O : SN_FRONT_I, SN_SIDE_B, lv, gw);
  const FT = frame(L.H, L.At, p['ts' + side]);
  const FS = frame(L.K, L.As, p['ss' + side]);
  const thigh = [FT(-36, 0), ...tA.map(([u, v]) => FT(u, v)), FT(262, 3 * lv), ...tB.slice().reverse().map(([u, v]) => FT(u, -v))];
  const shin = [FS(-16, 0), ...sA.map(([u, v]) => FS(u, v)), FS(244, 0), ...sB.slice().reverse().map(([u, v]) => FS(u, -v))];
  const fp = footPts(J, p, side);
  const LL = { side, g, FT, FS, FF: fp.FF, sv: fp.sv, lv, sA, sB, tA, tB, kb: p['k' + side] };
  const o = D.leg ? D.leg(K, side, LL) : {};
  part(R, g, [thigh, shin], {
    fill: o.fill || C.skin, shade: o.shade || C.skinShade, sh: 20, rimW: 5, rim: o.rim,
    details: (R2, Pt) => {
      const iw = R2.iw;
      if (LL.kb > 0.5) R2.ink([FT(204, -30), FT(226, -22), FS(16, -26)], iw * 0.8, 0.3, 0.3);
      if (lv < 0.55) R2.ink([FS(6, -12), FS(14, 0), FS(6, 12)], iw * 0.6, 0.3, 0.3);
      o.details?.(R2, LL, Pt);
    },
  });
  // the boot: shaft + foot in one silhouette, with its own edge line over the leg
  const bo = o.boot || {};
  const top = bo.top ?? 150;
  const bA = sA.filter(([u]) => u > top), bB = sB.filter(([u]) => u > top);
  const wA = lerp(sA[2][1], sA[3][1], clamp((top - 90) / 50, 0, 1)) + 6, wB = lerp(sB[2][1], sB[3][1], clamp((top - 90) / 50, 0, 1)) + 6;
  const shaft = [FS(top, 0), FS(top, wA), ...bA.map(([u, v]) => FS(u, v + 5)), FS(246, 0), ...bB.slice().reverse().map(([u, v]) => FS(u, -v - 5)), FS(top, -wB)];
  const foot = fp.pts;
  let bootPath = null;
  const bp = part(R, g, [shaft, foot], {
    fill: bo.fill || '#333333', shade: bo.shade || '#1E1E1E', sh: 13, rimW: 4, rim: bo.rim, edge: R.ow * 0.55,
    details: (R2) => {
      const sv = fp.sv, FF = fp.FF;
      if (bo.sole) {
        const sole = [FF(lerp(30, 28, sv), lerp(-36, -40, sv)), FF(30, lerp(0, 10, sv)), FF(lerp(30, 28, sv), lerp(36, 104, sv)),
          FF(48, lerp(36, 110, sv)), FF(48, lerp(-36, -44, sv))];
        R2.ctx.save(); R2.ctx.clip(bootPath); R2.blob(sole, bo.sole, 0.6); R2.ctx.restore();
        R2.ink([FF(lerp(30, 28, sv), lerp(-34, -38, sv)), FF(30, lerp(0, 20, sv)), FF(lerp(30, 27, sv), lerp(34, 100, sv))], R2.iw * 0.75, 0.1, 0.2);
      }
      bo.details?.(R2, LL, FF, sv);
    },
  });
  bootPath = bp ? bp.path : null;
  return { foot: fp.FF(36, lerp(0, 30, fp.sv)), knee: L.K, ankle: L.A };
}

// ============================================================================================ head
/** Head loft (head units, r = 1, skull centre at the origin, y down): rows of y, half width, front and back depth. */
export const HEAD_ROWS = [
  [-1.05, 0.10, 0.10, 0.10], [-0.99, 0.42, 0.40, 0.46], [-0.89, 0.64, 0.60, 0.70], [-0.71, 0.84, 0.78, 0.90],
  [-0.46, 0.95, 0.88, 0.98], [-0.18, 0.98, 0.92, 1.00], [0.04, 0.97, 0.92, 0.96], [0.18, 0.95, 0.875, 0.90],
  [0.36, 0.905, 0.925, 0.76], [0.5, 0.84, 0.9, 0.62], [0.62, 0.76, 0.87, 0.48], [0.76, 0.62, 0.84, 0.32],
  [0.89, 0.44, 0.80, 0.18], [1.01, 0.24, 0.76, 0.10], [1.10, 0.08, 0.72, 0.04],
];
// the profile's centre-line relief in front of the loft (nose, lips, chin)
const profileRel = (y) => 0.13 * sstep(0.28, 0.54, y) * (1 - sstep(0.55, 0.63, y)) + 0.028 * Math.exp(-(((y - 0.77) / 0.05) ** 2)) + 0.02 * Math.exp(-(((y - 1.0) / 0.06) ** 2));
const FACE_Y = [-1.05, -0.97, -0.86, -0.7, -0.46, -0.2, 0.04, 0.18, 0.3, 0.38, 0.46, 0.52, 0.57, 0.62, 0.69, 0.77, 0.86, 0.95, 1.03, 1.08];

function headKit(K, H) {
  const { R, D } = K;
  const r = H.r, ca = Math.cos(H.ang), sa = Math.sin(H.ang);
  const T = (x, y, sharp) => { const p = [H.cx + (x * ca - y * sa) * r, H.cy + (x * sa + y * ca) * r]; if (sharp) p.push(1); return p; };
  const psi = H.yaw, cp = Math.cos(psi), sp = Math.sin(psi);
  const rows = D.headRows || HEAD_ROWS;
  const sec = (y) => rowsAt(rows, y);
  const fs = psi >= 0 ? 1 : -1, ns = -fs;
  const ext = (y) => {
    const q = sec(y), w = q[1], df = q[2], db = q[3];
    let xr = Math.hypot(w * cp, (sp >= 0 ? df : db) * sp), xl = -Math.hypot(w * cp, (sp >= 0 ? db : df) * sp);
    const bump = (df + profileRel(y)) * sp;
    if (sp > 0) xr = Math.max(xr, bump); else if (sp < 0) xl = Math.min(xl, bump);
    return { xr, xl };
  };
  const bounds = (q) => {
    const w = q[1], df = q[2], db = q[3], asp = Math.abs(sp);
    if (sp >= 0) return [Math.atan2(w * cp, db * asp) - Math.PI, Math.atan2(w * cp, df * asp)];
    return [-Math.atan2(w * cp, df * asp), Math.PI - Math.atan2(w * cp, db * asp)];
  };
  // a surface point: alpha degrees around the head (0 = the middle of the face, +90 = his left side),
  // y down, rel = height above the surface; head-local [x, y, depth]
  const P3l = (aDeg, y, rel = 0, cl = true) => {
    const q = sec(y);
    let a = aDeg * D2R;
    if (cl) { const [lo, hi] = bounds(q); a = clamp(a, lo + 0.04, hi - 0.04); }
    const c = Math.cos(a), s = Math.sin(a);
    const d = c >= 0 ? q[2] : q[3];
    const X = (q[1] + rel) * s, Z = (d + rel) * c;
    return [X * cp + Z * sp, y, -X * sp + Z * cp];
  };
  const P3 = (aDeg, y, rel = 0, cl = true, sharp = false) => { const q = P3l(aDeg, y, rel, cl); return T(q[0], q[1], sharp); };
  const alphaOf = (X, Y) => Math.asin(clamp(X / sec(Y)[1], -1, 1)) / D2R;
  // flat-face ("decal") coordinates: X across the front of the face, Y down; features are drawn there
  const S = (X, Y, rel = 0, sharp = false) => P3(alphaOf(X, Y), Y, rel, true, sharp);
  const Sl = (X, Y, rel = 0) => P3l(alphaOf(X, Y), Y, rel, true);
  const depthAt = (aDeg, y) => P3l(aDeg, y, 0, false)[2];
  const rc = r * (R.px || 1);
  const lineScale = clamp(rc / 60, 0.5, 1);
  return {
    K, R, D, C: R.C, H, r, T, psi, cp, sp, fs, ns, sec, ext, P3, P3l, S, Sl, alphaOf, depthAt, z: H.z, rc,
    hiw: clamp(0.03 * r, R.iw * 0.6, R.ow * 0.62), hfw: clamp(0.016 * r, R.fw * 0.6, R.ow * 0.38), lineScale,
    hide: {}, lx: R.light[0] < 0 ? -1 : 1, seed: H.seed ?? 3, opts: H.opts || {}, wind: H.wind || [0, 0], t: H.t || 0,
    group: (z, name) => group(R, z, name), part: (g, pts, o) => part(R, g, pts, o),
  };
}

function faceOutline(KH) {
  const { T, ext, sec, sp } = KH;
  const right = [], left = [];
  for (const y of FACE_Y) { const e = ext(y); right.push(T(e.xr, y)); left.push(T(e.xl, y)); }
  const qb = sec(1.1);
  const chin = T((qb[2] + profileRel(1.1)) * sp, 1.13);
  const e0 = ext(-1.05);
  return [T((e0.xr + e0.xl) / 2, -1.08), ...right, chin, ...left.reverse()];
}

function earPts(KH, sd) {
  const { P3l, T } = KH;
  const A = [[84, 0.06], [95, -0.03], [106, 0.03], [111, 0.19], [107, 0.37], [97, 0.5], [88, 0.47], [85, 0.3]];
  return A.map(([a, y]) => { const q = P3l(sd * a, y, 0.03 + 0.1 * sstep(84, 110, a), false); return T(q[0], q[1]); });
}

// ---- expressions: resolve a design expression into eye / brow / mouth parameters
const EXPR_DEFAULT = { open: 1, slant: 0, low: 0.05, iris: 1, pupil: 1, shine: 1, brow: {}, mouth: { type: 'line', w: 0.12, curve: 0 } };
function resolveExpr(D, name) {
  const E = D.expressions?.[name] || D.expressions?.[D.defaults?.expression] || {};
  return { ...EXPR_DEFAULT, ...E, brow: { ...EXPR_DEFAULT.brow, ...(E.brow || {}) }, mouth: { ...EXPR_DEFAULT.mouth, ...(E.mouth || {}) }, name };
}

// ---- eyes
function drawEyes(KH, E, out) {
  const { R, C, D, S, r, rc, lx } = KH;
  const es = D.eye;
  const glow = clamp(KH.opts.glow || 0, 0, 1);
  const look = KH.opts.look || [0, 0];
  const small = rc < 34, tiny = rc < 15;
  out.eyeC = {};
  for (const sd of [-1, 1]) {
    const open = Array.isArray(E.open) ? E.open[sd < 0 ? 0 : 1] : E.open;
    const slant = E.slant || 0, low = E.low || 0;
    const Lp = (x, y) => [sd * (es.x + x * es.w / 2), es.y + y * es.h / 2];
    const ymid = 0.2;
    const upL = es.up.map(([x, y]) => [x, ymid + (y - ymid) * open + slant * 0.5 * Math.pow(clamp((1 - x) / 2, 0, 1), 1.5) - (E.lift ? E.lift * 0.2 : 0)]);
    const loL = es.lo.map(([x, y]) => [x, y - low * 0.55 * Math.sqrt(Math.max(0, 1 - x * x)) * (1 - 0.3 * x)]);
    // keep the lids apart unless closed
    for (let i = 1; i < loL.length - 1; i++) {
      const x = loL[i][0];
      let yu = upL[0][1];
      for (let j = 1; j < upL.length; j++) if (upL[j][0] >= x) { const a = upL[j - 1], b = upL[j]; yu = lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); break; }
      if (open > 0.15 && loL[i][1] < yu + 0.25) loL[i][1] = yu + 0.25;
    }
    const map = (L) => L.map(([x, y]) => { const q = Lp(x, y); return S(q[0], q[1], 0.015); });
    const cen = S(...Lp(0, 0.15), 0.015);
    out.eyeC[sd] = cen;
    const lashW = clamp(0.058 * r * (es.lash ?? 1), R.iw * 1.1, R.ow * 2.4);
    if (open <= 0.15) {   // closed: a curved lid line (happy ^ or pained >)
      const happy = E.closed === 'happy';
      const pts = happy ? map([[-1, 0.35], [-0.5, -0.05], [0, -0.2], [0.5, -0.05], [1, 0.3]]) : map(es.up.map(([x, y]) => [x, 0.35 + (y - 0.2) * 0.25]));
      R.ink(pts, lashW * 0.8, 0.3, 0.3);
      continue;
    }
    const upper = map(upL), lower = map(loL);
    if (tiny) {
      R.ink(upper, lashW * 1.15, 0.25, 0.25);
      const ic = S(...Lp(look[0] * 0.3 * sd, 0.25 + (look[1] || 0) * 0.2), 0.02);
      R.flush();
      R.ctx.fillStyle = C.ink;
      R.ctx.beginPath(); R.ctx.ellipse(ic[0], ic[1], 0.07 * r, 0.1 * r, 0, 0, TAU); R.ctx.fill();
      continue;
    }
    const scl = [...upper, ...lower.slice(1, -1).reverse()];
    upper[0].push(1); upper[upper.length - 1].push(1);
    const sclPath = R.blob(scl, C.white, 0.9);
    R.ctx.save();
    R.ctx.clip(sclPath);
    // the lid's shadow on the white
    R.blob([...upper, ...upL.slice().reverse().map(([x, y]) => S(...Lp(x, y + 0.3 + 0.1 * open), 0.015))], C.scleraShade);
    // iris
    const ir = es.iris, isc = E.iris ?? 1;
    const ix = sd * look[0] * 0.3 + (es.irisX || 0), iy = ir.cy + (look[1] || 0) * 0.2;
    const rx = ir.rx * isc, ry = ir.ry * isc;
    const ell = (cx, cy, ax, ay, n = 18) => { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push(S(...Lp(cx + Math.cos(a) * ax, cy + Math.sin(a) * ay), 0.015)); } return pts; };
    const irisCol = glow > 0 ? mixHex(C.eye, C.eyeGlow, glow) : C.eye;
    R.blob(ell(ix, iy, rx, ry), irisCol);
    if (!small) {
      const top = [];
      for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; top.push(S(...Lp(ix + Math.cos(a) * rx, iy + Math.sin(a) * ry), 0.015)); }
      for (let i = 12; i >= 0; i--) { const a = Math.PI + (i / 12) * Math.PI; top.push(S(...Lp(ix + Math.cos(a) * rx * 0.96, iy - ry * 0.1 + Math.sin(a) * ry * 0.35), 0.015)); }
      R.blob(top, glow > 0 ? mixHex(C.eyeDark, C.eyeGlow, glow * 0.6) : C.eyeDark);
      const lpts = [];
      for (let i = 0; i <= 10; i++) { const a = 0.15 * Math.PI + (i / 10) * 0.7 * Math.PI; lpts.push(S(...Lp(ix + Math.cos(a) * rx * 0.86, iy + Math.sin(a) * ry * 0.86), 0.015)); }
      for (let i = 10; i >= 0; i--) { const a = 0.15 * Math.PI + (i / 10) * 0.7 * Math.PI; lpts.push(S(...Lp(ix + Math.cos(a) * rx * 0.6, iy + ry * 0.12 + Math.sin(a) * ry * 0.5), 0.015)); }
      R.blob(lpts, glow > 0 ? mixHex(C.eyeLight, C.glowCore, glow * 0.5) : C.eyeLight);
    }
    const pu = E.pupil ?? 1;
    R.blob(ell(ix, iy - ry * 0.05, rx * 0.42 * pu, ry * 0.5 * pu, 12), glow > 0.5 ? mixHex(C.pupil, C.eyeGlow, (glow - 0.5) * 1.6) : C.pupil);
    if (!small) {
      const ip = new Path2D();
      crClosed(ip, ell(ix, iy, rx, ry));
      R.flush();
      R.ctx.strokeStyle = C.eyeLine; R.ctx.lineWidth = KH.hfw * 0.9; R.ctx.stroke(ip);
    }
    // highlights: a big one toward the light, a small one opposite
    if ((E.shine ?? 1) > 0) {
      const hx = ix + lx * sd * rx * 0.36, hy = iy - ry * 0.4;
      R.blob(ell(hx, hy, rx * 0.3, ry * 0.24, 10), C.white);
      if (!small) R.blob(ell(ix - lx * sd * rx * 0.34, iy + ry * 0.42, rx * 0.13, ry * 0.1, 8), C.white);
    }
    R.flush();
    R.ctx.restore();
    // lash line, outer flick, lower lid, crease
    const ul = upper.map((q) => [q[0], q[1]]);
    R.ink(ul, lashW, 0.5, 0.1);
    if (!small) {
      const fl = es.flick || [[0.9, -0.2], [1.25, -0.4]];
      R.ink([S(...Lp(fl[0][0], ymid + (fl[0][1] - ymid) * open), 0.015), S(...Lp(fl[1][0], ymid + (fl[1][1] - ymid) * open), 0.015)], lashW * 0.75, 0.05, 0.6);
      const lo = lower.slice(Math.floor(lower.length * 0.35));
      R.ink(lo.map((q) => [q[0], q[1]]), KH.hiw * 0.8 * (es.lowW ?? 1), 0.4, 0.3);
      if (es.crease !== false && open > 0.5) R.ink(upL.slice(2, -1).map(([x, y]) => S(...Lp(x * 0.95, ymid + (y - ymid) * 1.12 - 0.22), 0.015)), KH.hfw, 0.4, 0.4);
    } else {
      R.ink([lower[Math.floor(lower.length / 2)], lower[lower.length - 1]].map((q) => [q[0], q[1]]), KH.hfw, 0.3, 0.3);
    }
  }
}

function drawBrows(KH, E) {
  const { R, C, D, S, r } = KH;
  const b = E.brow || {};
  const bs = D.browShape || { x0: 0.17, x1: 0.7, y: -0.05, arch: 0.06, w: 1 };
  for (const sd of [-1, 1]) {
    const lift = Array.isArray(b.lift) ? b.lift[sd < 0 ? 0 : 1] : (b.lift || 0);
    const tilt = b.tilt || 0, y0 = bs.y + (b.y || 0) - lift;
    const arch = (b.arch ?? 0) + bs.arch;
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const u = i / 4;
      const X = lerp(bs.x0, bs.x1, u);
      const Y = y0 + tilt * 0.13 * (1 - u) - tilt * 0.03 * u - arch * Math.sin(u * Math.PI) - (bs.rise || 0) * u;
      pts.push(S(sd * X, Y, 0.03));
    }
    R.ink(pts, 0.075 * r * (bs.w ?? 1) * (b.w ?? 1), 0.12, 0.55, C.brow);
  }
}

function drawNose(KH) {
  const { R, C, S, sp, fs, r, rc } = KH;
  const rel = (y) => profileRel(y);
  if (rc < 14) return;
  const sh = -KH.lx;   // the shadow side of the nose
  R.blob([S(0.0, 0.36, rel(0.36)), S(sh * 0.06, 0.52, rel(0.52) * 0.7), S(sh * 0.02, 0.585, rel(0.58) * 0.8), S(-sh * 0.03, 0.57, rel(0.57))], C.skinShade);
  if (Math.abs(sp) > 0.25) R.ink([S(fs * 0.015, 0.3, rel(0.3)), S(fs * 0.035, 0.45, rel(0.45)), S(fs * 0.03, 0.555, rel(0.555))], KH.hfw * 1.2, 0.5, 0.2);
  R.ink([S(-0.04, 0.585, rel(0.585) * 0.6), S(0.01, 0.6, rel(0.6) * 0.7), S(0.05, 0.585, rel(0.585) * 0.6)], KH.hiw * 0.75, 0.35, 0.35);
}

// ---- mouths, in decal coordinates around (0, y)
function drawMouth(KH, E, out) {
  const { R, C, D, S, r, rc } = KH;
  const m = E.mouth || {};
  const my = (D.mouthY ?? 0.8) + (m.y || 0);
  const rel = (X) => 0.04 * Math.max(0, 1 - (X / 0.5) ** 2);
  const M = (X, Y, sharp) => S(X, Y, rel(X), sharp);
  const w = m.w ?? 0.12, type = m.type || 'line';
  out.mouth = M(0, my + (m.h || 0) * 0.4);
  const lw = KH.hiw * 1.05;
  if (rc < 16 || type === 'line' || type === 'smile' || type === 'frown') {
    const cv = (m.curve ?? 0) * 0.06, sk = m.skew || 0;
    const pts = [];
    const cy = (u) => my - cv * 0.5 + cv * (1 - ((2 * u - 1) ** 2));   // + curve = a smile (corners up)
    for (let i = 0; i <= 6; i++) { const u = i / 6, X = lerp(-w, w, u); pts.push(M(X, cy(u) + sk * X * 0.3)); }
    if (type === 'smile' && (m.open || 0) > 0 && rc >= 16) {
      const lo = [];
      for (let i = 0; i <= 6; i++) { const u = i / 6, X = lerp(w * 0.85, -w * 0.85, u); lo.push(M(X, cy(1 - (0.075 + 0.85 * u) ) + m.open * 0.1 * Math.sin(u * Math.PI))); }
      R.blob([...pts.map((q, i) => (i === 0 || i === 6 ? [...q, 1] : q)), ...lo], C.mouth, 0.9);
      R.blob([M(-w * 0.45, my + cv * 0.4 + m.open * 0.07), M(0, my + cv * 0.4 + m.open * 0.035), M(w * 0.45, my + cv * 0.4 + m.open * 0.07), M(0, my + cv * 0.4 + m.open * 0.09)], C.tongue);
    }
    R.ink(pts, lw, 0.25, 0.25);
    if (rc >= 30) R.ink([M(-w * 0.35, my + 0.07), M(0, my + 0.08), M(w * 0.35, my + 0.07)], KH.hfw, 0.4, 0.4);
    return;
  }
  if (type === 'o') {
    const h = m.h ?? 0.08, pts = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; pts.push(M(Math.cos(a) * w, my + h * 0.5 + Math.sin(a) * h * 0.5)); }
    const p = R.blob(pts, C.mouth);
    R.stroke(p, lw * 0.9);
    return;
  }
  if (type === 'open') {
    const h = m.h ?? 0.22;
    const top = [M(-w, my, true), M(-w * 0.5, my - 0.03), M(0, my - 0.035), M(w * 0.5, my - 0.03), M(w, my, true)];
    const bot = [M(w * 0.75, my + h * 0.6), M(w * 0.3, my + h * 0.97), M(-w * 0.3, my + h * 0.97), M(-w * 0.75, my + h * 0.6)];
    const mp = R.blob([...top, ...bot], C.mouth, 0.9);
    R.ctx.save(); R.ctx.clip(mp);
    R.blob([M(-w * 0.7, my + h * 0.8), M(0, my + h * 0.55), M(w * 0.7, my + h * 0.8), M(w * 0.3, my + h * 1.1), M(-w * 0.3, my + h * 1.1)], C.tongue);
    if (m.teeth !== false) {
      const tb = [M(-w, my - 0.04, true), M(w, my - 0.04, true), M(w, my + 0.05), M(w * 0.45, my + 0.055), M(0, my + 0.05), M(-w * 0.45, my + 0.055), M(-w, my + 0.05)];
      R.blob(tb, C.teeth, 0.6);
      if (m.fangs) for (const sd of [-1, 1]) R.poly([M(sd * w * 0.55, my + 0.03), M(sd * w * 0.38, my + 0.03), M(sd * w * 0.47, my + 0.11)], C.teeth);
      if (m.lowerTeeth) R.blob([M(-w * 0.6, my + h + 0.02), M(w * 0.6, my + h + 0.02), M(w * 0.5, my + h * 0.82), M(-w * 0.5, my + h * 0.82)], C.teethShade);
    }
    R.flush(); R.ctx.restore();
    R.stroke(mp, lw);
    return;
  }
  if (type === 'grin') {   // a wide toothy grin with sharp canines
    const h = m.h ?? 0.18, up = m.up ?? 0.07;
    const top = [M(-w, my - up, true), M(-w * 0.62, my - 0.012), M(-w * 0.25, my + 0.005), M(0, my + 0.008), M(w * 0.25, my + 0.005), M(w * 0.62, my - 0.012), M(w, my - up, true)];
    const bot = [M(w * 0.78, my + h * 0.45), M(w * 0.42, my + h * 0.86), M(0, my + h), M(-w * 0.42, my + h * 0.86), M(-w * 0.78, my + h * 0.45)];
    const mp = R.blob([...top, ...bot], C.mouthDeep, 0.85);
    R.ctx.save(); R.ctx.clip(mp);
    const ty = (X) => { const u = Math.abs(X) / w; return my + 0.008 - up * u * u; };
    const uT = [], lT = [];
    const nT = 9;
    for (let i = 0; i <= nT; i++) {
      const X = lerp(-w, w, i / nT), cn = Math.abs(Math.abs(X) - w * 0.52) < w * 0.09;
      uT.push(M(X, ty(X) - 0.02, true));
      if (i < nT) { const Xm = lerp(-w, w, (i + 0.5) / nT); uT.push(M(Xm, ty(Xm) + (cn || Math.abs(Math.abs(Xm) - w * 0.52) < w * 0.09 ? 0.1 : 0.055), true)); }
    }
    R.poly([...uT, M(w, my - up - 0.05), M(-w, my - up - 0.05)], C.teeth);
    const by = (X) => { const u = X / w; return my + h * (1 - u * u * 0.6) + 0.01; };
    for (let i = 0; i <= nT - 1; i++) {
      const X = lerp(-w * 0.85, w * 0.85, i / (nT - 1));
      lT.push(M(X, by(X) + 0.01, true));
      if (i < nT - 1) { const Xm = lerp(-w * 0.85, w * 0.85, (i + 0.5) / (nT - 1)); lT.push(M(Xm, by(Xm) - (Math.abs(Math.abs(Xm) - w * 0.45) < w * 0.1 ? 0.09 : 0.045), true)); }
    }
    R.poly([...lT, M(w * 0.85, my + h + 0.08), M(-w * 0.85, my + h + 0.08)], C.teethShade);
    R.flush(); R.ctx.restore();
    R.stroke(mp, lw);
    for (const sd of [-1, 1]) R.ink([M(sd * w * 1.0, my - up - 0.03), M(sd * w * 1.12, my - up + 0.01), M(sd * w * 1.08, my - up + 0.07)], KH.hfw * 1.2, 0.3, 0.4);
    return;
  }
  if (type === 'smirk') {
    const sd = m.side ?? 1;
    const pts = [M(-sd * w, my + 0.01), M(-sd * w * 0.3, my + 0.012), M(sd * w * 0.35, my - 0.01), M(sd * w * 0.8, my - 0.045), M(sd * w * 1.02, my - 0.085)];
    if (rc >= 24) R.poly([M(sd * w * 0.52, my - 0.022), M(sd * w * 0.76, my - 0.04), M(sd * w * 0.62, my + 0.03)], C.teeth);
    R.ink(pts, lw, 0.3, 0.2);
    R.ink([M(sd * w * 1.0, my - 0.11), M(sd * w * 1.08, my - 0.07), M(sd * w * 1.05, my - 0.03)], KH.hfw, 0.3, 0.4);
    if (rc >= 30) R.ink([M(-w * 0.3, my + 0.075), M(0, my + 0.085), M(w * 0.3, my + 0.07)], KH.hfw, 0.4, 0.4);
    return;
  }
  if (type === 'grit') {   // clenched teeth
    const h = m.h ?? 0.08, sn = m.snarl || 0;
    const top = [M(-w, my + 0.01, true), M(-w * 0.5, my - 0.012 - sn * 0.02), M(0, my - 0.02 - sn * 0.03), M(w * 0.5, my - 0.012 - sn * 0.02), M(w, my + 0.01, true)];
    const bot = [M(w * 0.8, my + h), M(0, my + h * 1.12), M(-w * 0.8, my + h)];
    const mp = R.blob([...top, ...bot], C.teeth, 0.85);
    R.ctx.save(); R.ctx.clip(mp);
    R.blob([M(-w, my + h * 0.5), M(w, my + h * 0.5), M(w, my + h * 1.3), M(-w, my + h * 1.3)], C.teethShade);
    R.ink([M(-w, my + h * 0.5), M(0, my + h * 0.48), M(w, my + h * 0.5)], KH.hfw * 1.2, 0.1, 0.1);
    for (const X of [-0.6, -0.2, 0.2, 0.6]) R.ink([M(X * w, my - 0.01), M(X * w * 1.02, my + h * 1.05)], KH.hfw * 0.9, 0.2, 0.2);
    R.flush(); R.ctx.restore();
    R.stroke(mp, lw);
  }
}

// ---- hair: a cap over the skull plus clumps (2D, around the skull's silhouette), bangs and side locks
// (on the face surface). Spec: { vol, hairline: [[alpha, y]...] (from his right temple to his left),
//   bangs: [{x, y, len, w, dx, bend, hook, lift}], clumps: [{th (deg, 0 = up, + = toward his left / +x),
//   len, w, tilt, bend, hook, droop, rr, back}], side: [{a, y, len, w, da, bend, hook}], nape: 0..1 }
function buildHairGeom(KH, spec) {
  const { T, ext, P3l, S, Sl, sp, cp, fs, ns, psi } = KH;
  const vol = spec.vol ?? 0.1;
  const wind = KH.wind, t = KH.t;
  const front = [], back = [], strands = [], hl = [];
  // --- the cap: the hairline across the forehead, then the skull's silhouette grown by vol
  if (!KH.hide.cap) {
    const pts = [];
    const line = fs > 0 ? spec.hairline : spec.hairline.slice().reverse();
    const backness = sstep(0.05, 0.55, Math.abs(sp));
    // near side: down the back of the head to the nape, behind and over the ear, the sideburn, the temple
    const nap = spec.napeY ?? 0.66;
    const nearPath = [[178, lerp(0.02, nap, backness)], [146, lerp(0.02, nap - 0.06, backness)], [120, lerp(0.02, 0.36, backness)], [104, 0.02], [93, 0.0], [89, spec.sideburn ?? 0.3], [84, spec.sideburn ?? 0.3]];
    for (const [a, y] of nearPath) { const q = P3l(ns * a, y, 0.03); pts.push([q[0], q[1]]); }
    for (const [a, y] of line) { const q = P3l(a, y, 0.03); pts.push([q[0], q[1]]); }
    const fsb = lerp(spec.sideburn ?? 0.3, 0.0, sstep(0.1, 0.5, Math.abs(sp)));
    for (const [a, y] of [[84, fsb], [89, fsb], [93, 0.0]]) { const q = P3l(fs * a, y, 0.03); pts.push([q[0], q[1]]); }
    for (const y of [-0.1, -0.34, -0.58, -0.8, -0.95]) { const e = ext(y); pts.push([(fs > 0 ? e.xr : e.xl) + fs * vol, y - vol * 0.35]); }
    const e0 = ext(-1.05);
    pts.push([(e0.xr + e0.xl) / 2, -1.05 - vol]);
    for (const y of [-0.95, -0.8, -0.58, -0.34, -0.1, 0.16, 0.4]) {
      if (y > 0.05 && backness < 0.3) continue;
      const e = ext(y); pts.push([(ns > 0 ? e.xr : e.xl) + ns * vol * (y > 0 ? 0.6 : 1), y - vol * 0.35]);
    }
    front.push(pts.map(([x, y]) => T(x, y)));
  }
  // --- clumps around the silhouette (head-local 2D, then T)
  const e3 = ext(-0.3);
  const cxm = (e3.xr + e3.xl) / 2, hw = (e3.xr - e3.xl) / 2, cy0 = -0.12, hh = 0.98;
  if (!KH.hide.clumps) {
    spec.clumps.forEach((c, i) => {
      const th = (c.th + (c.yawK ?? 0) * psi / D2R) * D2R;
      const rr = (c.rr ?? 0.9) + vol * 0.5;
      const root = [cxm + Math.sin(th) * hw * rr, cy0 - Math.cos(th) * hh * rr];
      let dir = norm([Math.sin(th + (c.tilt || 0)) * hw, -Math.cos(th + (c.tilt || 0)) * hh]);
      dir = norm([dir[0], dir[1] + (c.droop || 0)]);
      const len = c.len;
      const sway = 0.03 * Math.sin(t * 2.1 + i * 1.7) + 0.02 * Math.sin(t * 3.7 + i);
      const tip = [root[0] + dir[0] * len + (wind[0] * 0.22 + sway) * len, root[1] + dir[1] * len + wind[1] * 0.22 * len];
      const pr = [-dir[1], dir[0]], bend = c.bend || 0, hook = c.hook || 0;
      const P1 = [root[0] + dir[0] * len * 0.38 + pr[0] * bend * len * 0.3, root[1] + dir[1] * len * 0.38 + pr[1] * bend * len * 0.3];
      const ch = Math.cos(hook), sh = Math.sin(hook);
      const td = [dir[0] * ch - dir[1] * sh, dir[0] * sh + dir[1] * ch];
      const P2 = [tip[0] - td[0] * len * 0.46 + pr[0] * bend * len * 0.18, tip[1] - td[1] * len * 0.46 + pr[1] * bend * len * 0.18];
      const poly = lockPoly(root, P1, P2, tip, c.w, 7, c.pow ?? 0.8).map(([x, y, s]) => T(x, y, s));
      const lowSide = root[1] > -0.05 && Math.sign(root[0] - cxm) === fs && Math.abs(sp) > 0.15;
      (c.back || lowSide ? back : front).push(poly);
      if (!c.back) strands.push([T(...bz(root, P1, P2, tip, 0.42)), T(...bz(root, P1, P2, tip, 0.62)), T(...bz(root, P1, P2, tip, 0.8))]);
    });
  }
  // --- bangs on the forehead (decal space: X across, Y down, then onto the face surface)
  const bangPolys = [];
  for (const [i, b] of (spec.bangs || []).entries()) {
    const sway = 0.02 * Math.sin(t * 2.3 + i * 1.3);
    const P0 = [b.x, b.y], P3 = [b.x + (b.dx || 0) + wind[0] * 0.08 + sway, b.y + b.len + wind[1] * 0.05];
    const bend = b.bend || 0, hook = b.hook || 0;
    const P1 = [b.x + bend * 0.12, b.y + b.len * 0.38];
    const P2 = [P3[0] - Math.sin(hook) * b.len * 0.3 + bend * 0.06, P3[1] - Math.cos(hook) * b.len * 0.3];
    const loc = lockPoly(P0, P1, P2, P3, b.w, 7, b.pow ?? 0.75);
    const lift = b.lift ?? 0.12;
    const poly = loc.map(([X, Y, s], j) => S(X, Y, 0.02 + lift * clamp(1 - (Y - b.y) / (b.len * 1.1), 0, 1), !!s));
    front.push(poly);
    bangPolys.push(poly);
    strands.push([0.2, 0.45, 0.68].map((u) => { const q = bz(P0, P1, P2, P3, u); return S(q[0] + (b.sx || 0.02), q[1], 0.06); }));
    hl.push([0.12, 0.26].map((u) => { const q = bz(P0, P1, P2, P3, u); return S(q[0] - 0.05 * KH.lx, q[1], 0.08); }));
  }
  // --- side locks (around the ears), on the head surface (alpha, y)
  if (!KH.hide.side) {
    for (const sd of [-1, 1]) {
      for (const [i, b] of (spec.side || []).entries()) {
        const a0 = sd * b.a;
        const dep = KH.depthAt(a0, b.y);
        if (dep < -0.15) continue;
        const P0 = [b.a, b.y], P3 = [b.a + (b.da || 0), b.y + b.len];
        const P1 = [b.a + (b.bend || 0) * 10, b.y + b.len * 0.4], P2 = [P3[0] - Math.sin(b.hook || 0) * 12, P3[1] - b.len * 0.3];
        const loc = lockPoly(P0, P1, P2, P3, b.w, 6, 0.8);
        const poly = loc.map(([a, y, s]) => { const q = P3l(sd * a, y, 0.06, false); return T(q[0] + wind[0] * 0.05 * (y - b.y), q[1], s); });
        (dep < 0.05 ? back : front).push(poly);
        void i;
      }
    }
  }
  // --- nape / back mass (behind the head)
  if (!KH.hide.back) {
    const pts = [];
    for (const y of [-0.5, -0.2, 0.15, 0.45]) { const e = ext(y); pts.push([e.xr + vol * 0.8, y]); }
    const ny = 0.55 + (spec.nape ?? 0.3);
    pts.push([lerp(ext(0.45).xr, ext(0.45).xl, 0.3) + wind[0] * 0.1, ny], [lerp(ext(0.45).xr, ext(0.45).xl, 0.7) + wind[0] * 0.1, ny]);
    for (const y of [0.45, 0.15, -0.2, -0.5]) { const e = ext(y); pts.push([e.xl - vol * 0.8, y]); }
    pts.push([cxm, -1.0]);
    back.push(pts.map(([x, y]) => T(x, y)));
  }
  return { front, back, strands, hl, bangPolys };
}

function buildHead(K, H) {
  const { R, D } = K;
  const C = R.C;
  const KH = headKit(K, H);
  const E = resolveExpr(D, H.expr);
  KH.E = E;
  const z = H.z;
  const out = { center: [H.cx, H.cy] };
  const es0 = D.eye || { x: 0.4, y: 0.25, h: 0.4 };
  out.eyeC = { [-1]: KH.S(-es0.x, es0.y + es0.h * 0.075, 0.015), 1: KH.S(es0.x, es0.y + es0.h * 0.075, 0.015) };
  if (D.headwear) D.headwear(KH, 'pre');
  const hair = D.hair ? buildHairGeom(KH, D.hair) : { front: [], back: [], strands: [], hl: [], bangPolys: [] };
  KH.hair = hair;
  const hairO = { fill: C.hair, shade: C.hairShade, sh: 0.11 * H.r, rimW: 0.035 * H.r, rim: C.hairRim || C.hairHi };
  if (hair.back.length) part(R, group(R, z - 0.7, 'hairBack'), hair.back, { ...hairO, sh: 0.16 * H.r });
  // ears: in front of the face when that side turns toward us, else behind it (or hidden)
  const earO = { fill: C.skin, shade: C.skinShade, sh: 0.06 * H.r, rimW: 0.02 * H.r };
  for (const sd of [-1, 1]) {
    const dep = KH.depthAt(sd * 97, 0.22);
    if (dep < -0.3 || KH.hide.ears) continue;
    const pts = earPts(KH, sd);
    part(R, group(R, dep > 0.1 ? z + 0.01 : z - 0.05, 'ear'), pts, {
      ...earO,
      details: (R2) => {
        const { P3l, T } = KH;
        const q = (a, y) => { const p = P3l(sd * a, y, 0.08, false); return T(p[0], p[1]); };
        R2.ink([q(98, 0.06), q(106, 0.14), q(104, 0.32), q(96, 0.42)], KH.hiw * 0.8, 0.3, 0.3);
        R2.ink([q(94, 0.16), q(99, 0.24), q(95, 0.3)], KH.hfw, 0.3, 0.3);
      },
    });
  }
  // the face
  const facePts = faceOutline(KH);
  const gFace = group(R, z, 'face');
  part(R, gFace, facePts, {
    fill: C.skin, shade: C.skinShade, sh: 0.13 * H.r, rimW: 0.035 * H.r, rim: C.skinRim,
    details: (R2, Pt) => {
      const ctx = R2.ctx;
      ctx.save();
      ctx.clip(Pt.path);
      // the bangs' cast shadow on the forehead, the jaw's form shadow
      if (hair.bangPolys.length && !R2.flat) {
        const off = [0.05 * H.r * -KH.lx, 0.09 * H.r];
        for (const bp of hair.bangPolys) R2.blob(bp.map(([x, y]) => [x + off[0], y + off[1]]), C.skinShade);
      }
      if (D.faceUnder) D.faceUnder(KH, E, out);
      drawEyes(KH, E, out);
      if (!D.browsOverHair) drawBrows(KH, E);
      drawNose(KH);
      if (!KH.mouthHidden) drawMouth(KH, E, out);
      if (KH.hood && !R2.flat) {
        R2.flush();
        ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha *= 0.62;
        R2.blob(KH.hood.shadow, C.hoodShadow || C.skinShade);
        R2.flush(); ctx.restore();
      }
      if (D.faceOver) D.faceOver(KH, E, out);
      R2.flush();
      ctx.restore();
    },
  });
  // the front hair (cap, upper clumps, bangs, side locks) in one silhouette
  if (hair.front.length) {
    part(R, group(R, z + 0.02, 'hair'), hair.front, {
      ...hairO,
      details: (R2) => {
        for (const s of hair.strands) R2.ink(s, KH.hfw * 1.1, 0.3, 0.5, C.hairLine || C.ink);
        if (!R2.flat) for (const s of hair.hl) R2.ink(s, KH.hiw * 1.2, 0.4, 0.4, C.hairHi);
        if (D.hairDetails) D.hairDetails(KH, R2);
        if (D.browsOverHair) drawBrows(KH, E);
      },
    });
  }
  if (D.headwear) D.headwear(KH, 'post');
  if (D.headExtras) D.headExtras(KH, out);
  // anchors (in the frame the head was built in)
  const cR = out.eyeC?.[-1] || KH.S(-0.4, 0.25), cL = out.eyeC?.[1] || KH.S(0.4, 0.25);
  out.eyeR = cR; out.eyeL = cL; out.eyes = mid(cR, cL);
  out.mouth = out.mouth || KH.S(0, 0.82);
  out.chin = KH.T(KH.sec(1.1)[2] * KH.sp, 1.13);
  out.top = KH.T(0, -1.05 - (D.hair?.vol ?? 0.1) - (D.hairTop ?? 0.3));
  return out;
}

// ============================================================================================ cloth
/**
 * A hanging, wind-driven sheet (cape, cloak, haori sleeve; a scarf is a sheet with two roots).
 * o: { roots: [[x, y], ...] across the top edge (figure coords), len, segs = 7, wind = K.wind (figure
 *      coords; ~1 = a strong wind), t = K.t, seed = 1, ragged = 0.25 (hem tear depth), flutter = 1,
 *      spread = 0.25 (widening toward the hem), stiff = 0.5, lens (per-root length factors), startA
 *      (start angle of each strand, rad like the bones: 0 = down) }
 * Returns { outline, strands, hem, folds } in figure coordinates; add it with K.part and paint the
 * folds in its details. A pure function of its inputs.
 */
export function clothSheet(K, o) {
  const roots = o.roots, n = roots.length, m = o.segs ?? 7;
  const W = o.wind ?? K.wind, t = o.t ?? K.t, seed = o.seed ?? 1;
  const ws = Math.min(Math.hypot(W[0], W[1]), 2.5);
  const At = Math.atan2(-(W[0] * 0.95), 1 + W[1] * 0.95);
  const ragged = o.ragged ?? 0.25, fl = o.flutter ?? 1, spread = o.spread ?? 0.25, stiff = o.stiff ?? 0.5;
  const strands = [];
  for (let i = 0; i < n; i++) {
    const s = n > 1 ? i / (n - 1) : 0.5;
    const L = o.len * (o.lens ? o.lens[i] : 1);
    const seg = L / m;
    const A0 = o.startA == null ? 0 : (Array.isArray(o.startA) ? o.startA[i] : o.startA);
    const pts = [roots[i]];
    let q = roots[i], gdir = 0;
    const ground = o.ground ?? K.ground ?? Infinity;
    for (let j = 1; j <= m; j++) {
      const u = j / m;
      let A = lerp(A0, At, sstep(0, 0.5 + 0.5 * stiff, u)) + (0.5 - s) * spread * u;
      const amp = fl * (0.05 + 0.3 * Math.min(ws, 2)) * Math.pow(u, 1.15);
      A += amp * Math.sin(t * (2.6 + 1.7 * ws) - 2.4 * u + s * 2.3 + seed * 1.7) + amp * 0.4 * Math.sin(t * (4.9 + ws) - 4.1 * u + s * 4.3 + seed * 0.7);
      const d = dirA(A);
      const sl = j === m ? seg * (1 - ragged * 0.9 * hash01(seed, i, 11)) : seg;
      if (gdir) q = [q[0] + gdir * sl, ground];
      else {
        q = [q[0] + d[0] * sl, q[1] + d[1] * sl];
        if (q[1] > ground) { gdir = d[0] < -0.05 ? -1 : d[0] > 0.05 ? 1 : (W[0] < 0 ? -1 : 1); q = [q[0] + gdir * (q[1] - ground) * 0.6, ground]; }
      }
      pts.push(q);
    }
    strands.push(pts);
  }
  const hem = [];
  for (let i = 0; i < n; i++) {
    const a = strands[i][m];
    hem.push([a[0], a[1], 1]);
    if (i < n - 1) {
      const b = strands[i + 1][m], pa = strands[i][m - 1], pb = strands[i + 1][m - 1];
      const teeth = 1 + (ragged > 0.3 ? 1 : 0);
      for (let k2 = 1; k2 <= teeth; k2++) {
        const u = k2 / (teeth + 1);
        const tipM = mid(a, b, u), up = mid(pa, pb, u);
        const dpt = ragged * (0.35 + 0.65 * hash01(seed, i * 7 + k2, 13));
        const notch = mid(tipM, up, dpt);
        hem.push([notch[0], notch[1], 1]);
        if (k2 < teeth) { const tp = mid(tipM, up, 0.1 * hash01(seed, i, k2 + 20)); hem.push([tp[0], tp[1], 1]); }
      }
    }
  }
  const outline = [...strands[0].slice(0, m), ...hem, ...strands[n - 1].slice(0, m).reverse(), ...roots.slice(1, n - 1).reverse()];
  const folds = [];
  for (let i = 0; i < n - 1; i++) {
    const f = Math.sin(seed * 3.1 + i * 2.2 + t * (1.3 + 0.8 * ws));
    if (f < -0.15) folds.push([...strands[i].slice(1), ...strands[i + 1].slice(1).reverse()]);
  }
  return { outline, strands, hem, folds };
}

// ============================================================================================ figure
const LIGHT = norm([-0.92, -0.39]);   // screen direction toward the key light (the low sun, screen-left)

/**
 * Draw a full fighter. See fighters.mjs for the public documentation of opts and the returned anchors.
 */
export function drawFigure(ctx, D, pose, opts = {}) {
  const { x = 0, y = 0, scale = 1, facing = 1, anchor = 'feet', t = 0, boil = 0, wind = [0, 0], alpha = 1,
    silhouette = null, flat = false, colors = null, lineW = null, dirt = 0, phase = 0 } = opts;
  if (!(alpha > 0) || !(scale > 0)) return null;
  const p = resolvePose(pose, D, phase);
  const fc = facing < 0 ? -1 : 1;
  const k = (D.height || 170) / 180;
  const s = scale * k;
  const C = makePalette(D, colors);
  const ow = (lineW != null ? lineW : 6 * scale * (flat ? 1.7 : 1)) / s;
  const Ls = opts.light ? norm(opts.light) : LIGHT;
  const R = makeR(ctx, { C, sil: silhouette, flat, ow, boil, amp: 0.13 * ow * (opts.boilAmp ?? 1), light: [fc * Ls[0], Ls[1]], t, px: s });
  const J = solve(p, D, t);
  const windF = [fc * (wind[0] || 0) + (p.windX || 0), (wind[1] || 0) + (p.windY || 0)];
  const K = makeKit(R, J, p, D, opts, { windF, fc, s, t, dirt, seed: D.seed ?? 7 });
  const gr = groundOf(J, p);
  K.ground = anchor !== 'pelvis' && clamp(p.air, 0, 1) < 0.5 ? gr.low - 3 : Infinity;
  if (D.cloth) D.cloth(K);
  const legL = buildLeg(K, 'L'), legR = buildLeg(K, 'R');
  buildTorso(K);
  buildNeck(K);
  const expr = opts.expression || p.expr || D.defaults?.expression;
  const hd = buildHead(K, {
    cx: J.HC[0], cy: J.HC[1], r: J.headR, ang: J.Ahd, yaw: J.psi, z: 0.5, expr, t, wind: [windF[0] * 0.6, windF[1] * 0.6],
    opts: { glow: opts.glowEyes || 0, look: [p.lookX || 0, p.lookY || 0], hood: opts.hood, mask: opts.mask, dirt, sweat: opts.sweat || 0 },
  });
  const armR = buildArm(K, 'R'), armL = buildArm(K, 'L');
  if (D.extras) D.extras(K);
  let px, py;
  if (anchor === 'pelvis') { px = x; py = y; } else {
    const air = clamp(p.air, 0, 1);
    px = x - fc * s * lerp(gr.midX, 0, air);
    py = y - s * (lerp(gr.low, SK.STAND, air) + (p.lift || 0));
  }
  render(ctx, R, px, py, fc * s, s, alpha, ow * 2 + 40);
  const Cv = (q) => [px + fc * s * q[0], py + s * q[1]];
  const b = R.bb;
  const bx0 = px + fc * s * (fc > 0 ? b[0] - ow : b[2] + ow), bx1 = px + fc * s * (fc > 0 ? b[2] + ow : b[0] - ow);
  const aim = (d) => [fc * d[0], d[1]];
  const out = {
    head: Cv(J.HC), headR: J.headR * s, eyes: Cv(hd.eyes), eyeR: Cv(hd.eyeR), eyeL: Cv(hd.eyeL), mouth: Cv(hd.mouth),
    chest: Cv(J.M.surf(205, 0).p), pelvis: [px, py], neck: Cv(J.N0),
    handR: Cv(armR.hand.grip), handL: Cv(armL.hand.grip), tipR: Cv(armR.hand.tip), tipL: Cv(armL.hand.tip),
    aimR: aim(armR.hand.dir), aimL: aim(armL.hand.dir),
    forearmR: [Cv(armR.elbow), Cv(armR.wrist)], forearmL: [Cv(armL.elbow), Cv(armL.wrist)],
    shoulderR: Cv(armR.shoulder), shoulderL: Cv(armL.shoulder),
    footR: Cv(legR.foot), footL: Cv(legL.foot), kneeR: Cv(legR.knee), kneeL: Cv(legL.knee),
    top: py + s * (b[1] - ow), bottom: py + s * (b[3] + ow), bbox: [bx0, py + s * (b[1] - ow), bx1, py + s * (b[3] + ow)],
    scale: s, facing: fc,
  };
  // design anchors (K.anchors: a point or a list of points in figure coordinates) never shadow the built-ins
  for (const [k2, v] of Object.entries(K.anchors)) if (!(k2 in out) && v) out[k2] = Array.isArray(v[0]) ? v.map(Cv) : Cv(v);
  return out;
}

/** The canvas placement of a pose (no drawing): pelvis position and a mapping from rig units to canvas. */
export function placeFigure(D, pose, opts = {}) {
  const { x = 0, y = 0, scale = 1, facing = 1, anchor = 'feet', phase = 0, t = 0 } = opts;
  const p = resolvePose(pose, D, phase);
  const fc = facing < 0 ? -1 : 1, s = scale * (D.height || 170) / 180;
  const J = solve(p, D, t);
  let px = x, py = y;
  if (anchor !== 'pelvis') {
    const gr = groundOf(J, p), air = clamp(p.air, 0, 1);
    px = x - fc * s * lerp(gr.midX, 0, air);
    py = y - s * (lerp(gr.low, SK.STAND, air) + (p.lift || 0));
  }
  const toCanvas = (q) => [px + fc * s * q[0], py + s * q[1]];
  const toRig = (c) => [(c[0] - px) / (fc * s), (c[1] - py) / s];
  return { p, J, px, py, s, fc, toCanvas, toRig };
}

/**
 * A close-up head (holds up at r = 300+). r = skull radius in px (chin ~1.13 r below the centre, hair
 * above). See fighters.mjs drawFace for the options.
 */
export function drawHeadCU(ctx, D, x, y, r, opts = {}) {
  const { expression, look = [0, 0], turn = 0, tilt = 0, t = 0, boil = 0, glowEyes = 0, hood, mask, dirt = 0, sweat = 0,
    alpha = 1, colors = null, silhouette = null, flat = false, facing = 1, lineW = null, bust = true, wind = [0, 0] } = opts;
  if (!(alpha > 0) || !(r > 0)) return null;
  const fc = facing < 0 ? -1 : 1;
  const C = makePalette(D, colors);
  const ow = (lineW ?? (2.6 + 0.016 * r)) * (flat ? 1.6 : 1);
  const Ls = opts.light ? norm(opts.light) : LIGHT;
  const R = makeR(ctx, { C, sil: silhouette, flat, ow, boil, amp: 0.0032 * r, light: [fc * Ls[0], Ls[1]], t, px: 1 });
  const windF = [fc * (wind[0] || 0), wind[1] || 0];
  const K = makeKit(R, null, BASE, D, opts, { windF, fc, s: 1, t, dirt, seed: D.seed ?? 7 });
  const H = { cx: 0, cy: 0, r, ang: tilt, yaw: clamp(turn, -1, 1) * 1.2, z: 0.5, expr: expression || D.defaults?.expression, t, wind: [windF[0] * 0.6, windF[1] * 0.6],
    opts: { glow: glowEyes, look, hood, mask, dirt, sweat, closeUp: true } };
  if (bust) buildBust(K, H, bust);
  const hd = buildHead(K, H);
  render(ctx, R, x, y, fc, 1, alpha, ow * 2 + r * 0.8);
  const Cv = (q) => [x + fc * q[0], y + q[1]];
  return { eyeL: Cv(hd.eyeL), eyeR: Cv(hd.eyeR), eyes: Cv(hd.eyes), mouth: Cv(hd.mouth), top: y + Math.min(hd.top[1], R.bb[1]) - ow, chin: Cv(hd.chin), center: [x, y], r };
}

// the neck and shoulders under a close-up head (body turned half as far as the head)
function buildBust(K, H, mode) {
  const { R, C, D } = K;
  const r = H.r, yaw = H.yaw * 0.5, sy = Math.sin(yaw), cy = Math.cos(yaw);
  const B = (x, y) => [H.cx + (x * cy - 0.12 * Math.sin(H.yaw)) * r, H.cy + y * r];
  const nk = group(R, -0.15, 'neck');
  const ox = 0.16 * Math.sin(H.yaw);
  const N = (x, y) => [H.cx + (x + ox) * r, H.cy + y * r];
  part(R, nk, [N(-0.42, 0.4), N(-0.44, 1.2), N(-0.5, 1.85), N(0, 1.95), N(0.5, 1.85), N(0.44, 1.2), N(0.42, 0.4)], {
    fill: C.skin, shade: C.skinShade, sh: 0.12 * r, rimW: 0.03 * r,
    details: (R2) => {
      R2.blob([N(-0.44, 0.5), N(0.44, 0.5), N(0.42, 1.0), N(0, 1.22), N(-0.42, 1.0)], C.skinShade);
      R2.ink([N(-0.18, 1.25), N(-0.1, 1.6), N(-0.02, 1.85)], KH_line(r, R2), 0.4, 0.4);
    },
  });
  const KB = { B, r, yaw, sy, cy, z: 0 };
  if (D.bust) D.bust(K, KB, mode);
  else {
    part(R, group(R, 0, 'bust'), [B(-0.5, 1.7), B(-1.9, 2.0), B(-2.9, 2.5), B(-3.4, 3.4), B(-3.5, 6.5), B(3.5, 6.5), B(3.4, 3.4), B(2.9, 2.5), B(1.9, 2.0), B(0.5, 1.7)],
      { fill: C.suit || '#555555', shade: C.suitShade || '#333333', sh: 0.25 * r, rimW: 0.04 * r });
  }
}
const KH_line = (r, R) => clamp(0.03 * r, R.iw * 0.6, R.ow * 0.62);
