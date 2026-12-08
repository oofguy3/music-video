// Osama bin Laden as a goofy, harmless caricature for the "All Might vs" short: our own original
// cartoon design, drawn entirely in code (no photos or existing art traced or copied). A very tall,
// very thin, nervous coward: a long narrow face, a big hooked cartoon nose, heavy-lidded eyes, thick
// brows, a long scraggly beard to mid-chest (black with grey-white streaks), a white wrapped turban
// with a loose tail, an olive-and-khaki camo field jacket over a long off-white robe, and sandals.
// The joke is that he is outclassed: he sweats, flinches, hides badly and gets punted into orbit.
// No weapons, no symbols, no script, no injuries: the worst he gets is dizzy or squashed for a frame.
//
// Comic style shared with lib/allmight.mjs: bold ink outlines (~8 px at scale 1), flat cel colours
// with one hard shadow tone, a thin rim light, thinner inner ink lines.
//
//   import { drawBinLaden, drawBinLadenHead, drawBinLadenBust, POSES, lerpPose, OBL, duotone } from './lib/binladen.mjs';
//   const a = drawBinLaden(ctx, 'run', { x: 540, y: 1150, scale: 0.55, runPhase: (t * 2.6) % 1, sweat: 1, t });
//   drawBinLaden(ctx, lerpPose('stand', 'shock', u), { x, y, scale, expression: 'scared', t });
//   drawBinLadenHead(ctx, 540, 700, 360, { expression: 'scared', turn: 0.15, colors: duotone('#1A2233', '#C9D3E6', '#5B6B85') });
//
// Conventions: scale 1 is about 1000 px from sole to turban top standing; facing 1 looks right.
// anchor 'feet' puts (x, y) on the ground under the pelvis (airborne poses rise by their lift);
// anchor 'pelvis' puts the pelvis at (x, y) (use it for 'launched' and 'float', with spin).
// Limbs: R is the near arm/leg (drawn in front), L the far one. Every draw returns anchors in canvas
// coordinates. Pure: same arguments, same pixels (t, runPhase and boil animate; nothing is stored).

import { rock as kitRock, sweatDrop, cartoonStar, withAlpha } from './amkit.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const fract = (x) => x - Math.floor(x);
const smooth = (x) => { const c = clamp(x); return c * c * (3 - 2 * c); };
function hU(a, b, c) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const hS = (a, b, c) => hU(a, b, c) * 2 - 1;

// ------------------------------------------------------------------------------------- palette

/** The palette (muted: khaki, olive, off-white against All Might's saturated primaries). */
export const OBL = {
  ink: '#0B0B12',
  skin: '#D69C74', skinShade: '#AE714D', skinRim: '#F6D4B6', lip: '#B86B57',
  mouth: '#3B1414', tongue: '#E8737C', teeth: '#FFFDF2',
  eye: '#FFFFFF', eyeShade: '#D9DEE8', iris: '#3A2618', pupil: '#0B0B12',
  brow: '#1C1916', hair: '#1C1916',
  beard: '#2B2522', beardShade: '#151110', beardGrey: '#B5AEA2', beardLight: '#EDE8DE', beardRim: '#77706A',
  turban: '#F7F4EC', turbanShade: '#D2CAB6', turbanFold: '#AFA48C',
  robe: '#EDE6D6', robeShade: '#C8BDA5',
  khaki: '#A89A5B', olive: '#6E7B3A', darkOlive: '#4C4A2A', camoDark: '#2E2C1A',
  khakiShade: '#7D7243', oliveShade: '#525C2B', darkOliveShade: '#37361E', camoDarkShade: '#201F12',
  collar: '#968849', button: '#2E2C1A',
  sandal: '#8A5A32', sandalShade: '#5D3A1D', sole: '#3E2816',
  sweat: '#A9E2FF', star: '#FFD23F', starShade: '#F29A16',
  rim: '#FFF4DC', rock: '#B5793A', rockShade: '#7A4E2A',
};

function hexRGB(h) { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b) { return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`; }
function darken(hex, k) { const [r, g, b] = hexRGB(hex); return rgbHex(r * k, g * k, b * k); }
function rgba(hex, a) { const [r, g, b] = hexRGB(hex); return `rgba(${r},${g},${b},${a})`; }

/**
 * A palette mapping every OBL colour onto a ramp by its brightness: dark -> (mid) -> light. For the
 * frozen slow-motion duotone: colors: duotone('#1A2233', '#C9D3E6', '#5B6B85').
 */
export function duotone(dark, light, mid = null) {
  const A = hexRGB(dark), B = hexRGB(light), M = mid ? hexRGB(mid) : null;
  const out = {};
  for (const [k, v] of Object.entries(OBL)) {
    const [r, g, b] = hexRGB(v);
    const L = clamp((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    const u = clamp((L - 0.04) / 0.92);
    let c;
    if (M) c = u < 0.5 ? A.map((a, i) => lerp(a, M[i], u * 2)) : M.map((m, i) => lerp(m, B[i], (u - 0.5) * 2));
    else c = A.map((a, i) => lerp(a, B[i], u));
    out[k] = rgbHex(...c);
  }
  out.ink = rgbHex(...A.map((a) => a * 0.55));
  return out;
}

// ------------------------------------------------------------------------------------ geometry

/** Closed (or open) Catmull-Rom spline through pts; a point [x, y, 1] is a sharp corner. */
function spline(ctx, pts, closed = true, k = 1 / 6) {
  const n = pts.length;
  if (n < 2) return;
  const P = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  ctx.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const k1 = p1[2] ? 0 : k, k2 = p2[2] ? 0 : k;
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1,
      p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}

/** A tapered capsule (two circles of radii ra, rb joined by tangents) as a closed subpath. */
function capsule(ctx, ax, ay, bx, by, ra, rb) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
  if (L < 1e-3) { ctx.moveTo(ax + ra, ay); ctx.arc(ax, ay, Math.max(ra, rb), 0, TAU); return; }
  const a = Math.atan2(dy, dx);
  const phi = Math.acos(clamp((ra - rb) / L, -1, 1));
  ctx.moveTo(ax + ra * Math.cos(a + phi), ay + ra * Math.sin(a + phi));
  ctx.arc(ax, ay, ra, a + phi, a + TAU - phi);
  ctx.arc(bx, by, rb, a - phi, a + phi);
  ctx.closePath();
}

function hull(points) {                                 // monotone chain, keeps the extra fields
  const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of P) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

const rot2 = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };

// ---------------------------------------------------------------------------------- the rig

// Body dimensions at scale 1 (px). Standing straight: sole to pelvis ~490, pelvis to turban top ~500.
const D = { T1: 145, T2: 132, NECK: 42, HR: 76, UA: 178, FA: 162, THIGH: 226, SHIN: 226, ANKLE: 24, FOOT: 80 };
const HK = D.HR / 100;                                   // head units (r = 100) to body px

const BASE = {
  turn: 0.55, headTurn: null, lean: 0, hunch: 0, neck: 0, headTilt: 0, shrug: 0,
  sR: 0.1, eR: 0.15, wR: 0, sL: 0.1, eL: 0.15, wL: 0, foreR: 1, foreL: 1,
  hR: 0, kR: 0, fR: 0, hL: 0, kL: 0, fL: 0,
  lift: 0, squash: 0,
  robeHem: 0.9, robeFlap: 0, robeWind: 0, robeFlare: 0,
  beardSwing: 0, tailSwing: 0, turbanLift: 0, flutter: 0,
  wheel: 0, cycleAmt: 0, tremble: 0,
  cycle: null, handR: 'relax', handL: 'relax', flipR: false, flipL: false, layerR: 'front', layerL: 'back', handAbsR: null, handAbsL: null,
  expr: 'nervous', ikR: null, ikL: null, prop: null,
};
const NUM_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'number');

/**
 * The poses. Angles in radians: lean/hunch/neck bend the spine (+ forward), headTilt nods (+ down);
 * s/e/w: shoulder (from hanging, + forward), elbow (+ forearm forward), wrist; h/k/f: thigh (from
 * vertical, + forward), knee (+ folds back), foot (+ toes down). lift raises the body (px at scale 1).
 */
export const POSES = {
  /** Nervous and hunched: shoulders up, neck poking forward, wringing his hands, knees knocking. */
  stand: { turn: 0.5, lean: -0.05, hunch: 1, neck: 0.3, headTilt: -0.12, shrug: 0.9, tremble: 0.35,
    ikR: ['pelvis', 66, -112], ikL: ['pelvis', 90, -120], handR: 'fist', handL: 'fist', layerL: 'body',
    hR: 0.08, kR: 0.2, hL: -0.03, kL: 0.16, fR: 0.02, expr: 'nervous' },
  /** Arms crossed, chin up, chest out: the "champion". */
  smug: { turn: 0.45, lean: -0.1, hunch: 0, neck: -0.2, headTilt: -0.22, shrug: -0.2,
    sR: -0.2, eR: 1.85, foreR: 0.7, handAbsR: 1.55, sL: 0.42, eL: -1.62, foreL: 0.66, handAbsL: -1.35,
    handR: 'fist', handL: 'fist', layerR: 'body', layerL: 'body',
    hR: 0.12, kR: 0.03, hL: -0.1, kL: 0, fR: -0.05, expr: 'smug' },
  /** Tiptoeing, hunched, knee high, wrists drooping. Pass runPhase to step (the legs alternate). */
  sneak: { turn: 0.85, lean: 0.4, hunch: 1, neck: 0.25, headTilt: -0.32, shrug: 0.4, cycle: 'sneak', cycleAmt: 1,
    sR: -0.55, eR: 1.85, handAbsR: 0.25, sL: -0.35, eL: 1.8, handAbsL: 0.4, handR: 'droop', handL: 'droop', layerL: 'back',
    hR: 1.2, kR: 2.0, fR: 0.95, hL: -0.2, kL: 0.22, fL: 0.75, robeHem: 0.38, expr: 'shifty' },
  /** Crouched low behind cover: only the turban and eyes would show over it (anchors.coverY). */
  peek: { turn: 0.35, headTurn: 0.25, lean: 0.5, hunch: 0.8, neck: -0.5, headTilt: -0.15, shrug: 0.7,
    ikR: ['head', 18, 98], ikL: ['head', 96, 92], handR: 'grip', handL: 'grip', handAbsR: 1.75, handAbsL: 1.6,
    layerR: 'front', layerL: 'front', flipL: true,
    hR: 1.62, kR: 2.72, fR: 0.4, hL: 1.5, kL: 2.62, fL: 0.35, robeHem: 0.95, expr: 'shifty' },
  /** Crouched, holding a small rock over his head as "cover" (drawn; opts.rock = false hides it). */
  hide: { turn: 0.5, lean: 0.38, hunch: 0.9, neck: 0.18, headTilt: 0.05, shrug: 1, tremble: 0.6,
    ikR: ['head', -66, -170, -1], ikL: ['head', 70, -178], handR: 'grip', handL: 'grip', handAbsR: 3.6, handAbsL: 2.6, prop: 'rock',
    hR: 1.42, kR: 2.45, fR: 0.15, hL: 1.32, kL: 2.35, fL: 0.1, robeHem: 0.95, expr: 'nervous' },
  /** The cartoon run: legs a blurred wheel, robe and jacket flapping, arms windmilling (runPhase 0..1). */
  run: { turn: 0.9, headTurn: 0.75, lean: 0.48, hunch: 0.45, neck: -0.1, headTilt: -0.12, cycle: 'run', cycleAmt: 1,
    sR: 1.6, eR: 0.7, sL: 1.6, eL: 0.7, handR: 'open', handL: 'open', wheel: 1,
    hR: 0.6, kR: 0.9, hL: 0.2, kL: 0.6, robeHem: 0.3, robeFlap: 1, robeWind: 0.15, beardSwing: 0.95, tailSwing: 1.35, flutter: 1,
    expr: 'scared' },
  /** Skidding to a stop: leaning back, heel dug in, arms thrown forward. */
  skid: { turn: 0.75, headTurn: 0.6, lean: -0.5, hunch: 0.25, neck: 0.34, headTilt: 0.12, shrug: 0.5,
    sR: 2.0, eR: 0.3, wR: -0.3, sL: 2.35, eL: 0.25, handR: 'open', handL: 'open',
    hR: 0.4, kR: 0.85, fR: -0.25, hL: 1.05, kL: 0.04, fL: -0.7, robeHem: 0.45, robeFlap: 0.4, robeWind: Math.PI * 0.9, beardSwing: -0.65,
    tailSwing: -0.6, flutter: 0.6, expr: 'scared' },
  /** Jumping out of his skin: arms up, legs splayed in the air, turban popping off. */
  shock: { turn: 0.15, headTurn: 0.1, lean: -0.06, hunch: 0, neck: -0.1, headTilt: -0.08, shrug: 1, lift: 120, squash: -0.12,
    sR: -2.55, eR: -0.35, sL: 2.55, eL: 0.35, handR: 'open', handL: 'open', layerL: 'back',
    hR: -0.42, kR: 0.62, fR: 0.75, hL: 0.42, kL: -0.62, fL: -0.75, robeHem: 0.22, robeFlare: 0.5, robeFlap: 0.3, robeWind: -Math.PI / 2,
    turbanLift: 30, beardSwing: 0.05, tailSwing: -0.5, expr: 'scared' },
  /** Kicked into the sky: a limp spinning ragdoll (use spin and anchor 'pelvis'). */
  launched: { turn: 0.5, lean: 0.35, hunch: 0.3, neck: 0.55, headTilt: 0.45, shrug: 0.4,
    sR: -2.3, eR: 0.7, wR: 0.4, sL: 2.7, eL: -0.6, wL: -0.3, handR: 'open', handL: 'open',
    hR: 0.75, kR: 1.3, fR: 0.6, hL: -0.45, kL: 0.55, fL: 0.5, robeHem: 0.6, robeFlap: 0.9, robeWind: 0.8, robeFlare: 0.6,
    beardSwing: 1.1, tailSwing: 1.4, flutter: 1, turbanLift: 8, expr: 'dizzy' },
  /** Curled up in zero gravity hugging his knees (with beardFloat; anchor 'pelvis', spin to tumble). */
  float: { turn: 0.45, headTurn: 0.4, lean: 0.55, hunch: 1, neck: 0.42, headTilt: 0.32, shrug: 0.7,
    ikR: ['kneeR', 34, 56], ikL: ['kneeL', 60, 48], handR: 'grip', handL: 'grip', flipR: true,
    hR: 2.2, kR: 2.65, fR: 0.5, hL: 2.05, kL: 2.55, fL: 0.45, robeHem: 0.92, robeFlare: 0.3,
    tailSwing: 0.6, expr: 'sad' },
  /** Holding a trophy up with both hands (the scene draws it: anchors.trophy, or opts.prop). */
  holdTrophy: { turn: 0.4, headTurn: 0.35, lean: -0.1, hunch: 0, neck: -0.2, headTilt: -0.18, shrug: 0.3,
    ikR: ['head', -82, -196, -1], ikL: ['head', 112, -204], handR: 'grip', handL: 'grip', handAbsR: 2.75, handAbsL: 3.55, flipR: true,
    hR: 0.16, kR: 0.22, fR: 0.1, hL: -0.1, kL: 0.02, expr: 'smug' },
};

/** A head-and-shoulders pose for drawBinLadenBust. */
const BUST = { turn: 0.04, headTurn: 0.2, lean: 0.02, hunch: 0.3, neck: 0.06, headTilt: 0.02, shrug: 0.55,
  sR: -0.3, eR: 0.12, sL: 0.3, eL: -0.12, layerL: 'back', expr: 'shifty' };

function solveBody(p) {
  const J = {};
  const a1 = p.lean, a2 = p.lean + p.hunch * 0.45, a3 = a2 + p.hunch * 0.42 + p.neck;
  J.a1 = a1; J.a2 = a2; J.a3 = a3;
  J.pelvis = [0, 0];
  J.mid = [Math.sin(a1) * D.T1, -Math.cos(a1) * D.T1];
  J.neckBase = [J.mid[0] + Math.sin(a2) * D.T2, J.mid[1] - Math.cos(a2) * D.T2];
  J.neckTop = [J.neckBase[0] + Math.sin(a3) * D.NECK, J.neckBase[1] - Math.cos(a3) * D.NECK];
  const hr = p.headTilt + a3 * 0.28;
  J.headRot = hr;
  const [ax, ay] = rot2(-6 * HK, 80 * HK, hr);          // the neck meets the head under the skull
  J.head = [J.neckTop[0] - ax, J.neckTop[1] - ay];
  const q2 = [Math.cos(a2), Math.sin(a2)], u2 = [Math.sin(a2), -Math.cos(a2)];
  const shY = 22 - p.shrug * 18;
  const shC = [J.neckBase[0] - u2[0] * shY, J.neckBase[1] - u2[1] * shY];
  const sw = lerp(64, 16, clamp(p.turn));
  J.shoulderR = [shC[0] - q2[0] * sw, shC[1] - q2[1] * sw];
  J.shoulderL = [shC[0] + q2[0] * sw * 0.78, shC[1] + q2[1] * sw * 0.78];
  const q1 = [Math.cos(a1), Math.sin(a1)];
  const hw = lerp(30, 6, clamp(p.turn));
  J.hipR = [-q1[0] * hw, -q1[1] * hw];
  J.hipL = [q1[0] * hw, q1[1] * hw];
  for (const sd of ['R', 'L']) {
    const S = J['shoulder' + sd];
    const as = a2 + p['s' + sd], af = as + p['e' + sd];
    const E = [S[0] + Math.sin(as) * D.UA, S[1] + Math.cos(as) * D.UA];
    const fl = D.FA * (p['fore' + sd] ?? 1);
    const W = [E[0] + Math.sin(af) * fl, E[1] + Math.cos(af) * fl];
    const abs = p['handAbs' + sd];
    J['elbow' + sd] = E; J['wrist' + sd] = W; J['handAng' + sd] = abs === null || abs === undefined ? af + p['w' + sd] : abs + p['w' + sd];
    const ha = J['handAng' + sd];
    J['hand' + sd] = [W[0] + Math.sin(ha) * 36, W[1] + Math.cos(ha) * 36];
    const H = J['hip' + sd];
    const h = p['h' + sd], sg = h - p['k' + sd];
    const K = [H[0] + Math.sin(h) * D.THIGH, H[1] + Math.cos(h) * D.THIGH];
    const A = [K[0] + Math.sin(sg) * D.SHIN, K[1] + Math.cos(sg) * D.SHIN];
    J['knee' + sd] = K; J['ankle' + sd] = A; J['shinAng' + sd] = sg; J['thighAng' + sd] = h;
    const fa = p['f' + sd] - sg;
    J['footAng' + sd] = fa;
    const fx = Math.cos(fa), fy = Math.sin(fa), px = -fy, py = fx;
    J['heel' + sd] = [A[0] - fx * 24 + px * 33, A[1] - fy * 24 + py * 33];
    J['toe' + sd] = [A[0] + fx * D.FOOT + px * 33, A[1] + fy * D.FOOT + py * 33];
    J['foot' + sd] = [(J['heel' + sd][0] + J['toe' + sd][0]) / 2, (J['heel' + sd][1] + J['toe' + sd][1]) / 2];
  }
  J.ground = Math.max(J.heelR[1], J.toeR[1], J.heelL[1], J.toeL[1]);
  if (p.wheel > 0.01) {
    J.wheelC = [30, 250];
    J.wheelR = 160;
    J.ground = lerp(J.ground, J.wheelC[1] + J.wheelR + 8, clamp(p.wheel));
  }
  return J;
}

/** Two-bone IK: absolute shoulder angle and elbow bend reaching (tx, ty) from S. */
function ik2(S, tx, ty, l1, l2, bend = 1) {
  const dx = tx - S[0], dy = ty - S[1];
  const dist = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const base = Math.atan2(dx, dy);
  const A = Math.acos(clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1));
  const E = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1));
  return { s: base - bend * A, e: bend * E };
}

const resolved = new WeakMap();
function resolvePose(pose) {
  const src = typeof pose === 'string' ? (POSES[pose] || POSES.stand) : (pose || POSES.stand);
  if (src.__resolved) return src;
  let p = resolved.get(src);
  if (p) return p;
  p = { ...BASE, ...src };
  if (p.headTurn === null || p.headTurn === undefined) p.headTurn = p.turn;
  if (p.ikR || p.ikL) {
    const J = solveBody(p);
    for (const sd of ['R', 'L']) {
      const ik = p['ik' + sd];
      if (!ik) continue;
      const b = J[ik[0]] || J.pelvis;
      const r = ik2(J['shoulder' + sd], b[0] + ik[1], b[1] + ik[2], D.UA, D.FA * (p['fore' + sd] ?? 1), ik[3] ?? 1);
      p['s' + sd] = r.s - J.a2;
      p['e' + sd] = r.e;
    }
  }
  p.ikR = p.ikL = null;
  p.__resolved = true;
  resolved.set(src, p);
  return p;
}

/** Blend two poses (names or pose objects) by u (0..1): angles interpolate, switches flip at 0.5. */
export function lerpPose(a, b, u) {
  const A = resolvePose(a), B = resolvePose(b);
  const k = clamp(u);
  const o = {};
  for (const key of Object.keys(BASE)) {
    const va = A[key], vb = B[key];
    if (NUM_KEYS.includes(key) || key === 'headTurn') o[key] = lerp(va ?? 0, vb ?? 0, k);
    else o[key] = k < 0.5 ? va : vb;
  }
  for (const sd of ['R', 'L']) {                       // hands: blend absolute angles when either pose fixes one
    const ka = 'handAbs' + sd;
    if (A[ka] === null && B[ka] === null) { o[ka] = null; continue; }
    const absOf = (Q) => (Q[ka] !== null && Q[ka] !== undefined ? Q[ka] + Q['w' + sd] : Q.lean + Q.hunch * 0.45 + Q['s' + sd] + Q['e' + sd] + Q['w' + sd]);
    o[ka] = lerp(absOf(A), absOf(B), k);
    o['w' + sd] = 0;
  }
  o.cycle = A.cycle && B.cycle && A.cycle !== B.cycle ? (k < 0.5 ? A.cycle : B.cycle) : (A.cycle || B.cycle);
  o.cycleAmt = (A.cycle === o.cycle ? (1 - k) * (A.cycleAmt || 0) : 0) + (B.cycle === o.cycle ? k * (B.cycleAmt || 0) : 0);
  o.__resolved = true;
  return o;
}

function applyCycle(p, phase, t) {
  if (!p.cycle || p.cycleAmt <= 0.001) return p;
  const q = { ...p };
  const k = p.cycleAmt, a = fract(phase) * TAU;
  if (p.cycle === 'run') {
    q.sR += k * (-1.2 + 0.9 * Math.sin(a)); q.eR += k * (-0.1 + 0.4 * Math.sin(a + 1.3));
    q.sL += k * 1.7 * Math.sin(a + Math.PI); q.eL += k * 0.7 * Math.sin(a + Math.PI + 1.3);
    q.lift += k * 14 * Math.abs(Math.sin(a));
    q.lean += k * 0.04 * Math.sin(2 * a);
    q.headTilt += k * 0.06 * Math.sin(2 * a + 0.6);
    q.beardSwing += k * 0.12 * Math.sin(2 * a + 1);
    q.wheelPhase = phase;
  } else if (p.cycle === 'sneak') {
    const m = 0.5 - 0.5 * Math.cos(a);                   // 0: R leg up ... 1: L leg up
    const sw = (x, y) => lerp(x, y, m * k);
    q.hR = sw(p.hR, p.hL); q.hL = sw(p.hL, p.hR);
    q.kR = sw(p.kR, p.kL); q.kL = sw(p.kL, p.kR);
    q.fR = sw(p.fR, p.fL); q.fL = sw(p.fL, p.fR);
    q.lift += k * 10 * Math.abs(Math.sin(a));
    q.sR += k * 0.12 * Math.sin(a); q.sL -= k * 0.12 * Math.sin(a);
    q.headTilt += k * 0.05 * Math.sin(a * 2);
  }
  return q;
}

// --------------------------------------------------------------------------- render context

const SCREEN_LIGHT = [-0.55, -0.835];

function makeR(ctx, pal, ow, lightLocal, o) {
  const sil = o.silhouette ? (typeof o.silhouette === 'string' ? { fill: o.silhouette, ink: o.silhouette } : { fill: o.silhouette.fill || '#000', ink: o.silhouette.ink || o.silhouette.fill || '#000' }) : null;
  return {
    ctx, pal, sil, ow, inner: ow * 0.45, rimW: ow * 0.42, shadow: ow * 1.6,
    lx: lightLocal[0], ly: lightLocal[1], t: o.t || 0, boil: o.boil | 0,
  };
}

/** Same context in a child frame scaled by k and rotated by ang (light re-expressed). */
function subR(R, k, ang = 0, flip = 1) {
  const [lx, ly] = rot2(R.lx * flip, R.ly, -ang);
  return { ...R, ow: R.ow / k, inner: R.inner / k, rimW: R.rimW / k, shadow: R.shadow / k, lx, ly };
}

const lightCache = new Map();
/** '#hex' mixed towards white by k (cached: a pure function of its inputs). */
function lighten(hex, k) {
  const key = hex + k;
  let v = lightCache.get(key);
  if (!v) {
    const [r, g, b] = hexRGB(hex);
    v = rgbHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k);
    if (lightCache.size > 512) lightCache.clear();
    lightCache.set(key, v);
  }
  return v;
}

/**
 * One outlined, cel-shaded part. build(ctx) adds ONE closed path (no overlapping subpaths). Draws the
 * ink outline and the flat fill, then inside a single clip to the shape: o.camo (a pattern), the hard
 * shadow on the side away from the light (the shape minus a copy shifted towards the light, by an
 * even-odd fill), a thin rim light on the lit edge (the shape minus a copy shifted away), then
 * o.detail (inner lines, drop shadows).
 */
const HUGE = 6000;
function part(R, build, fill, shade, o = {}) {
  const c = R.ctx;
  c.beginPath();
  build(c);
  if (R.sil) {
    if (o.outline !== false) { c.lineWidth = 2 * R.ow; c.strokeStyle = R.sil.ink; c.stroke(); }
    c.fillStyle = R.sil.fill;
    c.fill();
    return;
  }
  if (o.outline !== false) { c.lineWidth = 2 * (o.ow ?? R.ow); c.strokeStyle = R.pal.ink; c.stroke(); }
  c.fillStyle = fill;
  c.fill();
  const rimOn = o.rim !== false && R.rimW > 0;
  if (!shade && !rimOn && !o.camo && !o.detail) return;
  c.save();
  c.clip();
  const lx = R.lx, ly = R.ly;
  const complement = (dx, dy) => {
    c.beginPath();
    c.rect(-HUGE, -HUGE, 2 * HUGE, 2 * HUGE);
    c.translate(dx, dy);
    build(c);
    c.translate(-dx, -dy);
  };
  if (o.camo) o.camo(c);
  if (shade) {
    const d = o.shadow ?? R.shadow;
    complement(lx * d, ly * d);
    if (o.camo) {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = o.camoShade || '#9C9A86';
      c.fill('evenodd');
      c.globalCompositeOperation = 'source-over';
    } else {
      c.fillStyle = shade;
      c.fill('evenodd');
    }
  }
  if (rimOn) {
    const rw = R.rimW * (o.rimK ?? 1);
    complement(-lx * rw, -ly * rw);
    c.fillStyle = o.rimColor || lighten(fill, 0.55);
    c.fill('evenodd');
  }
  if (o.detail) o.detail(c);
  c.restore();
}

/**
 * The single outline of a two-segment limb A-B-C with radii ra, rb, rc: offset sides joined by an arc
 * on the outside of the bend and a mitre on the inside, round caps at both ends.
 */
function limbPath(ctx, A, B, C, ra, rb, rc) {
  const dl = (P, Q) => { const dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy) || 1e-6; return [[dx / L, dy / L], L]; };
  const [d1] = dl(A, B), [d2] = dl(B, C);
  const n1 = [-d1[1], d1[0]], n2 = [-d2[1], d2[0]];
  const a1 = Math.atan2(d1[1], d1[0]), a2 = Math.atan2(d2[1], d2[0]);
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= TAU;
  while (delta < -Math.PI) delta += TAU;
  const off = (Q, n, r) => [Q[0] + n[0] * r, Q[1] + n[1] * r];
  const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
  // the joint on one side, from segment 1's side line to segment 2's (rev: traversed backwards)
  const joint = (sg, rev) => {
    const p1a = off(A, n1, sg * ra), p1b = off(B, n1, sg * rb), p2a = off(B, n2, sg * rb), p2b = off(C, n2, sg * rc);
    const inner = sg > 0 ? delta > 0 : delta < 0;
    if (Math.abs(delta) < 0.03) { ctx.lineTo(...p1b); return; }
    if (inner) {
      const r1 = [p1b[0] - p1a[0], p1b[1] - p1a[1]], r2 = [p2b[0] - p2a[0], p2b[1] - p2a[1]];
      const den = cross(r1, r2);
      let q = null;
      if (Math.abs(den) > 1e-6) {
        const t = cross([p2a[0] - p1a[0], p2a[1] - p1a[1]], r2) / den;
        const u = cross([p2a[0] - p1a[0], p2a[1] - p1a[1]], r1) / den;
        if (t > 0.15 && t < 1.6 && u > -0.6 && u < 0.85) q = [p1a[0] + r1[0] * t, p1a[1] + r1[1] * t];
      }
      ctx.lineTo(...(q || [(p1b[0] + p2a[0]) / 2 * 0.5 + B[0] * 0.5, (p1b[1] + p2a[1]) / 2 * 0.5 + B[1] * 0.5]));
      return;
    }
    const s1 = Math.atan2(sg * n1[1], sg * n1[0]), s2 = Math.atan2(sg * n2[1], sg * n2[0]);
    if (!rev) ctx.arc(B[0], B[1], rb, s1, s2, delta < 0);
    else ctx.arc(B[0], B[1], rb, s2, s1, delta > 0);
  };
  ctx.moveTo(...off(A, n1, ra));
  joint(1, false);
  ctx.lineTo(...off(C, n2, rc));
  ctx.arc(C[0], C[1], rc, a2 + Math.PI / 2, a2 - Math.PI / 2, true);
  ctx.lineTo(...off(B, n2, -rb));
  joint(-1, true);
  ctx.lineTo(...off(A, n1, -ra));
  ctx.arc(A[0], A[1], ra, a1 - Math.PI / 2, a1 - 3 * Math.PI / 2, true);
  ctx.closePath();
}

function inkLine(R, w, color) {
  const c = R.ctx;
  c.lineWidth = w;
  c.strokeStyle = color || R.pal.ink;
  c.stroke();
}

// ------------------------------------------------------------------------------------- camo

// Blotches in px at scale 1, generated once (pure constants): three colours plus dark squiggles.
function makeBlotches(seed, n, x0, x1, y0, y1, rMin, rMax) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const cx = lerp(x0, x1, hU(seed, i, 1)), cy = lerp(y0, y1, hU(seed, i, 2));
    const r = lerp(rMin, rMax, hU(seed, i, 3));
    const kind = i % 7 === 6 ? 2 : i % 2;                // 0 olive, 1 dark olive, 2 camo dark (small)
    const rr = kind === 2 ? r * 0.55 : r;
    const ang = hU(seed, i, 4) * Math.PI;
    const pts = [];
    const m = 7;
    for (let j = 0; j < m; j++) {
      const a = (j / m) * TAU;
      const k = 0.62 + 0.55 * hU(seed, i * 13 + j, 5);
      const [px, py] = rot2(Math.cos(a) * rr * 1.45 * k, Math.sin(a) * rr * 0.8 * k, ang);
      pts.push([cx + px, cy + py]);
    }
    out.push({ kind, pts });
  }
  return out;
}
const CAMO_TORSO = makeBlotches(41, 30, -95, 95, -330, 110, 16, 30);
const CAMO_SLEEVE = makeBlotches(43, 9, -30, 30, -10, 190, 10, 19);
const CAMO_SLEEVE2 = makeBlotches(47, 9, -30, 30, -10, 190, 10, 19);

function camoPainter(R, blotches, frame) {
  return (c) => {
    const P = R.pal;
    const cols = [P.olive, P.darkOlive, P.camoDark];
    c.save();
    c.transform(frame[0], frame[1], frame[2], frame[3], frame[4], frame[5]);
    for (let kind = 0; kind < 3; kind++) {
      c.beginPath();
      for (const b of blotches) if (b.kind === kind) spline(c, b.pts, true);
      c.fillStyle = cols[kind];
      c.fill();
    }
    c.restore();
  };
}

/** An affine frame [a, b, c, d, e, f] whose y axis runs from A to B (x across, scaled 1). */
function segFrame(A, B) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  return [uy, -ux, ux, uy, A[0], A[1]];
}

// ---------------------------------------------------------------------------------- the head
//
// Head space: r = 100 units, origin at the middle of the face (eye level, under the turban), y down.
// Turban from y -160 to its brow band at about -30, eyes at y 6, nose to ~66, mouth ~94, chin 132,
// beard tip ~330. `turn` (-1..1) turns the face: features slide round a cylinder of radius 72.

const EXPR = {
  nervous: { lid: 0.16, eye: 1.0, iris: 0.66, look: [0.55, 0.2], brow: [-14, 6, -14, 6], mouth: 'grimace', bead: true },
  shifty: { lid: 0.44, eye: 0.98, iris: 0.9, look: [1, 0.15], brow: [6, -3, -2, -8], mouth: 'flat' },
  smug: { lid: 0.58, eye: 0.98, iris: 0.86, look: [0.2, -0.45], brow: [-2, -16, 5, 2], mouth: 'smirk' },
  scared: { lid: 0, eye: 1.55, iris: 0, pupil: 0.7, look: [0, 0], brow: [-24, -14, -24, -14], mouth: 'scream', jaw: 1, bead: true, hop: 30 },
  dizzy: { eyes: 'spiral', eye: 1.1, brow: [-12, -2, 6, -6], mouth: 'tongue', jaw: 0.3, stars: 3 },
  sad: { lid: 0.4, droop: 1.2, eye: 1.0, iris: 0.9, look: [-0.1, 0.75], brow: [-18, 8, -18, 8], mouth: 'frown' },
  squash: { eyes: 'squeeze', eye: 1.0, brow: [8, 2, 8, 2], mouth: 'squash', squash: 1 },
};

const FACE = [[-60, -76], [-70, -38], [-73, 2], [-71, 38], [-64, 72], [-52, 100], [-34, 120], [-13, 131], [13, 131], [34, 120], [52, 100], [64, 72],
  [71, 38], [73, 2], [70, -38], [60, -76], [34, -100], [0, -108], [-34, -100]];
const TURBAN = [[-86, -30], [-45, -38], [0, -49, 1], [45, -38], [86, -30], [99, -62], [103, -97], [94, -128], [67, -151], [24, -161],
  [-24, -161], [-67, -151], [-94, -128], [-103, -97], [-99, -62]];

function headGeom(hp) {
  const ex = EXPR[hp.expression] || EXPR.nervous;
  const w = clamp(hp.turn ?? 0, -1, 1) * 0.78;
  const sw = Math.sin(w), cw = Math.cos(w);
  const X = (th, rad = 72) => rad * Math.sin(th + w);
  const V = (th) => Math.cos(th + w);
  const jaw = hp.jaw ?? ex.jaw ?? 0;
  const X0 = X(0);
  const g = { ex, w, sw, cw, X, V, jaw, X0 };
  // the lower face swings towards the turn (the chin ends up under the nose)
  g.shift = (x, y) => {
    const k = clamp((y - 10) / 110);
    const edge = 1 - 0.6 * clamp(Math.abs(x) / 73);
    return [x + X0 * k * edge + sw * 4 * (1 - k), y + (y > 55 ? jaw * 30 * clamp((y - 55) / 70) : 0)];
  };
  g.surf = (x, y) => [72 * Math.sin(Math.asin(clamp(x / 72, -1, 1)) + w), y];
  const eyeS = ex.eye ?? 1;
  g.eyes = [-0.43, 0.43].map((th, i) => {
    const vis = V(th);
    return { x: X(th), y: 9 - (eyeS - 1) * 6, hw: 23 * eyeS * Math.max(0.3, vis) ** 0.7, hh: 17 * eyeS, vis, inDir: i === 0 ? 1 : -1, i };
  });
  g.noseP = sw;
  g.noseX = X0;
  g.mouth = [X0 * 0.95 + sw * 16, 103 + jaw * 18];
  g.chin = [X0, 132 + jaw * 30];
  g.hop = (hp.turbanLift || 0) + (ex.hop || 0);
  return g;
}

function facePath(c, g) {
  spline(c, FACE.map(([x, y]) => g.shift(x, y)), true);
}

function turbanPts(g, dy = 0) {
  const cx = g.X0 * 0.6;
  return TURBAN.map(([x, y, s], i) => {
    const xx = i === 2 ? cx : x + (Math.abs(x) < 60 && y > -40 ? cx * (1 - Math.abs(x) / 60) : 0);
    return [xx, y - dy, s];
  });
}

/** The big hooked nose: a parametric outline; p (0 frontal .. 1 profile) grows the hump and the hook. */
function nosePts(g) {
  const p = clamp(Math.abs(g.sw) * 1.6), sg = g.sw < 0 ? -1 : 1, X = g.noseX;
  const pts = [[-7, -6], [-8 - 3 * p, 16], [-12 - 4 * p, 36], [-21 + 3 * p, 50], [-17 + 9 * p, 61, 0], [-6 + 15 * p, 66], [6 + 27 * p, 71],
    [17 + 39 * p, 62 - 7 * p], [21 + 40 * p, 47 - 3 * p], [12 + 38 * p, 28 - 6 * p], [8 + 22 * p, 9 - 4 * p], [7, -6]];
  return pts.map(([x, y, k]) => [X + x * sg * (p < 0.01 ? 1 : 1), y, k]);
}

function beardGeom(g, hp, R) {
  const sw = g.sw, jaw = g.jaw, t = hp.t || 0;
  const fl = clamp(hp.beardFloat || 0, 0, 1.5);
  const len = 196 * (hp.beardLen ?? 1) + jaw * 30;
  const M = 9;
  const c0 = g.shift(0, 112);
  const spine = [c0];
  const dirs = [];
  let pos = c0;
  const swing = hp.beardSwing || 0, flut = hp.flutter || 0;
  const side = (hp.turn ?? 0) >= 0 ? 1 : -1;
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    let a = swing * (0.35 + 0.65 * u);
    a += fl * side * (1.25 * u + 0.5 + 0.35 * Math.sin(t * 1.5 + u * 3.6));
    a += flut * 0.22 * Math.sin(t * 17 - u * 6) * u;
    a += 0.05 * Math.sin(t * 2.1 + u * 2) * u;           // a gentle idle sway
    const d = [-Math.sin(a), Math.cos(a)];
    dirs.push(d);
    if (i > 0) { pos = [pos[0] + d[0] * len / M, pos[1] + d[1] * len / M]; spine.push(pos); }
  }
  const wAt = (u) => (66 * (1 - u) ** 0.8 + 3) * (1 + 0.3 * fl * u);
  const nrm = (i) => [-dirs[i][1], dirs[i][0]];
  const bs = R.boil | 0;
  const left = [], right = [];
  for (let i = 1; i <= M; i++) {
    const u = i / M, w = wAt(u), n = nrm(i);
    const zl = u > 0.2 ? (i % 2 ? 12 : -2) * (0.55 + 0.8 * hU(71, i, bs)) : 0;
    const zr = u > 0.2 ? (i % 2 ? -2 : 11) * (0.55 + 0.8 * hU(73, i, bs)) : 0;
    const wl = w * (1 + 0.12 * sw), wr = w * (1 - 0.25 * sw);
    left.push([spine[i][0] + n[0] * (wl + zl), spine[i][1] + n[1] * (wl + zl), zl > 4 ? 1 : 0]);
    right.push([spine[i][0] - n[0] * (wr + zr), spine[i][1] - n[1] * (wr + zr), zr > 4 ? 1 : 0]);
  }
  const tip = spine[M], dT = dirs[M], nT = nrm(M);
  const T = (a, b) => [tip[0] + nT[0] * a + dT[0] * b, tip[1] + nT[1] * a + dT[1] * b, 1];
  const tufts = [T(13, -10), T(5, 15 + 6 * hU(75, 1, bs)), T(-2, -3), T(-10, 8 + 6 * hU(75, 2, bs))];
  const sh = (x, y) => g.shift(x, y);
  // sideburns down the face edge, then the jaw; the top edge runs across the lower cheeks
  const outer = [sh(-72, -14), sh(-77, 24), sh(-77, 62), sh(-71, 96)];
  const outerR = [sh(71, 96), sh(77, 62), sh(77, 24), sh(72, -14)];
  const inner = [[66, -10], [65, 30], [58, 60], [44, 78], [26, 88], [0, 92], [-26, 88], [-44, 78], [-58, 60], [-65, 30], [-66, -10]]
    .map(([x, y]) => sh(x, y));
  const outline = [...outer, ...left, ...tufts, ...right.slice().reverse(), ...outerR, ...inner];
  const strands = [];
  for (const [v, u0, u1, light] of [[-0.6, 0.0, 0.8, 0], [-0.22, 0.05, 0.98, 1], [0.12, 0.0, 0.9, 0], [0.45, 0.08, 0.85, 1], [0.72, 0.1, 0.6, 0]]) {
    const pts = [];
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      if (u < u0 || u > u1) continue;
      const w = wAt(u), n = nrm(i);
      const vv = v * (1 - 0.2 * u) + 0.08 * Math.sin(u * 7 + v * 5);
      pts.push([spine[i][0] + n[0] * w * vv, spine[i][1] + n[1] * w * vv]);
    }
    strands.push({ pts, light });
  }
  return { outline, strands, spine, tip: tufts[1], wAt, nrm, dirs };
}

function mustachePts(g) {
  const [mx] = g.mouth;
  const my = 62 + g.jaw * 4;
  const base = [[-5, 0], [-22, 3], [-36, 12], [-45, 30], [-44, 46, 1], [-37, 34], [-27, 27], [-14, 24], [0, 27, 1], [14, 24], [27, 27], [37, 34],
    [44, 46, 1], [45, 30], [36, 12], [22, 3], [5, 0]];
  return base.map(([x, y, s]) => [mx + x * (x < 0 ? 1 + 0.1 * g.sw : 1 - 0.32 * g.sw), my + y, s]);
}

function drawEye(R, e, ex, g, hp, kind) {
  const c = R.ctx, P = R.pal;
  const { x, y, hw, hh } = e;
  const t = hp.t || 0;
  if (kind === 'squeeze') {                             // > <
    const d = e.inDir;
    c.beginPath();
    c.moveTo(x - d * hw * 0.9, y - hh * 0.75);
    c.lineTo(x + d * hw * 0.6, y);
    c.lineTo(x - d * hw * 0.9, y + hh * 0.75);
    c.lineCap = 'round'; c.lineJoin = 'round';
    inkLine(R, R.ow * 0.95);
    return;
  }
  const blink = clamp(hp.blink || 0);
  if (blink > 0.9) {
    c.beginPath();
    c.moveTo(x - hw, y);
    c.quadraticCurveTo(x, y + hh * 0.55, x + hw, y);
    c.lineCap = 'round';
    inkLine(R, R.ow * 0.8);
    return;
  }
  const eh = hh * (1 - blink);
  c.beginPath();
  c.ellipse(x, y, hw, eh, 0, 0, TAU);
  c.fillStyle = P.eye;
  c.fill();
  c.save();
  c.clip();
  if (kind === 'spiral') {
    c.beginPath();
    const turns = 2.3, rot = t * 7 * (e.i ? -1 : 1);
    for (let i = 0; i <= 44; i++) {
      const u = i / 44, a = rot + u * turns * TAU, rr = Math.min(hw, eh) * 0.95 * u;
      const px = x + Math.cos(a) * rr * (hw / Math.min(hw, eh)), py = y + Math.sin(a) * rr;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.lineCap = 'round';
    inkLine(R, R.ow * 0.4);
  } else {
    const look = hp.look || [0, 0];
    const has = Math.abs(look[0] || 0) + Math.abs(look[1] || 0) > 0.001;
    const lkx = clamp((has ? look[0] : ex.look ? ex.look[0] : 0) + g.sw * 0.45, -1, 1);
    const lky = clamp(has ? look[1] : ex.look ? ex.look[1] : 0, -1, 1);
    if (ex.iris) {
      const ir = 10.5 * ex.iris * (ex.eye ?? 1);
      const ix = x + lkx * Math.max(0, hw - ir * 0.9), iy = y + lky * Math.max(0, eh - ir * 0.55) + eh * 0.1;
      c.beginPath(); c.arc(ix, iy, ir, 0, TAU); c.fillStyle = P.iris; c.fill();
      c.beginPath(); c.arc(ix, iy, ir * 0.52, 0, TAU); c.fillStyle = P.pupil; c.fill();
      c.beginPath(); c.arc(ix - ir * 0.36, iy - ir * 0.36, ir * 0.26, 0, TAU); c.fillStyle = P.eye; c.fill();
    } else {
      const pr = 3.4 * (ex.pupil ?? 1) * (ex.eye ?? 1);
      const jx = Math.sin(t * 61 + e.i) * 0.9, jy = Math.cos(t * 53 + e.i) * 0.9;   // a terrified tremble
      c.beginPath(); c.arc(x + lkx * hw * 0.4 + jx, y + lky * eh * 0.4 + jy, pr, 0, TAU); c.fillStyle = P.pupil; c.fill();
    }
    c.beginPath();                                      // shading on the lower white
    c.ellipse(x, y + eh * 0.8, hw * 1.1, eh * 0.42, 0, 0, TAU);
    c.fillStyle = P.eyeShade;
    c.fill();
    const lid = clamp(Math.max(ex.lid ?? 0, blink));
    if (lid > 0.01) {                                   // the heavy upper lid
      const droop = (ex.droop || 0) * -e.inDir;
      const ly0 = y - eh + 2 * eh * lid;
      const yl = (xx) => ly0 + droop * ((xx - x) / hw) * eh * 0.5;
      c.beginPath();
      c.moveTo(x - hw - 3, y - eh - 4);
      c.lineTo(x + hw + 3, y - eh - 4);
      c.lineTo(x + hw + 3, yl(x + hw));
      c.quadraticCurveTo(x, yl(x) + eh * 0.2, x - hw - 3, yl(x - hw));
      c.closePath();
      c.fillStyle = P.skin;
      c.fill();
      c.beginPath();                                    // the lid's shadow on the white
      c.moveTo(x - hw - 3, yl(x - hw));
      c.quadraticCurveTo(x, yl(x) + eh * 0.2, x + hw + 3, yl(x + hw));
      c.lineTo(x + hw + 3, yl(x + hw) + eh * 0.22);
      c.quadraticCurveTo(x, yl(x) + eh * 0.42, x - hw - 3, yl(x - hw) + eh * 0.22);
      c.closePath();
      c.fillStyle = P.eyeShade;
      c.fill();
      c.restore();
      c.save();
      c.beginPath();                                    // the lash line
      c.moveTo(x - hw * 1.1, yl(x - hw) + 1);
      c.quadraticCurveTo(x, yl(x) + eh * 0.22, x + hw * 1.1, yl(x + hw) + 1);
      c.lineCap = 'round';
      inkLine(R, R.ow * 0.9);
    }
  }
  c.restore();
  c.beginPath();
  c.ellipse(x, y, hw, eh, 0, 0, TAU);
  inkLine(R, kind === 'spiral' || !ex.iris ? R.ow * 0.75 : R.ow * 0.55);
  if (ex.iris) {
    c.beginPath();                                      // lid crease and a tired bag under the eye
    c.moveTo(x - hw * 0.85, y - eh * 1.12);
    c.quadraticCurveTo(x, y - eh * 1.5, x + hw * 0.9, y - eh * 1.06);
    c.moveTo(x - hw * 0.65, y + eh * 1.35);
    c.quadraticCurveTo(x, y + eh * 1.72, x + hw * 0.7, y + eh * 1.3);
    inkLine(R, R.ow * 0.32);
  }
}

function drawBrow(R, e, inOff, outOff) {
  const c = R.ctx;
  const d = e.inDir;
  const ix = e.x + d * e.hw * 0.62, ox = e.x - d * e.hw * 1.12;
  const base = -12 - (e.hh - 17) * 0.75;
  const iy = base + inOff, oy = base + 4 + outOff;
  const mx = (ix + ox) / 2, my = Math.min(iy, oy) - 6;
  const th = 7;
  c.beginPath();
  c.moveTo(ix, iy - th);
  c.quadraticCurveTo(mx, my - th * 1.1, ox, oy - th * 0.5);
  c.quadraticCurveTo(ox - d * 4, oy, ox, oy + th * 0.5);
  c.quadraticCurveTo(mx, my + th * 0.8, ix, iy + th);
  c.closePath();
  if (R.sil) return;
  c.lineWidth = R.ow * 0.7;
  c.strokeStyle = R.pal.ink;
  c.stroke();
  c.fillStyle = R.pal.brow;
  c.fill();
}

function drawMouth(R, g, kind) {
  const c = R.ctx, P = R.pal;
  const [mx, my] = g.mouth;
  const sx = 1 - 0.25 * Math.abs(g.sw);
  const lipRing = (build, wd = 5) => {
    c.beginPath(); build();
    c.lineWidth = wd * 2 + R.ow * 0.9; c.strokeStyle = P.ink; c.lineJoin = 'round'; c.stroke();
    c.lineWidth = wd * 2; c.strokeStyle = P.lip; c.stroke();
  };
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (kind === 'scream') {
    const w = 20 * sx, h = 18 + g.jaw * 28, cy = my + g.jaw * 8;
    const build = () => c.ellipse(mx, cy, w, h, 0, 0, TAU);
    lipRing(build, 4.5);
    c.beginPath(); build(); c.fillStyle = P.mouth; c.fill();
    c.save(); c.clip();
    c.fillStyle = P.teeth; c.fillRect(mx - w, cy - h, w * 2, h * 0.3);
    c.beginPath(); c.ellipse(mx + 2, cy + h * 0.86, w * 0.75, h * 0.38, 0, 0, TAU); c.fillStyle = P.tongue; c.fill();
    c.restore();
    c.beginPath(); build(); inkLine(R, R.ow * 0.55);
  } else if (kind === 'tongue') {
    const w = 16 * sx, h = 9 + g.jaw * 10;
    const build = () => { c.moveTo(mx - w, my); c.quadraticCurveTo(mx - w * 0.2, my - h * 1.2, mx + w, my - 2); c.quadraticCurveTo(mx + w * 0.3, my + h * 1.4, mx - w, my); };
    lipRing(build, 4);
    c.beginPath(); build(); c.fillStyle = P.mouth; c.fill();
    c.beginPath();                                      // the tongue lolling out to one side
    c.moveTo(mx - 3, my + 1);
    c.bezierCurveTo(mx - 3, my + 24, mx + 19, my + 26, mx + 15, my + 2);
    c.closePath();
    c.fillStyle = P.tongue; c.fill();
    inkLine(R, R.ow * 0.5);
    c.beginPath(); c.moveTo(mx + 6, my + 5); c.lineTo(mx + 7, my + 15); inkLine(R, R.ow * 0.3);
    c.beginPath(); build(); inkLine(R, R.ow * 0.5);
  } else if (kind === 'grimace' || kind === 'squash') {
    const w = (kind === 'squash' ? 30 : 19) * sx, h = kind === 'squash' ? 6 : 8.5;
    const build = () => c.roundRect(mx - w, my - h, w * 2, h * 2, h * 0.8);
    lipRing(build, 3.5);
    c.beginPath(); build(); c.fillStyle = P.teeth; c.fill();
    c.beginPath();
    const n = 6;
    c.moveTo(mx - w, my);
    for (let i = 1; i <= n * 2; i++) c.lineTo(mx - w + (w * 2 * i) / (n * 2), my + (i % 2 ? -2 : 2));
    for (let i = 1; i < n; i++) { const xx = mx - w + (w * 2 * i) / n; c.moveTo(xx, my - h + 1); c.lineTo(xx, my + h - 1); }
    inkLine(R, R.ow * 0.3);
    c.beginPath(); build(); inkLine(R, R.ow * 0.55);
  } else if (kind === 'smirk') {
    const build = () => { c.moveTo(mx - 17 * sx, my + 2); c.quadraticCurveTo(mx + 2, my + 9, mx + 19 * sx, my - 8); c.quadraticCurveTo(mx + 4, my + 14, mx - 17 * sx, my + 2); };
    lipRing(build, 3.2);
    c.beginPath(); build(); c.fillStyle = P.lip; c.fill();
    c.beginPath(); c.moveTo(mx - 17 * sx, my + 2); c.quadraticCurveTo(mx + 2, my + 9, mx + 19 * sx, my - 8); inkLine(R, R.ow * 0.6);
    c.beginPath(); c.moveTo(mx + 19 * sx, my - 8); c.quadraticCurveTo(mx + 23 * sx, my - 9, mx + 24 * sx, my - 13); inkLine(R, R.ow * 0.45);
  } else if (kind === 'frown') {
    const build = () => { c.moveTo(mx - 19 * sx, my + 9); c.quadraticCurveTo(mx, my - 9, mx + 19 * sx, my + 9); c.quadraticCurveTo(mx, my + 1, mx - 19 * sx, my + 9); };
    lipRing(build, 3.5);
    c.beginPath(); build(); c.fillStyle = P.mouth; c.fill();
    c.beginPath(); c.moveTo(mx - 19 * sx, my + 9); c.quadraticCurveTo(mx, my - 9, mx + 19 * sx, my + 9); inkLine(R, R.ow * 0.6);
  } else {                                              // flat
    lipRing(() => c.ellipse(mx, my + 4, 9 * sx, 3.5, 0, 0, TAU), 3);
    c.beginPath(); c.ellipse(mx, my + 4, 9 * sx, 3.5, 0, 0, TAU); c.fillStyle = P.lip; c.fill();
    c.beginPath(); c.moveTo(mx - 13 * sx, my); c.quadraticCurveTo(mx + 2, my + 2, mx + 13 * sx, my - 1); inkLine(R, R.ow * 0.6);
  }
  c.restore();
}

/** Draws the head in head space (r = 100 units) on the current transform. phase: 'back' | 'front'. */
function drawHead(R, hp, phase) {
  const c = R.ctx, P = R.pal;
  const g = headGeom(hp);
  const ex = g.ex;
  const t = hp.t || 0;
  const tailSide = (hp.turn ?? 0) >= 0 ? -1 : 1;
  const starsN = hp.stars ?? ex.stars ?? 0;
  const sq = clamp(hp.squash ?? ex.squash ?? 0);
  if (sq) {
    c.translate(0, 60 * sq);
    c.scale(1 + 0.34 * sq, 1 - 0.4 * sq);
    c.translate(0, -60 * sq);
  }
  if (phase === 'back') {
    if (hp.tail !== false) drawTail(R, g, hp, tailSide);
    if (starsN > 0 && !R.sil) drawStars(R, hp, starsN, false);
    return g;
  }
  // face
  part(R, (cc) => facePath(cc, g), P.skin, P.skinShade, {
    shadow: 12,
    detail: (cc) => {
      cc.save();                                        // the turban's drop shadow over the brow
      cc.translate(R.lx * -6, 12);
      cc.beginPath(); spline(cc, turbanPts(g, g.hop), true);
      cc.fillStyle = P.skinShade; cc.fill();
      cc.restore();
      cc.save();                                        // the nose's drop shadow on the cheek
      cc.translate(-R.lx * 10 - 2, 6);
      cc.beginPath(); spline(cc, nosePts(g), true);
      cc.fillStyle = P.skinShade; cc.fill();
      cc.restore();
      for (const e of g.eyes) {                         // eye sockets
        cc.beginPath();
        cc.ellipse(e.x, e.y - 2, e.hw * 1.3, e.hh * 1.35, 0, Math.PI, TAU);
        cc.fillStyle = P.skinShade; cc.globalAlpha *= 0.5; cc.fill(); cc.globalAlpha /= 0.5;
      }
      cc.beginPath();                                   // hollow cheeks and smile folds
      for (const s of [-1, 1]) {
        const [x0] = g.surf(s * 54, 28), [x1] = g.surf(s * 46, 62);
        cc.moveTo(x0, 30); cc.quadraticCurveTo(x0 - s * 3, 48, x1, 64);
      }
      inkLine(R, R.inner * 0.75);
    },
  });
  // beard
  const B = beardGeom(g, hp, R);
  part(R, (cc) => spline(cc, B.outline, true, 0.14), P.beard, P.beardShade, {
    shadow: 12, rimColor: P.beardRim,
    detail: (cc) => {
      cc.lineCap = 'round';
      for (const s of B.strands) {
        if (s.pts.length < 2) continue;
        cc.beginPath(); spline(cc, s.pts, false);
        cc.lineWidth = s.light ? 3.6 : 4.4;
        cc.strokeStyle = s.light ? P.beardLight : P.beardGrey;
        cc.stroke();
      }
      cc.beginPath();                                   // grey streaks at the corners of the mouth
      const [mx, my] = g.mouth;
      for (const s of [-1, 1]) { cc.moveTo(mx + s * 24, my + 8); cc.quadraticCurveTo(mx + s * 31, my + 32, mx + s * 26, my + 62); }
      cc.lineWidth = 4.5; cc.strokeStyle = P.beardLight; cc.stroke();
      cc.beginPath();                                   // hair hatching at the edges
      for (let i = 1; i < B.spine.length - 1; i += 2) {
        const [sx, sy] = B.spine[i], n = B.nrm(i), w = B.wAt(i / (B.spine.length - 1));
        for (const v of [-0.8, 0.66]) {
          const px = sx + n[0] * w * v, py = sy + n[1] * w * v;
          cc.moveTo(px, py); cc.lineTo(px + B.dirs[i][0] * 15, py + B.dirs[i][1] * 15);
        }
      }
      inkLine(R, R.inner * 0.7);
    },
  });
  // ears (the near one shows beside the turban's brow band)
  for (const th of [-1.4, 1.4]) {
    const v = g.V(th);
    if (v < 0.12) continue;
    const exr = g.X(th, 72), side = th < 0 ? -1 : 1, ew = 8 + 7 * clamp(1 - Math.abs(v));
    part(R, (cc) => cc.ellipse(exr + side * 3, 18, ew, 21, side * 0.12, 0, TAU), P.skin, P.skinShade, {
      shadow: 5, detail: (cc) => { cc.beginPath(); cc.moveTo(exr + side * 1, 6); cc.quadraticCurveTo(exr + side * 9, 18, exr + side * 1, 30); inkLine(R, R.inner); },
    });
  }
  if (!R.sil) drawMouth(R, g, ex.mouth);
  const mus = mustachePts(g);
  part(R, (cc) => spline(cc, mus, true, 0.14), P.beard, P.beardShade, {
    shadow: 6, ow: R.ow * 0.85, rimColor: P.beardRim,
    detail: (cc) => {
      cc.beginPath();
      const [mx] = g.mouth, my = 62 + g.jaw * 4;
      for (const s of [-1, 1]) { cc.moveTo(mx + s * 8, my + 7); cc.quadraticCurveTo(mx + s * 25, my + 13, mx + s * 36, my + 32); }
      cc.lineWidth = 3.2; cc.strokeStyle = P.beardGrey; cc.lineCap = 'round'; cc.stroke();
    },
  });
  if (!R.sil) for (const e of g.eyes) if (e.vis > 0.05) drawEye(R, e, ex, g, hp, ex.eyes || (ex.iris === 0 ? 'scared' : 'normal'));
  // the big hooked nose
  const np = nosePts(g);
  part(R, (cc) => spline(cc, np, true, 0.16), P.skin, P.skinShade, {
    shadow: 10, ow: R.ow * 0.9,
    detail: (cc) => {
      const p = clamp(Math.abs(g.sw) * 1.6), sg = g.sw < 0 ? -1 : 1, X = g.noseX;
      cc.fillStyle = P.ink;
      cc.beginPath(); cc.ellipse(X + sg * (-9 + 13 * p), 61, 5.5 - 1.5 * p, 3.2, sg * 0.35, 0, TAU); cc.fill();
      if (p < 0.5) { cc.beginPath(); cc.ellipse(X + sg * (10 + 10 * p), 60, 5.5 * (1 - p), 3.2, -sg * 0.35, 0, TAU); cc.fill(); }
      cc.beginPath();                                   // the near wing's crease
      cc.moveTo(X + sg * (-11 - 3 * p), 38); cc.quadraticCurveTo(X + sg * (-17 + 3 * p), 50, X + sg * (-12 + 9 * p), 59);
      if (p < 0.5) { cc.moveTo(X + sg * 11, 38); cc.quadraticCurveTo(X + sg * 17, 50, X + sg * 12, 59); }
      inkLine(R, R.inner);
    },
  });
  const bw = ex.brow || [0, 0, 0, 0];
  if (g.hop > 1) part(R, (cc) => cc.ellipse(g.X0 * 0.3, -40, 80, 54, 0, Math.PI, TAU), P.hair, null, { rim: false });
  drawTurban(R, g, hp);
  g.eyes.forEach((e, i) => { if (e.vis > 0.05) drawBrow(R, e, bw[i * 2], bw[i * 2 + 1]); });
  if (!R.sil) {
    if ((ex.bead || (hp.sweat || 0) > 0.3) && hp.bead !== false) {
      const u = fract(t * 0.35);
      const bx = g.X(-1.0, 76), by = -14 + u * 26;
      sweatDrop(c, bx, by, 28, { rot: 0, fill: P.sweat, outline: P.ink, lineW: R.ow * 0.4 });
    }
    if ((hp.sweat || 0) > 0) drawSweat(R, hp, g);
    if (starsN > 0) drawStars(R, hp, starsN, true);
  }
  return g;
}

function drawTurban(R, g, hp) {
  const P = R.pal;
  const pts = turbanPts(g, g.hop);
  const tilt = (hp.turbanTilt || 0) + (g.hop > 1 ? 0.1 * Math.sin((hp.t || 0) * 9) * clamp(g.hop / 30) : 0);
  const c = R.ctx;
  c.save();
  if (tilt) { c.translate(0, -100 - g.hop); c.rotate(tilt); c.translate(0, 100 + g.hop); }
  const cx = g.X0 * 0.6;
  part(R, (cc) => spline(cc, pts, true, 0.15), P.turban, P.turbanShade, {
    shadow: 15,
    detail: (cc) => {
      const dy = -g.hop;
      // the wraps: bands crossing at the front, each fold edge with a hard shade under it
      const folds = [
        [[-110, -60], [cx - 16, -32], [108, -112], 1],
        [[110, -62], [cx + 18, -54], [-104, -124], 1],
        [[-110, -104], [cx - 6, -86], [98, -146], 0],
        [[104, -106], [cx + 10, -112], [-76, -158], 0],
      ];
      for (const [a, m, b, main] of folds) {
        cc.beginPath();
        cc.moveTo(a[0], a[1] + dy); cc.quadraticCurveTo(m[0], m[1] + dy, b[0], b[1] + dy);
        cc.lineTo(b[0], b[1] + dy + 10); cc.quadraticCurveTo(m[0], m[1] + dy + 13, a[0], a[1] + dy + 10);
        cc.closePath();
        cc.fillStyle = P.turbanShade; cc.fill();
        cc.beginPath();
        cc.moveTo(a[0], a[1] + dy); cc.quadraticCurveTo(m[0], m[1] + dy, b[0], b[1] + dy);
        inkLine(R, main ? R.inner : R.inner * 0.8, main ? P.ink : P.turbanFold);
      }
      cc.beginPath();                                   // the brow band
      cc.moveTo(-96, -30 + dy); cc.quadraticCurveTo(cx, -50 + dy, 96, -30 + dy);
      inkLine(R, R.inner * 0.8, P.turbanFold);
    },
  });
  c.restore();
}

function drawTail(R, g, hp, side) {
  const P = R.pal, t = hp.t || 0;
  const fl = clamp(hp.beardFloat || 0, 0, 1.5);
  const swing = (hp.tailSwing || 0) + fl * 1.6;
  const flut = (hp.flutter || 0) + fl * 0.4;
  const base = [side * (52 + 36 * clamp(Math.abs(g.sw) * 2.2)), -64 - g.hop];
  const N = 7, L = 150;
  const pts = [base];
  let pos = base;
  for (let i = 1; i <= N; i++) {
    const u = i / N;
    const a = side * -swing * (0.3 + 0.7 * u) + 0.1 * side + flut * 0.28 * Math.sin(t * 15 - u * 5) * u + 0.05 * Math.sin(t * 2 + u * 3);
    pos = [pos[0] - Math.sin(a) * L / N, pos[1] + Math.cos(a) * L / N];
    pts.push(pos);
  }
  const wAt = (u) => 18 - 4 * u;
  const L1 = [], R1 = [];
  for (let i = 0; i <= N; i++) {
    const a = i < N ? pts[i + 1] : pts[i], b = i < N ? pts[i] : pts[i - 1];
    const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l, w = wAt(i / N);
    L1.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    R1.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  const end = pts[N], prev = pts[N - 1];
  const dl = Math.hypot(end[0] - prev[0], end[1] - prev[1]) || 1;
  const fr = [];                                        // a frayed end
  for (let k = 0; k <= 4; k++) {
    const u = k / 4;
    const x = lerp(R1[N][0], L1[N][0], u), y = lerp(R1[N][1], L1[N][1], u);
    fr.push([x + ((end[0] - prev[0]) / dl) * (k % 2 ? 10 : 0), y + ((end[1] - prev[1]) / dl) * (k % 2 ? 10 : 0), 1]);
  }
  const outline = [...L1.slice(0, N), ...fr.slice().reverse(), ...R1.slice(0, N).reverse()];
  part(R, (cc) => spline(cc, outline, true, 0.12), P.turban, P.turbanShade, {
    shadow: 8,
    detail: (cc) => {
      cc.beginPath(); spline(cc, pts.slice(1, N).map(([x, y], i) => [x + (i % 2 ? 2 : -2), y]), false);
      inkLine(R, R.inner * 0.8, P.turbanFold);
    },
  });
}

function drawSweat(R, hp, g) {
  const c = R.ctx, t = hp.t || 0;
  const n = Math.round(clamp(hp.sweat, 0, 1.5) * 6);
  for (let i = 0; i < n; i++) {
    const per = 0.45 + 0.3 * hU(91, i, 1);
    const ph = t / per + hU(91, i, 2);
    const u = fract(ph), cyc = Math.floor(ph);
    const side = i % 2 ? 1 : -1;
    const ox = side * (82 + 12 * hU(93 + cyc, i, 3)), oy = -50 - 60 * hU(93 + cyc, i, 4);
    const vx = side * (130 + 110 * hU(93 + cyc, i, 5)), vy = -(120 + 120 * hU(93 + cyc, i, 6));
    const x = ox + vx * u, y = oy + vy * u + 330 * u * u;
    const rot = Math.atan2(-vx, vy + 660 * u);
    const s = (22 + 10 * hU(93 + cyc, i, 7)) * (1 - 0.3 * u);
    sweatDrop(c, x, y, s, { rot, fill: R.pal.sweat, outline: R.pal.ink, lineW: R.ow * 0.38, alpha: u > 0.8 ? (1 - u) / 0.2 : 1 });
  }
}

function drawStars(R, hp, n, front) {
  const t = hp.t || 0;
  for (let k = 0; k < n; k++) {
    const th = t * 2.8 + (k / n) * TAU;
    const s = Math.sin(th);
    if ((s >= 0) !== front) continue;
    cartoonStar(R.ctx, Math.cos(th) * 118, -172 + s * 24, 16 * (0.82 + 0.18 * s), {
      rot: t * 3 + k, fill: R.pal.star, shade: R.pal.starShade, outline: R.pal.ink, lineW: R.ow * 0.5,
    });
  }
}

// ---------------------------------------------------------------------------------- the body

function drawArm(R, J, p, sd, far) {
  const P = R.pal;
  const S = J['shoulder' + sd], E = J['elbow' + sd], W = J['wrist' + sd];
  const k = far ? 0.84 : 1;
  const col = (h) => (k === 1 ? h : darken(h, k));
  const P2 = far ? { ...P, olive: col(P.olive), darkOlive: col(P.darkOlive), camoDark: col(P.camoDark),
    oliveShade: col(P.oliveShade), darkOliveShade: col(P.darkOliveShade), camoDarkShade: col(P.camoDarkShade) } : P;
  const R2 = far ? { ...R, pal: P2 } : R;
  const build = (c) => limbPath(c, S, E, W, 23, 18.5, 17);
  const f1 = segFrame(S, E), f2 = segFrame(E, W);
  const paintU = camoPainter(R2, CAMO_SLEEVE, f1), paintL = camoPainter(R2, sd === 'R' ? CAMO_SLEEVE2 : CAMO_SLEEVE, f2);
  part(R2, build, col(P.khaki), col(P.khakiShade), {
    camo: (c) => { paintU(c); paintL(c); }, camoShade: far ? '#8E8C78' : '#9C9A86',
    detail: (c) => {
      const dx = W[0] - E[0], dy = W[1] - E[1], L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      c.beginPath();                                    // the cuff
      const cx = W[0] - ux * 14, cy = W[1] - uy * 14;
      c.moveTo(cx - uy * 19, cy + ux * 19); c.lineTo(cx + uy * 19, cy - ux * 19);
      inkLine(R, R.inner);
      const bend = Math.abs(p['e' + sd]);
      if (bend > 0.5) {                                 // elbow creases
        const ex = E[0] - ux * 6, ey = E[1] - uy * 6;
        c.beginPath();
        c.moveTo(ex - uy * 8, ey + ux * 8); c.lineTo(ex + uy * 6 - ux * 8, ey - ux * 6 - uy * 8);
        inkLine(R, R.inner * 0.8);
      }
    },
  });
  drawHand(R, W, J['handAng' + sd], p['hand' + sd], p['flip' + sd] ? -1 : 1, far);
}

function drawHand(R, W, ang, kind, flip, far) {
  const c = R.ctx, P = R.pal;
  c.save();
  c.translate(W[0], W[1]);
  c.rotate(Math.PI / 2 - ang);
  const HS = 1.3;
  c.scale(HS, HS * flip);
  const ow = R.ow / HS;
  const skin = far ? darken(P.skin, 0.88) : P.skin;
  const fingers = [];                                   // polylines, in hand space (x along the hand)
  let palm, thumb;
  const fw = 9.5;
  if (kind === 'open') {
    palm = (cc) => cc.ellipse(16, 0, 18, 15, 0, 0, TAU);
    for (const [a, l] of [[-0.55, 30], [-0.18, 34], [0.18, 33], [0.55, 27]]) fingers.push([[28, a * 18], [28 + Math.cos(a) * l, a * 18 + Math.sin(a) * l]]);
    thumb = [[10, -12], [18, -28], [22, -38]];
  } else if (kind === 'fist') {
    palm = (cc) => cc.roundRect(2, -17, 40, 34, 12);
    thumb = [[14, -15], [28, -12], [34, -2]];
  } else if (kind === 'grip') {
    palm = (cc) => cc.ellipse(16, 0, 17, 15, 0, 0, TAU);
    for (const y of [-10, -3.5, 3.5, 10]) fingers.push([[28, y], [40, y + 2], [42, y + 14]]);
    thumb = [[10, -12], [24, -20], [36, -16]];
  } else if (kind === 'droop') {
    palm = (cc) => cc.ellipse(16, 0, 17, 14, 0, 0, TAU);
    for (const y of [-9, -3, 3, 9]) fingers.push([[28, y], [42, y + 3], [52, y + 9]]);
    thumb = [[10, -11], [20, -19], [30, -19]];
  } else {                                              // relax
    palm = (cc) => cc.ellipse(16, 0, 17, 14.5, 0, 0, TAU);
    for (const y of [-9.5, -3.2, 3.2, 9.5]) fingers.push([[28, y], [44, y + 2], [56, y + 7]]);
    thumb = [[10, -12], [20, -21], [30, -24]];
  }
  const all = [...fingers, thumb];
  const strokeAll = (w, col) => {
    c.lineWidth = w; c.strokeStyle = col;
    c.beginPath();
    for (const f of all) { c.moveTo(f[0][0], f[0][1]); for (let i = 1; i < f.length; i++) c.lineTo(f[i][0], f[i][1]); }
    c.stroke();
  };
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const ink = R.sil ? R.sil.ink : P.ink, fill = R.sil ? R.sil.fill : skin;
  c.beginPath(); palm(c);
  c.lineWidth = 2 * ow; c.strokeStyle = ink; c.stroke();
  strokeAll(fw + 2 * ow, ink);
  c.beginPath(); palm(c); c.fillStyle = fill; c.fill();
  strokeAll(fw, fill);
  if (!R.sil) {
    if (kind === 'fist') {                              // knuckles
      c.beginPath();
      for (const y of [-8, 0, 8]) { c.moveTo(30, y); c.lineTo(42, y); }
      inkLine(R, R.inner / HS);
    }
    c.beginPath();                                      // a shade on the palm side
    c.ellipse(16, 9, 14, 6, 0, 0, TAU);
    c.fillStyle = far ? darken(P.skinShade, 0.88) : P.skinShade;
    c.globalAlpha *= 0.55; c.fill(); c.globalAlpha /= 0.55;
  }
  c.restore();
}

function drawLeg(R, J, p, sd, far) {
  const P = R.pal;
  const H = J['hip' + sd], K = J['knee' + sd], A = J['ankle' + sd];
  const skin = far ? darken(P.skin, 0.86) : P.skin, skinS = far ? darken(P.skinShade, 0.86) : P.skinShade;
  part(R, (c) => limbPath(c, H, K, A, 16, 12.5, 10), skin, skinS, { shadow: 7 });
  drawFoot(R, A, J['footAng' + sd], far);
}

function drawFoot(R, A, fa, far) {
  const c = R.ctx, P = R.pal;
  c.save();
  c.translate(A[0], A[1]);
  c.rotate(fa);
  const dk = far ? 0.86 : 1;
  const col = (h) => (dk === 1 ? h : darken(h, dk));
  part(R, (cc) => cc.roundRect(-26, 23, D.FOOT + 28, 10, 4), col(P.sole), null, { rim: false, ow: R.ow * 0.8 });
  part(R, (cc) => spline(cc, [[-20, 14], [-12, -8], [14, -4], [40, 6], [62, 11], [78, 17], [76, 25], [-16, 25, 1], [-22, 20]], true),
    col(P.skin), col(P.skinShade), {
      shadow: 5, ow: R.ow * 0.85,
      detail: (cc) => { cc.beginPath(); cc.moveTo(64, 14); cc.lineTo(65, 23); cc.moveTo(55, 12); cc.lineTo(56, 22); inkLine(R, R.inner * 0.8); },
    });
  part(R, (cc) => { cc.moveTo(20, -4); cc.lineTo(34, 2); cc.lineTo(32, 25); cc.lineTo(16, 25); cc.closePath(); }, col(P.sandal), col(P.sandalShade), { shadow: 4, ow: R.ow * 0.75 });
  part(R, (cc) => { cc.moveTo(-18, 6); cc.lineTo(20, 2); cc.lineTo(20, 9); cc.lineTo(-18, 14); cc.closePath(); }, col(P.sandal), null, { rim: false, ow: R.ow * 0.6 });
  c.restore();
}

function drawWheel(R, J, p) {
  const c = R.ctx, P = R.pal;
  const [cx, cy] = J.wheelC, rad = J.wheelR;
  const ph = (p.wheelPhase || 0) * TAU * 2;            // two turns per run cycle; the feet roll forward
  const amt = clamp(p.wheel);
  c.save();
  c.globalAlpha *= amt;
  if (!R.sil) {                                         // the blur: a pale disc and a faint ring
    c.beginPath();
    c.arc(cx, cy, rad * 1.04, 0, TAU);
    c.fillStyle = rgba(P.robe, 0.32);
    c.fill();
    c.lineWidth = rad * 0.22;
    c.strokeStyle = rgba(P.skin, 0.22);
    c.beginPath(); c.arc(cx, cy, rad * 0.72, 0, TAU); c.stroke();
  }
  const hip = [8, 24];
  const footAt = (th) => [cx + Math.cos(th) * rad * 0.86, cy + Math.sin(th) * rad * 0.86];
  const leg = (th, alpha, withLeg) => {
    const [fx, fy] = footAt(th);
    c.save();
    c.globalAlpha *= alpha;
    if (withLeg) {
      const dx = fx - hip[0], dy = fy - hip[1], L = Math.hypot(dx, dy) || 1;
      const bend = Math.max(0, 300 - L) * 0.45;
      const kx = (hip[0] + fx) / 2 + (dy / L) * bend, ky = (hip[1] + fy) / 2 - (dx / L) * bend;
      part(R, (cc) => limbPath(cc, hip, [kx, ky], [fx, fy], 14, 11, 9), P.skin, P.skinShade, { shadow: 6 });
    }
    drawFoot(R, [fx, fy], th - Math.PI / 2, false);
    c.restore();
  };
  for (let k = 0; k < 6; k++) leg(ph + (k + 0.5) * (TAU / 6), 0.3, false);   // ghost feet
  for (const base of [ph, ph + Math.PI]) {             // swooshes trailing the two real feet
    for (let i = 0; i < 3; i++) {
      const rr = rad * (0.6 + 0.2 * i), a0 = base - 1.7 + i * 0.2, a1 = base - 0.25;
      const w = R.ow * (1.5 - 0.3 * i);
      c.beginPath();
      c.arc(cx, cy, rr + w, a1, a0, true);
      c.arc(cx, cy, rr - w * 0.2, a0, a1, false);
      c.closePath();
      c.fillStyle = R.sil ? R.sil.ink : P.ink;
      c.fill();
    }
  }
  leg(ph + Math.PI, 1, true);
  leg(ph, 1, true);
  c.restore();
}

function robeGeom(J, p, t) {
  const pts = [];
  const a1 = J.a1, u1 = [Math.sin(a1), -Math.cos(a1)], q1 = [Math.cos(a1), Math.sin(a1)];
  const wt = lerp(1.1, 0.85, clamp(p.turn));
  const T1 = (al, ac) => [u1[0] * al + q1[0] * ac * wt, u1[1] * al + q1[1] * ac * wt];
  pts.push([...T1(30, 54), 0], [...T1(30, -54), 0], [...T1(-40, 60), 0], [...T1(-40, -60), 0]);
  const flare = 16 + p.robeFlare * 46;
  const hems = [], legHems = [];
  if (p.wheel > 0.5) {
    const [cx, cy] = J.wheelC;
    const hy = cy - J.wheelR * 0.35;
    pts.push([cx + 66, hy - 4, 1], [cx - 60, hy + 8, 1], [cx - 150, hy - 30, 0], [cx + 56, cy - 150, 0], [cx - 74, cy - 160, 0]);
    hems.push([cx + 66, hy - 4], [cx - 60, hy + 8]);
  } else {
    for (const sd of ['R', 'L']) {
      const H = J['hip' + sd], K = J['knee' + sd], A = J['ankle' + sd];
      const h = J['thighAng' + sd], sg = J['shinAng' + sd];
      const tf = [Math.cos(h), -Math.sin(h)], sf = [Math.cos(sg), -Math.sin(sg)];
      const pad = 38, sp = 30 + flare;
      const tm = [(H[0] + K[0]) / 2, (H[1] + K[1]) / 2];
      pts.push([tm[0] + tf[0] * pad, tm[1] + tf[1] * pad, 0], [tm[0] - tf[0] * pad, tm[1] - tf[1] * pad, 0]);
      const kd = [Math.sin(h), Math.cos(h)];
      pts.push([K[0] + tf[0] * pad + kd[0] * 10, K[1] + tf[1] * pad + kd[1] * 10, 0], [K[0] - tf[0] * pad + kd[0] * 10, K[1] - tf[1] * pad + kd[1] * 10, 0]);
      const f = clamp(p.robeHem);
      const Hm = [lerp(K[0], A[0], f), lerp(K[1], A[1], f)];
      const e1 = [Hm[0] + sf[0] * sp * 0.45, Hm[1] + sf[1] * sp * 0.45 + 6, 1], e2 = [Hm[0] - sf[0] * sp * 0.45, Hm[1] - sf[1] * sp * 0.45 + 6, 1];
      pts.push(e1, e2);
      hems.push(e1, e2);
      legHems.push({ Hm, dir: [Math.sin(sg), Math.cos(sg)] });
    }
    // the hem flares out on both sides of the legs (an A-line robe)
    const dx = legHems[0].dir[0] + legHems[1].dir[0], dy = legHems[0].dir[1] + legHems[1].dir[1], dl = Math.hypot(dx, dy) || 1;
    const dA = [dx / dl, dy / dl], pp = [-dA[1], dA[0]];
    const Hc = [(legHems[0].Hm[0] + legHems[1].Hm[0]) / 2, (legHems[0].Hm[1] + legHems[1].Hm[1]) / 2];
    let half = 0;
    for (const { Hm } of legHems) half = Math.max(half, Math.abs((Hm[0] - Hc[0]) * pp[0] + (Hm[1] - Hc[1]) * pp[1]));
    const fw = half * 0.62 + 52 + flare * 0.6;
    for (const sgn of [-1, 1]) {
      const q = [Hc[0] + pp[0] * fw * sgn + dA[0] * 8, Hc[1] + pp[1] * fw * sgn + dA[1] * 8, 1];
      pts.push(q);
      hems.push(q);
    }
  }
  // wind: the lower the point, the more it streams
  const wv = [-Math.cos(p.robeWind), -Math.sin(p.robeWind)];
  const fl = p.robeFlap;
  if (fl > 0) {
    for (const q of pts) {
      const wgt = clamp((q[1] - 40) / 380);
      const k = fl * 130 * wgt * (1 + 0.22 * Math.sin(t * 13 + q[0] * 0.05));
      q[0] += wv[0] * k; q[1] += wv[1] * k * 0.8;
    }
  }
  if (hems.length > 2 && p.wheel <= 0.5) {             // the hem hangs level: pull hem points towards one depth
    const dx = legHems[0].dir[0] + legHems[1].dir[0], dy = legHems[0].dir[1] + legHems[1].dir[1], dl = Math.hypot(dx, dy) || 1;
    const dA = [dx / dl, dy / dl];
    let deep = -Infinity;
    for (const q of hems) deep = Math.max(deep, q[0] * dA[0] + q[1] * dA[1]);
    for (const q of hems) {
      const d = deep - (q[0] * dA[0] + q[1] * dA[1]);
      q[0] += dA[0] * d; q[1] += dA[1] * d;
    }
  }
  const H = hull(pts);
  // rebuild with a wavy hem between consecutive hem points
  const out = [];
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length];
    out.push([a[0], a[1], a[2] ? 1 : 0]);
    if (a[2] && b[2]) {
      const n = 5;
      for (let k = 1; k < n; k++) {
        const u = k / n;
        const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u);
        const wav = Math.sin(u * Math.PI * 3 + t * 14 * (fl > 0 ? 1 : 0)) * (5 + 16 * fl) + Math.sin(u * Math.PI) * 6;
        out.push([x, y + wav, k % 2 ? 0 : 0]);
      }
    }
  }
  return { pts: out, hems };
}

function jacketGeom(J, p, t) {
  const a1 = J.a1, a2 = J.a2;
  const u1 = [Math.sin(a1), -Math.cos(a1)], q1 = [Math.cos(a1), Math.sin(a1)];
  const u2 = [Math.sin(a2), -Math.cos(a2)], q2 = [Math.cos(a2), Math.sin(a2)];
  const wt = lerp(1.12, 0.84, clamp(p.turn));
  const P0 = J.pelvis, M = J.mid, N = J.neckBase;
  const T1 = (al, ac) => [P0[0] + u1[0] * al + q1[0] * ac * wt, P0[1] + u1[1] * al + q1[1] * ac * wt];
  const T2 = (al, ac) => [M[0] + u2[0] * al + q2[0] * ac * wt, M[1] + u2[1] * al + q2[1] * ac * wt];
  const hb = p.hunch;
  const wv = [-Math.cos(p.robeWind), -Math.sin(p.robeWind)];
  const fl = p.robeFlap * 0.45;
  const hemF = T1(-72, 64), hemB = T1(-72, -62), hemM = T1(-80, 0);
  const flap = (q, k) => [q[0] + wv[0] * fl * 60 * k * (1 + 0.2 * Math.sin(t * 15 + k)), q[1] + wv[1] * fl * 50 * k];
  const sR = J.shoulderR, sL = J.shoulderL;
  const pts = [
    [...flap(hemF, 0.6), 1], T1(-20, 58), T1(70, 54), T2(25, 57), T2(90, 61), T2(124, 50),
    [sL[0] + u2[0] * 14 + q2[0] * 8, sL[1] + u2[1] * 14 + q2[1] * 8],
    [N[0] + q2[0] * 20 * wt + u2[0] * 2, N[1] + q2[1] * 20 * wt + u2[1] * 2],
    [N[0] - q2[0] * 22 * wt + u2[0] * 6, N[1] - q2[1] * 22 * wt + u2[1] * 6],
    [sR[0] + u2[0] * 20 - q2[0] * 8, sR[1] + u2[1] * 20 - q2[1] * 8],
    T2(112, -62 - hb * 12), T2(50, -60 - hb * 8), T2(0, -56), T1(60, -54), T1(-20, -58),
    [...flap(hemB, 1), 1], [...flap(hemM, 0.8), 0],
  ];
  return { pts, T1, T2, u1, q1, u2, q2, wt };
}

function drawRobe(R, J, p, jk) {
  const P = R.pal;
  const rg = robeGeom(J, p, R.t);
  part(R, (c) => spline(c, rg.pts, true, 0.13), P.robe, P.robeShade, {
    shadow: 16,
    detail: (c) => {
      c.save();                                         // the jacket's drop shadow on the robe
      c.translate(-R.lx * 10 + 2, 14);
      c.beginPath(); spline(c, jk.pts, true, 0.15);
      c.fillStyle = P.robeShade; c.fill();
      c.restore();
      c.beginPath();                                    // folds hanging from the knees
      for (const sd of ['R', 'L']) {
        if (p.wheel > 0.5) break;
        const K = J['knee' + sd], A = J['ankle' + sd];
        const f = clamp(p.robeHem);
        const Hm = [lerp(K[0], A[0], f), lerp(K[1], A[1], f)];
        c.moveTo(K[0] + 6, K[1] - 30); c.quadraticCurveTo(K[0] + 14, (K[1] + Hm[1]) / 2, Hm[0] + 10, Hm[1] - 4);
      }
      if (p.wheel > 0.5) {
        const [cx, cy] = J.wheelC;
        c.moveTo(cx - 20, cy - 150); c.quadraticCurveTo(cx - 40, cy - 110, cx - 70, cy - 60);
        c.moveTo(cx + 20, cy - 150); c.quadraticCurveTo(cx + 10, cy - 100, cx - 10, cy - 60);
      }
      inkLine(R, R.inner * 0.85);
    },
  });
}

function drawJacket(R, J, p, jk, hp) {
  const P = R.pal;
  const { T1, T2, u1, q1, u2, q2, wt } = jk;
  const paint = camoPainter(R, CAMO_TORSO, [q2[0], q2[1], -u2[0], -u2[1], 0, 0]);
  const tf = (c) => paint(c);
  const front = lerp(0.05, 0.72, clamp(p.turn));       // where the button placket runs (across)
  part(R, (c) => spline(c, jk.pts, true, 0.15), P.khaki, P.khakiShade, {
    camo: tf, shadow: 18,
    detail: (c) => {
      // the beard's drop shadow on the chest
      if (hp) {
        c.save();
        c.translate(J.head[0] - R.lx * 8 + 3, J.head[1] + 12);
        c.rotate(J.headRot);
        c.scale(HK, HK);
        const g = headGeom(hp);
        const B = beardGeom(g, hp, R);
        c.beginPath(); spline(c, B.outline, true, 0.14);
        c.fillStyle = 'rgba(20,18,8,0.4)'; c.fill();
        c.restore();
      }
      // placket and buttons
      c.beginPath();
      const top = T2(118, front * 50), bot = T1(-74, front * 58);
      c.moveTo(top[0], top[1]); c.quadraticCurveTo(...T2(10, front * 58), bot[0], bot[1]);
      inkLine(R, R.inner);
      c.fillStyle = P.button;
      for (const al of [-40, 30, 100]) { const q = T1(al, front * 56 + 7); c.beginPath(); c.arc(q[0], q[1], 4.5, 0, TAU); c.fill(); }
      for (const al of [40, 95]) { const q = T2(al, front * 58 + 7); c.beginPath(); c.arc(q[0], q[1], 4.5, 0, TAU); c.fill(); }
      // pockets: two lower patch pockets with flaps, a chest pocket on the near side
      const pocket = (fr, al, ac, w, h) => {
        const a = fr(al, ac - w / 2), b = fr(al, ac + w / 2), cc = fr(al - h, ac + w / 2), d = fr(al - h, ac - w / 2);
        c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...cc); c.lineTo(...d); c.closePath();
        inkLine(R, R.inner);
        const f1 = fr(al + 4, ac - w / 2 - 3), f2 = fr(al + 4, ac + w / 2 + 3), f3 = fr(al - 12, ac + w / 2 + 2), f4 = fr(al - 12, ac - w / 2 - 2);
        c.beginPath(); c.moveTo(...f1); c.lineTo(...f2); c.lineTo(...f3); c.lineTo(...f4); c.closePath();
        c.fillStyle = 'rgba(30,28,10,0.25)'; c.fill();
        inkLine(R, R.inner);
      };
      pocket(T1, 18, front * 56 - 46, 40, 46);
      if (front < 0.6) pocket(T1, 18, front * 56 + 44, 34 * (1 - front * 0.6), 46);
      pocket(T2, 108, front * 56 - 40, 34, 36);
      // waist seam
      c.beginPath();
      const w0 = T1(92, -60), w1 = T1(96, 62);
      c.moveTo(...w0); c.quadraticCurveTo(...T1(86, 0), ...w1);
      inkLine(R, R.inner * 0.7, P.khakiShade);
    },
  });
  // collar flaps (darker khaki) with the robe collar between them
  const N = J.neckBase;
  const cf = (s) => {
    const k = s > 0 ? 1 : 1;
    const a = [N[0] + q2[0] * s * 20 * wt + u2[0] * 4, N[1] + q2[1] * s * 20 * wt + u2[1] * 4];
    const b = [N[0] + q2[0] * s * 34 * wt - u2[0] * 22, N[1] + q2[1] * s * 34 * wt - u2[1] * 22];
    const d = [N[0] + q2[0] * s * 6 * wt - u2[0] * 34, N[1] + q2[1] * s * 6 * wt - u2[1] * 34];
    return [a, b, d, k];
  };
  part(R, (c) => c.ellipse(N[0] + q2[0] * 2, N[1] + q2[1] * 2 + 6, 26 * wt, 16, J.a2, 0, TAU), P.robe, P.robeShade, { shadow: 5 });
  for (const s of [-1, 1]) {
    const [a, b, d] = cf(s);
    part(R, (c) => { c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.closePath(); }, P.collar, P.khakiShade, { shadow: 5, ow: R.ow * 0.8 });
  }
}

function drawNeck(R, J) {
  const P = R.pal;
  const A = J.neckBase, B = J.neckTop;
  part(R, (c) => capsule(c, A[0], A[1], B[0], B[1], 21, 19), P.skin, P.skinShade, { shadow: 9 });
}

// --------------------------------------------------------------------------------- placement

function placement(o, p, J) {
  const s = o.scale ?? 1, f = (o.facing ?? 1) < 0 ? -1 : 1, spin = o.spin || 0;
  const G = J.ground;
  let px = o.x ?? 0, py;
  if ((o.anchor || 'feet') === 'pelvis') py = o.y ?? 0;
  else py = (o.y ?? 0) - (G + p.lift) * s;
  const tr = (p.tremble || 0) * (o.tremble ?? 1);
  if (tr > 0 && o.t) { px += Math.sin(o.t * 53) * tr * 1.8 * s; py += Math.sin(o.t * 41 + 1.3) * tr * 1.1 * s; }
  const sq = clamp(p.squash || 0, -0.6, 0.9);
  const sqx = 1 + 0.28 * sq, sqy = 1 - 0.32 * sq;
  const c = Math.cos(spin), sn = Math.sin(spin);
  const toCanvas = (lx, ly) => {
    const x = lx * sqx * f * s, y = (G + (ly - G) * sqy) * s;
    return [px + x * c - y * sn, py + x * sn + y * c];
  };
  const [lx0, ly0] = rot2(SCREEN_LIGHT[0], SCREEN_LIGHT[1], -spin);
  const L = Math.hypot(lx0, ly0) || 1;
  return { s, f, spin, px, py, G, sq, sqx, sqy, toCanvas, light: [(lx0 * f) / L, ly0 / L] };
}

function headParams(o, p, extra = {}) {
  return {
    expression: o.expression || p.expr || 'nervous',
    turn: o.turn ?? p.headTurn ?? p.turn,
    look: o.look || [0, 0],
    t: o.t || 0, sweat: o.sweat || 0, beardFloat: o.beardFloat || 0, beardLen: o.beardLen,
    beardSwing: p.beardSwing, tailSwing: p.tailSwing, flutter: p.flutter, turbanLift: p.turbanLift + (o.turbanLift || 0),
    blink: o.blink || 0, stars: o.stars, jaw: o.jaw, tail: o.tail, bead: o.bead, squash: o.squash,
    ...extra,
  };
}

/** Head-space point (r = 100 units) to body-local px. */
function headToLocal(J, hp, x, y) {
  const g = headGeom(hp);
  let hx = x, hy = y;
  const sq = (g.ex.squash || hp.squash) ? clamp(hp.squash ?? g.ex.squash ?? 0) : 0;
  if (sq) { hx *= 1 + 0.34 * sq; hy = 60 * sq + (hy - 60 * sq) * (1 - 0.4 * sq); }
  const [rx, ry] = rot2(hx * HK, hy * HK, J.headRot);
  return [J.head[0] + rx, J.head[1] + ry];
}

/**
 * Draw him. pose: a POSES name or a pose object (e.g. from lerpPose). opts:
 *   x, y, scale (1 = ~1000 px tall), facing (1 right, -1 left), anchor 'feet' | 'pelvis',
 *   expression ('nervous' | 'shifty' | 'smug' | 'scared' | 'dizzy' | 'sad' | 'squash'; default per pose),
 *   t (s, idles and flutters), runPhase (0..1: run cycle, sneak steps), sweat (0..1 flying drops),
 *   beardFloat (0..1 zero-g drift), look [x, y] (-1..1 pupils), boil (int, line wobble), alpha,
 *   silhouette (a flat colour, or {fill, ink}, for impact frames), colors (palette overrides, e.g.
 *   duotone(...)), lineW (outline px on the canvas; default 8 * scale), spin (radians about the pelvis),
 *   turn (head turn override -1..1), blink (0..1), stars (dizzy stars count), rock (false: no rock in
 *   'hide'), prop ((ctx, anchors) => void, drawn between his body and his near hand), tremble (0..1 scale
 *   of the pose's nervous tremble).
 * Returns anchors (canvas coords): {head, headR, eyes, mouth, handR, handL, footR, footL, pelvis, chest,
 *   top, bottom, neck, bbox: [x0, y0, x1, y1], grip & trophy (holdTrophy), rock & rockR (hide), coverY (peek)}.
 */
/** Hand-drawn boil: every joint wobbles by ~2 px (at scale 1) per boil value. */
function boilJoints(J, boil) {
  if (!boil) return J;
  const out = { ...J };
  let i = 0;
  for (const k of Object.keys(J)) {
    const v = J[k];
    i++;
    if (!Array.isArray(v) || k === 'pelvis' || k === 'wheelC') continue;
    out[k] = [v[0] + hS(boil, i, 301) * 2.2, v[1] + hS(boil, i, 302) * 2.2];
  }
  out.headRot = J.headRot + hS(boil, 0, 303) * 0.012;
  return out;
}

export function drawBinLaden(ctx, pose, opts = {}) {
  const o = opts;
  let p = resolvePose(pose);
  p = applyCycle(p, o.runPhase || 0, o.t || 0);
  const J = boilJoints(solveBody(p), o.boil | 0);
  const pl = placement(o, p, J);
  const hp = headParams(o, p);
  const anchors = bodyAnchors(J, p, pl, hp, o);
  const alpha = clamp(o.alpha ?? 1) * ctx.globalAlpha;
  if (alpha <= 0.002) return anchors;
  const lineW = (o.lineW ?? clamp(8 * pl.s, 1.3, 16)) * (o.boil ? 1 + 0.05 * hS(o.boil | 0, 7, 304) : 1);
  const draw = (c) => {
    c.save();
    c.globalAlpha = 1;
    const outerT = c.getTransform();
    c.translate(pl.px, pl.py);
    if (pl.spin) c.rotate(pl.spin);
    c.scale(pl.f * pl.s, pl.s);
    if (pl.sq) { c.translate(0, pl.G); c.scale(pl.sqx, pl.sqy); c.translate(0, -pl.G); }
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const pal = o.colors ? { ...OBL, ...o.colors } : OBL;
    const R = makeR(c, pal, lineW / pl.s, pl.light, o);
    R.outerT = outerT;
    renderBody(R, J, p, hp, o, anchors);
    c.restore();
  };
  if (alpha < 0.998) withAlpha(ctx, alpha, draw);
  else draw(ctx);
  return anchors;
}

function renderBody(R, J, p, hp, o, anchors) {
  const c = R.ctx;
  const jk = jacketGeom(J, p, R.t);
  const headFrame = (fn) => {
    c.save();
    c.translate(J.head[0], J.head[1]);
    c.rotate(J.headRot);
    c.scale(HK, HK);
    fn(subR(R, HK, J.headRot));
    c.restore();
  };
  const arm = (sd) => drawArm(R, J, p, sd, sd === 'L');
  headFrame((Rh) => drawHead(Rh, hp, 'back'));
  if (p.layerL === 'back') arm('L');
  if (p.layerR === 'back') arm('R');
  if (p.wheel > 0.5) drawWheel(R, J, p);
  else { drawLeg(R, J, p, 'L', true); drawLeg(R, J, p, 'R', false); }
  drawRobe(R, J, p, jk);
  drawNeck(R, J);
  drawJacket(R, J, p, jk, hp);
  if (p.layerL === 'body') arm('L');
  if (p.layerR === 'body') arm('R');
  headFrame((Rh) => drawHead(Rh, hp, 'front'));
  if (p.prop === 'rock' && o.rock !== false) {
    const [rx, ry] = J.rockC;
    const sf = R.sil ? R.sil.fill : null;
    kitRock(c, rx, ry, 80, { seed: 5, rot: 0.25 + 0.05 * Math.sin((o.t || 0) * 30) * (p.tremble || 0), fill: sf || R.pal.rock, shade: sf || R.pal.rockShade,
      light: sf, outline: R.sil ? R.sil.ink : R.pal.ink, lineW: R.ow * 0.75 });
  }
  if (typeof o.prop === 'function') {                 // the scene's prop, in its own coordinates
    c.save();
    c.setTransform(R.outerT);
    o.prop(c, anchors);
    c.restore();
  }
  if (p.layerL === 'front') arm('L');
  if (p.layerR === 'front') arm('R');
}

function bodyAnchors(J, p, pl, hp, o) {
  const tc = pl.toCanvas;
  if (p.prop === 'rock') {
    const hx = (J.handR[0] + J.handL[0]) / 2, hy = Math.min(J.handR[1], J.handL[1]);
    J.rockC = [hx + 4, hy - 52];
  }
  const g = headGeom(hp);
  const eyeL = headToLocal(J, hp, g.eyes[0].x, g.eyes[0].y), eyeR = headToLocal(J, hp, g.eyes[1].x, g.eyes[1].y);
  const eyes = tc((eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2);
  const mouth = tc(...headToLocal(J, hp, g.mouth[0], g.mouth[1]));
  const top = tc(...headToLocal(J, hp, 0, -170 - g.hop));
  const chin = tc(...headToLocal(J, hp, g.chin[0], g.chin[1]));
  const B = beardGeom(g, hp, { boil: o.boil | 0 });
  const beardTip = tc(...headToLocal(J, hp, B.tip[0], B.tip[1]));
  const chestL = [(J.mid[0] + J.neckBase[0]) / 2 + Math.cos(J.a2) * 50, (J.mid[1] + J.neckBase[1]) / 2 + Math.sin(J.a2) * 50];
  const a = {
    head: tc(...J.head), headR: D.HR * pl.s, eyes, mouth, chin, beardTip,
    handR: tc(...J.handR), handL: tc(...J.handL), footR: tc(...J.footR), footL: tc(...J.footL),
    pelvis: tc(0, 0), chest: tc(...chestL), neck: tc(...J.neckBase), top,
  };
  const pts = [top, a.handR, a.handL, tc(...J.heelR), tc(...J.toeR), tc(...J.heelL), tc(...J.toeL), beardTip, a.pelvis,
    tc(...J.elbowR), tc(...J.elbowL), tc(...headToLocal(J, hp, -105, -100)), tc(...headToLocal(J, hp, 105, -100))];
  if (p.wheel > 0.5) {
    pts.splice(3, 4);
    pts.push(tc(J.wheelC[0], J.wheelC[1] + J.wheelR + 8), tc(J.wheelC[0] - J.wheelR, J.wheelC[1]), tc(J.wheelC[0] + J.wheelR, J.wheelC[1]));
    const ph = (p.wheelPhase || 0) * TAU * 2;
    a.footR = tc(J.wheelC[0] + Math.cos(ph) * J.wheelR * 0.86, J.wheelC[1] + Math.sin(ph) * J.wheelR * 0.86);
    a.footL = tc(J.wheelC[0] - Math.cos(ph) * J.wheelR * 0.86, J.wheelC[1] - Math.sin(ph) * J.wheelR * 0.86);
  }
  if (J.rockC) {
    a.rock = tc(...J.rockC);
    a.rockR = 80 * pl.s;
    pts.push([a.rock[0], a.rock[1] - a.rockR], [a.rock[0] - a.rockR, a.rock[1]], [a.rock[0] + a.rockR, a.rock[1]]);
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, topP = top, botP = pts[pts.length - 1];
  for (const q of pts) {
    if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
    if (q[1] < y0) { y0 = q[1]; topP = q; }
    if (q[1] > y1) { y1 = q[1]; botP = q; }
  }
  a.top = topP;
  a.bottom = botP;
  a.bbox = [x0 - 20 * pl.s, y0 - 10 * pl.s, x1 + 20 * pl.s, y1 + 6 * pl.s];
  if (p === POSES.holdTrophy || p.expr === 'smug' && (J.handR[1] < J.head[1] - 100 && J.handL[1] < J.head[1] - 100)) {
    const gx = (a.handR[0] + a.handL[0]) / 2, gy = (a.handR[1] + a.handL[1]) / 2;
    const sep = Math.hypot(a.handR[0] - a.handL[0], a.handR[1] - a.handL[1]);
    const th = Math.max(60 * pl.s, ((sep / 2 - 10 * pl.s) * 100) / 30);
    a.grip = [gx, gy];
    a.trophy = { x: gx, y: gy + th * 0.1, h: th };
  }
  if (J.handR[1] < J.head[1] - 100 && J.handL[1] < J.head[1] - 100 && !a.grip) {
    a.grip = [(a.handR[0] + a.handL[0]) / 2, (a.handR[1] + a.handL[1]) / 2];
  }
  a.coverY = eyes[1] + 0.3 * D.HR * pl.s;
  return a;
}

// -------------------------------------------------------------------------- head and bust APIs

/**
 * The head alone, for close-ups: (x, y) is the centre of the face (between the eyes and the nose
 * root, under the turban); r the head radius (the face is ~1.45 r wide; the turban top is 1.7 r above,
 * the beard tip ~3.2 r below). opts: expression, turn (-1..1 three-quarter view), look, t, sweat,
 * beardFloat, boil, alpha, silhouette, colors, lineW (default ~0.11 r, max 18), facing, tilt (roll,
 * radians), blink, stars, beardLen (1 = to mid-chest), beardSwing, tailSwing, turbanLift, tail (false
 * hides the turban tail). Returns {eyes, eyeL, eyeR, mouth, nose, top, chin, beardTip, headR} (canvas).
 */
export function drawBinLadenHead(ctx, x, y, r, opts = {}) {
  const o = opts;
  const k = r / 100, f = (o.facing ?? 1) < 0 ? -1 : 1, tilt = o.tilt || 0;
  const hp = {
    expression: o.expression || 'nervous', turn: o.turn ?? 0.15, look: o.look || [0, 0], t: o.t || 0,
    sweat: o.sweat || 0, beardFloat: o.beardFloat || 0, beardLen: o.beardLen, beardSwing: o.beardSwing || 0,
    tailSwing: o.tailSwing || 0, flutter: o.flutter || 0, turbanLift: o.turbanLift || 0, blink: o.blink || 0,
    stars: o.stars, jaw: o.jaw, tail: o.tail, bead: o.bead, squash: o.squash,
  };
  const g = headGeom(hp);
  const map = (hx, hy) => {
    const sq = (g.ex.squash || hp.squash) ? clamp(hp.squash ?? g.ex.squash ?? 0) : 0;
    if (sq) { hx *= 1 + 0.34 * sq; hy = 60 * sq + (hy - 60 * sq) * (1 - 0.4 * sq); }
    const [rx, ry] = rot2(hx * k * f, hy * k, tilt);
    return [x + rx, y + ry];
  };
  const B = beardGeom(g, hp, { boil: o.boil | 0 });
  const out = {
    eyeL: map(g.eyes[0].x, g.eyes[0].y), eyeR: map(g.eyes[1].x, g.eyes[1].y), mouth: map(...g.mouth),
    nose: map(g.noseX + g.noseP * 0.8, 44), top: map(0, -170 - g.hop), chin: map(...g.chin), beardTip: map(B.tip[0], B.tip[1]), headR: r,
  };
  out.eyes = [(out.eyeL[0] + out.eyeR[0]) / 2, (out.eyeL[1] + out.eyeR[1]) / 2];
  const alpha = clamp(o.alpha ?? 1) * ctx.globalAlpha;
  if (alpha <= 0.002) return out;
  const bo = o.boil | 0;
  const lineW = (o.lineW ?? clamp(r * 0.11, 1.2, 18)) * (bo ? 1 + 0.05 * hS(bo, 7, 304) : 1);
  const [lx0, ly0] = rot2(SCREEN_LIGHT[0], SCREEN_LIGHT[1], -tilt);
  const draw = (c) => {
    c.save();
    c.globalAlpha = 1;
    c.translate(x + (bo ? hS(bo, 1, 305) * r * 0.012 : 0), y + (bo ? hS(bo, 2, 305) * r * 0.012 : 0));
    if (tilt || bo) c.rotate(tilt + (bo ? hS(bo, 3, 305) * 0.012 : 0));
    c.scale(f * k, k);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const pal = o.colors ? { ...OBL, ...o.colors } : OBL;
    const R = makeR(c, pal, lineW / k, [lx0 * f, ly0], o);
    drawHead(R, hp, 'back');
    c.save();
    drawHead(R, hp, 'front');
    c.restore();
    c.restore();
  };
  if (alpha < 0.998) withAlpha(ctx, alpha, draw); else draw(ctx);
  return out;
}

/**
 * Head and shoulders in the camo jacket (a WANTED-poster portrait, a VS card): (x, y) is the middle
 * of the bottom cut; at scale 1 the bust is ~430 px tall (cut to turban top) and ~240 px wide, i.e.
 * the same size as the full figure at scale 1. opts as drawBinLaden (expression, look, t, sweat, boil,
 * colors, silhouette, lineW, facing, alpha) plus shrug (0..1, flinch), pose (override the bust pose),
 * cut (false: don't clip at the bottom). Returns the anchors (canvas) and bbox.
 */
export function drawBinLadenBust(ctx, x, y, scale = 1, opts = {}) {
  const base = opts.pose ? resolvePose(opts.pose) : resolvePose(BUST);
  const pose = opts.shrug ? { ...base, shrug: lerp(base.shrug, 1.2, clamp(opts.shrug)), hunch: base.hunch + 0.3 * clamp(opts.shrug), __resolved: true } : base;
  const J = solveBody(pose);
  const cutLocal = -70;                                 // the cut, above the pelvis (px at scale 1)
  const f = (opts.facing ?? 1) < 0 ? -1 : 1;
  const cxLocal = (J.head[0] + (J.shoulderR[0] + J.shoulderL[0]) / 2) / 2;   // centre the portrait on head and shoulders
  const o = { ...opts, x: x - cxLocal * scale * f, y: y - cutLocal * scale, scale, anchor: 'pelvis', prop: null };
  const doCut = opts.cut !== false;
  if (doCut) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4000, y - 4000, 8000, 4000);
    ctx.clip();
  }
  const a = drawBinLaden(ctx, pose, o);
  if (doCut) ctx.restore();
  a.bbox = [Math.min(a.bbox[0], x - 140 * scale), Math.min(a.bbox[1], a.top[1]), Math.max(a.bbox[2], x + 140 * scale), y];
  a.bottom = [x, y];
  return a;
}

/**
 * Just his eyes in the dark (the cave gag): two white cartoon eyes with tiny pupils, blinking.
 * (x, y) is between them, r the head radius they belong to. blink 0..1, look [x, y].
 */
export function drawBinLadenEyes(ctx, x, y, r, { blink = 0, look = [0, 0], color = '#FFFFFF', pupil = '#0B0B12', alpha = 1, scaredness = 1 } = {}) {
  if (alpha <= 0) return;
  const k = r / 100;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(k, k);
  const b = clamp(blink);
  for (const s of [-1, 1]) {
    const ex = s * 30, hw = 17 * (1 + 0.3 * scaredness), hh = 13 * (1 + 0.45 * scaredness) * (1 - b * 0.92);
    ctx.beginPath();
    ctx.ellipse(ex, 0, hw, Math.max(1.2, hh), 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    if (b < 0.7) {
      ctx.beginPath();
      ctx.ellipse(ex + look[0] * hw * 0.45, look[1] * hh * 0.4, 3.6, 3.6 * (1 - b), 0, 0, TAU);
      ctx.fillStyle = pupil;
      ctx.fill();
    }
  }
  ctx.restore();
}
